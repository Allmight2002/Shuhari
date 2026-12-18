import AsyncStorage from '@react-native-async-storage/async-storage';
import { lirePauses, noterPause } from './logique/reprise';

/**
 * Lot J3 : les pauses dont l'écran « On reprend » a déjà été montré (voir clePause dans
 * logique/reprise.ts). Rien n'est écrit dans le parcours ni dans la sauvegarde : seul l'écran
 * s'en souvient. Une erreur de stockage est sans conséquence (l'écran reviendrait une fois).
 */
const CLE = 'shuhari.reprise';

export async function lireReprisesVues(): Promise<string[]> {
  try {
    const brut = await AsyncStorage.getItem(CLE);
    return lirePauses(brut ? JSON.parse(brut) : []);
  } catch {
    return [];
  }
}

export async function noterRepriseVue(cle: string): Promise<void> {
  const suite = noterPause(await lireReprisesVues(), cle);
  try {
    await AsyncStorage.setItem(CLE, JSON.stringify(suite));
  } catch {
    // Sans conséquence.
  }
}
