import { describe, expect, it } from "vitest";
import { type Etape, evaluerEpreuve, normaliserSortie } from "../src/index.js";
import { planTest } from "./outils.js";

const etapes = planTest().competences.flatMap((c) => c.etapes);
const quiz = etapes[0]!; // 5 questions, seuil par défaut 0,8 ; bonnes réponses 0, 1, 2, 0, 1
const sortie = etapes[1]!; // sortie attendue « Bonjour\nPython »
const quizSeuil = etapes[2]!; // seuil 0,6 ; bonnes réponses 1, 2, 0, 1, 0
const production = etapes[3]!;

function avecSeuil(etape: Etape, seuil: number): Etape {
  const copie = structuredClone(etape);
  copie.jalon.epreuve.seuil = seuil;
  return copie;
}

describe("P1 · quiz", () => {
  it("seuil par défaut de 80 % : 4 bonnes réponses sur 5 suffisent", () => {
    expect(evaluerEpreuve(quiz, { type: "quiz", reponses: [0, 1, 2, 0, 0] })).toEqual({
      reussie: true,
      bonnes: 4,
      total: 5,
      notionsARevoir: [],
    });
  });
  it("3 sur 5 ne suffisent pas ; les notions des questions ratées sont à revoir, sans doublon", () => {
    expect(evaluerEpreuve(quiz, { type: "quiz", reponses: [1, 1, 2, 1, 0] })).toEqual({
      reussie: false,
      bonnes: 2,
      total: 5,
      notionsARevoir: ["variables", "affichage"],
    });
  });
  it("le seuil fixé dans le plan est respecté", () => {
    expect(evaluerEpreuve(quizSeuil, { type: "quiz", reponses: [1, 2, 0, 0, 1] }).reussie).toBe(true); // 3/5
    expect(evaluerEpreuve(quizSeuil, { type: "quiz", reponses: [1, 2, 1, 0, 1] }).reussie).toBe(false); // 2/5
  });
  it("nombre de bonnes réponses exigé = seuil × questions, arrondi au supérieur", () => {
    expect(evaluerEpreuve(avecSeuil(quiz, 0.7), { type: "quiz", reponses: [0, 1, 2, 1, 0] }).reussie).toBe(false); // 3 < 3,5
    expect(evaluerEpreuve(avecSeuil(quiz, 0.7), { type: "quiz", reponses: [0, 1, 2, 0, 0] }).reussie).toBe(true); // 4
    expect(evaluerEpreuve(avecSeuil(quiz, 1), { type: "quiz", reponses: [0, 1, 2, 0, 0] }).reussie).toBe(false);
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
  it("un quiz exige une réponse par question", () => {
    expect(() => evaluerEpreuve(quiz, { type: "quiz", reponses: [0, 1] })).toThrow();
  });
});
