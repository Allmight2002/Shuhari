import { type Plan, decalerPlan, ecartJours } from "../src/index.js";
import type { DemandePlan } from "./contrat.js";
import type { Fournisseur, MessageIA, SortieFournisseur } from "./generation.js";

/**
 * Faux fournisseur (lot 3) : pour les tests et pour essayer l'application en local sans clé
 * ni réseau. Il rend les réponses données, l'une après l'autre, et garde les conversations
 * reçues pour que les tests les examinent.
 */
export interface FauxFournisseur extends Fournisseur {
  recus: MessageIA[][];
}

export function fournisseurFaux(reponses: readonly (SortieFournisseur | ((messages: MessageIA[]) => SortieFournisseur))[]): FauxFournisseur {
  const recus: MessageIA[][] = [];
  return {
    nom: "faux",
    recus,
    async completer(messages) {
      recus.push(messages.map((m) => ({ ...m })));
      const r = reponses[Math.min(recus.length - 1, reponses.length - 1)];
      if (r === undefined) return { ok: false, raison: "indisponible", detail: "faux fournisseur sans réponse" };
      return typeof r === "function" ? r(messages) : r;
    },
  };
}

/** Texte de réponse « IA » tiré d'un fichier de plan d'exemple, redaté pour le départ de la demande. */
export function reponseDepuisExemple(exemple: { depart: string; plan: Plan; catalogue: unknown }, d: Pick<DemandePlan, "depart">): string {
  const plan = decalerPlan(exemple.plan, ecartJours(exemple.depart, d.depart));
  return JSON.stringify({ plan, catalogue: exemple.catalogue });
}
