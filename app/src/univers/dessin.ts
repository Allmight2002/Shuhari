/**
 * Petits outils de dessin des croquis (lot U1, docs/spec-univers.md, section 5) : le
 * médaillon, les étoiles et l'assemblage d'un document SVG. Chaînes pures, sans React Native.
 *
 * Règles de style : aplats et formes simples, contour net de la couleur « texte » du jeu de
 * couleurs, boîte de 120 × 120. À 48 px, une unité de la boîte vaut 0,4 px : les éléments
 * qui disent le palier mesurent au moins 8 unités (plus de 3 px).
 */
import type { CouleursMedaillon } from './types.js';

/** Côté de la boîte de dessin, la même que la figure actuelle du compagnon. */
export const BOITE = 120;
const CENTRE = BOITE / 2;
/** Rayon du médaillon : il laisse place à son contour dans la boîte. */
export const RAYON_MEDAILLON = 56;
const TRAIT_MEDAILLON = 3;
const TRAIT = 2.5;

/** Une couleur sûre à glisser dans un attribut : hexadécimale, sinon « none ». */
function couleurSure(couleur: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(couleur) ? couleur : 'none';
}

function arrondi(n: number): string {
  return String(Math.round(n * 10) / 10);
}

/**
 * Points d'une étoile à `branches` branches, centrée en (cx, cy), de rayon extérieur `r`,
 * une branche vers le haut.
 */
export function pointsEtoile(cx: number, cy: number, r: number, branches: 4 | 5): string {
  const interieur = r * (branches === 4 ? 0.42 : 0.48);
  const points: string[] = [];
  for (let i = 0; i < branches * 2; i++) {
    const rayon = i % 2 === 0 ? r : interieur;
    const angle = -Math.PI / 2 + (i * Math.PI) / branches;
    points.push(`${arrondi(cx + rayon * Math.cos(angle))},${arrondi(cy + rayon * Math.sin(angle))}`);
  }
  return points.join(' ');
}

/** Une étoile pleine, contour compris. */
export function etoile(cx: number, cy: number, r: number, branches: 4 | 5, remplissage: string): string {
  return `<polygon points="${pointsEtoile(cx, cy, r, branches)}" fill="${remplissage}"/>`;
}

/**
 * Un élément nommé du dessin. L'identifiant dit ce que le palier ajoute ; le test vérifie
 * que chaque palier garde ceux du précédent (docs/spec-univers.md, section 3).
 */
export function element(id: string, formes: string): string {
  return `<g id="${id}">${formes}</g>`;
}

/**
 * Le document SVG complet : le médaillon (fond « surfaceAlt », contour « texte »), puis les
 * formes du personnage, qui héritent du contour.
 */
export function documentSvg(formes: string, couleurs: CouleursMedaillon): string {
  const contour = couleurSure(couleurs.contour);
  const fond = couleurSure(couleurs.fond);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOITE} ${BOITE}">` +
    `<circle cx="${CENTRE}" cy="${CENTRE}" r="${RAYON_MEDAILLON}" fill="${fond}" stroke="${contour}" stroke-width="${TRAIT_MEDAILLON}"/>` +
    `<g stroke="${contour}" stroke-width="${TRAIT}" stroke-linejoin="round" stroke-linecap="round">${formes}</g>` +
    `</svg>`
  );
}
