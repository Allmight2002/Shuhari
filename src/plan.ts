import { ajouterJours } from "./dates.js";
import type { Etape, Plan, QuestionQuiz } from "./types.js";

/** Une étape avec sa place dans le parcours, comptée en séances. */
export interface EtapeIndexee {
  /** Index global de l'étape, à partir de 0, toutes compétences confondues. */
  index: number;
  /** Index de sa compétence. */
  competence: number;
  etape: Etape;
  /** Séances du plan avant cette étape. */
  debut: number;
  /** Séances du plan jusqu'à la fin de cette étape (debut + nombre de séances). */
  fin: number;
}

export function indexerEtapes(plan: Plan): EtapeIndexee[] {
  const resultat: EtapeIndexee[] = [];
  let cumul = 0;
  plan.competences.forEach((competence, ic) => {
    for (const etape of competence.etapes) {
      const debut = cumul;
      cumul += etape.seances.length;
      resultat.push({ index: resultat.length, competence: ic, etape, debut, fin: cumul });
    }
  });
  return resultat;
}

export function totalSeances(plan: Plan): number {
  return plan.competences.reduce(
    (somme, c) => somme + c.etapes.reduce((s, e) => s + e.seances.length, 0),
    0,
  );
}

/** Nombre de compétences entièrement acquises quand `jalonsValides` étapes sont validées. */
export function competencesAcquises(plan: Plan, jalonsValides: number): number {
  let etapesVues = 0;
  let acquises = 0;
  for (const competence of plan.competences) {
    etapesVues += competence.etapes.length;
    if (etapesVues <= jalonsValides) acquises += 1;
  }
  return acquises;
}

/** Questions de quiz du plan qui vérifient une notion : base des révisions. */
export function questionsPourNotion(plan: Plan, notion: string): QuestionQuiz[] {
  const questions: QuestionQuiz[] = [];
  for (const { etape } of indexerEtapes(plan)) {
    for (const q of etape.jalon.epreuve.questions ?? []) {
      if (q.notion === notion) questions.push(q);
    }
  }
  return questions;
}

/**
 * Décale toutes les dates du plan (jalons et date visée) de `jours` jours,
 * sans modifier le plan reçu. Sert à dater un plan écrit pour un autre départ.
 */
export function decalerPlan(plan: Plan, jours: number): Plan {
  const copie = structuredClone(plan);
  for (const x of indexerEtapes(copie)) x.etape.jalon.date = ajouterJours(x.etape.jalon.date, jours);
  copie.date_cible = ajouterJours(copie.date_cible, jours);
  return copie;
}
