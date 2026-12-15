import { describe, expect, it } from "vitest";
import { SEUILS, enregistrerRevision, fileDeRevision, questionsPourNotion, revisionsDues } from "../src/index.js";
import { avancer, echouer, ok, planTest, reussir, suiviTest } from "./outils.js";

function etape1Validee(quand = "2027-01-03T19:30") {
  return reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), quand);
}

describe("R1 · entrée dans la file", () => {
  it("les notions d'une étape entrent dans la file quand son jalon est validé, au niveau 0", () => {
    expect(fileDeRevision(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"))).toEqual([]);
    expect(fileDeRevision(etape1Validee())).toEqual([
      { notion: "variables", niveau: 0, derniere: "2027-01-03", echeance: "2027-01-04" },
      { notion: "affichage", niveau: 0, derniere: "2027-01-03", echeance: "2027-01-04" },
    ]);
  });
  it("une épreuve échouée n'ajoute rien", () => {
    const s = echouer(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
    expect(fileDeRevision(s)).toEqual([]);
  });
  it("une notion déjà dans la file garde son niveau si une autre étape la reprend", () => {
    const plan = planTest();
    plan.competences[0]!.etapes[1]!.notions.push("variables");
    let s = reussir(avancer(suiviTest(plan), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
    s = ok(enregistrerRevision(s, "2027-01-04T19:00", "variables", true));
    s = avancer(s, "2027-01-05T19:00", "2027-01-06T19:00", "2027-01-07T19:00", "2027-01-08T19:00");
    s = reussir(s, "2027-01-08T19:30");
    expect(fileDeRevision(s).find((c) => c.notion === "variables")?.niveau).toBe(1);
  });
});

describe("R2 · intervalles croissants", () => {
  it("une révision réussie allonge l'intervalle : 1, 3, 7, 14, 30 puis 60 jours au plus", () => {
    expect(SEUILS.intervallesRevision).toEqual([1, 3, 7, 14, 30, 60]);
    let s = etape1Validee();
    let jour = "2027-01-04";
    const attendus = [3, 7, 14, 30, 60, 60];
    for (const [i, intervalle] of attendus.entries()) {
      const quand = `${jour}T19:00`;
      s = ok(enregistrerRevision(s, quand, "variables", true));
      const carte = fileDeRevision(s).find((c) => c.notion === "variables")!;
      expect(carte.niveau).toBe(Math.min(i + 1, 5));
      expect(carte.derniere).toBe(jour);
      expect(carte.echeance).toBe(
        new Date(Date.parse(`${jour}T00:00:00Z`) + intervalle * 86_400_000).toISOString().slice(0, 10),
      );
      jour = carte.echeance;
    }
  });
  it("une révision ratée raccourcit l'intervalle, sans descendre sous le niveau 0", () => {
    let s = etape1Validee();
    s = ok(enregistrerRevision(s, "2027-01-04T19:00", "variables", true)); // niveau 1
    s = ok(enregistrerRevision(s, "2027-01-07T19:00", "variables", true)); // niveau 2
    s = ok(enregistrerRevision(s, "2027-01-14T19:00", "variables", false)); // niveau 1
    expect(fileDeRevision(s).find((c) => c.notion === "variables")).toEqual({
      notion: "variables",
      niveau: 1,
      derniere: "2027-01-14",
      echeance: "2027-01-17",
    });
    s = ok(enregistrerRevision(s, "2027-01-17T19:00", "variables", false)); // niveau 0
    s = ok(enregistrerRevision(s, "2027-01-18T19:00", "variables", false)); // reste à 0
    expect(fileDeRevision(s).find((c) => c.notion === "variables")?.niveau).toBe(0);
  });
});

describe("R3 · révisions dues", () => {
  it("seulement les notions arrivées à échéance, de la plus en retard à la moins en retard, puis par nom", () => {
    let s = etape1Validee();
    expect(revisionsDues(s, "2027-01-03")).toEqual([]);
    expect(revisionsDues(s, "2027-01-04").map((c) => c.notion)).toEqual(["affichage", "variables"]);
    s = ok(enregistrerRevision(s, "2027-01-04T19:00", "affichage", false)); // échéance 01-05
    expect(revisionsDues(s, "2027-01-05").map((c) => c.notion)).toEqual(["variables", "affichage"]);
  });
});

describe("R4 · contenu d'une révision", () => {
  it("reprend les questions de quiz du plan sur la notion", () => {
    const questions = questionsPourNotion(planTest(), "variables");
    expect(questions).toHaveLength(3);
    expect(questions.every((q) => q.notion === "variables")).toBe(true);
    expect(questionsPourNotion(planTest(), "inconnue")).toEqual([]);
  });
});
