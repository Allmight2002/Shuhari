import { describe, expect, it } from "vitest";
import {
  calculerEtat,
  declarerSeance,
  demarrerSuivi,
  enregistrerRevision,
  noterMessage,
  passerEpreuve,
  refuserReplanification,
} from "../src/index.js";
import { avancer, bonneReponse, copie, mauvaiseReponse, ok, planTest, reussir, suiviTest } from "./outils.js";

function etapeCourante(s: ReturnType<typeof suiviTest>, jour: string) {
  const e = calculerEtat(s, jour).etapeCourante;
  if (!e) throw new Error("aucune étape");
  return e.etape;
}

describe("A1 · démarrage du suivi", () => {
  it("démarre avec un journal vide à une date antérieure au premier jalon", () => {
    const r = demarrerSuivi(planTest(), "2027-01-04");
    expect(r.ok && r.valeur.journal).toEqual([]);
  });
  it("refuse une date invalide, ou à partir du premier jalon", () => {
    expect(demarrerSuivi(planTest(), "2027-02-30")).toEqual({ ok: false, erreur: "date_invalide" });
    expect(demarrerSuivi(planTest(), "2027-01-05")).toEqual({ ok: false, erreur: "date_invalide" });
  });
});

describe("A2 · journal : dates, ordre et immuabilité", () => {
  it("refuse un instant invalide", () => {
    expect(declarerSeance(suiviTest(), "2027-01-02 19:00")).toEqual({ ok: false, erreur: "date_invalide" });
  });
  it("refuse un événement avant le départ", () => {
    expect(declarerSeance(suiviTest(), "2026-12-31T19:00")).toEqual({ ok: false, erreur: "avant_le_depart" });
  });
  it("refuse un événement antérieur au dernier du journal ; le même instant est accepté", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    expect(declarerSeance(s, "2027-01-02T18:59")).toEqual({ ok: false, erreur: "ordre_chronologique" });
    expect(declarerSeance(s, "2027-01-02T19:00").ok).toBe(true);
  });
  it("une action ne modifie jamais le suivi reçu", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    const avant = copie(s);
    ok(declarerSeance(s, "2027-01-03T19:00"));
    declarerSeance(s, "2027-01-01T19:00"); // refusée
    ok(noterMessage(s, "2027-01-03T19:00", "ensemble", 0));
    expect(s).toEqual(avant);
  });
});

describe("A3 · déclaration de séance (« J'ai avancé »)", () => {
  it("fait avancer l'utilisateur d'une séance et garde la note facultative", () => {
    const s = ok(declarerSeance(suiviTest(), "2027-01-02T19:00", "difficile"));
    expect(s.journal).toEqual([{ type: "seance", quand: "2027-01-02T19:00", note: "difficile" }]);
    expect(calculerEtat(s, "2027-01-02").seancesUtilisateur).toBe(1);
  });
  it("refusée tant que l'épreuve de l'étape n'est pas réussie", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    expect(declarerSeance(s, "2027-01-04T19:00")).toEqual({ ok: false, erreur: "epreuve_requise" });
    const apres = reussir(s, "2027-01-04T19:00");
    expect(declarerSeance(apres, "2027-01-04T19:30").ok).toBe(true);
  });
  it("refusée une fois le parcours terminé", () => {
    const plan = planTest();
    plan.competences = [{ ...plan.competences[0]!, etapes: [plan.competences[0]!.etapes[0]!] }];
    let s = avancer(suiviTest(plan), "2027-01-02T19:00", "2027-01-03T19:00");
    s = reussir(s, "2027-01-03T19:30");
    expect(declarerSeance(s, "2027-01-04T19:00")).toEqual({ ok: false, erreur: "parcours_termine" });
  });
});

describe("A4 · passage d'épreuve", () => {
  it("indisponible tant que toutes les séances de l'étape ne sont pas déclarées", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    const r = passerEpreuve(s, "2027-01-02T20:00", bonneReponse(etapeCourante(s, "2027-01-02")));
    expect(r).toEqual({ ok: false, erreur: "epreuve_indisponible" });
  });
  it("une réussite valide le jalon de l'étape en cours", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    const r = ok(passerEpreuve(s, "2027-01-03T20:00", bonneReponse(etapeCourante(s, "2027-01-03"))));
    expect(r.evaluation.reussie).toBe(true);
    expect(r.suivi.journal.at(-1)).toEqual({ type: "epreuve", quand: "2027-01-03T20:00", etape: 0, reussie: true });
    expect(calculerEtat(r.suivi, "2027-01-03").jalonsValides).toBe(1);
  });
  it("un échec n'a aucune pénalité : positions inchangées, notions à revoir, nouvelle tentative possible", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    const etape = etapeCourante(s, "2027-01-03");
    const avant = calculerEtat(s, "2027-01-04");
    const r = ok(passerEpreuve(s, "2027-01-03T20:00", mauvaiseReponse(etape)));
    expect(r.evaluation.reussie).toBe(false);
    expect(r.evaluation.notionsARevoir).toEqual(["variables", "affichage"]);
    const apres = calculerEtat(r.suivi, "2027-01-04");
    expect([apres.seancesUtilisateur, apres.seancesCompagnon, apres.jalonsValides]).toEqual([
      avant.seancesUtilisateur,
      avant.seancesCompagnon,
      0,
    ]);
    expect(apres.epreuveDisponible).toBe(true);
    expect(ok(passerEpreuve(r.suivi, "2027-01-04T19:00", bonneReponse(etape, 1))).evaluation.reussie).toBe(true);
  });
  it("la nouvelle tentative pose d'autres questions : les bonnes réponses de la première ne suffisent plus", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    const etape = etapeCourante(s, "2027-01-03");
    const r = ok(passerEpreuve(s, "2027-01-03T20:00", mauvaiseReponse(etape, 0)));
    expect(ok(passerEpreuve(r.suivi, "2027-01-04T19:00", bonneReponse(etape, 0))).evaluation.reussie).toBe(false);
  });
  it("refusée sans rien écrire si le nombre de réponses ou le type ne correspond pas à l'épreuve", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    for (const reponse of [
      { type: "quiz" as const, reponses: [0] },
      { type: "quiz" as const, reponses: [0, 2, 1] },
      { type: "auto" as const, reussie: true },
    ]) {
      expect(passerEpreuve(s, "2027-01-03T20:00", reponse)).toEqual({ ok: false, erreur: "reponses_invalides" });
    }
  });
});

describe("A5 · révision", () => {
  function avecNotions() {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    return reussir(s, "2027-01-03T19:30");
  }
  it("refusée pour une notion qui n'est pas dans la file de révision", () => {
    expect(enregistrerRevision(suiviTest(), "2027-01-02T19:00", "variables", true)).toEqual({
      ok: false,
      erreur: "notion_inconnue",
    });
    expect(enregistrerRevision(avecNotions(), "2027-01-04T19:00", "boucles", true)).toEqual({
      ok: false,
      erreur: "notion_inconnue",
    });
  });
  it("ne fait avancer ni l'utilisateur ni le compagnon", () => {
    const s = avecNotions();
    const avant = calculerEtat(s, "2027-01-08");
    let r = ok(enregistrerRevision(s, "2027-01-04T19:00", "variables", true));
    r = ok(enregistrerRevision(r, "2027-01-05T19:00", "affichage", false));
    const apres = calculerEtat(r, "2027-01-08");
    expect([apres.seancesUtilisateur, apres.seancesCompagnon, apres.jalonsValides]).toEqual([
      avant.seancesUtilisateur,
      avant.seancesCompagnon,
      avant.jalonsValides,
    ]);
  });
});

describe("A6 · messages et refus de replanification", () => {
  it("sont notés dans le journal", () => {
    let s = ok(noterMessage(suiviTest(), "2027-01-02T19:00", "ensemble", 1));
    s = ok(refuserReplanification(s, "2027-01-02T19:10"));
    expect(s.journal).toEqual([
      { type: "message", quand: "2027-01-02T19:00", cle: "ensemble", variante: 1 },
      { type: "replanification_refusee", quand: "2027-01-02T19:10" },
    ]);
  });
});
