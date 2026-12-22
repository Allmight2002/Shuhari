import AsyncStorage from '@react-native-async-storage/async-storage';
import { calculerEtat, exporterJournal, importerJournal, jourDe, lireFileProgrammee, type NotificationProgrammee } from '../../src/index.js';
import { lireLectures } from '../../ia/lectures.js';
import { maintenant } from './horloge';
import { ajouterRepondue } from './logique/repondues';
import { lireCatalogueStocke } from './logique/plan-importe';
import { CLE_COMPAGNON, compagnonDe, lireCompagnonStocke } from './compagnon-choisi';
import { type Parcours, catalogueDe } from './parcours';
import { CLE_PROFIL, lireProfilStocke, profilDe } from './profil';
import { CLE_HUMEUR, type Humeur, lireHumeurStockee } from './logique/humeur';
import { CLE_FAITS, type SuiviFaits, lireFaitsStockes } from './logique/rappels';
import { type ResumeParcours, lireHistorique } from './logique/historique';
import { lireMemoire } from './logique/memoire';
import { lireRessources } from './logique/ressources';
import {
  type EntreeParcours,
  type InfosEntree,
  type IndexParcours,
  EN_COURS_MAX,
  INDEX_VIDE,
  ajouter,
  enCours as parcoursEnCours,
  entree,
  estIdParcours,
  infosPropres,
  lireIndex,
  normaliser,
  nouvelId,
  peutCommencer,
} from './logique/mesParcours';

/**
 * Le stockage du téléphone (lot R3, docs/spec-ressources-et-profil.md, section 6.3).
 *
 * Chaque parcours a ses clés « shuhari.p.<id>.journal » (format d'export du moteur, vérifié à
 * chaque lecture par l'import), « .catalogue », « .lectures » et « .file » (notifications
 * programmées de ce parcours), plus « .memoire » (lot J4, notes de Ma mémoire) et
 * « .ressources » (lot J8, Mes ressources). L'index « shuhari.parcours » liste les parcours et dit lequel
 * est affiché. Le compagnon et le profil restent communs.
 *
 * Migration : à la première lecture après la mise à jour, l'ancien parcours (« shuhari.journal »,
 * « shuhari.catalogue », « shuhari.file ») devient le parcours « p<début>a » en cours ; les
 * anciennes clés ne sont effacées qu'une fois les nouvelles écrites et relues.
 */

const CLE_JOURNAL = 'shuhari.journal';
const CLE_FILE = 'shuhari.file';
const CLE_REPONDUES = 'shuhari.repondues';
export const CLE_CATALOGUE = 'shuhari.catalogue';
export const CLE_INDEX = 'shuhari.parcours';
export const CLE_HISTORIQUE = 'shuhari.historique';

type Partie = 'journal' | 'catalogue' | 'lectures' | 'file' | 'memoire' | 'ressources';
const PARTIES: readonly Partie[] = ['journal', 'catalogue', 'lectures', 'file', 'memoire', 'ressources'];
export const cleParcours = (id: string, partie: Partie): string => `shuhari.p.${id}.${partie}`;

export type Lecture = { etat: 'aucun' } | { etat: 'ok'; parcours: Parcours } | { etat: 'illisible'; erreurs: string[] };

async function migrer(): Promise<IndexParcours> {
  const [journal, file, catalogueBrut] = await Promise.all([
    AsyncStorage.getItem(CLE_JOURNAL),
    AsyncStorage.getItem(CLE_FILE),
    AsyncStorage.getItem(CLE_CATALOGUE),
  ]);
  if (!journal) return INDEX_VIDE;
  let debut = jourDe(maintenant());
  let objectif = 'Mon parcours';
  const catalogue = lireCatalogueStocke(catalogueBrut);
  if (catalogue.ok) {
    const r = importerJournal(journal, catalogueDe(catalogue.valeur ? { catalogue: catalogue.valeur } : {}));
    if (r.ok) {
      debut = r.valeur.suivi.dateDebut;
      objectif = r.valeur.suivi.plan.objectif;
    }
  }
  const index0 = INDEX_VIDE;
  const id = nouvelId(index0, debut);
  const index = ajouter(index0, { id, etat: 'en_cours', objectif, debut, fin: null })!;
  await AsyncStorage.multiSet([
    [cleParcours(id, 'journal'), journal],
    [cleParcours(id, 'file'), file ?? '[]'],
    [cleParcours(id, 'catalogue'), catalogueBrut ?? 'null'],
    [CLE_INDEX, JSON.stringify(index)],
  ]);
  // Les anciennes clés ne partent qu'une fois le nouveau journal relu à l'identique.
  if ((await AsyncStorage.getItem(cleParcours(id, 'journal'))) === journal) {
    await AsyncStorage.multiRemove([CLE_JOURNAL, CLE_FILE, CLE_CATALOGUE]);
  }
  return index;
}

/**
 * Reconstruit l'index à partir des parcours encore présents (« shuhari.p.<id>.journal »), quand
 * l'index est illisible ou absent alors que des parcours existent. Sans cela, le téléphone
 * s'afficherait comme une installation neuve alors que les journaux sont toujours là.
 * Un parcours terminé reste terminé ; au-delà de deux parcours en cours, les plus anciens
 * passent « arrêtés » (leur journal est gardé). Un journal illisible est laissé tel quel, hors
 * de l'index. Renvoie null s'il n'y a aucun parcours à retrouver.
 */
async function reconstruireIndex(): Promise<IndexParcours | null> {
  const cles = await AsyncStorage.getAllKeys();
  const ids = cles.flatMap((c) => {
    const m = /^shuhari\.p\.(.+)\.journal$/.exec(c);
    return m && estIdParcours(m[1]!) ? [m[1]!] : [];
  });
  if (ids.length === 0) return null;
  const aujourdhui = jourDe(maintenant());
  const entrees: EntreeParcours[] = [];
  for (const id of ids.sort()) {
    const [journal, catalogueBrut] = await Promise.all([
      AsyncStorage.getItem(cleParcours(id, 'journal')),
      AsyncStorage.getItem(cleParcours(id, 'catalogue')),
    ]);
    const catalogue = lireCatalogueStocke(catalogueBrut);
    if (!journal || !catalogue.ok) continue;
    const r = importerJournal(journal, catalogueDe(catalogue.valeur ? { catalogue: catalogue.valeur } : {}));
    if (!r.ok) continue;
    const { suivi } = r.valeur;
    const termine = calculerEtat(suivi, aujourdhui).termine;
    const dernier = suivi.journal[suivi.journal.length - 1];
    entrees.push({
      id,
      etat: termine ? 'termine' : 'en_cours',
      objectif: suivi.plan.objectif,
      debut: suivi.dateDebut,
      fin: termine ? (dernier ? jourDe(dernier.quand) : aujourdhui) : null,
    });
  }
  if (entrees.length === 0) return null;
  const enCoursTrie = entrees.filter((e) => e.etat === 'en_cours').sort((a, b) => (a.debut < b.debut ? 1 : -1));
  const arretes = new Set(enCoursTrie.slice(EN_COURS_MAX).map((e) => e.id));
  const index = normaliser({
    parcours: entrees.map((e) => (arretes.has(e.id) ? { ...e, etat: 'arrete' as const, fin: aujourdhui } : e)),
    affiche: null,
  });
  await ecrireIndex(index);
  console.warn(`Shuhari : index des parcours reconstruit (${index.parcours.length} parcours)`);
  return index;
}

/**
 * L'index des parcours ; migre l'ancien parcours unique au premier appel. Un index illisible
 * ou absent est reconstruit à partir des parcours encore présents avant toute migration.
 */
export async function lireIndexStocke(): Promise<IndexParcours> {
  const index = lireIndex(await AsyncStorage.getItem(CLE_INDEX));
  if (index) return index;
  return (await reconstruireIndex()) ?? migrer();
}

async function ecrireIndex(index: IndexParcours): Promise<void> {
  await AsyncStorage.setItem(CLE_INDEX, JSON.stringify(index));
}

/** Lit un parcours par son identifiant, avec le compagnon et le profil communs. */
export async function lireParcours(id: string): Promise<Lecture> {
  const [journal, file, catalogueBrut, lecturesBrut, memoireBrut, ressourcesBrut, compagnonBrut, profilBrut] = await Promise.all([
    AsyncStorage.getItem(cleParcours(id, 'journal')),
    AsyncStorage.getItem(cleParcours(id, 'file')),
    AsyncStorage.getItem(cleParcours(id, 'catalogue')),
    AsyncStorage.getItem(cleParcours(id, 'lectures')),
    AsyncStorage.getItem(cleParcours(id, 'memoire')),
    AsyncStorage.getItem(cleParcours(id, 'ressources')),
    AsyncStorage.getItem(CLE_COMPAGNON),
    AsyncStorage.getItem(CLE_PROFIL),
  ]);
  if (!journal) return { etat: 'aucun' };
  const catalogue = lireCatalogueStocke(catalogueBrut);
  if (!catalogue.ok) return { etat: 'illisible', erreurs: catalogue.erreur };
  const r = importerJournal(journal, catalogueDe(catalogue.valeur ? { catalogue: catalogue.valeur } : {}));
  if (!r.ok) return { etat: 'illisible', erreurs: r.erreur };
  let programmees: NotificationProgrammee[] = [];
  try {
    // Lue champ par champ : un JSON valide qui n'est pas une file ferait planter l'ouverture.
    programmees = file ? lireFileProgrammee(JSON.parse(file)) : [];
  } catch {
    programmees = [];
  }
  const competences = r.valeur.suivi.plan.competences.length;
  const lectures = lecturesBrut ? lireLectures(lectureJson(lecturesBrut), competences) : [];
  // Lot J4 : une mémoire illisible ne bloque jamais l'ouverture ; les notes valides restent.
  const memoire = memoireBrut ? lireMemoire(lectureJson(memoireBrut)) : [];
  // Lot J8 : de même pour Mes ressources.
  const ressources = ressourcesBrut ? lireRessources(lectureJson(ressourcesBrut), competences) : [];
  return {
    etat: 'ok',
    parcours: {
      id,
      ...r.valeur,
      file: programmees,
      ...(catalogue.valeur ? { catalogue: catalogue.valeur } : {}),
      ...(lectures.length > 0 ? { lectures } : {}),
      ...(memoire.length > 0 ? { memoire } : {}),
      ...(ressources.length > 0 ? { ressources } : {}),
      compagnon: lireCompagnonStocke(compagnonBrut),
      profil: lireProfilStocke(profilBrut),
    },
  };
}

function lectureJson(brut: string): unknown {
  try {
    return JSON.parse(brut);
  } catch {
    return [];
  }
}

/** Le parcours demandé, ou celui affiché sur la carte. */
export async function lire(id?: string): Promise<Lecture> {
  const index = await lireIndexStocke();
  const cible = id ?? index.affiche;
  if (!cible || !entree(index, cible)) return { etat: 'aucun' };
  return lireParcours(cible);
}

/** Les autres parcours en cours que celui donné (notifications à deux parcours). */
export async function lireAutresEnCours(id: string | undefined): Promise<Parcours[]> {
  const index = await lireIndexStocke();
  const r: Parcours[] = [];
  for (const e of parcoursEnCours(index)) {
    if (e.id === id) continue;
    const l = await lireParcours(e.id);
    if (l.etat === 'ok') r.push(l.parcours);
  }
  return r;
}

/** Les clés propres à un parcours (toutes ses parties). */
function partiesDuParcours(id: string, p: Parcours): [string, string][] {
  return [
    [cleParcours(id, 'journal'), exporterJournal(p.suivi, p.reglages, maintenant())],
    [cleParcours(id, 'file'), JSON.stringify(p.file)],
    // Toujours écrit avec le journal : un catalogue d'un ancien plan ne peut pas rester.
    [cleParcours(id, 'catalogue'), JSON.stringify(p.catalogue ?? null)],
    [cleParcours(id, 'lectures'), JSON.stringify(p.lectures ?? [])],
    // Lot J4 : les notes de Ma mémoire, toujours écrites avec le journal.
    [cleParcours(id, 'memoire'), JSON.stringify(p.memoire ?? [])],
    // Lot J8 : Mes ressources, toujours écrites avec le journal.
    [cleParcours(id, 'ressources'), JSON.stringify(p.ressources ?? [])],
  ];
}

/** Lot U2 et lot N : le compagnon et le profil, communs, toujours écrits avec le journal. */
function partiesCommunes(p: Parcours): [string, string][] {
  return [
    [CLE_COMPAGNON, JSON.stringify(compagnonDe(p))],
    [CLE_PROFIL, JSON.stringify(profilDe(p))],
  ];
}

function paires(id: string, p: Parcours): [string, string][] {
  return [...partiesDuParcours(id, p), ...partiesCommunes(p)];
}

/**
 * Écrit un parcours sous son identifiant. Sans identifiant, il remplace le parcours affiché
 * (restauration) ; s'il n'y a aucun parcours (installation), il devient le premier.
 * Renvoie le parcours avec son identifiant.
 */
export async function ecrire(p: Parcours, infos?: InfosEntree): Promise<Parcours> {
  let index = await lireIndexStocke();
  let id = p.id ?? index.affiche;
  const objectif = p.suivi.plan.objectif;
  const debut = p.suivi.dateDebut;
  if (!id || !entree(index, id)) {
    id = nouvelId(index, debut);
    index = ajouter(index, { id, etat: 'en_cours', objectif, debut, fin: null, ...infosPropres(infos) }) ?? index;
  } else {
    index = { ...index, parcours: index.parcours.map((e) => (e.id === id ? { ...e, objectif, debut } : e)) };
  }
  await AsyncStorage.multiSet([...paires(id, p), [CLE_INDEX, JSON.stringify(index)]]);
  return { ...p, id };
}

/**
 * Commence un nouveau parcours à côté de ceux en cours (refusé au-delà de deux) et l'affiche.
 * `infos` : réponse « Ton niveau » du diagnostic, gardée pour le profil (lot R4), niveau visé
 * et date précise (lot M).
 */
export async function ajouterParcours(p: Parcours, infos?: InfosEntree): Promise<Parcours | null> {
  const index = await lireIndexStocke();
  if (!peutCommencer(index)) return null;
  const debut = p.suivi.dateDebut;
  const id = nouvelId(index, debut);
  const suite = ajouter(index, { id, etat: 'en_cours', objectif: p.suivi.plan.objectif, debut, fin: null, ...infosPropres(infos) });
  if (!suite) return null;
  await AsyncStorage.multiSet([...paires(id, p), [CLE_INDEX, JSON.stringify(suite)]]);
  return { ...p, id };
}

export async function ecrireIndexStocke(index: IndexParcours): Promise<void> {
  await ecrireIndex(index);
}

export async function lireHistoriqueStocke(): Promise<ResumeParcours[]> {
  try {
    return lireHistorique(await AsyncStorage.getItem(CLE_HISTORIQUE));
  } catch {
    return [];
  }
}

export async function ecrireHistorique(h: readonly ResumeParcours[]): Promise<void> {
  await AsyncStorage.setItem(CLE_HISTORIQUE, JSON.stringify(h));
}

/** Efface les clés d'un parcours retiré du profil. */
export async function effacerParcours(id: string): Promise<void> {
  await AsyncStorage.multiRemove(PARTIES.map((x) => cleParcours(id, x)));
}

/** Remplace tout (restauration d'une sauvegarde de version 2) : les parcours, l'index, l'historique. */
export async function remplacerTout(
  liste: readonly { entree: EntreeParcours; parcours: Parcours }[],
  affiche: string | null,
  historique: readonly ResumeParcours[],
): Promise<void> {
  const ancien = await lireIndexStocke();
  const index = normaliser({ parcours: liste.map((x) => x.entree), affiche });
  // Tout est écrit d'un seul coup (parcours, index, historique) avant d'effacer quoi que ce
  // soit : si l'écriture échoue, les anciens parcours et l'ancien index sont intacts.
  await AsyncStorage.multiSet([
    ...liste.flatMap((x) => partiesDuParcours(x.entree.id, x.parcours)),
    ...(liste[0] ? partiesCommunes(liste[0].parcours) : []),
    [CLE_INDEX, JSON.stringify(index)],
    [CLE_HISTORIQUE, JSON.stringify(historique)],
  ]);
  // Puis seulement les parcours qui ne sont plus dans la sauvegarde (les autres viennent
  // d'être réécrits, toutes leurs parties comprises).
  const gardes = new Set(liste.map((x) => x.entree.id));
  const partis = ancien.parcours.filter((e) => !gardes.has(e.id));
  if (partis.length > 0) await AsyncStorage.multiRemove(partis.flatMap((e) => PARTIES.map((x) => cleParcours(e.id, x))));
}

export async function effacer(): Promise<void> {
  const index = await lireIndexStocke();
  await AsyncStorage.multiRemove([
    ...index.parcours.flatMap((e) => PARTIES.map((x) => cleParcours(e.id, x))),
    CLE_INDEX,
    CLE_HISTORIQUE,
    CLE_JOURNAL,
    CLE_FILE,
    CLE_REPONDUES,
    CLE_CATALOGUE,
    CLE_COMPAGNON,
    CLE_PROFIL,
    CLE_HUMEUR,
    CLE_FAITS,
  ]);
}

// ---------------------------------------------------------------------------
// Lot N : l'humeur du jour et les lignes déjà montrées, hors du parcours et de la sauvegarde
// ---------------------------------------------------------------------------

export async function lireHumeur(): Promise<Humeur> {
  try {
    return lireHumeurStockee(await AsyncStorage.getItem(CLE_HUMEUR));
  } catch {
    return lireHumeurStockee(null);
  }
}

export async function ecrireHumeur(h: Humeur): Promise<void> {
  try {
    await AsyncStorage.setItem(CLE_HUMEUR, JSON.stringify(h));
  } catch {
    // Sans conséquence : les questions reviennent, le score repart de 0.
  }
}

export async function lireFaits(): Promise<SuiviFaits> {
  try {
    return lireFaitsStockes(await AsyncStorage.getItem(CLE_FAITS));
  } catch {
    return lireFaitsStockes(null);
  }
}

export async function ecrireFaits(f: SuiviFaits): Promise<void> {
  try {
    await AsyncStorage.setItem(CLE_FAITS, JSON.stringify(f));
  } catch {
    // Sans conséquence : un fait pourrait revenir une fois.
  }
}

const CLE_VUES = 'shuhari.vues';

/** Lignes « une fois » déjà montrées ou déjà réglées (ex. : « prenom », « heure-seance »). */
export async function lireVues(): Promise<string[]> {
  try {
    const brut = await AsyncStorage.getItem(CLE_VUES);
    const v: unknown = brut ? JSON.parse(brut) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function ajouterVues(ids: readonly string[]): Promise<string[]> {
  const deja = await lireVues();
  const suite = [...deja, ...ids.filter((i) => !deja.includes(i))];
  try {
    await AsyncStorage.setItem(CLE_VUES, JSON.stringify(suite));
  } catch {
    // Sans conséquence : la ligne reviendra.
  }
  return suite;
}

/** Marque une notification comme répondue ; renvoie false si elle l'était déjà. */
export async function marquerRepondue(identifiant: string): Promise<boolean> {
  const brut = await AsyncStorage.getItem(CLE_REPONDUES);
  const liste: string[] = brut ? (JSON.parse(brut) as string[]) : [];
  const suite = ajouterRepondue(liste, identifiant);
  if (!suite) return false;
  await AsyncStorage.setItem(CLE_REPONDUES, JSON.stringify(suite));
  return true;
}

let enCours: Promise<unknown> = Promise.resolve();

/**
 * Exécute les modifications du parcours l'une après l'autre (écran et tâche en
 * arrière-plan), pour qu'aucune ne lise un parcours qu'une autre est en train d'écrire.
 */
export function enSerie<T>(f: () => Promise<T>): Promise<T> {
  const suite = enCours.then(f, f);
  enCours = suite.catch(() => undefined);
  return suite;
}
