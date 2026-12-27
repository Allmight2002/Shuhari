import { type CompagnonChoisi, compagnonDe, compagnonParDefaut, compagnonValide } from '../compagnon-choisi';
import {
  type DateJour,
  type Instant,
  FORMAT_SAUVEGARDE,
  calculerEtat,
  estInstantValide,
  exporterJournal,
  importerJournal,
  jourDe,
  totalSeances,
  validerCatalogue,
  type EntreeCatalogue,
} from '../../../src/index.js';
import { lireLectures } from '../../../ia/lectures.js';
import { CATALOGUE_EXEMPLE } from '../moteur';
import { lireHistorique, type ResumeParcours } from './historique';
import { lireMemoire } from './memoire';
import { lireRessources } from './ressources';
import { type EntreeParcours, type IndexParcours, lireIndex } from './mesParcours';
import { type Parcours, type Transformation, catalogueDe } from '../parcours';
import { type Profil, profilDe, profilValide } from '../profil';

/**
 * Export et import du journal (lot A8), sans React Native.
 *
 * L'export reprend le format du moteur (« shuhari-journal »), le même que celui
 * du stockage du téléphone. L'import vérifie tout le fichier avant de proposer
 * quoi que ce soit : un fichier refusé ne remplace rien, et la raison donnée à
 * l'utilisateur est une phrase, jamais la liste brute des erreurs du moteur.
 */

/** Au-delà, le fichier n'est pas lu : un journal réel pèse quelques dizaines de kilo-octets. */
export const TAILLE_MAX = 2 * 1024 * 1024;

export interface FichierExport {
  /** Nom proposé au partage, par exemple « shuhari-journal-2026-12-16.json ». */
  nom: string;
  texte: string;
}

/**
 * Lot P1 : le catalogue actif est ajouté au fichier, dans un champ « catalogue » au niveau
 * principal, à côté de ceux du moteur (que importerJournal ignore). Le journal lui-même
 * reste au format du moteur.
 */
export function fichierExport(p: Parcours, quand: Instant, tous?: TousLesParcours): FichierExport {
  const journal = JSON.parse(exporterJournal(p.suivi, p.reglages, quand)) as Record<string, unknown>;
  // Lot R : version 2, avec les lectures, les autres parcours, l'index et l'historique. Le
  // parcours affiché reste au niveau principal : une version plus ancienne le relit seul.
  const v2 = tous
    ? {
        version_shuhari: VERSION_SAUVEGARDE,
        lectures: p.lectures ?? [],
        parcours_affiche: p.id ?? null,
        index: tous.index,
        autres: tous.autres.map((x) => ({
          id: x.entree.id,
          journal: JSON.parse(exporterJournal(x.parcours.suivi, x.parcours.reglages, quand)) as unknown,
          catalogue: x.parcours.catalogue ?? null,
          lectures: x.parcours.lectures ?? [],
          memoire: x.parcours.memoire ?? [],
          ressources: x.parcours.ressources ?? [],
        })),
        historique: tous.historique,
      }
    : {};
  return {
    nom: `${FORMAT_SAUVEGARDE}-${jourDe(quand)}.json`,
    // Lot U2 (section 6.7) : le compagnon choisi, à côté du catalogue.
    // Lot N : le prénom et les interrupteurs des rappels (champ « profil »).
    // Lot J4 : les notes de Ma mémoire (champ « memoire »), qu'une version plus ancienne ignore.
    // Lot J8 : Mes ressources (champ « ressources »), ignoré de même.
    texte: JSON.stringify(
      {
        ...journal,
        catalogue: catalogueDe(p),
        compagnon: compagnonDe(p),
        profil: profilDe(p),
        memoire: p.memoire ?? [],
        ressources: p.ressources ?? [],
        ...v2,
      },
      null,
      2,
    ),
  };
}

/** Lot R : version du fichier de sauvegarde qui contient tous les parcours. */
export const VERSION_SAUVEGARDE = 2;

/** Ce qu'une sauvegarde de version 2 ajoute au parcours affiché. */
export interface TousLesParcours {
  index: IndexParcours;
  /** Les parcours de l'index autres que le parcours affiché. */
  autres: { entree: EntreeParcours; parcours: Parcours }[];
  historique: ResumeParcours[];
}

/** Une sauvegarde de version 2, prête à remplacer tout ce qui est sur le téléphone. */
export interface SauvegardeComplete {
  liste: { entree: EntreeParcours; parcours: Parcours }[];
  affiche: string | null;
  historique: ResumeParcours[];
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Lot R : la partie « tous les parcours » d'une sauvegarde de version 2. `null` pour une
 * sauvegarde plus ancienne (un seul parcours) ; `false` si cette partie est abîmée.
 */
export function lireTousLesParcours(texte: string, principal: Parcours, quand: Instant): SauvegardeComplete | null | false {
  let d: unknown;
  try {
    d = JSON.parse(texte);
  } catch {
    return false;
  }
  if (!estObjet(d) || d.version_shuhari === undefined) return null;
  if (d.version_shuhari !== VERSION_SAUVEGARDE) return false;
  const index = lireIndex(JSON.stringify(d.index ?? null));
  const idPrincipal = d.parcours_affiche;
  if (!index || typeof idPrincipal !== 'string') return false;
  const ePrincipal = index.parcours.find((e) => e.id === idPrincipal);
  if (!ePrincipal || !Array.isArray(d.autres)) return false;
  const liste: SauvegardeComplete['liste'] = [{ entree: ePrincipal, parcours: { ...principal, id: idPrincipal } }];
  for (const a of d.autres) {
    if (!estObjet(a) || typeof a.id !== 'string') return false;
    const e = index.parcours.find((x) => x.id === a.id);
    if (!e || liste.some((x) => x.entree.id === a.id)) return false;
    const c = a.catalogue === null || a.catalogue === undefined ? null : validerCatalogue(a.catalogue);
    if (c && !c.ok) return false;
    const r = importerJournal(JSON.stringify(a.journal), c ? c.valeur : CATALOGUE_EXEMPLE);
    if (!r.ok) return false;
    const dernier = r.valeur.suivi.journal[r.valeur.suivi.journal.length - 1];
    if (r.valeur.suivi.dateDebut > jourDe(quand) || (dernier && dernier.quand > quand)) return false;
    liste.push({
      entree: e,
      parcours: {
        id: a.id,
        ...r.valeur,
        file: [],
        ...(c ? { catalogue: c.valeur } : {}),
        lectures: lireLectures(a.lectures, r.valeur.suivi.plan.competences.length),
        ...memoireDe(a.memoire),
        ...ressourcesDe(a.ressources, r.valeur.suivi.plan.competences.length),
        compagnon: principal.compagnon ?? compagnonParDefaut(),
        profil: principal.profil ?? profilValide(undefined),
      },
    });
  }
  // Un parcours de l'index sans son journal dans le fichier n'est pas restauré.
  const ids = new Set(liste.map((x) => x.entree.id));
  return {
    liste: index.parcours.filter((e) => ids.has(e.id)).map((e) => liste.find((x) => x.entree.id === e.id)!),
    affiche: idPrincipal,
    historique: lireHistorique(d.historique),
  };
}

/** La confirmation avant de restaurer une sauvegarde de version 2 : tout est remplacé. */
export function confirmationRestaurationComplete(
  complete: SauvegardeComplete,
  aSurLeTelephone: number,
): { titre: string; message: string; bouton: string } {
  const n = complete.liste.length;
  const enCours = complete.liste.filter((x) => x.entree.etat === 'en_cours').map((x) => x.entree.objectif);
  const lignes = [
    `Sauvegarde : ${n} parcours${enCours.length > 0 ? `, dont en cours : ${enCours.join(' ; ')}` : ''}.`,
    aSurLeTelephone > 0
      ? `Les ${aSurLeTelephone} parcours de ce téléphone et ton profil seront remplacés par ceux de la sauvegarde.`
      : 'Tes parcours et ton profil reprennent là où ils en étaient.',
  ];
  return {
    titre: aSurLeTelephone > 0 ? 'Remplacer tous tes parcours ?' : 'Reprendre tes parcours ?',
    message: lignes.join('\n\n'),
    bouton: aSurLeTelephone > 0 ? 'Remplacer' : 'Reprendre',
  };
}

/**
 * Catalogue d'une sauvegarde : son champ « catalogue » s'il existe, vérifié ; sinon celui du
 * parcours d'exemple (sauvegardes du lot 2). `null` : champ présent mais abîmé.
 */
export function catalogueDuFichier(texte: string): { catalogue: EntreeCatalogue[]; propre: boolean } | null {
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte);
  } catch {
    return { catalogue: CATALOGUE_EXEMPLE, propre: false };
  }
  const champ = typeof donnees === 'object' && donnees !== null ? (donnees as { catalogue?: unknown }).catalogue : undefined;
  if (champ === undefined) return { catalogue: CATALOGUE_EXEMPLE, propre: false };
  const r = validerCatalogue(champ);
  return r.ok ? { catalogue: r.valeur, propre: true } : null;
}

/** Lot R : les lectures d'une sauvegarde de version 2 ; rien pour une plus ancienne. */
function lecturesDuFichier(texte: string, competences: number): { lectures?: NonNullable<Parcours['lectures']> } {
  try {
    const d = JSON.parse(texte) as unknown;
    const champ = estObjet(d) ? d.lectures : undefined;
    if (champ === undefined) return {};
    const l = lireLectures(champ, competences);
    return l.length > 0 ? { lectures: l } : {};
  } catch {
    return {};
  }
}

/** Lot J4 : les notes d'un champ « memoire » ; rien quand il est absent, vide ou illisible. */
function memoireDe(champ: unknown): { memoire?: NonNullable<Parcours['memoire']> } {
  const notes = lireMemoire(champ);
  return notes.length > 0 ? { memoire: notes } : {};
}

/** Lot J4 : les notes de Ma mémoire du parcours principal d'une sauvegarde. */
function memoireDuFichier(texte: string): { memoire?: NonNullable<Parcours['memoire']> } {
  try {
    const d = JSON.parse(texte) as unknown;
    return memoireDe(estObjet(d) ? d.memoire : undefined);
  } catch {
    return {};
  }
}

/** Lot J8 : les ressources d'un champ « ressources » ; rien quand il est absent, vide ou illisible. */
function ressourcesDe(champ: unknown, competences: number): { ressources?: NonNullable<Parcours['ressources']> } {
  const liste = lireRessources(champ, competences);
  return liste.length > 0 ? { ressources: liste } : {};
}

/** Lot J8 : Mes ressources du parcours principal d'une sauvegarde. */
function ressourcesDuFichier(texte: string, competences: number): { ressources?: NonNullable<Parcours['ressources']> } {
  try {
    const d = JSON.parse(texte) as unknown;
    return ressourcesDe(estObjet(d) ? d.ressources : undefined, competences);
  } catch {
    return {};
  }
}

/** Profil d'une sauvegarde (lot N) : son champ « profil » ; absent ou illisible, le profil par défaut. */
export function profilDuFichier(texte: string): Profil {
  try {
    const donnees = JSON.parse(texte) as unknown;
    return profilValide(typeof donnees === 'object' && donnees !== null ? (donnees as { profil?: unknown }).profil : undefined);
  } catch {
    return profilValide(undefined);
  }
}

/**
 * Compagnon d'une sauvegarde (lot U2, section 6.7) : son champ « compagnon » s'il est valide ;
 * absent (sauvegardes plus anciennes) ou illisible, Mira et son nom par défaut.
 */
export function compagnonDuFichier(texte: string): CompagnonChoisi {
  try {
    const donnees = JSON.parse(texte) as unknown;
    const champ = typeof donnees === 'object' && donnees !== null ? (donnees as { compagnon?: unknown }).compagnon : undefined;
    return compagnonValide(champ) ?? compagnonParDefaut();
  } catch {
    return compagnonParDefaut();
  }
}

/** Ce que l'écran montre d'un parcours, avant de confirmer le remplacement. */
export interface Resume {
  objectif: string;
  depart: DateJour;
  seancesFaites: number;
  seancesTotal: number;
  /** Routine sans date de fin : `seancesTotal` ne veut alors rien dire à l'écran. */
  sansFin?: true;
  /** Jour de la dernière activité notée, s'il y en a une. */
  derniereActivite: DateJour | null;
  /** Date de l'export, quand le fichier l'indique (absent pour le parcours en cours). */
  exporteLe: DateJour | null;
}

export function resumer(p: Parcours, aujourdhui: DateJour, exporteLe: DateJour | null = null): Resume {
  const etat = calculerEtat(p.suivi, aujourdhui);
  const dernier = p.suivi.journal[p.suivi.journal.length - 1];
  return {
    objectif: p.suivi.plan.objectif,
    depart: p.suivi.dateDebut,
    seancesFaites: etat.seancesUtilisateur,
    seancesTotal: totalSeances(p.suivi.plan),
    ...(etat.sansFin ? { sansFin: true as const } : {}),
    derniereActivite: dernier ? jourDe(dernier.quand) : null,
    exporteLe,
  };
}

export type LectureFichier = { ok: true; parcours: Parcours; resume: Resume } | { ok: false; raison: string };

const ILLISIBLE = 'Ce fichier n’est pas une sauvegarde Shuhari lisible. Choisis le fichier « shuhari-journal-….json » exporté depuis l’application.';
const TROP_GROS = 'Ce fichier est bien trop gros pour être une sauvegarde Shuhari. Rien n’a été changé.';
const AUTRE_VERSION = 'Cette sauvegarde vient d’une version de Shuhari que cette application ne sait pas lire. Rien n’a été changé.';
const AUTRE_PLAN =
  'Le plan de cette sauvegarde n’est pas reconnu par cette version de l’application (cours différents ou fichier abîmé). Rien n’a été changé.';
const ABIMEE = 'Cette sauvegarde est incomplète ou abîmée : elle ne peut pas être restaurée. Rien n’a été changé.';
const FUTUR =
  'Cette sauvegarde contient une activité postérieure à l’heure de ce téléphone. Vérifie la date et l’heure du téléphone, puis recommence. Rien n’a été changé.';

/**
 * Traduit les erreurs de l'import du moteur en une phrase compréhensible.
 * Les messages bruts (chemins de champs) ne sont jamais montrés.
 */
export function raisonLisible(erreurs: readonly string[]): string {
  const premiere = erreurs[0] ?? '';
  if (premiere.startsWith('fichier : version')) return AUTRE_VERSION;
  if (premiere.startsWith('fichier :')) return ILLISIBLE;
  // Le moteur s'arrête aux erreurs du plan : elles sont alors seules, préfixées « suivi. ».
  const horsPlan = (e: string) => !e.startsWith('suivi.') || e.startsWith('suivi.journal') || e.startsWith('suivi.dateDebut');
  if (erreurs.length > 0 && !erreurs.some(horsPlan)) return AUTRE_PLAN;
  return ABIMEE;
}

/** Date d'export indiquée dans le fichier, pour information seulement (le moteur ne la vérifie pas). */
function dateExport(texte: string): DateJour | null {
  try {
    const d = (JSON.parse(texte) as { exporte_le?: unknown }).exporte_le;
    return estInstantValide(d) ? jourDe(d) : null;
  } catch {
    return null;
  }
}

/**
 * Lit un fichier choisi par l'utilisateur. Ne modifie rien : en cas de succès,
 * rend le parcours à confirmer (file de notifications vide, recalculée au
 * remplacement) et son résumé ; sinon une raison à afficher telle quelle.
 *
 * `quand` est l'heure du téléphone : un journal dont l'activité la dépasse est
 * refusé, car toute déclaration suivante serait refusée comme antérieure.
 */
export function lireFichier(texte: string, quand: Instant): LectureFichier {
  if (texte.length > TAILLE_MAX) return { ok: false, raison: TROP_GROS };
  const c = catalogueDuFichier(texte);
  if (!c) return { ok: false, raison: ABIMEE };
  const r = importerJournal(texte, c.catalogue);
  if (!r.ok) return { ok: false, raison: raisonLisible(r.erreur) };
  const { suivi, reglages } = r.valeur;
  const dernier = suivi.journal[suivi.journal.length - 1];
  if (suivi.dateDebut > jourDe(quand) || (dernier && dernier.quand > quand)) return { ok: false, raison: FUTUR };
  // Le catalogue restauré est enregistré avec le parcours (stockage.ecrire, une seule écriture).
  const parcours: Parcours = {
    suivi,
    reglages,
    file: [],
    ...(c.propre ? { catalogue: c.catalogue } : {}),
    compagnon: compagnonDuFichier(texte),
    profil: profilDuFichier(texte),
    ...lecturesDuFichier(texte, suivi.plan.competences.length),
    ...memoireDuFichier(texte),
    ...ressourcesDuFichier(texte, suivi.plan.competences.length),
  };
  return { ok: true, parcours, resume: resumer(parcours, jourDe(quand), dateExport(texte)) };
}

/**
 * Transformation à passer à modifier() d'actions.ts : le parcours enregistré
 * est remplacé en entier par le parcours importé. modifier() l'applique sous
 * le verrou, puis enregistre et reprogramme les notifications.
 */
export function remplacerPar(importe: Parcours): Transformation {
  return () => ({ ...importe, file: [] });
}

/** Phrase de résumé d'un parcours, pour l'écran de confirmation. */
export function phraseResume(r: Resume, enClair: (jour: DateJour) => string): string {
  const morceaux = [
    `Départ le ${enClair(r.depart)}`,
    `${r.seancesFaites} séance${r.seancesFaites > 1 ? 's' : ''}${r.sansFin ? '' : ` sur ${r.seancesTotal}`}`,
    r.derniereActivite ? `dernière activité le ${enClair(r.derniereActivite)}` : 'aucune activité notée',
  ];
  if (r.exporteLe) morceaux.push(`exporté le ${enClair(r.exporteLe)}`);
  return `${morceaux.join(' · ')}.`;
}

/**
 * Texte de la confirmation avant de restaurer : avec un parcours en cours, il dit ce qui sera
 * effacé ; sans parcours (restauration depuis l'installation, lot C), seulement ce qui sera repris.
 */
export function confirmationRestauration(
  objectif: string,
  nouveau: string,
  actuel: string | null,
): { titre: string; message: string; bouton: string } {
  if (actuel === null) {
    return { titre: 'Reprendre ce parcours ?', message: `Sauvegarde : ${objectif}\n${nouveau}`, bouton: 'Reprendre' };
  }
  return {
    titre: 'Remplacer le parcours en cours ?',
    message: `Sauvegarde : ${objectif}\n${nouveau}\n\nParcours en cours, qui sera effacé de ce téléphone :\n${actuel}\n\nExporte-le d’abord si tu veux le garder.`,
    bouton: 'Remplacer',
  };
}
