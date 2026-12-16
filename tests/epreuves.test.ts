import { describe, expect, it } from "vitest";
import { type Etape, evaluerEpreuve, normaliserSortie, numeroTentative, questionsDeTentative } from "../src/index.js";
import { avancer, echouer, planTest, suiviTest } from "./outils.js";

const etapes = planTest().competences.flatMap((c) => c.etapes);
// Banque : variables → réponses 0, 1, 1 ; affichage → réponses 2, 0. Seuil par défaut 0,8.
const quiz = etapes[0]!;
const sortie = etapes[1]!; // sortie attendue « Bonjour\nPython »
const production = etapes[3]!;

function avecSeuil(etape: Etape, seuil: number): Etape {
  const copie = structuredClone(etape);
  copie.jalon.epreuve.seuil = seuil;
  return copie;
}

const textes = (k: number) => questionsDeTentative(quiz, k).map((q) => q.question);

describe("P1 · quiz : une question par notion, différente à chaque tentative", () => {
  it("chaque tentative pose une question par notion, dans l'ordre des notions de l'étape", () => {
    expect(questionsDeTentative(quiz, 0).map((q) => q.notion)).toEqual(["variables", "affichage"]);
    expect(textes(0)).toEqual(["Question 0 sur variables", "Question 2 sur affichage"]);
    expect(textes(1)).toEqual(["Question 1 sur variables", "Question 0 sur affichage"]);
  });
  it("avec au moins 2 questions par notion, deux tentatives successives n'ont aucune question en commun", () => {
    for (let k = 0; k < 12; k += 1) {
      const suivante = new Set(questionsDeTentative(quiz, k + 1));
      expect(questionsDeTentative(quiz, k).some((q) => suivante.has(q)), `tentatives ${k} et ${k + 1}`).toBe(false);
    }
  });
  it("au fil des tentatives, toutes les questions de la banque sont posées", () => {
    const posees = new Set([0, 1, 2].flatMap((k) => questionsDeTentative(quiz, k)));
    expect(posees.size).toBe(quiz.jalon.epreuve.questions!.length);
  });
  it("le numéro de tentative est le nombre de tentatives déjà passées sur l'étape", () => {
    let s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    expect(numeroTentative(s, 0)).toBe(0);
    s = echouer(s, "2027-01-03T20:00");
    s = echouer(s, "2027-01-04T20:00");
    expect([numeroTentative(s, 0), numeroTentative(s, 1)]).toEqual([2, 0]);
  });
  it("une épreuve sans banque de questions n'en pose aucune", () => {
    expect(questionsDeTentative(sortie, 0)).toEqual([]);
  });
});

describe("P1 · quiz : seuil", () => {
  it("seuil par défaut de 80 % : avec 2 questions, il faut les 2", () => {
    expect(evaluerEpreuve(quiz, { type: "quiz", reponses: [0, 2] })).toEqual({
      reussie: true,
      bonnes: 2,
      total: 2,
      notionsARevoir: [],
    });
    expect(evaluerEpreuve(quiz, { type: "quiz", reponses: [0, 0] })).toEqual({
      reussie: false,
      bonnes: 1,
      total: 2,
      notionsARevoir: ["affichage"],
    });
  });
  it("les réponses sont comparées aux questions de la tentative indiquée", () => {
    expect(evaluerEpreuve(quiz, { type: "quiz", reponses: [1, 0] }, 1).reussie).toBe(true);
    expect(evaluerEpreuve(quiz, { type: "quiz", reponses: [0, 2] }, 1).reussie).toBe(false);
  });
  it("nombre de bonnes réponses exigé = seuil × questions, arrondi au supérieur", () => {
    expect(evaluerEpreuve(avecSeuil(quiz, 0.5), { type: "quiz", reponses: [0, 0] }).reussie).toBe(true); // 1 ≥ 1
    expect(evaluerEpreuve(avecSeuil(quiz, 0.7), { type: "quiz", reponses: [0, 0] }).reussie).toBe(false); // 1 < 1,4
  });
  it("une notion ratée n'apparaît qu'une fois dans les notions à revoir", () => {
    expect(evaluerEpreuve(quiz, { type: "quiz", reponses: [2, 1] }).notionsARevoir).toEqual(["variables", "affichage"]);
  });
});

describe("P2 · programme à sortie attendue", () => {
  it("compare la sortie après normalisation des fins de ligne, espaces finaux et lignes vides finales", () => {
    expect(normaliserSortie("Bonjour  \r\nPython\n\n")).toBe("Bonjour\nPython");
    expect(evaluerEpreuve(sortie, { type: "sortie", sortie: "\nBonjour \r\nPython\r\n" }).reussie).toBe(true);
  });
  it("reste exacte pour le reste : casse, espaces en début de ligne, contenu", () => {
    for (const s of ["bonjour\nPython", " Bonjour\nPython", "Bonjour Python", "Bonjour\nPython\n!"]) {
      expect(evaluerEpreuve(sortie, { type: "sortie", sortie: s }).reussie, s).toBe(false);
    }
  });
  it("un échec renvoie les notions de l'étape à revoir", () => {
    expect(evaluerEpreuve(sortie, { type: "sortie", sortie: "?" }).notionsARevoir).toEqual(["chaînes"]);
  });
});

describe("P3 · épreuves auto-évaluées (mesure, production)", () => {
  it("l'utilisateur déclare s'il atteint le critère du plan", () => {
    expect(evaluerEpreuve(production, { type: "auto", reussie: true })).toEqual({ reussie: true, notionsARevoir: [] });
    expect(evaluerEpreuve(production, { type: "auto", reussie: false })).toEqual({
      reussie: false,
      notionsARevoir: ["projet"],
    });
  });
});

describe("P4 · erreurs de programmation", () => {
  it("une réponse d'un autre type que l'épreuve lève une exception", () => {
    expect(() => evaluerEpreuve(quiz, { type: "auto", reussie: true })).toThrow();
    expect(() => evaluerEpreuve(sortie, { type: "quiz", reponses: [] })).toThrow();
    expect(() => evaluerEpreuve(production, { type: "sortie", sortie: "" })).toThrow();
  });
  it("un quiz exige une réponse par question posée", () => {
    expect(() => evaluerEpreuve(quiz, { type: "quiz", reponses: [0] })).toThrow();
  });
});
