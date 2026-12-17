import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { type LecturePlan, TAILLE_MAX_PLAN, lirePlanImporte } from './logique/plan-importe';

/**
 * Ouvre le sélecteur de fichier et lit un plan importé (lot P1, section 8.3). Rend null si
 * la personne a refermé le sélecteur. Utilisé par l'installation et par « Changer de
 * parcours » : même lecture, mêmes refus.
 */
export async function ouvrirFichierPlan(): Promise<LecturePlan | null> {
  let texte: string;
  try {
    const choix = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
    if (choix.canceled) return null;
    const asset = choix.assets[0];
    if (!asset) return null;
    if (asset.size !== undefined && asset.size > TAILLE_MAX_PLAN) {
      return { ok: false, raison: 'Ce fichier est bien trop gros pour être un plan Shuhari. Rien n’a été changé.' };
    }
    const fichier = new File(asset.uri);
    texte = await fichier.text();
    // Seulement la copie faite dans le cache de l'application, jamais le fichier d'origine.
    if (fichier.uri.startsWith(Paths.cache.uri)) {
      try {
        fichier.delete();
      } catch {
        // Copie déjà nettoyée : sans conséquence.
      }
    }
  } catch {
    return { ok: false, raison: 'Le fichier n’a pas pu être lu. Rien n’a été changé.' };
  }
  return lirePlanImporte(texte);
}
