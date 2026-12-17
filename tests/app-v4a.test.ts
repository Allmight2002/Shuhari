import { describe, expect, it } from "vitest";
import type { BilanEpreuve } from "../app/src/logique/epreuve";
import {
  afficherEtapes,
  bonnesReponses,
  choisir,
  complet,
  decouperQuestion,
  estDerniere,
  etatInitial,
  introEvaluation,
  legendeQuestion,
  nombreQuestions,
  peutAvancer,
  phraseResultatEvaluation,
  precedente,
  reponsesFinales,
  resultatEpreuve,
  suivante,
  surtitreEpreuve,
  texteScoreEvaluation,
  titreAction,
} from "../app/src/logique/quiz";
import { questionsDuPlan } from "../app/src/logique/revision";
import { PLAN } from "../app/src/moteur";
import { REGLAGES_PAR_DEFAUT, nouveauParcours } from "../app/src/parcours";
import { questionsEvaluation, type ComparaisonEvaluations } from "../src/index.js";
import { ok } from "./outils.js";

/**
 * Lot V4a (docs/spec-visuel.md, section 10.4) : présentation des écrans d'épreuve et
 * d'évaluation, sans React Native. Pagination du quiz (une question par écran, contrat
 * onValider inchangé), découpage des questions qui contiennent du code, textes des
 * écrans de résultat. Données fictives et plan Python du dépôt.
 */

describe("pagination du quiz", () => {
  it("commence à la première question, sans réponse", () => {
    const e = etatInitial(3);
    expect(e).toEqual({ index: 0, reponses: [null, null, null] });
    expect(legendeQuestion(e)).toBe("Question 1 sur 3");
    expect(peutAvancer(e)).toBe(false);
    expect(estDerniere(e)).toBe(false);
    expect(titreAction(e, "Valider")).toBe("Question suivante");
  });

  it("n'avance pas tant que la question affichée n'a pas de réponse", () => {
    const e = etatInitial(2);
    expect(suivante(e)).toBe(e);
    const choisi = choisir(e, 1);
    expect(peutAvancer(choisi)).toBe(true);
    expect(suivante(choisi).index).toBe(1);
  });

  it("change d'avis sur la question affichée sans toucher aux autres", () => {
    let e = choisir(etatInitial(3), 0);
    e = suivante(e);
    e = choisir(e, 2);
    e = choisir(e, 1);
    expect(e.reponses).toEqual([0, 1, null]);
  });

  it("revient en arrière en gardant les réponses, et ne recule pas avant la première", () => {
    let e = suivante(choisir(etatInitial(3), 2));
    e = choisir(e, 0);
    e = precedente(e);
    expect(e.index).toBe(0);
    expect(e.reponses).toEqual([2, 0, null]);
    expect(precedente(e)).toBe(e);
  });

  it("affiche le titre de validation à la dernière question et ne va pas au-delà", () => {
    let e = etatInitial(2);
    e = suivante(choisir(e, 1));
    expect(estDerniere(e)).toBe(true);
    expect(legendeQuestion(e)).toBe("Question 2 sur 2");
    expect(titreAction(e, "Valider l’évaluation")).toBe("Valider l’évaluation");
    e = choisir(e, 0);
    expect(suivante(e)).toBe(e);
  });

  it("rend toutes les réponses d'un coup, dans l'ordre, une fois complètes (contrat de onValider)", () => {
    let e = etatInitial(3);
    expect(reponsesFinales(e)).toBeNull();
    e = suivante(choisir(e, 2));
    e = suivante(choisir(e, 0));
    expect(complet(e)).toBe(false);
    expect(reponsesFinales(e)).toBeNull();
    e = choisir(e, 1);
    expect(complet(e)).toBe(true);
    expect(reponsesFinales(e)).toEqual([2, 0, 1]);
  });

  it("n'affiche les Etapes que s'il y a plusieurs questions", () => {
    expect(afficherEtapes(etatInitial(1))).toBe(false);
    expect(afficherEtapes(etatInitial(4))).toBe(true);
    const seule = choisir(etatInitial(1), 0);
    expect(estDerniere(seule)).toBe(true);
    expect(titreAction(seule, "Valider")).toBe("Valider");
    expect(reponsesFinales(seule)).toEqual([0]);
  });

  it("un quiz vide n'est jamais complet", () => {
    expect(complet(etatInitial(0))).toBe(false);
    expect(reponsesFinales(etatInitial(0))).toBeNull();
  });
});

describe("questions qui contiennent du code", () => {
  it("met le programme à part et la question en titre", () => {
    expect(decouperQuestion("x = 4\nx = x * 2\nQue vaut x ?")).toEqual({ code: "x = 4\nx = x * 2", intitule: "Que vaut x ?" });
  });

  it("garde l'indentation du programme", () => {
    const d = decouperQuestion("for i in range(3):\n    print(i)\nCombien de lignes ce programme affiche-t-il ?");
    expect(d.code).toBe("for i in range(3):\n    print(i)");
    expect(d.intitule).toBe("Combien de lignes ce programme affiche-t-il ?");
  });

  it("laisse une question sans retour à la ligne telle quelle", () => {
    expect(decouperQuestion("Que fait une boucle for en Python ?")).toEqual({
      code: null,
      intitule: "Que fait une boucle for en Python ?",
    });
  });

  it("ignore les lignes vides en fin de question", () => {
    expect(decouperQuestion("x = 1\nQue vaut x ?\n\n")).toEqual({ code: "x = 1", intitule: "Que vaut x ?" });
  });

  it("donne un intitulé non vide à chaque question du plan Python et des évaluations", () => {
    const suivi = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, "2026-12-17")).suivi;
    const toutes = [
      ...questionsDuPlan(PLAN),
      ...questionsEvaluation(suivi, "depart"),
      ...questionsEvaluation(suivi, "finale"),
    ];
    expect(toutes.length).toBeGreaterThan(0);
    for (const q of toutes) {
      const d = decouperQuestion(q.question);
      expect(d.intitule.length).toBeGreaterThan(0);
      expect(d.intitule).not.toContain("\n");
      // Rien n'est perdu : le code et l'intitulé recomposent la question.
      expect([d.code, d.intitule].filter((x) => x !== null).join("\n")).toBe(q.question.replace(/\s+$/, "").replace(/^\n+/, ""));
    }
  });
});

describe("textes des écrans", () => {
  it("accorde le nombre de bonnes réponses", () => {
    expect(bonnesReponses(0, 3)).toBe("0 bonne réponse sur 3");
    expect(bonnesReponses(1, 3)).toBe("1 bonne réponse sur 3");
    expect(bonnesReponses(2, 3)).toBe("2 bonnes réponses sur 3");
    expect(texteScoreEvaluation({ bonnes: 7, total: 10 })).toBe("7 bonnes réponses sur 10");
    expect(nombreQuestions(1)).toBe("1 question");
    expect(nombreQuestions(10)).toBe("10 questions");
  });

  it("surtitre de l'épreuve : le jalon, et la tentative à partir de la deuxième", () => {
    expect(surtitreEpreuve({ numero: 3, tentative: 0 })).toBe("Épreuve · jalon 3");
    expect(surtitreEpreuve({ numero: 3, tentative: 1 })).toBe("Épreuve · jalon 3 · tentative 2");
  });

  it("présente l'évaluation avant la première question, en phrases courtes", () => {
    for (const moment of ["depart", "finale"] as const) {
      const intro = introEvaluation(moment, 10);
      expect(intro.titre).toContain("10 questions");
      expect(intro.lignes.length).toBeLessThanOrEqual(2);
      expect(intro.avertissement).toContain("Une seule fois");
    }
    expect(introEvaluation("depart", 10).titre).toBe("Un point de départ en 10 questions.");
  });

  it("phrase du résultat d'une évaluation : point de départ, ou évolution après la finale", () => {
    const sansDepart: ComparaisonEvaluations = { depart: null, finale: { bonnes: 2, total: 3 }, notions: [] };
    expect(phraseResultatEvaluation("depart", sansDepart)).toBe("C’est ton point de départ : un repère, pas une note.");
    expect(phraseResultatEvaluation("finale", sansDepart)).toBe("C’est ton point d’arrivée.");
    const progres: ComparaisonEvaluations = {
      depart: { bonnes: 1, total: 3 },
      finale: { bonnes: 3, total: 3 },
      notions: [{ notion: "boucles", depart: false, finale: true }],
    };
    expect(phraseResultatEvaluation("finale", progres)).toMatch(/^Tu as progressé depuis le départ\./);
  });
});

describe("résultat d'une épreuve", () => {
  const bilan = (b: Partial<BilanEpreuve>): BilanEpreuve => ({
    reussie: false,
    notionsARevoir: [],
    message: null,
    etapeSuivante: null,
    prochaineTentative: null,
    ...b,
  });

  it("réussite : titre, phrase du compagnon, score, étape suivante et « Continuer »", () => {
    const r = resultatEpreuve(
      bilan({ reussie: true, bonnes: 3, total: 3, message: "On passe le jalon ensemble.", etapeSuivante: "Les boucles" }),
      false,
    );
    expect(r).toEqual({
      titre: "Épreuve réussie",
      phrase: "On passe le jalon ensemble.",
      score: "3 bonnes réponses sur 3",
      suite: "Prochaine étape : Les boucles.",
      notions: [],
      action: { titre: "Continuer", type: "continuer" },
    });
  });

  it("dernier jalon réussi : le parcours est terminé", () => {
    const r = resultatEpreuve(bilan({ reussie: true }), false);
    expect(r.suite).toBe("C’était le dernier jalon : le parcours est terminé.");
    expect(r.phrase).toBe("Jalon validé.");
    expect(r.score).toBeNull();
  });

  it("échec d'un quiz : notions à revoir, autres questions possibles, « Nouvelle tentative »", () => {
    const r = resultatEpreuve(
      bilan({ bonnes: 1, total: 3, notionsARevoir: ["listes", "boucles"], prochaineTentative: 1 }),
      true,
    );
    expect(r.titre).toBe("Pas encore");
    expect(r.score).toBe("1 bonne réponse sur 3");
    expect(r.notions).toEqual(["listes", "boucles"]);
    expect(r.suite).toBe("Aucune pénalité. La prochaine tentative peut poser d’autres questions.");
    expect(r.action).toEqual({ titre: "Nouvelle tentative", type: "nouvelle" });
  });

  it("échec d'une auto-évaluation : pas de score, retenter quand on veut", () => {
    const r = resultatEpreuve(bilan({ prochaineTentative: 1 }), true);
    expect(r.score).toBeNull();
    expect(r.suite).toBe("Aucune pénalité : tu peux retenter quand tu veux.");
    expect(r.action.type).toBe("nouvelle");
  });

  it("échec sans épreuve encore disponible : un seul bouton, « Continuer »", () => {
    expect(resultatEpreuve(bilan({}), false).action).toEqual({ titre: "Continuer", type: "continuer" });
  });
});
