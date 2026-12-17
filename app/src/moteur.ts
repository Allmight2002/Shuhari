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
 * Données embarquées dans l'application : le plan Python écrit à la main (lot 2), son
 * catalogue et la banque de messages, vérifiés au chargement comme tout plan.
 *
 * Depuis le lot P1, le plan Python est le **parcours d'exemple** : l'utilisateur peut aussi
 * ouvrir un plan reçu sous forme de fichier (logique/plan-importe.ts). Pendant le parcours,
 * le plan se lit toujours dans `suivi.plan`, et le catalogue actif dans le parcours
 * (`catalogueDe` de parcours.ts) : `PLAN_EXEMPLE` et `CATALOGUE_EXEMPLE` ne servent qu'à
 * démarrer l'exemple et aux parcours enregistrés sans catalogue (installations du lot 2).
 */

function verifie<T>(r: { ok: true; valeur: T } | { ok: false; erreur: string[] }, nom: string): T {
  if (!r.ok) throw new Error(`${nom} invalide : ${r.erreur.slice(0, 3).join(' ; ')}`);
  return r.valeur;
}

export const CATALOGUE_EXEMPLE: EntreeCatalogue[] = verifie(validerCatalogue(catalogueJson), 'catalogue');
export const PLAN_EXEMPLE: Plan = verifie(validerPlanAvecCatalogue(planJson, CATALOGUE_EXEMPLE), 'plan');
export const TEXTES: TextesMessages = messagesJson;
/** Jour de départ pour lequel les dates du plan d'exemple ont été écrites. */
export const DEPART_EXEMPLE = '2027-01-04';
/** Nom du parcours d'exemple à l'installation. */
export const NOM_EXEMPLE = 'Python pour débutant complet';

/** Anciens noms (lot 2), gardés pour les tests et les outils : le plan et le catalogue d'exemple. */
export const PLAN = PLAN_EXEMPLE;
export const CATALOGUE = CATALOGUE_EXEMPLE;
export const DEPART_DU_PLAN = DEPART_EXEMPLE;
