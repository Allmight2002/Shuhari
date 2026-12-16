import { describe, expect, it } from "vitest";
import {
  type Plan,
  type QuestionQuiz,
  type Suivi,
  calculerEtat,
  choisirMessageDuJour,
  comparerEvaluations,
  estActivite,
  estReaction,
  evaluationDisponible,
  passerEvaluation,
} from "../src/index.js";
import { REGLAGES, TEXTES, avancer, ok, planTest, reussir, suiviTest } from "./outils.js";

const q = (notion: string, texte: string, reponse: number): QuestionQuiz => ({
  notion,
  niveau: "prediction",
  question: texte,
  choix: ["a", "b", "c"],
  reponse,
});

/** Plan de test avec 3 questions de départ et 3 finales, sur les mêmes notions. */
function planEvalue(): Plan {
  const plan = planTest();
  plan.evaluation = {
    depart: [q("variables", "D1", 0), q("conditions", "D2", 1), q("variables", "D3", 2)],
    finale: [q("conditions", "F1", 2), q("variables", "F2", 0), q("variables", "F3", 1)],
  };
  return plan;
}

/** Parcours entier du plan de test, terminé le 01-11. */
function termine(depuis: Suivi = suiviTest(planEvalue())) {
  let s = reussir(avancer(depuis, "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
  s = reussir(avancer(s, "2027-01-04T19:00", "2027-01-05T19:00", "2027-01-06T19:00", "2027-01-07T19:00"), "2027-01-07T19:30");
  s = reussir(avancer(s, "2027-01-08T19:00", "2027-01-09T19:00", "2027-01-10T19:00"), "2027-01-10T19:30");
  return reussir(avancer(s, "2027-01-11T19:00"), "2027-01-11T19:30");
}

describe("EV1 · évaluation de départ", () => {
  it("disponible avant la première séance, une seule fois", () => {
    const s = suiviTest(planEvalue());
    expect(evaluationDisponible(s, "depart", "2027-01-01")).toBe(true);
    const apres = ok(passerEvaluation(s, "2027-01-01T20:00", "depart", [0, 1, 0]));
    expect(apres.journal.at(-1)).toEqual({
      type: "evaluation",
      quand: "2027-01-01T20:00",
      moment: "depart",
      resultats: [true, true, false],
    });
    expect(passerEvaluation(apres, "2027-01-01T21:00", "depart", [0, 1, 2])).toEqual({
      ok: false,
      erreur: "evaluation_indisponible",
    });
  });
  it("facultative : on peut avancer sans la passer, mais plus la passer après une séance", () => {
    const s = avancer(suiviTest(planEvalue()), "2027-01-02T19:00");
    expect(evaluationDisponible(s, "depart", "2027-01-02")).toBe(false);
    expect(passerEvaluation(s, "2027-01-02T20:00", "depart", [0, 1, 2])).toEqual({
      ok: false,
      erreur: "evaluation_indisponible",
    });
  });
  it("indisponible si le plan n'a pas d'évaluation", () => {
    expect(evaluationDisponible(suiviTest(), "depart", "2027-01-01")).toBe(false);
  });
  it("refuse un nombre de réponses différent du nombre de questions, sans rien écrire", () => {
    const s = suiviTest(planEvalue());
    expect(passerEvaluation(s, "2027-01-01T20:00", "depart", [0, 1])).toEqual({ ok: false, erreur: "reponses_invalides" });
    expect(passerEvaluation(s, "2027-01-01T20:00", "depart", [0, 1, 0.5])).toEqual({
      ok: false,
      erreur: "reponses_invalides",
    });
  });
  it("ne déplace ni l'utilisateur ni le compagnon, et ne compte pas comme activité ; c'est une réaction", () => {
    const s = suiviTest(planEvalue());
    const apres = ok(passerEvaluation(s, "2027-01-01T20:00", "depart", [0, 1, 2]));
    const [a, b] = [calculerEtat(s, "2027-01-06"), calculerEtat(apres, "2027-01-06")];
    expect([b.seancesUtilisateur, b.seancesCompagnon, b.jalonsValides, b.joursSansActivite]).toEqual([
      a.seancesUtilisateur,
      a.seancesCompagnon,
      a.jalonsValides,
      a.joursSansActivite,
    ]);
    const e = apres.journal.at(-1)!;
    expect([estActivite(e), estReaction(e)]).toEqual([false, true]);
  });
});

describe("EV2 · évaluation finale", () => {
  it("disponible seulement quand tous les jalons sont validés, une seule fois", () => {
    const s = termine();
    expect(evaluationDisponible(avancer(suiviTest(planEvalue()), "2027-01-02T19:00"), "finale", "2027-01-02")).toBe(false);
    expect(evaluationDisponible(s, "finale", "2027-01-12")).toBe(true);
    const apres = ok(passerEvaluation(s, "2027-01-12T20:00", "finale", [2, 0, 0]));
    expect(evaluationDisponible(apres, "finale", "2027-01-12")).toBe(false);
  });
  it("aucun message n'est envoyé pour la proposer : le parcours est terminé", () => {
    expect(choisirMessageDuJour(termine(), REGLAGES, "2027-01-12T09:00", TEXTES)).toBeNull();
  });
});

describe("EV3 · comparaison pour le bilan", () => {
  it("scores de départ et de fin, et une ligne par question de départ, appariée par notion dans l'ordre", () => {
    let s = ok(passerEvaluation(suiviTest(planEvalue()), "2027-01-01T20:00", "depart", [0, 0, 0]));
    s = ok(passerEvaluation(termine(s), "2027-01-12T20:00", "finale", [2, 0, 0]));
    expect(comparerEvaluations(s)).toEqual({
      depart: { bonnes: 1, total: 3 },
      finale: { bonnes: 2, total: 3 },
      notions: [
        { notion: "variables", depart: true, finale: true }, // D1 ↔ F2
        { notion: "conditions", depart: false, finale: true }, // D2 ↔ F1
        { notion: "variables", depart: false, finale: false }, // D3 ↔ F3
      ],
    });
  });
  it("null tant qu'une évaluation n'est pas passée ; liste vide sans évaluation dans le plan", () => {
    expect(comparerEvaluations(suiviTest(planEvalue()))).toEqual({
      depart: null,
      finale: null,
      notions: [
        { notion: "variables", depart: null, finale: null },
        { notion: "conditions", depart: null, finale: null },
        { notion: "variables", depart: null, finale: null },
      ],
    });
    expect(comparerEvaluations(suiviTest())).toEqual({ depart: null, finale: null, notions: [] });
  });
});

describe("M13 · registre sobre", () => {
  it("le registre sobre prend la série sans « je », le personnage garde son ton", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    const perso = choisirMessageDuJour(s, REGLAGES, "2027-01-03T09:00", TEXTES);
    const sobre = choisirMessageDuJour(s, { ...REGLAGES, registre: "sobre" }, "2027-01-03T09:00", TEXTES);
    expect(perso?.registre).toBe("personnage");
    expect(sobre?.registre).toBe("sobre");
    expect(sobre?.cle).toBe(perso?.cle);
    expect(sobre?.texte).not.toBe(perso?.texte);
    expect(sobre?.texte).not.toMatch(/\b(je|j'|on)\b/);
  });
});
