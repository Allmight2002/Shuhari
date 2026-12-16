import catalogueJson from '../../data/catalogue-python-fr.json';
import messagesJson from '../../data/messages-fr.json';
import planJson from '../../data/plan-python-debutant.json';
import {
  type EntreeCatalogue,
  type Plan,
  type TextesMessages,
  validerCatalogue,
  validerPlanAvecCatalogue,
} from '../../src/index.js';

/**
 * Données embarquées dans l'application : le plan Python écrit à la main
 * (lot 2), son catalogue et la banque de messages. Elles sont vérifiées au
 * chargement, comme tout plan.
 */

function verifie<T>(r: { ok: true; valeur: T } | { ok: false; erreur: string[] }, nom: string): T {
  if (!r.ok) throw new Error(`${nom} invalide : ${r.erreur.slice(0, 3).join(' ; ')}`);
  return r.valeur;
}

export const CATALOGUE: EntreeCatalogue[] = verifie(validerCatalogue(catalogueJson), 'catalogue');
export const PLAN: Plan = verifie(validerPlanAvecCatalogue(planJson, CATALOGUE), 'plan');
export const TEXTES: TextesMessages = messagesJson;
/** Jour de départ pour lequel les dates du plan Python ont été écrites. */
export const DEPART_DU_PLAN = '2027-01-04';
