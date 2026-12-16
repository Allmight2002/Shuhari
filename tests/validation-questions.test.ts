import { describe, expect, it } from "vitest";
import { validerPlanAvecCatalogue } from "../src/index.js";
import { catalogueTest, copie, planDonnees, planTest } from "./outils.js";

function erreurs(modifier: (p: Record<string, any>) => void): string[] {
  const p = copie(planTest()) as unknown as Record<string, any>;
  modifier(p);
  const r = validerPlanAvecCatalogue(p, catalogueTest());
  return r.ok ? [] : r.erreur;
}
const quiz = (p: Record<string, any>) => p["competences"][0]["etapes"][0]["jalon"]["epreuve"];
const q = (notion: string, question: string) => ({ notion, niveau: "prediction", question, choix: ["a", "b"], reponse: 0 });
const evaluation = () => ({
  depart: [q("variables", "D1"), q("conditions", "D2")],
  finale: [q("conditions", "F1"), q("variables", "F2")],
});

describe("V11 · questions des quiz", () => {
  it("chaque question indique son niveau : compréhension, prédiction ou application", () => {
    expect(erreurs((p) => delete quiz(p).questions[0].niveau)[0]).toMatch(/questions\[0\]\.niveau/);
    expect(erreurs((p) => (quiz(p).questions[0].niveau = "memoire"))[0]).toMatch(/questions\[0\]\.niveau/);
  });
  it("au plus 3 choix : une question se répond depuis une notification", () => {
    expect(erreurs((p) => (quiz(p).questions[0].choix = ["a", "b", "c", "d"]))[0]).toMatch(/choix : entre 2 et 3/);
  });
  it("au moins 2 questions par notion de l'étape, pour varier les tentatives", () => {
    const e = erreurs((p) => (quiz(p).questions = quiz(p).questions.filter((x: { notion: string }) => x.notion === "variables")));
    expect(e).toEqual([
      "competences[0].etapes[0].jalon.epreuve.questions : au moins 2 questions attendues pour « affichage »",
    ]);
  });
});

describe("V12 · échéance", () => {
  it("« fixe » ou « souple », facultative", () => {
    expect(erreurs((p) => (p["echeance"] = "fixe"))).toEqual([]);
    expect(erreurs((p) => (p["echeance"] = "souple"))).toEqual([]);
    expect(erreurs((p) => (p["echeance"] = "jamais"))).toEqual(["plan.echeance : « fixe » ou « souple » attendu"]);
  });
});

describe("V13 · évaluations de départ et finale", () => {
  it("facultatives ; valides sur des notions du plan", () => {
    expect(erreurs((p) => (p["evaluation"] = evaluation()))).toEqual([]);
  });
  it("1 à 10 questions de chaque côté", () => {
    expect(erreurs((p) => (p["evaluation"] = { ...evaluation(), depart: [] }))).toContain(
      "plan.evaluation.depart : entre 1 et 10 questions attendues",
    );
    const onze = Array.from({ length: 11 }, (_, i) => q("variables", `Q${i}`));
    expect(erreurs((p) => (p["evaluation"] = { depart: onze, finale: onze }))).toContain(
      "plan.evaluation.finale : entre 1 et 10 questions attendues",
    );
  });
  it("chaque question est valide et porte sur une notion du plan", () => {
    expect(erreurs((p) => (p["evaluation"] = { ...evaluation(), depart: [q("inconnue", "D1"), q("conditions", "D2")] }))).toContain(
      "plan.evaluation.depart[0].notion : doit être une des notions de l'étape",
    );
  });
  it("les mêmes notions des deux côtés, sans reprendre une question de départ", () => {
    expect(erreurs((p) => (p["evaluation"] = { ...evaluation(), finale: [q("conditions", "F1"), q("conditions", "F2")] }))).toContain(
      "plan.evaluation : départ et finale doivent porter sur les mêmes notions",
    );
    expect(erreurs((p) => (p["evaluation"] = { ...evaluation(), finale: [q("conditions", "F1"), q("variables", "D1")] }))).toContain(
      "plan.evaluation.finale[1].question : ne doit pas reprendre une question de départ",
    );
  });
});

describe("V14 · plan Python du dépôt", () => {
  const plan = planDonnees() as any;
  const questions = plan.competences.flatMap((c: any) => c.etapes.flatMap((e: any) => e.jalon.epreuve.questions ?? []));
  it("a une évaluation de départ et une finale de 10 questions, et une échéance souple", () => {
    expect([plan.evaluation.depart.length, plan.evaluation.finale.length, plan.echeance]).toEqual([10, 10, "souple"]);
  });
  it("utilise les trois niveaux de question", () => {
    const niveaux = new Set(questions.map((x: any) => x.niveau));
    expect([...niveaux].sort()).toEqual(["application", "comprehension", "prediction"]);
  });
  it("répartit la bonne réponse sur les trois positions", () => {
    const positions = new Set(questions.map((x: any) => x.reponse));
    expect(positions.size).toBe(3);
  });
});
