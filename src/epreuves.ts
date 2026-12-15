import { SEUILS } from "./seuils.js";
import type { Etape } from "./types.js";

/**
 * Réponse de l'utilisateur à une épreuve :
 * - quiz : l'index choisi pour chaque question, dans l'ordre ;
 * - sortie : la sortie de son programme, recopiée ;
 * - auto : épreuves « mesure » et « production », que l'utilisateur évalue
 *   lui-même face au critère du plan (la correction par l'IA viendra plus tard).
 */
export type ReponseEpreuve =
  | { type: "quiz"; reponses: number[] }
  | { type: "sortie"; sortie: string }
  | { type: "auto"; reussie: boolean };

export interface Evaluation {
  reussie: boolean;
  /** Quiz : bonnes réponses et nombre de questions. */
  bonnes?: number;
  total?: number;
  /** Notions à revoir avant une nouvelle tentative (vide si réussie). */
  notionsARevoir: string[];
}

/** Normalise une sortie de programme : fins de ligne, espaces en fin de ligne, lignes vides finales. */
export function normaliserSortie(sortie: string): string {
  return sortie
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((ligne) => ligne.trimEnd())
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
}

/**
 * Évalue une tentative selon le critère fixé dans le plan, avant le début.
 * Une erreur de programmation (réponse d'un autre type que l'épreuve) lève une exception.
 */
export function evaluerEpreuve(etape: Etape, reponse: ReponseEpreuve): Evaluation {
  const epreuve = etape.jalon.epreuve;

  if (epreuve.type === "quiz") {
    if (reponse.type !== "quiz") throw new Error("Réponse de quiz attendue");
    const questions = epreuve.questions ?? [];
    if (reponse.reponses.length !== questions.length) {
      throw new Error(`${questions.length} réponses attendues, ${reponse.reponses.length} reçues`);
    }
    const fausses = questions.filter((q, i) => reponse.reponses[i] !== q.reponse);
    const bonnes = questions.length - fausses.length;
    const seuil = epreuve.seuil ?? SEUILS.seuilQuizParDefaut;
    const reussie = bonnes >= Math.ceil(seuil * questions.length - 1e-9);
    return {
      reussie,
      bonnes,
      total: questions.length,
      notionsARevoir: reussie ? [] : [...new Set(fausses.map((q) => q.notion))],
    };
  }

  if (epreuve.type === "sortie") {
    if (reponse.type !== "sortie") throw new Error("Sortie de programme attendue");
    const reussie = normaliserSortie(reponse.sortie) === normaliserSortie(epreuve.sortie_attendue ?? "");
    return { reussie, notionsARevoir: reussie ? [] : [...etape.notions] };
  }

  if (reponse.type !== "auto") throw new Error("Auto-évaluation attendue");
  return { reussie: reponse.reussie, notionsARevoir: reponse.reussie ? [] : [...etape.notions] };
}
