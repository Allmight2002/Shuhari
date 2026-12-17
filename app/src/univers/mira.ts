/**
 * Mira, apprentie mage des étoiles (lot U1, docs/spec-univers.md, sections 3 et 5).
 * Croquis de test pour la bêta, remplacés avant le lancement public par une illustration
 * professionnelle, dans le même format et la même boîte.
 *
 * Garde-fous du cahier des charges : ni baguette, ni robe d'école de sorciers, ni lunettes
 * rondes, ni cicatrice, ni blason de maison, ni logo ou marque.
 */
import type { Palier } from '../../../src/personnage.js';
import { PALETTES_PERSONNAGES } from '../theme/personnages.js';
import { documentSvg, element, etoile } from './dessin.js';
import type { PalierPersonnage, Personnage } from './types.js';

const P = PALETTES_PERSONNAGES.mira;

/** Les formes de Mira au palier `n` ; chaque palier garde celles du précédent et en ajoute une. */
function formes(n: Palier): string {
  const f: string[] = [];
  // Palier 4 : petites étoiles qui flottent autour d'elle.
  if (n >= 4) {
    f.push(element('mira-etoiles', etoile(22, 58, 6, 4, P.accent) + etoile(32, 28, 5.5, 4, P.accent) + etoile(90, 24, 6, 4, P.accent)));
  }
  // Palier 5 : long manteau couleur de nuit, le dos d'abord.
  if (n >= 5) {
    f.push(element('mira-manteau', `<path d="M44 60Q60 54 76 60L86 108Q60 114 34 108Z" fill="${P.tenue}"/>`));
  }
  // Cheveux longs (derrière la tête) et jambes.
  f.push(`<path d="M45 42Q44 25 60 25Q76 25 75 42L77 62Q70 64 66 58L54 58Q50 64 43 62Z" fill="${P.cheveux}"/>`);
  f.push(`<rect x="50" y="98" width="8" height="12" rx="2" fill="${P.cheveux}"/><rect x="62" y="98" width="8" height="12" rx="2" fill="${P.cheveux}"/>`);
  // Palier 1 : la plume de lumière, tenue en main.
  f.push(
    element(
      'mira-plume',
      `<path d="M79 84Q95 66 97 46Q84 58 79 84Z" fill="${P.accent}"/><path d="M81 80Q90 64 95 50" fill="none"/>` +
        etoile(97, 42, 5, 4, P.accent),
    ),
  );
  // Palier 1 : la tunique simple.
  f.push(element('mira-tunique', `<path d="M47 62Q60 57 73 62L80 100Q60 105 40 100Z" fill="${P.accent}"/>`));
  // Palier 5 : les pans du manteau, ouverts sur la tunique.
  if (n >= 5) {
    f.push(element('mira-manteau-2', `<path d="M46 61L55 66L55 109Q44 110 34 108Z" fill="${P.tenue}"/><path d="M74 61L65 66L65 109Q76 110 86 108Z" fill="${P.tenue}"/>`));
  }
  // Manches, cou, tête, yeux, frange.
  f.push(`<path d="M47 62L36 78L42 83L51 70Z" fill="${P.accent}"/><path d="M73 62L84 78L78 83L69 70Z" fill="${P.accent}"/>`);
  f.push(`<rect x="56" y="51" width="8" height="9" fill="${P.peau}"/><circle cx="60" cy="42" r="13" fill="${P.peau}"/>`);
  f.push(`<circle cx="55" cy="44" r="2.4" fill="${P.cheveux}" stroke="none"/><circle cx="65" cy="44" r="2.4" fill="${P.cheveux}" stroke="none"/>`);
  f.push(`<path d="M47 40Q48 28 60 28Q72 28 73 40Q66 34 60 36Q53 33 47 40Z" fill="${P.cheveux}"/>`);
  // Palier 3 : la capuche semée d'étoiles, qui encadre le visage.
  if (n >= 3) {
    f.push(
      element(
        'mira-capuche',
        `<path d="M44 60Q38 22 60 19Q82 22 76 60L70 58Q74 30 60 30Q46 30 50 58Z" fill="${P.tenue}"/>` +
          etoile(44.5, 40, 4.5, 4, P.accent) +
          etoile(60, 24.5, 4.5, 4, P.accent) +
          etoile(75.5, 40, 4.5, 4, P.accent),
      ),
    );
  }
  // Palier 2 : le carnet d'étoiles, dans l'autre main.
  if (n >= 2) {
    f.push(
      element(
        'mira-carnet',
        `<g transform="rotate(-10 34 82)"><rect x="25" y="71" width="17" height="22" rx="2" fill="${P.tenue}"/>${etoile(33.5, 82, 5, 4, P.accent)}</g>`,
      ),
    );
  }
  // Mains, par-dessus la plume et le carnet.
  f.push(`<circle cx="39" cy="81" r="4.5" fill="${P.peau}"/><circle cx="81" cy="81" r="4.5" fill="${P.peau}"/>`);
  return f.join('');
}

function palier(n: Palier, element: string, ligne: string): PalierPersonnage {
  return { palier: n, element, ligne, image: (c) => documentSvg(formes(n), c) };
}

export const MIRA: Personnage = {
  id: 'mira',
  nomParDefaut: 'Mira',
  titre: 'apprentie mage des étoiles',
  genre: 'f',
  paliers: [
    palier(1, 'tunique simple et plume de lumière', 'Tunique simple et plume de lumière'),
    palier(2, "carnet d'étoiles", "+ carnet d'étoiles"),
    palier(3, "capuche semée d'étoiles", "+ capuche semée d'étoiles"),
    palier(4, "petites étoiles qui flottent autour d'elle", "+ petites étoiles qui flottent autour d'elle"),
    palier(5, 'long manteau couleur de nuit', '+ long manteau couleur de nuit'),
  ],
};
