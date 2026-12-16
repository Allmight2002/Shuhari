import { describe, expect, it } from "vitest";
import {
  bilanEvaluation,
  evaluationAPasser,
  evaluationPassee,
  evaluationProposee,
  lireMoment,
  marque,
  passer,
  phraseEvolution,
  raisonIndisponible,
  routeEvaluation,
  texteScore,
  transformationEvaluation,
  type BilanEvaluation,
} from "../app/src/logique/evaluation";
import { REGLAGES_PAR_DEFAUT, appliquer, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import {
  ajouterJours,
  calculerEtat,
  jourDe,
  questionsEvaluation,
  type Instant,
  type MomentEvaluation,
} from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Évaluations de départ et finale depuis l'application (lot A2) : quand la
 * carte les propose, l'enregistrement, le refus sans écriture, et la
 * comparaison notion par notion après la finale. Plan Python fictif du dépôt.
 */

const JOUR = "2026-12-17";
const depart = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));

/** Horloge fictive : un instant par appel, un jour plus tard à chaque fois, à 19 h. */
function horloge(debut = JOUR) {
  let n = 0;
  return {
    suivant: (): Instant => `${ajouterJours(debut, n++)}T19:00`,
    jour: () => ajouterJours(debut, Math.max(0, n - 1)),
  };
}

/** Réponses : toutes justes, ou toutes fausses. */
const justes = (p: Parcours, m: MomentEvaluation) => questionsEvaluation(p.suivi, m).map((q) => q.reponse);
const fausses = (p: Parcours, m: MomentEvaluation) =>
  questionsEvaluation(p.suivi, m).map((q) => (q.reponse + 1) % q.choix.length);

/** Mène le parcours jusqu'au bout : séances déclarées, épreuves réussies. */
function terminer(p: Parcours, h: ReturnType<typeof horloge>): Parcours {
  let q = p;
  for (let garde = 0; garde < 500; garde++) {
    if (calculerEtat(q.suivi, h.jour()).termine) return q;
    if (vueDuJour(q, h.jour()).peutAvancer) q = ok(avancer(q, h.suivant()));
    else q = { ...q, suivi: reussir(q.suivi, h.suivant()) };
  }
  throw new Error("parcours non terminé");
}

describe("EV-A1 · évaluation de départ proposée, jamais imposée", () => {
  it("proposée au début du parcours, avec les 10 questions du plan", () => {
    const p = depart();
    const e = evaluationProposee(p, JOUR);
    expect(e?.moment).toBe("depart");
    expect(e?.questions).toHaveLength(10);
    expect(evaluationAPasser(p, "finale", JOUR)).toBeNull();
  });

  it("on avance sans la passer ; après la première séance, elle n'est plus proposée", () => {
    const h = horloge();
    const p = depart();
    expect(vueDuJour(p, JOUR).peutAvancer).toBe(true);
    const apres = ok(avancer(p, h.suivant()));
    expect(evaluationProposee(apres, h.jour())).toBeNull();
    expect(raisonIndisponible(apres, "depart")).toContain("facultative");
    const refus = passer(apres, h.suivant(), "depart", justes(apres, "depart"));
    expect(refus.ok).toBe(false);
  });

  it("enregistrée une fois, sans rien changer d'autre au parcours", () => {
    const p = depart();
    const quand: Instant = `${JOUR}T10:00`;
    const r = ok(passer(p, quand, "depart", fausses(p, "depart")));
    expect(r.bilan.moment).toBe("depart");
    expect(r.bilan.score).toEqual({ bonnes: 0, total: 10 });
    expect(r.bilan.comparaison.finale).toBeNull();
    expect(r.parcours.suivi.journal.at(-1)).toMatchObject({ type: "evaluation", moment: "depart" });
    expect(evaluationPassee(r.parcours, "depart")).toBe(true);
    // Aucun jalon, aucune position : l'étape et la séance proposées restent les mêmes.
    const avant = vueDuJour(p, JOUR);
    const ensuite = vueDuJour(r.parcours, JOUR);
    expect(ensuite.etape).toEqual(avant.etape);
    expect(ensuite.prochaineSeance).toEqual(avant.prochaineSeance);
    expect(ensuite.peutAvancer).toBe(true);
    // Plus proposée, et une seconde fois est refusée.
    expect(evaluationProposee(r.parcours, JOUR)).toBeNull();
    expect(passer(r.parcours, `${JOUR}T11:00`, "depart", justes(p, "depart"))).toMatchObject({ ok: false });
    expect(bilanEvaluation(r.parcours, "depart")?.score).toEqual({ bonnes: 0, total: 10 });
  });

  it("réponses incomplètes : refus sans écriture", () => {
    const p = depart();
    const r = passer(p, `${JOUR}T10:00`, "depart", justes(p, "depart").slice(1));
    expect(r).toEqual({ ok: false, erreur: expect.stringContaining("manque une réponse") });
  });
});

describe("EV-A2 · évaluation finale et comparaison", () => {
  it("proposée seulement quand tous les jalons sont validés", () => {
    const h = horloge();
    const p0 = ok(passer(depart(), `${JOUR}T10:00`, "depart", fausses(depart(), "depart"))).parcours;
    const p = terminer(p0, h);
    expect(raisonIndisponible(p0, "finale")).toContain("jalons");
    const e = evaluationProposee(p, h.jour());
    expect(e?.moment).toBe("finale");
    expect(e?.questions).toHaveLength(10);
  });

  it("après la finale : score de départ, score final, comparaison notion par notion", () => {
    const h = horloge();
    const p0 = ok(passer(depart(), `${JOUR}T10:00`, "depart", fausses(depart(), "depart"))).parcours;
    const p = terminer(p0, h);
    const r = ok(passer(p, h.suivant(), "finale", justes(p, "finale")));
    const c = r.bilan.comparaison;
    expect(r.bilan.score).toEqual({ bonnes: 10, total: 10 });
    expect(c.depart).toEqual({ bonnes: 0, total: 10 });
    expect(c.finale).toEqual({ bonnes: 10, total: 10 });
    expect(c.notions).toHaveLength(10);
    expect(c.notions.every((n) => n.depart === false && n.finale === true)).toBe(true);
    expect(c.notions.map((n) => n.notion)).toEqual(questionsEvaluation(p.suivi, "depart").map((q) => q.notion));
    expect(texteScore(c.depart)).toBe("0 sur 10");
    expect(phraseEvolution(c)).toContain("progressé");
    expect(evaluationProposee(r.parcours, jourDe(r.parcours.suivi.journal.at(-1)!.quand))).toBeNull();
    expect(bilanEvaluation(r.parcours, "finale")?.comparaison).toEqual(c);
  });

  it("finale sans départ : la comparaison le dit", () => {
    const h = horloge();
    const p = terminer(depart(), h);
    const r = ok(passer(p, h.suivant(), "finale", fausses(p, "finale")));
    expect(r.bilan.comparaison.depart).toBeNull();
    expect(texteScore(r.bilan.comparaison.depart)).toBe("non passée");
    expect(r.bilan.comparaison.notions.every((n) => n.depart === null && n.finale === false)).toBe(true);
    expect(phraseEvolution(r.bilan.comparaison)).toBeNull();
    expect(marque(null)).toBe("—");
  });
});

describe("EV-A3 · transformation pour modifier()", () => {
  it("un refus ne transmet rien et ne change rien ; une réussite transmet le bilan", () => {
    const h = horloge();
    const p = ok(avancer(depart(), h.suivant()));
    const recus: BilanEvaluation[] = [];
    const refus = appliquer(p, transformationEvaluation("depart", justes(p, "depart"), (b) => recus.push(b)), h.suivant());
    expect(refus.ok).toBe(false);
    expect(recus).toHaveLength(0);

    const q = depart();
    const accepte = appliquer(q, transformationEvaluation("depart", justes(q, "depart"), (b) => recus.push(b)), `${JOUR}T10:00`);
    expect(accepte.ok).toBe(true);
    expect(recus).toHaveLength(1);
    expect(recus[0]?.score).toEqual({ bonnes: 10, total: 10 });
  });
});

describe("EV-A4 · paramètre de route", () => {
  it("lit « depart » et « finale », refuse le reste", () => {
    expect(lireMoment("depart")).toBe("depart");
    expect(lireMoment(["finale"])).toBe("finale");
    expect(lireMoment("départ")).toBeNull();
    expect(lireMoment(undefined)).toBeNull();
    expect(routeEvaluation("finale")).toBe("/evaluation?moment=finale");
  });
});
