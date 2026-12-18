/**
 * Registre du menu de l'accueil (lots A0 et S, docs/spec-simplification.md, section 6) :
 * une ligne par écran, dans l'ordre du menu. « Comment lire la carte » n'est pas un écran :
 * l'écran Menu l'ajoute lui-même, après « Je bloque ».
 *
 * Pour ajouter une entrée : créer l'écran app/src/app/<nom>.tsx, puis ajouter UNE ligne à
 * MENU, avant « Mes parcours » qui reste la dernière ; une ligne d'explication
 * facultative va dans DETAILS_MENU.
 */

export interface EntreeMenu {
  libelle: string;
  /** Route expo-router de l'écran, par exemple « /bilan ». */
  route: string;
}

export const MENU: readonly EntreeMenu[] = [
  { libelle: 'Mon parcours', route: '/bilan' },
  // Lot J4 : notes et chronologie du parcours.
  { libelle: 'Ma mémoire', route: '/memoire' },
  // Lot J8 : les ressources choisies par la personne, par compétence.
  { libelle: 'Mes ressources', route: '/ressources' },
  { libelle: 'Lectures conseillées', route: '/lectures' },
  { libelle: 'Je bloque', route: '/bloque' },
  { libelle: 'Réglages', route: '/reglages' },
  { libelle: 'Sauvegarde', route: '/sauvegarde' },
  // Lot J9 : renommer, retirer ou ajouter une étape ou une capacité.
  { libelle: 'Modifier mon plan', route: '/modifier-plan' },
  // Lot R3 : remplace « Changer de parcours » ; commencer un parcours n'efface plus l'autre.
  { libelle: 'Mes parcours', route: '/mes-parcours' },
];

/** Une ligne d'explication sous certaines entrées, par route. */
export const DETAILS_MENU: Readonly<Record<string, string>> = {
  '/bilan': 'Compétences, bilans, date d’arrivée',
  '/memoire': 'Tes notes et l’histoire du parcours',
  '/ressources': 'Tes cours, vidéos et livres, par compétence',
  '/lectures': 'Livres et vidéos, par niveau',
  '/bloque': 'Alléger, revoir le plan, une lecture',
  '/reglages': 'Couleurs, compagnon, messages',
  '/modifier-plan': 'Renommer, retirer, ajouter une étape',
  '/mes-parcours': 'En cours, terminés, en commencer un',
};
