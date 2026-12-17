/**
 * Accords du vocabulaire d'un univers (lot U1, docs/spec-univers.md, section 4) : les écrans
 * du lot U2 composent leurs phrases avec ces fonctions plutôt qu'avec « planète » ou
 * « soleil » écrits en dur.
 */
import type { Mot } from './types.js';

export type Nombre = 'singulier' | 'pluriel';

/** Le mot nu : « planète », « planètes ». */
export function forme(mot: Mot, nombre: Nombre = 'singulier'): string {
  return nombre === 'pluriel' ? mot.pluriel : mot.singulier;
}

/** Avec l'article défini : « la planète », « le soleil », « l'objectif », « les planètes ». */
export function avecArticleDefini(mot: Mot, nombre: Nombre = 'singulier'): string {
  if (nombre === 'pluriel') return `les ${mot.pluriel}`;
  if (mot.elision) return `l'${mot.singulier}`;
  return `${mot.genre === 'f' ? 'la' : 'le'} ${mot.singulier}`;
}

/** Avec l'article indéfini : « une planète », « un soleil », « des planètes ». */
export function avecArticleIndefini(mot: Mot, nombre: Nombre = 'singulier'): string {
  if (nombre === 'pluriel') return `des ${mot.pluriel}`;
  return `${mot.genre === 'f' ? 'une' : 'un'} ${mot.singulier}`;
}

/** Après « de » : « de la planète », « du soleil », « de l'objectif », « des planètes ». */
export function avecDe(mot: Mot, nombre: Nombre = 'singulier'): string {
  if (nombre === 'pluriel') return `des ${mot.pluriel}`;
  if (mot.elision) return `de l'${mot.singulier}`;
  return `${mot.genre === 'f' ? 'de la' : 'du'} ${mot.singulier}`;
}

/**
 * Accorde un adjectif ou un participe avec le mot :
 * `accorde(etape, 'pluriel', { m: 'allumé', f: 'allumée', mp: 'allumés', fp: 'allumées' })`.
 */
export function accorde(mot: Mot, nombre: Nombre, formes: { m: string; f: string; mp: string; fp: string }): string {
  if (nombre === 'pluriel') return mot.genre === 'f' ? formes.fp : formes.mp;
  return mot.genre === 'f' ? formes.f : formes.m;
}

/** Première lettre en majuscule, pour un début de phrase : « Planète, étape 2 ». */
export function majuscule(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
