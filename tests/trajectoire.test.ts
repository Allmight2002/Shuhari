import { describe, expect, it } from "vitest";
import { ancreDuSuivi, decalerDates, indexerEtapes, seancesPrevues, totalSeances } from "../src/index.js";
import { DEBUT, avancer, ok, planTest, suiviTest } from "./outils.js";

const plan = planTest();
const depart = { date: DEBUT, seances: 0 };

describe("T1 · trajectoire prévue du compagnon", () => {
  it("aucune séance avant ni le jour du départ", () => {
    expect(seancesPrevues(plan, depart, "2026-12-25")).toBe(0);
    expect(seancesPrevues(plan, depart, DEBUT)).toBe(0);
  });

  it("répartit les séances de chaque étape régulièrement jusqu'à son jalon", () => {
    const attendu: Record<string, number> = {
      "2027-01-02": 0,
      "2027-01-03": 1,
      "2027-01-04": 1,
      "2027-01-05": 2, // jalon 1
      "2027-01-06": 2,
      "2027-01-07": 3,
      "2027-01-09": 4,
      "2027-01-11": 5,
      "2027-01-12": 5,
      "2027-01-13": 6, // jalon 2
      "2027-01-15": 7,
      "2027-01-17": 8,
      "2027-01-19": 9, // jalon 3
      "2027-01-20": 9,
      "2027-01-21": 10, // jalon 4
    };
    for (const [jour, n] of Object.entries(attendu)) {
      expect(seancesPrevues(plan, depart, jour), jour).toBe(n);
    }
  });

  it("la dernière séance de chaque étape tombe le jour de son jalon", () => {
    for (const x of indexerEtapes(plan)) {
      expect(seancesPrevues(plan, depart, x.etape.jalon.date)).toBe(x.fin);
    }
  });

  it("toutes les séances sont prévues après le dernier jalon", () => {
    expect(seancesPrevues(plan, depart, "2027-06-01")).toBe(totalSeances(plan));
  });

  it("ne recule jamais d'un jour au suivant", () => {
    let precedent = 0;
    for (let j = 0; j < 40; j += 1) {
      const jour = new Date(Date.UTC(2027, 0, 1 + j)).toISOString().slice(0, 10);
      const n = seancesPrevues(plan, depart, jour);
      expect(n).toBeGreaterThanOrEqual(precedent);
      precedent = n;
    }
  });
});

describe("T2 · point de départ de la trajectoire (ancre)", () => {
  it("sans replanification, l'ancre est le départ du suivi avec 0 séance", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    expect(ancreDuSuivi(s)).toEqual({ date: DEBUT, seances: 0 });
  });

  it("après une replanification, l'ancre est le jour de la replanification et la position de l'utilisateur", () => {
    let s = avancer(suiviTest(), "2027-01-02T19:00");
    s = ok(decalerDates(s, "2027-01-04T20:00", 3));
    s = avancer(s, "2027-01-05T19:00");
    expect(ancreDuSuivi(s)).toEqual({ date: "2027-01-04", seances: 1 });
  });

  it("depuis une ancre, les séances restantes de l'étape sont réparties de l'ancre au jalon", () => {
    // Ancre au 01-09 avec 3 séances faites : il reste 3 séances de l'étape 2 jusqu'au 01-13 (4 jours).
    const ancre = { date: "2027-01-09", seances: 3 };
    expect(seancesPrevues(plan, ancre, "2027-01-08")).toBe(3);
    expect(seancesPrevues(plan, ancre, "2027-01-09")).toBe(3);
    expect(seancesPrevues(plan, ancre, "2027-01-10")).toBe(4); // floor(1×4/3) = 1
    expect(seancesPrevues(plan, ancre, "2027-01-11")).toBe(5); // floor(2×4/3) = 2
    expect(seancesPrevues(plan, ancre, "2027-01-13")).toBe(6);
    expect(seancesPrevues(plan, ancre, "2027-01-15")).toBe(7); // étapes suivantes inchangées
  });
});
