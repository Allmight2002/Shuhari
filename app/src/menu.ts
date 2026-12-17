/**
 * Registre des entrées de navigation secondaire, affichées en bas de l'écran
 * Aujourd'hui (avant « Réglages ») et dans Réglages. Vide au départ : Réglages
 * a son propre lien, il n'y figure pas (il se lierait à lui-même).
 *
 * Pour ajouter une entrée : créer l'écran app/src/app/<nom>.tsx, puis ajouter
 * UNE ligne à la fin de MENU, par exemple { libelle: 'Carte', route: '/galaxie' }.
 */

export interface EntreeMenu {
  libelle: string;
  /** Route expo-router de l'écran, par exemple « /galaxie ». */
  route: string;
}

export const MENU: readonly EntreeMenu[] = [
  // Lots suivants : une entrée par ligne, ajoutée à la fin.
  { libelle: 'Sauvegarde', route: '/sauvegarde' },
  { libelle: 'Je bloque', route: '/bloque' },
  { libelle: 'Carte', route: '/galaxie' },
  { libelle: 'Bilans', route: '/bilan' },
  { libelle: 'Changer de parcours', route: '/changer-parcours' },
];
