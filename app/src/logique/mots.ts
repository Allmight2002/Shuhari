import { UNIVERS, accorde, avecArticleIndefini, forme, majuscule } from '../univers';

/**
 * Les mots de l'univers dans les textes visibles (lot U2, docs/spec-univers.md, section 6.5) :
 * « planète », « soleil » et « dernier soleil » viennent du paquet, avec leurs accords. Les
 * noms internes du code (Planete, soleils…) ne changent pas.
 */
const V = UNIVERS.vocabulaire;

/** « planète », « planètes » */
export const etape = (pluriel = false) => forme(V.etape, pluriel ? 'pluriel' : 'singulier');
/** « soleil », « soleils » */
export const competence = (pluriel = false) => forme(V.competence, pluriel ? 'pluriel' : 'singulier');
/** « dernier soleil » */
export const objectif = () => forme(V.objectif);

/** « Planète », « Soleil », « Dernier soleil » en début de texte. */
export const Etape = () => majuscule(etape());
export const Competence = () => majuscule(competence());
export const Objectif = () => majuscule(objectif());

/** « une planète », « un soleil » */
export const uneEtape = () => avecArticleIndefini(V.etape);
export const uneCompetence = () => avecArticleIndefini(V.competence);

/** « allumée(s) » pour l'étape, « allumé(s) » pour la compétence. */
export const allumeEtape = (n: number) =>
  accorde(V.etape, n > 1 ? 'pluriel' : 'singulier', { m: 'allumé', f: 'allumée', mp: 'allumés', fp: 'allumées' });
export const allumeCompetence = (n: number) =>
  accorde(V.competence, n > 1 ? 'pluriel' : 'singulier', { m: 'allumé', f: 'allumée', mp: 'allumés', fp: 'allumées' });
/** « atteint » accordé avec la compétence ou l'objectif. */
export const atteintCompetence = () => accorde(V.competence, 'singulier', { m: 'atteint', f: 'atteinte', mp: 'atteints', fp: 'atteintes' });
export const atteintObjectif = () => accorde(V.objectif, 'singulier', { m: 'atteint', f: 'atteinte', mp: 'atteints', fp: 'atteintes' });
/** Pronom sujet : « Elle » pour la planète, « Il » pour le soleil. */
export const ilEtape = () => (V.etape.genre === 'f' ? 'Elle' : 'Il');
export const ilCompetence = () => (V.competence.genre === 'f' ? 'Elle' : 'Il');
/** « Un soleil de plus » : « un » ou « une ». */
export const unCompetence = () => (V.competence.genre === 'f' ? 'une' : 'un');
