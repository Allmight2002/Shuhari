export type Palier = 1 | 2 | 3 | 4 | 5;

/**
 * Palier d'apparence du personnage, selon la part des compétences acquises
 * (onglet « Personnages ») :
 * 1 au départ ; 2 au premier soleil ; 3 à la moitié ; 4 aux trois quarts ;
 * 5 quand toutes les compétences sont acquises. Un plan court peut sauter un
 * palier. Comme une compétence acquise le reste, le palier ne recule jamais.
 */
export function palierPersonnage(acquises: number, total: number): Palier {
  if (total <= 0 || acquises <= 0) return 1;
  if (acquises >= total) return 5;
  const part = acquises / total;
  if (part >= 0.75) return 4;
  if (part >= 0.5) return 3;
  return 2;
}
