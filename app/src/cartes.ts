import type { ComponentType } from 'react';
import type { DateJour } from '../../src/index.js';
import { Epreuve } from './cartes/Epreuve';
import { Evaluation } from './cartes/Evaluation';
import { Revision } from './cartes/Revision';
import { Seance } from './cartes/Seance';
import { Retard } from './cartes/Retard';
import { Bilan } from './cartes/Bilan';
import type { Parcours, VueDuJour } from './parcours';

/**
 * Registre ordonné des cartes de l'écran Aujourd'hui, affichées sous la carte
 * du compagnon, dans l'ordre du registre. Chaque carte reçoit la vue du jour et
 * le parcours, et décide seule si elle s'affiche (elle rend `null` sinon).
 *
 * Pour ajouter une carte : créer son composant dans app/src/cartes/, puis
 * ajouter UNE entrée à la fin de CARTES.
 */

export interface PropsCarte {
  vue: VueDuJour;
  parcours: Parcours;
  aujourdhui: DateJour;
  /** À appeler avec le parcours rendu par une action (modifier(), declarer()…) pour rafraîchir l'écran. */
  changer: (p: Parcours) => void;
}

export interface Carte {
  /** Identifiant unique, sert de clé React. */
  id: string;
  Composant: ComponentType<PropsCarte>;
}

export const CARTES: readonly Carte[] = [
  { id: 'seance', Composant: Seance },
  // Lots suivants : une entrée par ligne, ajoutée à la fin.
  { id: 'epreuve', Composant: Epreuve },
  { id: 'revision', Composant: Revision },
  { id: 'retard', Composant: Retard },
  { id: 'evaluation', Composant: Evaluation },
  { id: 'bilan', Composant: Bilan },
];
