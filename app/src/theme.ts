import { StyleSheet } from 'react-native';
import { MESURES, THEMES } from './theme/index';

/**
 * Point d'entrée du thème. Le système visuel (thèmes, polices, espaces, fournisseur et
 * `useTheme()`) vit dans `theme/` (lot V1, docs/spec-visuel.md).
 */
export * from './theme/index';

const aube = THEMES.aube;

/**
 * Compatibilité pour les écrans pas encore convertis (retirée par le lot V6) : les anciens
 * noms pointent sur les jetons d'Aube, le thème par défaut. Ces écrans ne suivent pas encore
 * le thème choisi.
 */
export const COULEURS = {
  fond: aube.couleurs.fond,
  carte: aube.couleurs.surface,
  bord: aube.couleurs.bord,
  accent: aube.couleurs.accent,
  accentFond: aube.couleurs.surfaceAlt,
  texte: aube.couleurs.texte,
  doux: aube.couleurs.texteDoux,
  attenue: aube.couleurs.texteDoux,
  alerte: aube.couleurs.alerte,
};

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: COULEURS.fond },
  contenu: { padding: 16, paddingBottom: 48, gap: 12 },
  titre: { ...aube.typo.titreCarte, color: COULEURS.texte },
  sous: { ...aube.typo.bouton, color: COULEURS.texte, marginTop: 8 },
  texte: { ...aube.typo.corps, color: COULEURS.doux },
  petit: { ...aube.typo.secondaire, color: COULEURS.attenue },
  fort: { color: COULEURS.texte, fontFamily: aube.familles.texteFort },
  carte: { backgroundColor: COULEURS.carte, borderRadius: aube.rayons.choix, padding: 16, gap: 8 },
  champ: {
    backgroundColor: COULEURS.carte,
    borderWidth: MESURES.trait,
    borderColor: COULEURS.bord,
    borderRadius: aube.rayons.champ,
    padding: MESURES.margeChampTexte,
    color: COULEURS.texte,
    ...aube.typo.corps,
  },
  erreur: { ...aube.typo.secondaire, color: COULEURS.alerte },
});
