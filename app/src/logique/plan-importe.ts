import { lireLectures } from '../../../ia/lectures.js';
import {
  type DateJour,
  type EntreeCatalogue,
  type Plan,
  type Resultat,
  ajouterJours,
  ecartJours,
  jourDe,
  estDateValide,
  indexerEtapes,
  validerCatalogue,
  validerPlanAvecCatalogue,
} from '../../../src/index.js';
import { type SourcePlan, type SourceComplete, type Transformation, nouveauParcours } from '../parcours';
import { dureeMoyenne, nombreSeances } from './reglages';

/**
 * Plan importé (lot P1, docs/spec-plan-importe.md, sections 3 et 8) : lecture et
 * vérification d'un fichier « .shuhari.json » envoyé par l'animateur, aperçu avant de
 * commencer. Logique pure, sans React Native, testée par tests/app-plan-importe.test.ts.
 *
 * Toutes les règles passent par le moteur (validerCatalogue, validerPlanAvecCatalogue) ;
 * un refus est total, ne change rien, et s'explique en phrases, sans trace technique.
 */

export const FORMAT_PLAN = 'shuhari-plan';
export const VERSION_PLAN = 1;
/** Au-delà, le fichier n'est pas lu : un plan de 12 semaines pèse quelques dizaines de kilo-octets. */
export const TAILLE_MAX_PLAN = 1024 * 1024;
/** Erreurs montrées au plus, puis « et n autres ». */
export const ERREURS_MONTREES = 3;

const PIED = 'Redemande le fichier à la personne qui te l’a envoyé. Rien n’a été changé.';

export type LecturePlan = { ok: true; source: SourceComplete } | { ok: false; raison: string };

// ---------------------------------------------------------------------------
// Erreurs en clair
// ---------------------------------------------------------------------------

const MORCEAUX: Record<string, string> = {
  competences: 'compétence',
  etapes: 'étape',
  seances: 'séance',
  questions: 'question',
  catalogue: 'ressource',
};

const CHAMPS: Record<string, string> = {
  jalon: 'jalon',
  epreuve: 'épreuve',
  evaluation: 'évaluations',
  depart: 'évaluation de départ',
  finale: 'évaluation finale',
  date: 'date',
  date_cible: 'date visée',
  titre: 'titre',
  objectif: 'objectif',
  rythme: 'rythme',
  seances_par_semaine: 'séances par semaine',
  duree_min: 'durée',
  ressource: 'ressource',
  notions: 'notions',
  notion: 'notion',
  capacites: 'capacités',
  consigne: 'consigne',
  critere_reussite: 'critère de réussite',
  choix: 'choix',
  reponse: 'bonne réponse',
  niveau: 'niveau',
  type: 'type',
  seuil: 'seuil',
  question: 'question',
  url: 'adresse',
  source: 'éditeur',
  licence: 'licence',
  id: 'identifiant',
  prerequis: 'prérequis',
  verifie_le: 'date de vérification',
  echeance: 'échéance',
  version_format: 'version du format',
  sortie_attendue: 'sortie attendue',
};

/**
 * « plan.competences[1].etapes[0].jalon.date : doit suivre la date du jalon précédent »
 * devient « Compétence 2, étape 1, jalon, date : doit suivre la date du jalon précédent. »
 */
export function erreurEnClair(erreur: string): string {
  const i = erreur.indexOf(' : ');
  const chemin = i >= 0 ? erreur.slice(0, i) : '';
  const message = (i >= 0 ? erreur.slice(i + 3) : erreur).trim();
  const lieux = chemin
    .split('.')
    .filter((m) => m !== '' && m !== 'plan')
    .map((m) => {
      const tableau = /^([a-z_]+)\[(\d+)\]$/.exec(m);
      if (tableau) return `${MORCEAUX[tableau[1]!] ?? CHAMPS[tableau[1]!] ?? tableau[1]} ${Number(tableau[2]) + 1}`;
      return CHAMPS[m] ?? m.replace(/_/g, ' ');
    });
  const lieu = lieux.join(', ');
  const phrase = lieu ? `${lieu} : ${message}` : message;
  return `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}${/[.!?»]$/.test(phrase) ? '' : '.'}`;
}

/** Trois erreurs au plus, puis « et n autres ». */
export function listeErreurs(erreurs: readonly string[]): string {
  const montrees = erreurs.slice(0, ERREURS_MONTREES).map((e) => `• ${erreurEnClair(e)}`);
  const reste = erreurs.length - montrees.length;
  if (reste > 0) montrees.push(`et ${reste} autre${reste > 1 ? 's' : ''}.`);
  return montrees.join('\n');
}

const refus = (raison: string): LecturePlan => ({ ok: false, raison: `${raison}\n${PIED}` });

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Identifiants des ressources citées par les séances du plan (lot J8 : une séance peut n'en citer aucune). */
export function ressourcesCitees(plan: Plan): string[] {
  return [...new Set(indexerEtapes(plan).flatMap(({ etape }) => etape.seances.flatMap((s) => (s.ressource ? [s.ressource] : []))))];
}

/**
 * Lit un fichier de plan (section 3), dans l'ordre des règles : JSON, format et version ;
 * catalogue puis plan vérifiés par le moteur ; chaque ressource citée vérifiée par une
 * personne (`verifie_le`). Ne modifie rien.
 */
export function lirePlanImporte(texte: string): LecturePlan {
  if (texte.length > TAILLE_MAX_PLAN) return refus('Ce fichier est bien trop gros pour être un plan Shuhari.');
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte);
  } catch {
    return refus('Ce fichier n’est pas un plan Shuhari lisible.');
  }
  return lireDonneesPlan(donnees, { liensVerifies: true, pied: PIED });
}

export interface OptionsLecture {
  /**
   * Exiger que chaque ressource citée ait été ouverte par une personne (`verifie_le`). Vrai
   * pour un fichier reçu (P-D1) ; faux pour un plan que l'IA vient d'écrire dans
   * l'application (lot 3), dont les liens sont signalés comme non vérifiés.
   */
  liensVerifies: boolean;
  /** Phrase ajoutée à chaque refus. */
  pied: string;
}

/** Règles d'ouverture d'un plan déjà décodé (format, moteur, puis liens si demandé). */
export function lireDonneesPlan(donnees: unknown, o: OptionsLecture): LecturePlan {
  const non = (raison: string): LecturePlan => ({ ok: false, raison: `${raison}\n${o.pied}` });
  if (!estObjet(donnees) || donnees.format !== FORMAT_PLAN) {
    return non('Ce fichier n’est pas un plan Shuhari : choisis le fichier « ….shuhari.json » que tu as reçu.');
  }
  if (donnees.version !== VERSION_PLAN) {
    return non('Ce plan vient d’une version de Shuhari que cette application ne sait pas lire.');
  }
  if (!estDateValide(donnees.depart)) {
    return non(`Ce plan ne peut pas être ouvert :\n${listeErreurs(['depart : date AAAA-MM-JJ attendue'])}`);
  }
  const catalogue = validerCatalogue(donnees.catalogue);
  if (!catalogue.ok) return non(`La liste des ressources de ce plan est abîmée :\n${listeErreurs(catalogue.erreur)}`);
  const plan = validerPlanAvecCatalogue(donnees.plan, catalogue.valeur);
  if (!plan.ok) return non(`Ce plan ne suit pas le format attendu :\n${listeErreurs(plan.erreur)}`);
  if (o.liensVerifies) {
    const parId = new Map(catalogue.valeur.map((c) => [c.id, c]));
    const nonVerifiees = ressourcesCitees(plan.valeur).filter((id) => !parId.get(id)?.verifie_le);
    if (nonVerifiees.length > 0) {
      const lignes = nonVerifiees.map((id) => `ressource « ${parId.get(id)?.titre ?? id} » : pas encore ouverte et vérifiée par une personne`);
      return non(`Certains liens de ce plan n’ont pas été vérifiés :\n${listeErreurs(lignes)}`);
    }
  }
  // Lot R : des lectures vérifiées peuvent accompagner le plan ; une entrée abîmée est écartée.
  const lectures = lireLectures(donnees.lectures, plan.valeur.competences.length);
  return {
    ok: true,
    source: { plan: plan.valeur, depart: donnees.depart, catalogue: catalogue.valeur, ...(lectures.length > 0 ? { lectures } : {}) },
  };
}

// ---------------------------------------------------------------------------
// Aperçu
// ---------------------------------------------------------------------------

export interface ApercuPlan {
  objectif: string;
  competences: number;
  seances: number;
  seancesParSemaine: number;
  /** Entraînement : les compétences sont des phases. */
  entrainement?: true;
  /** Routine sans date de fin : le nombre de semaines d'un test au suivant. */
  testToutesLes?: number;
  /** Durée moyenne d'une séance, calculée (arrondie à 5 minutes). */
  dureeMoyenne: number;
  /** Date d'arrivée visée, une fois le plan décalé pour commencer aujourd'hui. */
  arrivee: DateJour;
}

export function apercuPlan(source: SourcePlan, aujourdhui: DateJour): ApercuPlan {
  const { plan } = source;
  return {
    objectif: plan.objectif,
    competences: plan.competences.length,
    seances: nombreSeances(plan),
    seancesParSemaine: plan.rythme.seances_par_semaine,
    ...(plan.programme ? { entrainement: true as const } : {}),
    ...(plan.programme?.sans_fin ? { testToutesLes: plan.programme.sans_fin.semaines_par_bloc } : {}),
    dureeMoyenne: dureeMoyenne(plan),
    arrivee: ajouterJours(plan.date_cible, ecartJours(source.depart, aujourdhui)),
  };
}

const accorder = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Lignes de l'aperçu, une idée chacune. `enClair` écrit une date pour l'écran. */
export function lignesApercu(a: ApercuPlan, enClair: (jour: DateJour) => string): string[] {
  if (a.testToutesLes !== undefined) {
    return [
      `${accorder(a.competences, 'phase')}, puis ta routine continue.`,
      `${a.seancesParSemaine} par semaine, d’environ ${a.dureeMoyenne} minutes.`,
      `Pas de date de fin : un test toutes les ${a.testToutesLes} semaines règle tes répétitions.`,
    ];
  }
  return [
    `${accorder(a.competences, a.entrainement ? 'phase' : 'compétence')}, ${accorder(a.seances, 'séance')}.`,
    `${a.seancesParSemaine} par semaine, d’environ ${a.dureeMoyenne} minutes.`,
    `Arrivée visée le ${enClair(a.arrivee)}.`,
  ];
}

// ---------------------------------------------------------------------------
// Catalogue stocké sur le téléphone
// ---------------------------------------------------------------------------

/**
 * Lit la valeur de la clé « shuhari.catalogue » : absente ou « null », le catalogue du
 * parcours d'exemple (`undefined`) ; sinon un catalogue vérifié par le moteur.
 */
export function lireCatalogueStocke(brut: string | null): Resultat<EntreeCatalogue[] | undefined, string[]> {
  if (brut === null) return { ok: true, valeur: undefined };
  let donnees: unknown;
  try {
    donnees = JSON.parse(brut);
  } catch {
    return { ok: false, erreur: ['catalogue : illisible'] };
  }
  if (donnees === null) return { ok: true, valeur: undefined };
  const r = validerCatalogue(donnees);
  return r.ok ? { ok: true, valeur: r.valeur } : r;
}

// ---------------------------------------------------------------------------
// Changer de parcours (section 8.4)
// ---------------------------------------------------------------------------

/** Les deux phrases du haut de l'écran « Changer de parcours ». */
export const AVERTISSEMENT_CHANGEMENT = [
  'Le parcours en cours sera remplacé par le nouveau plan, qui commence aujourd’hui.',
  'Tes réglages restent les mêmes. Exporte d’abord une sauvegarde si tu veux pouvoir revenir en arrière.',
] as const;

/** La confirmation explicite avant de remplacer le parcours. */
export function confirmationChangement(nouvelObjectif: string, actuel: string): { titre: string; message: string; bouton: string } {
  return {
    titre: 'Remplacer le parcours en cours ?',
    message: `« ${nouvelObjectif} » commence aujourd’hui. Le parcours en cours (${actuel}) sera effacé de ce téléphone.`,
    bouton: 'Remplacer',
  };
}

/**
 * Remplace le parcours par le plan choisi, décalé pour commencer le jour même. Les réglages
 * (ton, registre, plage, motivation) sont gardés ; la file de notifications est recalculée
 * par `appliquer`, puis reprogrammée par `modifier`.
 */
export function changerDeParcours(source: SourcePlan): Transformation {
  return (p, quand) => {
    const r = nouveauParcours(p.reglages, jourDe(quand), source);
    // Lot U2 : le compagnon choisi est gardé, comme les réglages.
    return r.ok && p.compagnon ? { ok: true, valeur: { ...r.valeur, compagnon: p.compagnon } } : r;
  };
}
