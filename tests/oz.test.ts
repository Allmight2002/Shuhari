import { describe, expect, it } from "vitest";
import { type Plan, calculerEtat } from "../src/index.js";
import {
  type Testeur,
  bilanEnTexte,
  creerTesteur,
  decalerPlan,
  epreuve,
  evaluation,
  idValide,
  lireReponses,
  planEnTexte,
  questionsEpreuve,
  rapportDuJour,
  refuser,
  replanifier,
  revision,
  seance,
} from "../outils/oz/commandes.js";
import { REGLAGES, TEXTES, copie, planDonnees, planTest } from "./outils.js";

const plan = () => planDonnees() as Plan;

function exiger<T>(r: { ok: true; valeur: T } | { ok: false; erreur: string }): T {
  if (!r.ok) throw new Error(r.erreur);
  return r.valeur;
}

/** Testeur fictif sur le plan Python, départ le 11 janvier 2027 (plan écrit pour le 4). */
function testeur(options: Partial<{ registre: "sobre"; echeance: "fixe" }> = {}): Testeur {
  return exiger(
    creerTesteur("awa", "Awa", plan(), "2027-01-11", {
      departDuPlan: "2027-01-04",
      reglages: { ...REGLAGES, ...(options.registre ? { registre: options.registre } : {}) },
      ...(options.echeance ? { echeance: options.echeance } : {}),
    }),
  );
}

/** Les 5 séances de l'étape 1 (épreuve « sortie »). */
function etape1Faite(): Testeur {
  let t = testeur();
  for (const j of [12, 13, 14, 15, 16]) t = exiger(seance(t, `2027-01-${j}T19:00`));
  return t;
}

describe("OZ1 · création d'un testeur", () => {
  it("décale tout le plan vers la date de départ du testeur", () => {
    const t = testeur();
    expect(t.suivi.dateDebut).toBe("2027-01-11");
    expect(t.suivi.plan.date_cible).toBe("2027-04-24"); // 2027-04-17 + 7 jours
    expect(decalerPlan(planTest(), 7).competences[0]!.etapes[0]!.jalon.date).toBe("2027-01-12");
  });
  it("peut fixer l'échéance et refuse un identifiant qui ne ferait pas un nom de fichier sûr", () => {
    expect(testeur({ echeance: "fixe" }).suivi.plan.echeance).toBe("fixe");
    for (const id of ["Awa", "a/b", "", "a b"]) expect(idValide(id), id).toBe(false);
    expect(creerTesteur("../x", "X", plan(), "2027-01-11", { departDuPlan: "2027-01-04", reglages: REGLAGES }).ok).toBe(false);
  });
  it("ne modifie pas le plan reçu", () => {
    const p = plan();
    const avant = copie(p);
    creerTesteur("awa", "Awa", p, "2027-01-11", { departDuPlan: "2027-01-04", reglages: REGLAGES });
    expect(p).toEqual(avant);
  });
});

describe("OZ2 · saisies de l'animateur", () => {
  it("lit les réponses « 1,3,2 » en index à partir de 0, et refuse le reste", () => {
    expect(lireReponses("1,3,2")).toEqual([0, 2, 1]);
    expect(lireReponses(" 1 3 ;2 ")).toEqual([0, 2, 1]);
    for (const r of ["", "0,1", "a,b", "1,,x"]) expect(lireReponses(r), r).toBeNull();
  });
  it("traduit les refus du moteur en phrases claires, sans rien écrire", () => {
    const t = testeur();
    const r = seance(exiger(seance(t, "2027-01-12T19:00")), "2027-01-12T18:00");
    expect(r).toEqual({
      ok: false,
      erreur: "cette date est avant le dernier événement noté : les saisies doivent suivre l'ordre du temps",
    });
  });
  it("épreuve « sortie » : la sortie recopiée est comparée, et le message de réaction est donné et noté", () => {
    const echec = exiger(epreuve(etape1Faite(), "2027-01-16T20:00", "Bonjour", TEXTES));
    expect(echec.compteRendu).toContain("Épreuve non réussie : aucune pénalité.");
    expect(echec.compteRendu).toMatch(/Message à envoyer maintenant : « .+ »/);
    expect(echec.testeur.suivi.journal.at(-1)?.type).toBe("message");
    const ok = exiger(epreuve(echec.testeur, "2027-01-17T20:00", "Bonjour\nPython\n", TEXTES));
    expect(ok.compteRendu).toContain("Épreuve réussie : jalon validé.");
    expect(calculerEtat(ok.testeur.suivi, "2027-01-17").jalonsValides).toBe(1);
  });
  it("quiz : les questions de la tentative en cours s'affichent, numérotées comme les réponses attendues", () => {
    let t = exiger(epreuve(etape1Faite(), "2027-01-16T20:00", "Bonjour\nPython", TEXTES)).testeur;
    for (const j of [17, 18, 19]) t = exiger(seance(t, `2027-01-${j}T19:00`));
    const texte = questionsEpreuve(t, "2027-01-19")!;
    expect(texte).toContain("Épreuve du jalon 2 « Calculs et variables », tentative 1");
    expect(texte).toContain("1. Que vaut 2 + 3 * 4 ?\n   1) 20\n   2) 14\n   3) 24");
    expect(epreuve(t, "2027-01-19T20:00", "2,2", TEXTES)).toEqual({
      ok: false,
      erreur: "le nombre ou la forme des réponses ne correspond pas aux questions",
    });
    const r = exiger(epreuve(t, "2027-01-19T20:00", "2,2,1,2", TEXTES));
    expect(r.compteRendu).toContain("Score : 4 sur 4.");
  });
  it("évaluation, révision, replanification et refus passent par les règles du moteur", () => {
    const t = exiger(evaluation(testeur(), "2027-01-11T20:00", "depart", "1,3,2,3,2,1,3,2,1,3"));
    expect(bilanEnTexte(t, "2027-01-11")).toContain("Évaluation de départ : 10 sur 10");
    expect(revision(t, "2027-01-12T19:00", "print", true).ok).toBe(false); // notion pas encore validée
    expect(replanifier(t, "2027-01-12T19:00", "intensifier", 5)).toEqual({
      ok: false,
      erreur: "cette option ne correspond pas à l'échéance du plan",
    });
    expect(replanifier(t, "2027-01-12T19:00", "n'importe", 5).ok).toBe(false);
    expect(exiger(replanifier(t, "2027-01-12T19:00", "decaler", 7)).suivi.plan.date_cible).toBe("2027-05-01");
    expect(exiger(refuser(t, "2027-01-12T19:00")).suivi.journal.at(-1)?.type).toBe("replanification_refusee");
  });
});

describe("OZ3 · rapport du jour", () => {
  it("donne le message à envoyer, et ne le note qu'avec « noter »", () => {
    const t = testeur();
    const apercu = rapportDuJour(t, "2027-01-15T18:00", TEXTES, false);
    expect(apercu.texte).toMatch(/Message à envoyer : « .+ »/);
    expect(apercu.testeur.suivi.journal).toHaveLength(0);
    const note = rapportDuJour(t, "2027-01-15T18:00", TEXTES, true);
    expect(note.testeur.suivi.journal.at(-1)?.type).toBe("message");
    expect(rapportDuJour(note.testeur, "2027-01-15T19:00", TEXTES, false).texte).toContain(
      "Aucun message : un message a déjà été envoyé aujourd'hui.",
    );
  });
  it("explique l'absence de message hors de la plage horaire", () => {
    expect(rapportDuJour(testeur(), "2027-01-15T23:00", TEXTES, false).texte).toContain(
      "Aucun message : hors de la plage horaire 08:00-21:00.",
    );
  });
  it("signale l'évaluation de départ disponible et les questions d'épreuve à envoyer", () => {
    expect(rapportDuJour(testeur(), "2027-01-11T19:00", TEXTES, false).texte).toContain("Évaluation de départ disponible");
    expect(rapportDuJour(etape1Faite(), "2027-01-16T19:00", TEXTES, false).texte).toContain(
      "Épreuve du jalon 1 « Installer Python et lancer un programme », tentative 1",
    );
  });
  it("registre sobre : le message du jour n'est pas à la première personne", () => {
    const texte = rapportDuJour(testeur({ registre: "sobre" }), "2027-01-15T18:00", TEXTES, false).texte;
    const message = /Message à envoyer : « (.+) »/.exec(texte)?.[1] ?? "";
    expect(message).not.toBe("");
    expect(message).not.toMatch(/\b(je|j'|on)\b/);
  });
  it("date fixe : la proposition de replanification donne le rythme nécessaire", () => {
    let t = testeur({ echeance: "fixe" });
    // Une séance tous les 4 jours : le compagnon finit l'étape 1 et attend ; au 7e jour d'attente (01-29), proposition.
    for (const j of ["01-12", "01-16", "01-20", "01-24"]) t = exiger(seance(t, `2027-${j}T19:00`));
    expect(rapportDuJour(t, "2027-01-28T19:00", TEXTES, false).texte).not.toContain("Replanification proposée");
    const texte = rapportDuJour(t, "2027-01-29T19:00", TEXTES, false).texte;
    expect(texte).toContain("Replanification proposée : intensifier.");
    expect(texte).toMatch(/Rythme nécessaire pour tenir la date : \d+ séances par semaine/);
  });
});

describe("OZ4 · plan à envoyer", () => {
  it("liste les étapes datées et les séances numérotées", () => {
    const texte = planEnTexte(testeur());
    expect(texte).toContain("# Plan de Awa");
    expect(texte).toContain("Départ : 2027-01-11 · date visée : 2027-04-24");
    expect(texte).toMatch(/## Étape 1 : Installer Python et lancer un programme \(jalon le 2027-01-\d\d\)/);
    expect(texte).toContain("43. ");
  });
});
