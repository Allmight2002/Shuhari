/**
 * Paquet d'univers (lot U1, docs/spec-univers.md, sections 4 et 5) : vocabulaire de la
 * galaxie, Mira et Rigel avec leurs cinq paliers. Données pures, sans React Native ; les
 * images sont des chaînes SVG à rendre avec SvgXml (lot U2). Aucun écran ne s'en sert encore.
 */
import type { Palier } from '../../../src/personnage.js';
import { GALAXIE } from './galaxie.js';
import { MIRA } from './mira.js';
import { RIGEL } from './rigel.js';
import type { IdPersonnage, PalierPersonnage, Personnage, Univers } from './types.js';

export type { CouleursMedaillon, Genre, IdPersonnage, IdUnivers, Mot, PalierPersonnage, Personnage, Univers } from './types.js';
export * from './vocabulaire.js';
export { BOITE, RAYON_MEDAILLON } from './dessin.js';
export { GALAXIE, MIRA, RIGEL };

/** L'univers de la V1. */
export const UNIVERS: Univers = GALAXIE;

/** Personnage quand rien n'est choisi ou que le choix est illisible (décision U-D3). */
export const PERSONNAGE_PAR_DEFAUT: IdPersonnage = 'mira';

export const IDS_PERSONNAGES: readonly IdPersonnage[] = ['mira', 'rigel'];

export function estIdPersonnage(valeur: unknown): valeur is IdPersonnage {
  return valeur === 'mira' || valeur === 'rigel';
}

/** Le personnage d'identifiant donné, Mira si l'identifiant est inconnu. */
export function personnage(id: IdPersonnage, univers: Univers = UNIVERS): Personnage {
  return univers.personnages.find((p) => p.id === id) ?? MIRA;
}

/** Les données d'un palier (image et ligne). */
export function palierDe(perso: Personnage, palier: Palier): PalierPersonnage {
  return perso.paliers[palier - 1] ?? perso.paliers[0];
}

/**
 * Description accessible de l'image (section 5) :
 * « Mira, apprentie mage des étoiles, palier 2 sur 5 : carnet d'étoiles ».
 * Le nom choisi par l'utilisateur remplace le nom par défaut.
 */
export function descriptionAccessible(perso: Personnage, palier: Palier, nom: string = perso.nomParDefaut): string {
  return `${nom}, ${perso.titre}, palier ${palier} sur ${perso.paliers.length} : ${palierDe(perso, palier).element}`;
}

/** La phrase du bilan quand le palier change (section 6.4) : « Mira a changé : + carnet d'étoiles. » */
export function phraseChangement(perso: Personnage, palier: Palier, nom: string = perso.nomParDefaut): string {
  return `${nom} a changé : ${palierDe(perso, palier).ligne}.`;
}
