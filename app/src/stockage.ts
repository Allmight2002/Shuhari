import AsyncStorage from '@react-native-async-storage/async-storage';
import { exporterJournal, importerJournal, type NotificationProgrammee } from '../../src/index.js';
import { maintenant } from './horloge';
import { ajouterRepondue } from './logique/repondues';
import { lireCatalogueStocke } from './logique/plan-importe';
import { CLE_COMPAGNON, compagnonDe, lireCompagnonStocke } from './compagnon-choisi';
import { type Parcours, catalogueDe } from './parcours';
import { CLE_PROFIL, lireProfilStocke, profilDe } from './profil';
import { CLE_HUMEUR, type Humeur, lireHumeurStockee } from './logique/humeur';

/**
 * Le parcours est stocké sur le téléphone, au format d'export du journal :
 * il est vérifié à chaque lecture par l'import du moteur. La file des
 * notifications programmées est stockée à part.
 *
 * Lot P1 : le catalogue du parcours est stocké sous `shuhari.catalogue`, écrit avec le
 * journal en une seule fois. Clé absente ou « null » : catalogue du parcours d'exemple
 * (installations du lot 2).
 */

const CLE_JOURNAL = 'shuhari.journal';
const CLE_FILE = 'shuhari.file';
const CLE_REPONDUES = 'shuhari.repondues';
export const CLE_CATALOGUE = 'shuhari.catalogue';

export type Lecture = { etat: 'aucun' } | { etat: 'ok'; parcours: Parcours } | { etat: 'illisible'; erreurs: string[] };

export async function lire(): Promise<Lecture> {
  const [journal, file, catalogueBrut, compagnonBrut, profilBrut] = await Promise.all([
    AsyncStorage.getItem(CLE_JOURNAL),
    AsyncStorage.getItem(CLE_FILE),
    AsyncStorage.getItem(CLE_CATALOGUE),
    AsyncStorage.getItem(CLE_COMPAGNON),
    AsyncStorage.getItem(CLE_PROFIL),
  ]);
  if (!journal) return { etat: 'aucun' };
  const catalogue = lireCatalogueStocke(catalogueBrut);
  if (!catalogue.ok) return { etat: 'illisible', erreurs: catalogue.erreur };
  const r = importerJournal(journal, catalogueDe({ catalogue: catalogue.valeur }));
  if (!r.ok) return { etat: 'illisible', erreurs: r.erreur };
  let programmees: NotificationProgrammee[] = [];
  try {
    programmees = file ? (JSON.parse(file) as NotificationProgrammee[]) : [];
  } catch {
    programmees = [];
  }
  return {
    etat: 'ok',
    parcours: {
      ...r.valeur,
      file: programmees,
      ...(catalogue.valeur ? { catalogue: catalogue.valeur } : {}),
      compagnon: lireCompagnonStocke(compagnonBrut),
      profil: lireProfilStocke(profilBrut),
    },
  };
}

export async function ecrire(p: Parcours): Promise<void> {
  await AsyncStorage.multiSet([
    [CLE_JOURNAL, exporterJournal(p.suivi, p.reglages, maintenant())],
    [CLE_FILE, JSON.stringify(p.file)],
    // Toujours écrit avec le journal : un catalogue d'un ancien parcours ne peut pas rester.
    [CLE_CATALOGUE, JSON.stringify(p.catalogue ?? null)],
    // Lot U2 : le compagnon choisi, toujours écrit avec le journal (Mira s'il n'y en a pas).
    [CLE_COMPAGNON, JSON.stringify(compagnonDe(p))],
    // Lot N : le prénom et les interrupteurs des rappels, écrits de même.
    [CLE_PROFIL, JSON.stringify(profilDe(p))],
  ]);
}

export async function effacer(): Promise<void> {
  await AsyncStorage.multiRemove([CLE_JOURNAL, CLE_FILE, CLE_REPONDUES, CLE_CATALOGUE, CLE_COMPAGNON, CLE_PROFIL, CLE_HUMEUR]);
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
