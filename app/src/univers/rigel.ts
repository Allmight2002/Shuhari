/**
 * Rigel, apprenti chevalier des étoiles (lot U1, docs/spec-univers.md, sections 3 et 5).
 * Croquis de test pour la bêta, remplacés avant le lancement public par une illustration
 * professionnelle, dans le même format et la même boîte.
 *
 * Garde-fous du cahier des charges : ni sabre lumineux, ni robe de moine, ni tresse
 * d'apprenti, ni pouvoir mystique, ni armure inspirée d'une constellation, ni logo ou marque.
 */
import type { Palier } from '../../../src/personnage.js';
import { PALETTES_PERSONNAGES } from '../theme/personnages.js';
import { documentSvg, element, etoile } from './dessin.js';
import type { CouleursMedaillon, PalierPersonnage, Personnage } from './types.js';

const P = PALETTES_PERSONNAGES.rigel;

/** Les formes de Rigel au palier `n` ; chaque palier garde celles du précédent et en ajoute une. */
function formes(n: Palier, c: CouleursMedaillon): string {
  const f: string[] = [];
  // Palier 5 : la cape longue, dans le dos (la cape courte reste par-dessus, sur les épaules).
  if (n >= 5) {
    f.push(element('rigel-chevalier', `<path d="M44 60Q60 54 76 60L90 106Q60 114 30 106Z" fill="${P.accent}"/>`));
  }
  // Palier 1 : le sac à dos, couleur d'accent, qui dépasse d'une épaule.
  f.push(element('rigel-sac', `<rect x="66" y="54" width="24" height="34" rx="5" fill="${P.accent}"/><path d="M68 56H88V68Q78 72 68 68Z" fill="${P.accent}"/>`));
  // Jambes et bottes.
  f.push(`<rect x="50" y="96" width="8" height="14" rx="2" fill="${P.cheveux}"/><rect x="62" y="96" width="8" height="14" rx="2" fill="${P.cheveux}"/>`);
  // Palier 1 : la tenue de voyage, ceinture comprise, et les bretelles du sac.
  f.push(
    element(
      'rigel-tenue',
      `<path d="M46 62Q60 57 74 62L80 98Q60 102 40 98Z" fill="${P.tenue}"/><rect x="41" y="84" width="38" height="6" fill="${P.cheveux}" stroke="none"/>`,
    ),
  );
  f.push(element('rigel-sac-2', `<g stroke="none" fill="${P.cheveux}"><rect x="50" y="62" width="5" height="22"/><rect x="65" y="62" width="5" height="22"/></g>`));
  // Palier 4 : la longue-vue à la ceinture.
  if (n >= 4) {
    f.push(
      element(
        'rigel-longue-vue',
        `<g transform="rotate(20 38 92)"><rect x="24" y="88" width="16" height="8" rx="2" fill="${P.accent}"/><rect x="40" y="89.5" width="8" height="5" rx="1.5" fill="${P.accent}"/></g>`,
      ),
    );
  }
  // Palier 5 : l'insigne de chevalier, sur la poitrine.
  if (n >= 5) {
    f.push(element('rigel-chevalier-2', etoile(60, 78.5, 6, 5, P.accent)));
  }
  // Manches.
  f.push(`<path d="M47 62L36 78L42 83L51 70Z" fill="${P.tenue}"/><path d="M73 62L84 78L78 83L69 70Z" fill="${P.tenue}"/>`);
  // Palier 3 : la cape courte, sur les épaules.
  if (n >= 3) {
    f.push(element('rigel-cape', `<path d="M43 62Q60 55 77 62L83 76Q60 70 37 76Z" fill="${P.accent}"/>`));
  }
  // Cou, tête, yeux, cheveux courts.
  f.push(`<rect x="56" y="51" width="8" height="9" fill="${P.peau}"/><circle cx="60" cy="42" r="13" fill="${P.peau}"/>`);
  f.push(`<circle cx="55" cy="44" r="2.4" fill="${P.cheveux}" stroke="none"/><circle cx="65" cy="44" r="2.4" fill="${P.cheveux}" stroke="none"/>`);
  f.push(`<path d="M46 42Q45 27 60 27Q75 27 74 42Q70 34 62 35Q54 33 46 42Z" fill="${P.cheveux}"/>`);
  // Palier 2 : l'astrolabe, tenu en main.
  if (n >= 2) {
    f.push(
      element(
        'rigel-astrolabe',
        `<circle cx="88" cy="57" r="3" fill="none"/><circle cx="88" cy="71" r="10" fill="${P.accent}"/><circle cx="88" cy="71" r="5" fill="${c.fond}"/><path d="M81 78L95 64" fill="none"/>`,
      ),
    );
  }
  // Mains.
  f.push(`<circle cx="39" cy="81" r="4.5" fill="${P.peau}"/><circle cx="81" cy="81" r="4.5" fill="${P.peau}"/>`);
  return f.join('');
}

function palier(n: Palier, element: string, ligne: string): PalierPersonnage {
  return { palier: n, element, ligne, image: (c) => documentSvg(formes(n, c), c) };
}

export const RIGEL: Personnage = {
  id: 'rigel',
  nomParDefaut: 'Rigel',
  titre: 'apprenti chevalier des étoiles',
  genre: 'm',
  paliers: [
    palier(1, 'tenue de voyage et sac à dos', 'Tenue de voyage et sac à dos'),
    palier(2, 'astrolabe', '+ astrolabe'),
    palier(3, 'cape courte', '+ cape courte'),
    palier(4, 'longue-vue à la ceinture', '+ longue-vue à la ceinture'),
    palier(5, 'cape longue et insigne de chevalier', '+ cape longue et insigne de chevalier'),
  ],
};
