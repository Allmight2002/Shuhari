import Constants from 'expo-constants';
import type { DemandePlan } from '../../ia/contrat.js';
import { type ResultatCreation, creerPlan } from './logique/plan-genere';
import type { SourcePlan } from './parcours';

/**
 * Branchement du plan sur mesure (lot 3, docs/spec-plan-ia.md, section 3) : l'adresse de la
 * fonction serveur vient de `expo.extra.generationPlan.url` dans app.json. Sans adresse,
 * l'entrée « Créer mon plan avec l'IA » n'apparaît pas. La clé du fournisseur n'est jamais
 * dans l'application : seule la fonction serveur la connaît.
 */

export function adresseService(): string | null {
  const extra = Constants.expoConfig?.extra as { generationPlan?: { url?: unknown } } | undefined;
  const url = extra?.generationPlan?.url;
  return typeof url === 'string' && url.startsWith('https://') ? url : null;
}

export const creationDisponible = (): boolean => adresseService() !== null;

export function creerPlanEnLigne(demande: DemandePlan, code?: string): Promise<ResultatCreation> {
  return creerPlan(adresseService(), demande, { fetch: globalThis.fetch.bind(globalThis), ...(code ? { code } : {}) });
}

// Le plan choisi sur l'écran « Créer mon plan » attend ici que l'écran d'origine (installation
// ou « Changer de parcours ») le reprenne, au retour.
let enAttente: Required<SourcePlan> | null = null;

export function deposerPlanCree(source: Required<SourcePlan>): void {
  enAttente = source;
}

/** Rend le plan déposé, une seule fois. */
export function reprendrePlanCree(): Required<SourcePlan> | null {
  const s = enAttente;
  enAttente = null;
  return s;
}
