import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLE_THEME, lireNomTheme, type NomTheme, THEME_PAR_DEFAUT } from './themes';

/** Thème enregistré sur ce téléphone ; absent ou illisible : thème par défaut, sans message (section 4.1). */
export async function lirePreferenceTheme(): Promise<NomTheme> {
  try {
    return lireNomTheme(await AsyncStorage.getItem(CLE_THEME));
  } catch {
    return THEME_PAR_DEFAUT;
  }
}

export async function ecrirePreferenceTheme(nom: NomTheme): Promise<void> {
  try {
    await AsyncStorage.setItem(CLE_THEME, nom);
  } catch {
    // Préférence d'affichage : un échec d'écriture ne doit pas gêner l'utilisateur.
  }
}
