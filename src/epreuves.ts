import { mesuresCompletes, testReussi } from "./entrainement.js";
import { SEUILS } from "./seuils.js";
import type { Etape, QuestionQuiz, ResultatsMesures, Suivi } from "./types.js";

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
  | { type: "auto"; reussie: boolean }
  /** Test d'un entraînement : un résultat par mesure de l'épreuve. */
  | { type: "mesures"; valeurs: ResultatsMesures };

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

/** Numéro de la prochaine tentative sur une étape, à partir de 0 : le nombre de tentatives déjà passées. */
export function numeroTentative(suivi: Suivi, indexEtape: number): number {
  return suivi.journal.filter((e) => e.type === "epreuve" && e.etape === indexEtape).length;
}

/**
 * Questions posées à la tentative `tentative` (à partir de 0) d'un quiz : une
 * question par notion, dans l'ordre des notions de l'étape. Pour une notion
 * qui a n questions dans la banque, la tentative k pose sa question k modulo n :
 * avec au moins 2 questions par notion, deux tentatives successives n'ont
 * aucune question en commun. Liste vide si l'épreuve n'est pas un quiz.
 */
export function questionsDeTentative(etape: Etape, tentative: number): QuestionQuiz[] {
  const banque = etape.jalon.epreuve.questions ?? [];
  const posees: QuestionQuiz[] = [];
  for (const notion of etape.notions) {
    const candidates = banque.filter((q) => q.notion === notion);
    const q = candidates[tentative % Math.max(1, candidates.length)];
    if (q) posees.push(q);
  }
  return posees;
}

/**
 * Évalue une tentative selon le critère fixé dans le plan, avant le début. Pour
 * un quiz, les réponses suivent l'ordre de `questionsDeTentative(etape, tentative)`.
 * Une erreur de programmation (réponse d'un autre type que l'épreuve) lève une exception.
 */
export function evaluerEpreuve(
  etape: Etape,
  reponse: ReponseEpreuve,
  tentative = 0,
  precedentes: ResultatsMesures = {},
): Evaluation {
  const epreuve = etape.jalon.epreuve;

  if (epreuve.mesures) {
    if (reponse.type !== "mesures" || !mesuresCompletes(epreuve.mesures, reponse.valeurs)) {
      throw new Error("Un résultat par mesure attendu");
    }
    return { reussie: testReussi(epreuve.mesures, reponse.valeurs, precedentes), notionsARevoir: [] };
  }

  if (epreuve.type === "quiz") {
    if (reponse.type !== "quiz") throw new Error("Réponse de quiz attendue");
    const questions = questionsDeTentative(etape, tentative);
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
