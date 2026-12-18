import { describe, expect, it } from "vitest";
import {
  type Plan,
  type QuestionQuiz,
  type Suivi,
  calculerEtat,
  droitsCompetence,
  estReaction,
  etapesFigees,
  exporterJournal,
  importerJournal,
  indexerEtapes,
  modifierPlanAvantAdoption,
  modifierSuivi,
  validerPlanAvecCatalogue,
} from "../src/index.js";
import { REGLAGES, avancer, catalogueTest, copie, echouer, ok, planTest, reussir, suiviTest } from "./outils.js";

/**
 * Lot J9 : modifier son plan. Petit plan de tests/outils.ts, départ le 01-01, 4 séances par
 * semaine : étape 1 (2 séances, jalon 01-05), étape 2 (4, 01-13) dans la compétence A ;
 * étape 3 (3, 01-19), étape 4 (1, 01-21) dans la compétence B ; date visée 01-31.
 */

const DEPART = "2027-01-01";
const jalons = (p: Plan) => indexerEtapes(p).map((x) => x.etape.jalon.date);
const titres = (p: Plan) => indexerEtapes(p).map((x) => x.etape.titre);

function planValide(p: Plan) {
  const r = validerPlanAvecCatalogue(p, catalogueTest());
  expect(r.ok ? [] : r.erreur).toEqual([]);
}

/** Étape 1 validée le 01-03, une séance de l'étape 2 le 01-08 : l'étape 2 est commencée. */
function enCours(): Suivi {
  const s = reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
  return avancer(s, "2027-01-08T19:00");
}

/** Étape 1 validée, rien dans l'étape 2. */
function etape1Validee(): Suivi {
  return reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
}

/** Compétence A acquise (étapes 1 et 2 validées), rien dans l'étape 3. */
function competenceAAcquise(): Suivi {
  const s = etape1Validee();
  return reussir(avancer(s, "2027-01-04T19:00", "2027-01-05T19:00", "2027-01-06T19:00", "2027-01-07T19:00"), "2027-01-07T19:30");
}

function finir(s: Suivi): Suivi {
  let x = s;
  for (let jour = 10; ; jour += 1) {
    const quand = `2027-01-${String(jour).padStart(2, "0")}T19:00`;
    const etat = calculerEtat(x, quand.slice(0, 10));
    if (etat.termine) return x;
    x = etat.epreuveDisponible ? reussir(x, quand) : avancer(x, quand);
  }
}

const ajout = (competence: number, position: number, seances = 2) => ({
  action: "ajouter_etape" as const,
  competence,
  position,
  titre: "Étape ajoutée",
  notions: ["listes", "boucles"],
  seances,
});

describe("J9-1 · avant l'adoption", () => {
  it("renomme une étape sans toucher aux dates", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, { action: "renommer_etape", competence: 0, etape: 1, titre: "  Les   chaînes " }));
    expect(titres(p)).toEqual(["Étape 1", "Les chaînes", "Étape 3", "Étape 4"]);
    expect(jalons(p)).toEqual(jalons(planTest()));
    planValide(p);
  });

  it("ne modifie jamais le plan reçu", () => {
    const plan = planTest();
    const avant = copie(plan);
    ok(modifierPlanAvantAdoption(plan, DEPART, ajout(0, 1)));
    ok(modifierPlanAvantAdoption(plan, DEPART, { action: "retirer_etape", competence: 1, etape: 0 }));
    expect(plan).toEqual(avant);
  });

  it("ajoute une étape : séances, épreuve d'auto-évaluation, ressource de la séance précédente", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, ajout(0, 1)));
    const nouvelle = p.competences[0]!.etapes[1]!;
    expect(nouvelle.titre).toBe("Étape ajoutée");
    expect(nouvelle.notions).toEqual(["listes", "boucles"]);
    expect(nouvelle.seances.map((s) => s.titre)).toEqual(["Étape ajoutée (1/2)", "Étape ajoutée (2/2)"]);
    expect(nouvelle.seances.every((s) => s.ressource === "r1" && s.duree_min === 30)).toBe(true);
    expect(nouvelle.jalon.epreuve.type).toBe("production");
    expect(nouvelle.jalon.epreuve.consigne).toContain("listes, boucles");
    planValide(p);
  });

  it("après une séance sans ressource (lot J8), l'étape ajoutée n'en a pas non plus", () => {
    const plan = planTest();
    for (const s of plan.competences[0]!.etapes[0]!.seances) delete s.ressource;
    const p = ok(modifierPlanAvantAdoption(plan, DEPART, ajout(0, 1)));
    expect(p.competences[0]!.etapes[1]!.seances.every((s) => s.ressource === undefined && !("ressource" in s))).toBe(true);
    planValide(p);
  });

  it("l'étape ajoutée dure ceil(séances × 7 ÷ rythme) jours ; les jalons suivants reculent d'autant", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, ajout(0, 1)));
    // 2 séances à 4 par semaine : 4 jours après le jalon de l'étape 1.
    expect(jalons(p)).toEqual(["2027-01-05", "2027-01-09", "2027-01-17", "2027-01-23", "2027-01-25"]);
    expect(p.date_cible).toBe("2027-01-31");
  });

  it("au début du plan, l'étape part du jour de départ", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, ajout(0, 0)));
    expect(jalons(p)).toEqual(["2027-01-05", "2027-01-09", "2027-01-17", "2027-01-23", "2027-01-25"]);
    expect(titres(p)[0]).toBe("Étape ajoutée");
    expect(p.competences[0]!.etapes[0]!.seances[0]!.ressource).toBe("r1");
    planValide(p);
  });

  it("la date visée recule si l'étape ajoutée la dépasse (échéance souple)", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, ajout(1, 2, 20)));
    expect(jalons(p).at(-1)).toBe("2027-02-25");
    expect(p.date_cible).toBe("2027-02-25");
    planValide(p);
  });

  it("échéance fixe : l'ajout qui dépasserait la date visée est refusé", () => {
    const plan = { ...planTest(), echeance: "fixe" as const };
    expect(modifierPlanAvantAdoption(plan, DEPART, ajout(1, 2, 20))).toEqual({ ok: false, erreur: "date_fixe_depassee" });
    expect(modifierPlanAvantAdoption(plan, DEPART, ajout(1, 2, 2)).ok).toBe(true);
  });

  it("retire une étape : les jalons suivants avancent de sa durée, la date visée ne bouge pas", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, { action: "retirer_etape", competence: 0, etape: 1 }));
    expect(titres(p)).toEqual(["Étape 1", "Étape 3", "Étape 4"]);
    expect(jalons(p)).toEqual(["2027-01-05", "2027-01-11", "2027-01-13"]);
    expect(p.date_cible).toBe("2027-01-31");
    planValide(p);
  });

  it("retirer la première étape rend le temps depuis le départ", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, { action: "retirer_etape", competence: 0, etape: 0 }));
    expect(jalons(p)).toEqual(["2027-01-09", "2027-01-15", "2027-01-17"]);
    planValide(p);
  });

  it("une compétence garde au moins une étape", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, { action: "retirer_etape", competence: 1, etape: 1 }));
    expect(modifierPlanAvantAdoption(p, DEPART, { action: "retirer_etape", competence: 1, etape: 0 })).toEqual({
      ok: false,
      erreur: "competence_vide",
    });
  });

  it("renomme, ajoute et retire des capacités ; une au moins reste", () => {
    let p = ok(modifierPlanAvantAdoption(planTest(), DEPART, { action: "ajouter_capacite", competence: 0, texte: "Lire un programme" }));
    p = ok(modifierPlanAvantAdoption(p, DEPART, { action: "renommer_capacite", competence: 0, capacite: 0, texte: "Écrire un programme" }));
    expect(p.competences[0]!.capacites).toEqual(["Écrire un programme", "Lire un programme"]);
    p = ok(modifierPlanAvantAdoption(p, DEPART, { action: "retirer_capacite", competence: 0, capacite: 1 }));
    expect(p.competences[0]!.capacites).toEqual(["Écrire un programme"]);
    expect(modifierPlanAvantAdoption(p, DEPART, { action: "retirer_capacite", competence: 0, capacite: 0 })).toEqual({
      ok: false,
      erreur: "capacite_unique",
    });
    planValide(p);
  });

  it("refuse les textes vides ou trop longs et les places inexistantes", () => {
    const plan = planTest();
    expect(modifierPlanAvantAdoption(plan, DEPART, { action: "renommer_etape", competence: 0, etape: 0, titre: "   " })).toEqual({
      ok: false,
      erreur: "texte_invalide",
    });
    expect(modifierPlanAvantAdoption(plan, DEPART, { action: "renommer_etape", competence: 0, etape: 0, titre: "x".repeat(121) }).ok).toBe(false);
    expect(modifierPlanAvantAdoption(plan, DEPART, { ...ajout(0, 1), notions: [" ", ""] })).toEqual({ ok: false, erreur: "texte_invalide" });
    expect(modifierPlanAvantAdoption(plan, DEPART, { ...ajout(0, 1), seances: 0 })).toEqual({ ok: false, erreur: "valeur_invalide" });
    expect(modifierPlanAvantAdoption(plan, DEPART, { ...ajout(0, 1), seances: 21 })).toEqual({ ok: false, erreur: "valeur_invalide" });
    expect(modifierPlanAvantAdoption(plan, DEPART, ajout(0, 3))).toEqual({ ok: false, erreur: "position_invalide" });
    expect(modifierPlanAvantAdoption(plan, DEPART, ajout(2, 0))).toEqual({ ok: false, erreur: "position_invalide" });
    expect(modifierPlanAvantAdoption(plan, DEPART, { action: "retirer_etape", competence: 0, etape: 5 })).toEqual({
      ok: false,
      erreur: "position_invalide",
    });
    expect(modifierPlanAvantAdoption(plan, DEPART, { action: "ajouter_capacite", competence: 0, texte: "" })).toEqual({
      ok: false,
      erreur: "texte_invalide",
    });
  });

  it("les notions en double sont fusionnées", () => {
    const p = ok(modifierPlanAvantAdoption(planTest(), DEPART, { ...ajout(0, 2), notions: ["listes", " listes ", "boucles"] }));
    expect(p.competences[0]!.etapes[2]!.notions).toEqual(["listes", "boucles"]);
  });
});

describe("J9-2 · évaluations de départ et finale", () => {
  const q = (notion: string, n: number): QuestionQuiz => ({ notion, niveau: "comprehension", question: `${notion} ${n}`, choix: ["a", "b"], reponse: 0 });
  const avecEvaluation = (): Plan => ({
    ...planTest(),
    evaluation: { depart: [q("variables", 1), q("conditions", 1)], finale: [q("variables", 2), q("conditions", 2)] },
  });

  it("avant l'adoption, les questions d'une notion retirée du plan quittent les évaluations", () => {
    const p = ok(modifierPlanAvantAdoption(avecEvaluation(), DEPART, { action: "retirer_etape", competence: 1, etape: 0 }));
    expect(p.evaluation?.depart.map((x) => x.notion)).toEqual(["variables"]);
    expect(p.evaluation?.finale.map((x) => x.notion)).toEqual(["variables"]);
    planValide(p);
  });

  it("quand un côté se vide, les évaluations sont retirées", () => {
    const plan: Plan = { ...planTest(), evaluation: { depart: [q("conditions", 1)], finale: [q("conditions", 2)] } };
    const p = ok(modifierPlanAvantAdoption(plan, DEPART, { action: "retirer_etape", competence: 1, etape: 0 }));
    expect(p.evaluation).toBeUndefined();
  });

  it("après une évaluation passée, retirer une étape qui porte une de ses notions est refusé", () => {
    let s = suiviTest(avecEvaluation());
    s = { ...s, journal: [{ type: "evaluation", quand: "2027-01-01T10:00", moment: "depart", resultats: [true, false] }] };
    expect(modifierSuivi(s, "2027-01-02T10:00", { action: "retirer_etape", competence: 1, etape: 0 })).toEqual({
      ok: false,
      erreur: "notion_evaluee",
    });
    // Une étape sans notion évaluée se retire toujours.
    expect(modifierSuivi(s, "2027-01-02T10:00", { action: "retirer_etape", competence: 1, etape: 1 }).ok).toBe(true);
  });
});

describe("J9-3 · ce qui reste figé une fois commencé (J9-a)", () => {
  it("aucune étape figée au départ ; l'étape en cours se fige dès sa première séance", () => {
    expect(etapesFigees(suiviTest(), "2027-01-01")).toBe(0);
    expect(etapesFigees(avancer(suiviTest(), "2027-01-02T19:00"), "2027-01-02")).toBe(1);
    expect(etapesFigees(etape1Validee(), "2027-01-04")).toBe(1);
    expect(etapesFigees(enCours(), "2027-01-08")).toBe(2);
  });

  it("une épreuve tentée fige l'étape, même ratée", () => {
    const s = echouer(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
    expect(etapesFigees(s, "2027-01-04")).toBe(1);
  });

  it("parcours terminé : toutes les étapes sont figées", () => {
    expect(etapesFigees(finir(suiviTest()), "2027-02-01")).toBe(4);
  });

  it("une étape validée ou commencée se renomme, mais ne se retire pas", () => {
    const s = enCours();
    const r = ok(modifierSuivi(s, "2027-01-09T10:00", { action: "renommer_etape", competence: 0, etape: 0, titre: "Premiers pas" }));
    expect(titres(r.plan)[0]).toBe("Premiers pas");
    expect(modifierSuivi(s, "2027-01-09T10:00", { action: "retirer_etape", competence: 0, etape: 0 })).toEqual({ ok: false, erreur: "etape_figee" });
    expect(modifierSuivi(s, "2027-01-09T10:00", { action: "retirer_etape", competence: 0, etape: 1 })).toEqual({ ok: false, erreur: "etape_figee" });
  });

  it("aucune étape ne s'insère avant une étape figée", () => {
    const s = enCours();
    expect(modifierSuivi(s, "2027-01-09T10:00", ajout(0, 0))).toEqual({ ok: false, erreur: "etape_figee" });
    expect(modifierSuivi(s, "2027-01-09T10:00", ajout(0, 1))).toEqual({ ok: false, erreur: "etape_figee" });
    expect(modifierSuivi(s, "2027-01-09T10:00", ajout(0, 2)).ok).toBe(true);
  });

  it("l'étape en cours sans séance reste libre : elle se retire, une étape peut s'insérer avant", () => {
    const s = etape1Validee();
    const retrait = ok(modifierSuivi(s, "2027-01-04T10:00", { action: "retirer_etape", competence: 0, etape: 1 }));
    expect(titres(retrait.plan)).toEqual(["Étape 1", "Étape 3", "Étape 4"]);
    expect(calculerEtat(retrait, "2027-01-04").etapeCourante?.etape.titre).toBe("Étape 3");
    const insertion = ok(modifierSuivi(s, "2027-01-04T10:00", ajout(0, 1)));
    expect(calculerEtat(insertion, "2027-01-04").etapeCourante?.etape.titre).toBe("Étape ajoutée");
  });

  it("une compétence acquise ne reçoit plus d'étape, même après sa dernière étape", () => {
    const s = competenceAAcquise();
    expect(modifierSuivi(s, "2027-01-08T10:00", ajout(0, 2))).toEqual({ ok: false, erreur: "competence_acquise" });
    expect(modifierSuivi(s, "2027-01-08T10:00", ajout(1, 0)).ok).toBe(true);
  });

  it("les capacités restent modifiables, même dans une compétence acquise", () => {
    const s = competenceAAcquise();
    const r = ok(modifierSuivi(s, "2027-01-08T10:00", { action: "renommer_capacite", competence: 0, capacite: 0, texte: "Afficher du texte" }));
    expect(r.plan.competences[0]!.capacites).toEqual(["Afficher du texte"]);
  });

  it("droits par compétence pour l'écran", () => {
    const s = enCours();
    const plan = s.plan;
    expect(droitsCompetence(plan, 0, 2, 1)).toEqual({
      etapes: [
        { index: 0, figee: true, retrait: "etape_figee" },
        { index: 1, figee: true, retrait: "etape_figee" },
      ],
      insertionDes: 2,
    });
    expect(droitsCompetence(plan, 1, 2, 1)).toEqual({
      etapes: [
        { index: 2, figee: false, retrait: null },
        { index: 3, figee: false, retrait: null },
      ],
      insertionDes: 0,
    });
    expect(droitsCompetence(plan, 0, 2, 2).insertionDes).toBeNull();
    expect(droitsCompetence(plan, 0, 0, 0).insertionDes).toBe(0);
  });
});

describe("J9-4 · après l'adoption : journal et dates", () => {
  it("chaque modification est notée dans le journal, avec le texte concerné", () => {
    let s = enCours();
    s = ok(modifierSuivi(s, "2027-01-09T10:00", { action: "renommer_etape", competence: 0, etape: 0, titre: "Premiers pas" }));
    s = ok(modifierSuivi(s, "2027-01-09T10:01", { action: "retirer_etape", competence: 1, etape: 0 }));
    s = ok(modifierSuivi(s, "2027-01-09T10:02", ajout(0, 2)));
    s = ok(modifierSuivi(s, "2027-01-09T10:03", { action: "ajouter_capacite", competence: 1, texte: "Mener un projet" }));
    s = ok(modifierSuivi(s, "2027-01-09T10:04", { action: "retirer_capacite", competence: 1, capacite: 0 }));
    expect(s.journal.slice(-5)).toEqual([
      { type: "modification", quand: "2027-01-09T10:00", action: "renommer_etape", competence: 0, etape: 0, texte: "Premiers pas" },
      { type: "modification", quand: "2027-01-09T10:01", action: "retirer_etape", competence: 1, etape: 0, texte: "Étape 3" },
      { type: "modification", quand: "2027-01-09T10:02", action: "ajouter_etape", competence: 0, etape: 2, texte: "Étape ajoutée" },
      { type: "modification", quand: "2027-01-09T10:03", action: "ajouter_capacite", competence: 1, texte: "Mener un projet" },
      { type: "modification", quand: "2027-01-09T10:04", action: "retirer_capacite", competence: 1, capacite: 0, texte: "capacité B" },
    ]);
    expect(estReaction(s.journal.at(-1)!)).toBe(true);
    planValide(s.plan);
  });

  it("une modification refusée n'écrit rien ; l'instant suit les règles du journal", () => {
    const s = enCours();
    expect(modifierSuivi(s, "2027-01-07T10:00", ajout(1, 0))).toEqual({ ok: false, erreur: "ordre_chronologique" });
    expect(modifierSuivi(s, "2026-12-31T10:00", ajout(1, 0)).ok).toBe(false);
    expect(s.journal.some((e) => e.type === "modification")).toBe(false);
  });

  it("la progression ne bouge pas : séances, jalons validés, épreuve en cours", () => {
    const s = enCours();
    const avant = calculerEtat(s, "2027-01-09");
    const apres = calculerEtat(ok(modifierSuivi(s, "2027-01-09T10:00", ajout(1, 0))), "2027-01-09");
    expect(apres.seancesUtilisateur).toBe(avant.seancesUtilisateur);
    expect(apres.jalonsValides).toBe(avant.jalonsValides);
    expect(apres.etapeCourante?.etape.titre).toBe(avant.etapeCourante?.etape.titre);
    expect(apres.totalSeances).toBe(avant.totalSeances + 2);
  });

  it("une étape ajoutée en retard part d'aujourd'hui, pas d'un jalon passé", () => {
    const s = ok(modifierSuivi(enCours(), "2027-01-20T10:00", ajout(0, 2)));
    // Jalon de l'étape 2 le 01-13, aujourd'hui le 01-20 : l'étape ajoutée finit le 01-24.
    expect(jalons(s.plan)).toEqual(["2027-01-05", "2027-01-13", "2027-01-24", "2027-01-30", "2027-02-01"]);
    expect(s.plan.date_cible).toBe("2027-02-01");
  });

  it("une étape retirée rend son temps aux suivantes", () => {
    const s = ok(modifierSuivi(enCours(), "2027-01-09T10:00", { action: "retirer_etape", competence: 1, etape: 0 }));
    expect(jalons(s.plan)).toEqual(["2027-01-05", "2027-01-13", "2027-01-15"]);
  });

  it("le parcours modifié se termine normalement", () => {
    let s = ok(modifierSuivi(enCours(), "2027-01-09T10:00", ajout(0, 2)));
    s = ok(modifierSuivi(s, "2027-01-09T10:01", { action: "retirer_etape", competence: 1, etape: 1 }));
    const fin = finir(s);
    expect(calculerEtat(fin, "2027-02-10").termine).toBe(true);
    expect(fin.journal.filter((e) => e.type === "seance").length).toBe(2 + 4 + 2 + 3);
  });

  it("parcours terminé : renommer reste possible, retirer non", () => {
    const fin = finir(suiviTest());
    const quand = "2027-02-10T10:00";
    expect(modifierSuivi(fin, quand, { action: "renommer_etape", competence: 1, etape: 1, titre: "Le projet" }).ok).toBe(true);
    expect(modifierSuivi(fin, quand, { action: "retirer_etape", competence: 1, etape: 1 })).toEqual({ ok: false, erreur: "etape_figee" });
    expect(modifierSuivi(fin, quand, ajout(1, 2))).toEqual({ ok: false, erreur: "competence_acquise" });
  });
});

describe("J9-5 · sauvegarde", () => {
  it("un journal avec des modifications s'exporte et se relit à l'identique", () => {
    let s = ok(modifierSuivi(enCours(), "2027-01-09T10:00", ajout(0, 2)));
    s = ok(modifierSuivi(s, "2027-01-09T10:01", { action: "retirer_etape", competence: 1, etape: 0 }));
    s = ok(modifierSuivi(s, "2027-01-09T10:02", { action: "renommer_etape", competence: 0, etape: 0, titre: "Premiers pas" }));
    s = finir(s);
    const relu = ok(importerJournal(exporterJournal(s, REGLAGES, "2027-02-10T10:00"), catalogueTest()));
    expect(relu.suivi).toEqual(s);
  });

  it("une modification mal formée fait refuser le fichier", () => {
    const s = ok(modifierSuivi(enCours(), "2027-01-09T10:00", ajout(1, 0)));
    const brut = JSON.parse(exporterJournal(s, REGLAGES, "2027-01-10T10:00"));
    brut.suivi.journal.at(-1).action = "deplacer_etape";
    const r = importerJournal(JSON.stringify(brut), catalogueTest());
    expect(r.ok ? [] : r.erreur).toEqual([`suivi.journal[${s.journal.length - 1}] : action de modification inconnue`]);
    brut.suivi.journal.at(-1).action = "ajouter_etape";
    brut.suivi.journal.at(-1).texte = 3;
    expect(importerJournal(JSON.stringify(brut), catalogueTest()).ok).toBe(false);
  });

  it("une sauvegarde d'avant le lot J9 se relit toujours", () => {
    const s = enCours();
    expect(ok(importerJournal(exporterJournal(s, REGLAGES, "2027-01-10T10:00"), catalogueTest())).suivi).toEqual(s);
  });
});
