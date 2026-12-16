import { type DateJour, type Instant, jourDe } from "./dates.js";
import { calculerEtat } from "./etat.js";
import { type ErreurAction, ajouter, verifierInstant } from "./journal.js";
import type { MomentEvaluation, QuestionQuiz, Resultat, Suivi } from "./types.js";

/**
 * Évaluation de départ et évaluation finale. Elles mesurent les connaissances
 * au début et à la fin du parcours, sur les mêmes notions avec des questions
 * différentes. Elles ne valident aucun jalon et ne déplacent ni l'utilisateur
 * ni le compagnon : ce sont des repères pour le bilan, pas une certification.
 */

export function questionsEvaluation(suivi: Suivi, moment: MomentEvaluation): QuestionQuiz[] {
  return suivi.plan.evaluation?.[moment] ?? [];
}

/**
 * Départ : facultative, une seule fois, avant la première séance déclarée.
 * Finale : une seule fois, quand tous les jalons sont validés.
 */
export function evaluationDisponible(suivi: Suivi, moment: MomentEvaluation, jour: DateJour): boolean {
  if (questionsEvaluation(suivi, moment).length === 0) return false;
  if (suivi.journal.some((e) => e.type === "evaluation" && e.moment === moment)) return false;
  if (moment === "depart") return !suivi.journal.some((e) => e.type === "seance");
  return calculerEtat(suivi, jour).termine;
}

/** Enregistre une évaluation : `reponses` donne l'index choisi pour chaque question, dans l'ordre du plan. */
export function passerEvaluation(
  suivi: Suivi,
  quand: Instant,
  moment: MomentEvaluation,
  reponses: readonly number[],
): Resultat<Suivi, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  if (!evaluationDisponible(suivi, moment, jourDe(quand))) return { ok: false, erreur: "evaluation_indisponible" };
  const questions = questionsEvaluation(suivi, moment);
  if (reponses.length !== questions.length || !reponses.every((r) => Number.isInteger(r))) {
    return { ok: false, erreur: "reponses_invalides" };
  }
  const resultats = questions.map((q, i) => reponses[i] === q.reponse);
  return { ok: true, valeur: ajouter(suivi, { type: "evaluation", quand, moment, resultats }) };
}

export interface ScoreEvaluation {
  bonnes: number;
  total: number;
}

export interface ComparaisonNotion {
  notion: string;
  /** null tant que l'évaluation n'est pas passée. */
  depart: boolean | null;
  finale: boolean | null;
}

export interface ComparaisonEvaluations {
  depart: ScoreEvaluation | null;
  finale: ScoreEvaluation | null;
  /** Une ligne par question, dans l'ordre des questions de départ. */
  notions: ComparaisonNotion[];
}

/**
 * Comparaison pour le bilan final, notion par notion. Une notion qui revient
 * plusieurs fois est appariée dans l'ordre : la 1re question de départ sur
 * cette notion avec la 1re question finale sur cette notion, et ainsi de suite.
 */
export function comparerEvaluations(suivi: Suivi): ComparaisonEvaluations {
  const passee = (moment: MomentEvaluation) => {
    const e = suivi.journal.find((x) => x.type === "evaluation" && x.moment === moment);
    return e?.type === "evaluation" ? e.resultats : null;
  };
  const score = (r: boolean[] | null): ScoreEvaluation | null =>
    r ? { bonnes: r.filter(Boolean).length, total: r.length } : null;

  const rDepart = passee("depart");
  const rFinale = passee("finale");
  const qFinale = questionsEvaluation(suivi, "finale");
  const prises = new Set<number>();
  const notions = questionsEvaluation(suivi, "depart").map((q, i) => {
    const j = qFinale.findIndex((f, k) => !prises.has(k) && f.notion === q.notion);
    if (j >= 0) prises.add(j);
    return {
      notion: q.notion,
      depart: rDepart ? (rDepart[i] ?? null) : null,
      finale: rFinale && j >= 0 ? (rFinale[j] ?? null) : null,
    };
  });
  return { depart: score(rDepart), finale: score(rFinale), notions };
}
