/**
 * L'univers galaxie, le seul de la V1 (docs/spec-univers.md, sections 2 à 4) : une planète
 * par étape, un soleil par compétence, le dernier soleil est l'objectif. Son identifiant
 * n'est jamais affiché : à l'écran, l'onglet de la carte s'appelle « Carte ».
 */
import { MIRA } from './mira.js';
import { RIGEL } from './rigel.js';
import type { Univers } from './types.js';

export const GALAXIE: Univers = {
  id: 'galaxie',
  vocabulaire: {
    etape: { singulier: 'planète', pluriel: 'planètes', genre: 'f', elision: false },
    competence: { singulier: 'soleil', pluriel: 'soleils', genre: 'm', elision: false },
    objectif: { singulier: 'dernier soleil', pluriel: 'derniers soleils', genre: 'm', elision: false },
  },
  personnages: [MIRA, RIGEL],
};
