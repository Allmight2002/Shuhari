import { type DateJour, ajouterJours, jourDe } from "./dates.js";
import { indexerEtapes } from "./plan.js";
import { SEUILS } from "./seuils.js";
import type { Suivi } from "./types.js";

/**
 * Révisions espacées, entièrement sur l'appareil.
 *
 * Quand un jalon est validé, les notions de son étape entrent dans la file au
 * niveau 0. Une révision réussie fait monter d'un niveau (intervalle plus
 * long), une révision ratée fait descendre d'un niveau (intervalle plus court).
 * Les révisions ne font avancer ni l'utilisateur ni le compagnon.
 * Algorithme volontairement simple (boîtes de Leitner) ; FSRS pourra le remplacer
 * sans changer le reste du moteur.
 */
export interface CarteRevision {
  notion: string;
  niveau: number;
  /** Dernière fois que la notion a été vue : validation du jalon ou révision. */
  derniere: DateJour;
  echeance: DateJour;
}

export function fileDeRevision(suivi: Suivi): CarteRevision[] {
  const intervalles: readonly number[] = SEUILS.intervallesRevision;
  const dernierNiveau = intervalles.length - 1;
  const intervalle = (niveau: number): number => intervalles[niveau] ?? intervalles[dernierNiveau] ?? 1;
  const etapes = indexerEtapes(suivi.plan);
  const cartes = new Map<string, CarteRevision>();

  for (const e of suivi.journal) {
    const jour = jourDe(e.quand);
    if (e.type === "epreuve" && e.reussie) {
      for (const notion of etapes[e.etape]?.etape.notions ?? []) {
        if (!cartes.has(notion)) {
          cartes.set(notion, { notion, niveau: 0, derniere: jour, echeance: ajouterJours(jour, intervalle(0)) });
        }
      }
    } else if (e.type === "revision") {
      const carte = cartes.get(e.notion);
      if (!carte) continue;
      carte.niveau = e.reussie ? Math.min(carte.niveau + 1, dernierNiveau) : Math.max(carte.niveau - 1, 0);
      carte.derniere = jour;
      carte.echeance = ajouterJours(jour, intervalle(carte.niveau));
    }
  }
  return [...cartes.values()];
}

/** Notions à réviser aujourd'hui, de la plus en retard à la moins en retard. */
export function revisionsDues(suivi: Suivi, aujourdhui: DateJour): CarteRevision[] {
  return fileDeRevision(suivi)
    .filter((c) => c.echeance <= aujourdhui)
    .sort((a, b) => (a.echeance === b.echeance ? a.notion.localeCompare(b.notion) : a.echeance < b.echeance ? -1 : 1));
}
