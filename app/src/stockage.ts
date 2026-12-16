import AsyncStorage from '@react-native-async-storage/async-storage';
import { exporterJournal, importerJournal, type NotificationProgrammee } from '../../src/index.js';
import { maintenant } from './horloge';
import { ajouterRepondue } from './logique/repondues';
import { CATALOGUE } from './moteur';
import type { Parcours } from './parcours';

/**
 * Le parcours est stocké sur le téléphone, au format d'export du journal :
 * il est vérifié à chaque lecture par l'import du moteur. La file des
 * notifications programmées est stockée à part.
 */

const CLE_JOURNAL = 'shuhari.journal';
const CLE_FILE = 'shuhari.file';
const CLE_REPONDUES = 'shuhari.repondues';

export type Lecture = { etat: 'aucun' } | { etat: 'ok'; parcours: Parcours } | { etat: 'illisible'; erreurs: string[] };

export async function lire(): Promise<Lecture> {
  const [journal, file] = await Promise.all([AsyncStorage.getItem(CLE_JOURNAL), AsyncStorage.getItem(CLE_FILE)]);
  if (!journal) return { etat: 'aucun' };
  const r = importerJournal(journal, CATALOGUE);
  if (!r.ok) return { etat: 'illisible', erreurs: r.erreur };
  let programmees: NotificationProgrammee[] = [];
  try {
    programmees = file ? (JSON.parse(file) as NotificationProgrammee[]) : [];
  } catch {
    programmees = [];
  }
  return { etat: 'ok', parcours: { ...r.valeur, file: programmees } };
}

export async function ecrire(p: Parcours): Promise<void> {
  await AsyncStorage.multiSet([
    [CLE_JOURNAL, exporterJournal(p.suivi, p.reglages, maintenant())],
    [CLE_FILE, JSON.stringify(p.file)],
  ]);
}

export async function effacer(): Promise<void> {
  await AsyncStorage.multiRemove([CLE_JOURNAL, CLE_FILE, CLE_REPONDUES]);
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
