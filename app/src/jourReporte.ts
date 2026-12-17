import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DateJour } from '../../src/index.js';

/**
 * Jour où l'utilisateur a répondu « Pas aujourd'hui » sur l'accueil (lot S, décision S-D2).
 * Rien n'est écrit dans le parcours ni dans la sauvegarde : seul l'écran s'en souvient,
 * jusqu'au lendemain. Une erreur de stockage est sans conséquence (l'étiquette revient).
 */
const CLE = 'shuhari.jourReporte';

export async function lireJourReporte(): Promise<DateJour | null> {
  try {
    return (await AsyncStorage.getItem(CLE)) as DateJour | null;
  } catch {
    return null;
  }
}

export async function reporterAu(jour: DateJour): Promise<void> {
  try {
    await AsyncStorage.setItem(CLE, jour);
  } catch {
    // Sans conséquence.
  }
}
