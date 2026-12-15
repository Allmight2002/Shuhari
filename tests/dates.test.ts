import { describe, expect, it } from "vitest";
import {
  ajouterJours,
  ecartJours,
  estDateValide,
  estHeureValide,
  estInstantValide,
  heureDe,
  jourDe,
  maxDate,
} from "../src/index.js";

describe("D1 · formats de date, d'instant et d'heure", () => {
  it("accepte une date réelle, y compris le 29 février d'une année bissextile", () => {
    expect(estDateValide("2027-01-31")).toBe(true);
    expect(estDateValide("2028-02-29")).toBe(true);
  });

  it("refuse une date impossible ou mal écrite", () => {
    for (const v of ["2027-02-29", "2027-13-01", "2027-04-31", "2027-1-5", "05/01/2027", "", 20270101, null]) {
      expect(estDateValide(v)).toBe(false);
    }
  });

  it("instant AAAA-MM-JJTHH:MM, heure locale, sans secondes ni fuseau", () => {
    expect(estInstantValide("2027-01-05T19:30")).toBe(true);
    expect(estInstantValide("2027-01-05T00:00")).toBe(true);
    for (const v of ["2027-01-05T24:00", "2027-01-05T19:60", "2027-01-05 19:30", "2027-01-05T19:30:00", "2027-02-30T10:00"]) {
      expect(estInstantValide(v)).toBe(false);
    }
  });

  it("heure HH:MM sur 24 heures", () => {
    expect(estHeureValide("00:00")).toBe(true);
    expect(estHeureValide("23:59")).toBe(true);
    expect(estHeureValide("24:00")).toBe(false);
    expect(estHeureValide("8:00")).toBe(false);
  });

  it("extrait le jour et l'heure d'un instant", () => {
    expect(jourDe("2027-01-05T19:30")).toBe("2027-01-05");
    expect(heureDe("2027-01-05T19:30")).toBe("19:30");
  });
});

describe("D2 · calculs en jours calendaires", () => {
  it("compte les jours entre deux dates, dans les deux sens", () => {
    expect(ecartJours("2027-01-01", "2027-01-31")).toBe(30);
    expect(ecartJours("2027-01-31", "2027-01-01")).toBe(-30);
    expect(ecartJours("2027-02-28", "2027-03-01")).toBe(1);
    expect(ecartJours("2028-02-28", "2028-03-01")).toBe(2);
    expect(ecartJours("2026-12-31", "2027-01-01")).toBe(1);
  });

  it("n'est pas faussé par les changements d'heure", () => {
    // Passages à l'heure d'été et d'hiver en Europe en 2027.
    expect(ecartJours("2027-03-27", "2027-03-29")).toBe(2);
    expect(ecartJours("2027-10-30", "2027-11-01")).toBe(2);
    expect(ajouterJours("2027-03-27", 2)).toBe("2027-03-29");
  });

  it("ajoute ou retire des jours en changeant de mois et d'année", () => {
    expect(ajouterJours("2027-01-31", 1)).toBe("2027-02-01");
    expect(ajouterJours("2027-01-01", -1)).toBe("2026-12-31");
    expect(ajouterJours("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("garde la plus tardive de deux dates", () => {
    expect(maxDate("2027-01-05", "2027-02-01")).toBe("2027-02-01");
    expect(maxDate("2027-03-05", "2027-02-01")).toBe("2027-03-05");
  });
});
