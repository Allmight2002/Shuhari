/**
 * Types du paquet d'univers (lot U1, docs/spec-univers.md, section 4).
 * Données pures, sans React Native : les images sont des chaînes SVG, que l'écran rend avec
 * SvgXml de react-native-svg (lot U2).
 */
import type { Palier } from '../../../src/personnage.js';

export type IdUnivers = 'galaxie';
export type IdPersonnage = 'mira' | 'rigel';
export type Genre = 'f' | 'm';

/** Un mot du vocabulaire d'un univers, avec ce qu'il faut pour les accords. */
export interface Mot {
  /** « planète » */
  singulier: string;
  /** « planètes » */
  pluriel: string;
  /** Pour les accords (« allumée », « atteint »). */
  genre: Genre;
  /** Vrai quand l'article s'élide : « l'objectif » ; faux pour « la planète ». */
  elision: boolean;
}

/**
 * Couleurs lues dans le jeu de couleurs courant : le contour (jeton « texte ») et le fond du
 * médaillon (jeton « surfaceAlt »). Le contour reste ainsi net dans les trois jeux.
 */
export interface CouleursMedaillon {
  contour: string;
  fond: string;
}

/** Une des cinq apparences d'un personnage. */
export interface PalierPersonnage {
  palier: Palier;
  /** Ce que ce palier ajoute, sans le « + » : « carnet d'étoiles ». Sert à la description accessible. */
  element: string;
  /** La ligne affichée par le bilan : « + carnet d'étoiles » (palier 1 : la tenue de départ). */
  ligne: string;
  /** L'image : un document SVG complet, boîte de 120 × 120, 20 Ko au plus. */
  image: (couleurs: CouleursMedaillon) => string;
}

export interface Personnage {
  id: IdPersonnage;
  /** « Mira » ; l'utilisateur peut le changer (lot U2). */
  nomParDefaut: string;
  /** « apprentie mage des étoiles » */
  titre: string;
  genre: Genre;
  paliers: readonly [PalierPersonnage, PalierPersonnage, PalierPersonnage, PalierPersonnage, PalierPersonnage];
}

export interface Univers {
  /** Jamais affiché (docs/spec-univers.md, section 2). */
  id: IdUnivers;
  vocabulaire: {
    /** planète */
    etape: Mot;
    /** soleil */
    competence: Mot;
    /** dernier soleil */
    objectif: Mot;
  };
  personnages: readonly Personnage[];
}
