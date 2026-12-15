import { describe, expect, it } from "vitest";
import { competencesAcquises, palierPersonnage } from "../src/index.js";
import { planTest } from "./outils.js";

describe("C1 · palier du personnage", () => {
  it("5 compétences : 1 au départ, 2 au premier soleil, 3 à la moitié, 4 aux trois quarts, 5 à la fin", () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => palierPersonnage(n, 5))).toEqual([1, 2, 2, 3, 4, 5]);
  });
  it("4 compétences", () => {
    expect([0, 1, 2, 3, 4].map((n) => palierPersonnage(n, 4))).toEqual([1, 2, 3, 4, 5]);
  });
  it("un plan court saute des paliers", () => {
    expect([0, 1, 2].map((n) => palierPersonnage(n, 2))).toEqual([1, 3, 5]);
    expect([0, 1].map((n) => palierPersonnage(n, 1))).toEqual([1, 5]);
  });
  it("ne recule jamais quand le nombre de compétences acquises augmente", () => {
    for (let total = 1; total <= 12; total += 1) {
      for (let n = 1; n <= total; n += 1) {
        expect(palierPersonnage(n, total)).toBeGreaterThanOrEqual(palierPersonnage(n - 1, total));
      }
    }
  });
  it("une valeur aberrante donne le palier de départ", () => {
    expect(palierPersonnage(0, 0)).toBe(1);
    expect(palierPersonnage(-1, 5)).toBe(1);
  });
});

describe("C2 · compétences acquises", () => {
  it("une compétence est acquise quand tous ses jalons sont validés", () => {
    const plan = planTest(); // compétence A : 2 étapes, compétence B : 2 étapes
    expect([0, 1, 2, 3, 4].map((n) => competencesAcquises(plan, n))).toEqual([0, 0, 1, 1, 2]);
  });
});
