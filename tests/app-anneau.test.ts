import { describe, expect, it } from "vitest";
import { SEGMENTS_MAX, anneauProgression, galaxie, type Galaxie } from "../app/src/logique/galaxie";
import { habillageCarte } from "../app/src/logique/carteEtBilans";
import { THEMES } from "../app/src/theme/themes";
import { avancer, type Parcours } from "../app/src/parcours";
import { DEBUT, REGLAGES, ok, suiviTest } from "./outils.js";

/**
 * Correctif du 18 décembre 2026 : marquer « C'est fait » ne changeait que le compteur, la
 * carte restait identique jusqu'à l'épreuve du jalon. La planète en cours a désormais un
 * anneau d'un segment par séance de l'étape, qui se remplit à chaque séance faite.
 * Logique pure, données fictives.
 */

const parcoursTest = (): Parcours => ({ suivi: suiviTest(), reglages: REGLAGES, file: [] });
const enCours = (g: Galaxie) => g.planetes.find((p) => p.etat === "en_cours")!;
const faits = (g: Galaxie) => anneauProgression(enCours(g), 17).filter((a) => a.faite).length;
/** Le dessin de la carte, réduit à ce qui se voit : l'état des astres et les segments faits. */
const dessin = (g: Galaxie) => JSON.stringify([g.planetes.map((p) => p.etat), anneauProgression(enCours(g), 17)]);

describe("AN1 · la carte change à chaque séance faite", () => {
  it("« C'est fait » remplit un segment de plus sur la planète en cours", () => {
    let p = parcoursTest();
    const avant = galaxie(p, DEBUT);
    expect(faits(avant)).toBe(0);
    p = { ...p, suivi: ok(avancer(p, "2027-01-02T19:00")).suivi };
    const apres = galaxie(p, "2027-01-02");
    expect(enCours(apres).index).toBe(enCours(avant).index);
    expect(faits(apres)).toBe(1);
    expect(dessin(apres)).not.toBe(dessin(avant));
  });

  it("toutes les séances faites : l'anneau est plein, en attendant l'épreuve", () => {
    let p = parcoursTest();
    for (const q of ["2027-01-02T19:00", "2027-01-03T19:00"]) p = { ...p, suivi: ok(avancer(p, q)).suivi };
    const g = galaxie(p, "2027-01-03");
    const anneau = anneauProgression(enCours(g), 17);
    expect(anneau.length).toBe(enCours(g).seancesTotal);
    expect(anneau.every((a) => a.faite)).toBe(true);
  });
});

describe("AN2 · forme de l'anneau", () => {
  const planete = (seancesFaites: number, seancesTotal: number) => ({ x: 100, y: 200, seancesFaites, seancesTotal });

  it("un segment par séance jusqu'à 12, les premiers remplis", () => {
    for (let total = 1; total <= SEGMENTS_MAX; total++) {
      for (let f = 0; f <= total; f++) {
        const a = anneauProgression(planete(f, total), 17);
        expect(a).toHaveLength(total);
        expect(a.map((x) => x.faite)).toEqual(Array.from({ length: total }, (_, k) => k < f));
      }
    }
  });

  it("au-delà de 12 séances : un arc fait et un arc à faire, sans arc vide", () => {
    expect(anneauProgression(planete(0, 20), 17).map((a) => a.faite)).toEqual([false]);
    expect(anneauProgression(planete(5, 20), 17).map((a) => a.faite)).toEqual([true, false]);
    expect(anneauProgression(planete(20, 20), 17).map((a) => a.faite)).toEqual([true]);
  });

  it("valeurs hors bornes ramenées, aucune séance : pas d'anneau", () => {
    expect(anneauProgression(planete(0, 0), 17)).toEqual([]);
    expect(anneauProgression(planete(9, 3), 17).every((a) => a.faite)).toBe(true);
    expect(anneauProgression(planete(-2, 3), 17).some((a) => a.faite)).toBe(false);
  });

  it("les tracés sont des arcs valides, qui partent du haut de la planète", () => {
    for (const [f, t] of [[0, 1], [1, 1], [1, 4], [3, 20], [20, 20]] as const) {
      for (const a of anneauProgression(planete(f, t), 17)) {
        expect(a.d).toMatch(/^M -?[\d.]+ -?[\d.]+( A 17 17 0 [01] 1 -?[\d.]+ -?[\d.]+)+$/);
        expect(a.d).not.toMatch(/NaN|Infinity/);
      }
    }
    // Premier segment : il commence au-dessus du centre (le haut de l'anneau).
    const [, , y] = anneauProgression(planete(1, 1), 17)[0]!.d.split(" ");
    expect(Number(y)).toBeCloseTo(200 - 17, 1);
  });

  it("couleurs : fait en accent, à faire en bord, dans chaque thème", () => {
    for (const theme of Object.values(THEMES)) {
      const H = habillageCarte(theme.couleurs);
      expect(H.progression.faite).toBe(theme.couleurs.accent);
      expect(H.progression.aFaire).toBe(theme.couleurs.bord);
      expect(H.progression.faite).not.toBe(H.progression.aFaire);
    }
  });
});
