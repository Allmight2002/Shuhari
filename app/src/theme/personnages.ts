/**
 * Palettes des personnages de l'univers galaxie (lot U1, docs/spec-univers.md, section 5).
 *
 * Seul endroit, avec les jeux de couleurs, où les couleurs des personnages sont écrites en
 * dur (tests/app-v6.test.ts). Chaque personnage a son accent et trois autres couleurs ; le
 * contour et le fond du médaillon ne sont pas ici : ils viennent du jeu de couleurs courant
 * (jetons « texte » et « surfaceAlt »), passés aux images en paramètre.
 *
 * Données pures, sans React Native.
 */

export interface PalettePersonnage {
  /** Couleur propre du personnage : violet pour Mira, ambre pour Rigel. */
  accent: string;
  peau: string;
  /** Cheveux, et le cuir ou le sombre des bottes. */
  cheveux: string;
  /** Tenue : bleu nuit pour Mira (carnet, capuche, manteau), sarcelle pour Rigel. */
  tenue: string;
}

export const PALETTES_PERSONNAGES = {
  mira: {
    accent: '#a77bf3',
    peau: '#f2c9a0',
    cheveux: '#5a3a2e',
    tenue: '#28306b',
  },
  rigel: {
    accent: '#f2a33a',
    peau: '#a9714b',
    cheveux: '#2e2019',
    tenue: '#3d7a74',
  },
} as const satisfies Record<string, PalettePersonnage>;
