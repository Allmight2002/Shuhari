import { describe, expect, it } from "vitest";
import {
  type Suivi,
  allegerRythme,
  calculerEtat,
  choisirMessageDuJour,
  decalerDates,
  indexerEtapes,
  intensifierRythme,
  optionsDeReplanification,
  rythmeNecessaire,
  validerPlanAvecCatalogue,
} from "../src/index.js";
import { REGLAGES, TEXTES, avancer, catalogueTest, ok, planTest, reussir, suiviTest } from "./outils.js";

/** Plan de test à date fixe (date visée 01-31). */
function planFixe() {
  const plan = planTest();
  plan.echeance = "fixe";
  return plan;
}

/** Étape 1 validée le 01-03, une séance de l'étape 2 le 01-08 : 3 séances sur 10. */
function enCours(plan = planFixe()): Suivi {
  const s = reussir(avancer(suiviTest(plan), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
  return avancer(s, "2027-01-08T19:00");
}

const jalons = (s: Suivi) => indexerEtapes(s.plan).map((x) => x.etape.jalon.date);

describe("RP5 · options selon l'échéance", () => {
  it("date souple (ou non précisée) : décaler ou alléger ; date fixe : intensifier", () => {
    expect(optionsDeReplanification(planTest())).toEqual(["decaler", "alleger"]);
    const souple = planTest();
    souple.echeance = "souple";
    expect(optionsDeReplanification(souple)).toEqual(["decaler", "alleger"]);
    expect(optionsDeReplanification(planFixe())).toEqual(["intensifier"]);
  });
  it("une option qui ne correspond pas à l'échéance est refusée sans rien écrire", () => {
    expect(decalerDates(enCours(), "2027-01-10T20:00", 5)).toEqual({ ok: false, erreur: "option_indisponible" });
    expect(allegerRythme(enCours(), "2027-01-10T20:00", 2)).toEqual({ ok: false, erreur: "option_indisponible" });
    expect(intensifierRythme(enCours(planTest()), "2027-01-10T20:00", 5)).toEqual({
      ok: false,
      erreur: "option_indisponible",
    });
  });
});

describe("RP6 · rythme nécessaire pour tenir la date", () => {
  it("ceil(séances restantes × 7 ÷ jours restants)", () => {
    // 7 séances restantes, 21 jours jusqu'au 01-31 → 49 ÷ 21 → 3.
    expect(rythmeNecessaire(enCours(), "2027-01-10")).toEqual({ seancesParSemaine: 3, tenable: true });
    // 7 séances, 4 jours → 49 ÷ 4 → 13.
    expect(rythmeNecessaire(enCours(), "2027-01-27")).toEqual({ seancesParSemaine: 13, tenable: true });
  });
  it("au-delà de 14 séances par semaine, la date n'est plus tenable ; date dépassée = un jour restant", () => {
    expect(rythmeNecessaire(enCours(), "2027-01-29")).toEqual({ seancesParSemaine: 25, tenable: false });
    expect(rythmeNecessaire(enCours(), "2027-02-10")).toEqual({ seancesParSemaine: 49, tenable: false });
  });
  it("null quand toutes les séances sont faites", () => {
    const s = avancer(enCours(), "2027-01-09T19:00", "2027-01-10T19:00", "2027-01-11T19:00");
    const t = reussir(s, "2027-01-11T19:30");
    const u = avancer(t, "2027-01-12T19:00", "2027-01-13T19:00", "2027-01-14T19:00");
    const v = reussir(u, "2027-01-14T19:30");
    expect(rythmeNecessaire(avancer(v, "2027-01-15T19:00"), "2027-01-15")).toBeNull();
  });
});

describe("RP7 · intensifier", () => {
  it("répartit les jalons à venir jusqu'à la date visée, qui ne bouge pas", () => {
    const s = ok(intensifierRythme(enCours(), "2027-01-10T20:00", 3));
    // Départ 01-10. Restantes cumulées 3, 6, 7 → floor(× 7 ÷ 3) = 7, 14, 16 jours.
    expect(jalons(s)).toEqual(["2027-01-05", "2027-01-17", "2027-01-24", "2027-01-26"]);
    expect(s.plan.date_cible).toBe("2027-01-31");
    expect(s.plan.rythme.seances_par_semaine).toBe(3);
    const r = validerPlanAvecCatalogue(s.plan, catalogueTest());
    expect(r.ok ? [] : r.erreur).toEqual([]);
  });
  it("avec le rythme nécessaire, le dernier jalon ne dépasse jamais la date visée", () => {
    for (const jour of ["2027-01-10", "2027-01-15", "2027-01-20", "2027-01-25"]) {
      const besoin = rythmeNecessaire(enCours(), jour)!;
      const s = ok(intensifierRythme(enCours(), `${jour}T20:00`, besoin.seancesParSemaine));
      expect(jalons(s).at(-1)! <= "2027-01-31", jour).toBe(true);
    }
  });
  it("chaque jalon à venir tombe au moins un jour après le précédent, même à 14 séances par semaine", () => {
    const s = ok(intensifierRythme(enCours(), "2027-01-10T20:00", 14));
    expect(jalons(s)).toEqual(["2027-01-05", "2027-01-11", "2027-01-13", "2027-01-14"]);
  });
  it("refuse un rythme qui ne tient pas la date, ou hors de 1 à 14", () => {
    for (const n of [2, 15, 0, 3.5]) {
      expect(intensifierRythme(enCours(), "2027-01-10T20:00", n), String(n)).toEqual({
        ok: false,
        erreur: "valeur_invalide",
      });
    }
  });
  it("le compagnon repart de la position de l'utilisateur, et l'événement est noté", () => {
    const s = ok(intensifierRythme(enCours(), "2027-01-10T20:00", 3));
    expect(s.journal.at(-1)).toEqual({ type: "replanification", quand: "2027-01-10T20:00", option: "intensifier", valeur: 3 });
    const e = calculerEtat(s, "2027-01-10");
    expect([e.seancesUtilisateur, e.seancesCompagnon]).toEqual([3, 3]);
  });
});

describe("M12 · proposition de replanification pour une date fixe", () => {
  it("le message annonce le rythme nécessaire pour tenir la date", () => {
    // Le compagnon attend au jalon de l'étape 2 depuis 7 jours le 01-20 : replanification proposée.
    const s = avancer(enCours(), "2027-01-19T19:00");
    expect(calculerEtat(s, "2027-01-20").replanificationProposee).toBe(true);
    const m = choisirMessageDuJour(s, REGLAGES, "2027-01-20T09:00", TEXTES);
    expect(m?.cle).toBe("replanification_date_fixe");
    // 6 séances restantes, 11 jours → 42 ÷ 11 → 4.
    expect(m?.texte).toContain("4 séances");
  });
  it("une date souple garde le message habituel", () => {
    const s = avancer(enCours(planTest()), "2027-01-19T19:00");
    const m = choisirMessageDuJour(s, REGLAGES, "2027-01-20T09:00", TEXTES);
    expect(m?.cle).toBe("replanification");
  });
});
