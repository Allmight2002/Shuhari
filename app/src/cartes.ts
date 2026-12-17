import type { ComponentType } from 'react';
import type { DateJour } from '../../src/index.js';
import { Bilan } from './cartes/Bilan';
import { Epreuve } from './cartes/Epreuve';
import { EvaluationDepart, EvaluationFinale } from './cartes/Evaluation';
import { Retard } from './cartes/Retard';
import { Revision } from './cartes/Revision';
import { Seance } from './cartes/Seance';
import { Termine } from './cartes/Termine';
import { type IdCarte, REGLES_CARTES, type RegleCarte } from './logique/aujourdhui';
import type { Parcours, VueDuJour } from './parcours';

/**
 * Registre des cartes de l'écran Aujourd'hui (lots A0 et V3). Chaque entrée dit sa place
 * (principale, contexte ou pastille), son rang dans cette place, et un prédicat de
 * visibilité pur ; ces règles vivent dans logique/aujourdhui.ts, où elles sont testées.
 * L'écran montre une carte principale, au plus une de contexte et au plus deux pastilles :
 * dans chaque place, la première visible par rang l'emporte (choisirCartes).
 *
 * Pour ajouter une carte : créer son composant dans app/src/cartes/, ajouter sa règle dans
 * REGLES_CARTES (logique/aujourdhui.ts) avec sa place et son rang, puis UNE entrée ici.
 */

export interface PropsCarte {
  vue: VueDuJour;
  parcours: Parcours;
  aujourdhui: DateJour;
  /** À appeler avec le parcours rendu par une action (modifier(), declarer()…) pour rafraîchir l'écran. */
  changer: (p: Parcours) => void;
}

export interface Carte extends RegleCarte {
  Composant: ComponentType<PropsCarte>;
}

const carte = (id: IdCarte, Composant: ComponentType<PropsCarte>): Carte => ({ ...REGLES_CARTES[id], Composant });

export const CARTES: readonly Carte[] = [
  carte('evaluation_finale', EvaluationFinale),
  carte('termine', Termine),
  carte('epreuve', Epreuve),
  carte('seance', Seance),
  carte('replanification', Retard),
  carte('bilan', Bilan),
  carte('evaluation_depart', EvaluationDepart),
  carte('revisions', Revision),
];
