import { describe, expect, it } from "vitest";
import {
  type Suivi,
  allegerRythme,
  calculerEtat,
  decalerDates,
  indexerEtapes,
  validerPlanAvecCatalogue,
} from "../src/index.js";
import { avancer, catalogueTest, copie, ok, planTest, reussir, suiviTest } from "./outils.js";

/** Étape 1 validée le 01-03 (jalon prévu le 01-05), une séance de l'étape 2 le 01-08 : 3 séances sur 10. */
function enCours(): Suivi {
  const s = reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
  return avancer(s, "2027-01-08T19:00");
}

/** Termine le petit plan. */
function fini(): Suivi {
  let s = reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
  s = reussir(avancer(s, "2027-01-04T19:00", "2027-01-05T19:00", "2027-01-06T19:00", "2027-01-07T19:00"), "2027-01-07T19:30");
  s = reussir(avancer(s, "2027-01-08T19:00", "2027-01-09T19:00", "2027-01-10T19:00"), "2027-01-10T19:30");
  return reussir(avancer(s, "2027-01-11T19:00"), "2027-01-11T19:30");
}

const jalons = (s: Suivi) => indexerEtapes(s.plan).map((x) => x.etape.jalon.date);

function planValide(s: Suivi) {
  const r = validerPlanAvecCatalogue(s.plan, catalogueTest());
  expect(r.ok ? [] : r.erreur).toEqual([]);
}

describe("RP1 · décaler les dates", () => {
  it("décale les jalons non validés et la date visée ; les jalons validés ne bougent pas", () => {
    const s = ok(decalerDates(enCours(), "2027-01-10T20:00", 5));
    expect(jalons(s)).toEqual(["2027-01-05", "2027-01-18", "2027-01-24", "2027-01-26"]);
    expect(s.plan.date_cible).toBe("2027-02-05");
    planValide(s);
  });

  it("note la replanification dans le journal", () => {
    const s = ok(decalerDates(enCours(), "2027-01-10T20:00", 5));
    expect(s.journal.at(-1)).toEqual({ type: "replanification", quand: "2027-01-10T20:00", option: "decaler", valeur: 5 });
  });

  it("refuse un décalage hors de 1 à 365 jours, un instant invalide ou un parcours terminé", () => {
    for (const jours of [0, 366, 1.5, -3]) {
      expect(decalerDates(enCours(), "2027-01-10T20:00", jours)).toEqual({ ok: false, erreur: "valeur_invalide" });
    }
    expect(decalerDates(enCours(), "2027-01-07T20:00", 5)).toEqual({ ok: false, erreur: "ordre_chronologique" });
    expect(decalerDates(enCours(), "10/01/2027", 5)).toEqual({ ok: false, erreur: "date_invalide" });
    expect(decalerDates(fini(), "2027-01-12T20:00", 5)).toEqual({ ok: false, erreur: "parcours_termine" });
  });
});

describe("RP2 · alléger le rythme", () => {
  it("recalcule les jalons à venir à partir d'aujourd'hui : ceil(séances restantes × 7 ÷ rythme) jours par étape", () => {
    const s = ok(allegerRythme(enCours(), "2027-01-10T20:00", 2));
    // Étape 2 : 3 séances restantes → 11 jours ; étape 3 : 3 → 11 ; étape 4 : 1 → 4.
    expect(jalons(s)).toEqual(["2027-01-05", "2027-01-21", "2027-02-01", "2027-02-05"]);
    expect(s.plan.rythme.seances_par_semaine).toBe(2);
    expect(s.plan.date_cible).toBe("2027-02-05");
    expect(s.journal.at(-1)).toEqual({ type: "replanification", quand: "2027-01-10T20:00", option: "alleger", valeur: 2 });
    planValide(s);
  });

  it("part du dernier jalon validé s'il est plus tard qu'aujourd'hui", () => {
    const tot = reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
    const s = ok(allegerRythme(tot, "2027-01-03T20:00", 2));
    expect(jalons(s)[1]).toBe("2027-01-19"); // 01-05 + 14 jours pour 4 séances
    planValide(s);
  });

  it("la date visée ne recule jamais vers aujourd'hui ; chaque étape garde au moins un jour", () => {
    const s = ok(allegerRythme(enCours(), "2027-01-10T20:00", 14));
    expect(jalons(s)).toEqual(["2027-01-05", "2027-01-12", "2027-01-14", "2027-01-15"]);
    expect(s.plan.date_cible).toBe("2027-01-31");
    planValide(s);
  });

  it("refuse un rythme hors de 1 à 14 séances par semaine, ou un parcours terminé", () => {
    for (const r of [0, 15, 2.5]) {
      expect(allegerRythme(enCours(), "2027-01-10T20:00", r)).toEqual({ ok: false, erreur: "valeur_invalide" });
    }
    expect(allegerRythme(fini(), "2027-01-12T20:00", 2)).toEqual({ ok: false, erreur: "parcours_termine" });
  });
});

describe("RP3 · le compagnon repart avec l'utilisateur", () => {
  /** 4 séances sur 10, le compagnon attend au jalon 2 (01-13) depuis 7 jours le 01-20. */
  const enAttente = () => avancer(enCours(), "2027-01-19T19:00");

  it("après une replanification, le compagnon reprend la position de l'utilisateur puis suit le nouveau calendrier", () => {
    const avant = enAttente();
    const e = calculerEtat(avant, "2027-01-20");
    expect([e.situation, e.joursAttenteCompagnon, e.replanificationProposee]).toEqual(["attend", 7, true]);

    const s = ok(allegerRythme(avant, "2027-01-20T20:00", 2)); // 2 séances restantes : jalon 2 au 01-27
    expect(jalons(s)[1]).toBe("2027-01-27");
    const apres = calculerEtat(s, "2027-01-20");
    expect([apres.seancesCompagnon, apres.seancesUtilisateur, apres.situation]).toEqual([4, 4, "ensemble"]);
    // 2 séances restantes du 01-20 au 01-27 (7 jours) : jours 3 et 7.
    expect(calculerEtat(s, "2027-01-22").seancesCompagnon).toBe(4);
    expect(calculerEtat(s, "2027-01-23").seancesCompagnon).toBe(5);
    expect(calculerEtat(s, "2027-01-26").seancesCompagnon).toBe(5);
    expect(calculerEtat(s, "2027-01-27").seancesCompagnon).toBe(6);
  });

  it("vaut aussi pour un décalage des dates", () => {
    const s = ok(decalerDates(enAttente(), "2027-01-20T20:00", 14));
    const e = calculerEtat(s, "2027-01-20");
    expect([e.seancesCompagnon, e.seancesUtilisateur, e.compagnonAuJalon, e.situation]).toEqual([4, 4, false, "ensemble"]);
  });
});

describe("RP4 · pas de nouvelle proposition juste après une replanification", () => {
  it("après une replanification acceptée, on attend 7 jours avant d'en reproposer une", () => {
    const s = enCours();
    const e = calculerEtat(s, "2027-01-14");
    expect([e.dateProjetee, e.replanificationProposee]).toEqual(["2027-02-16", true]);
    const r = ok(decalerDates(s, "2027-01-14T20:00", 1));
    expect(calculerEtat(r, "2027-01-14").replanificationProposee).toBe(false);
    expect(calculerEtat(r, "2027-01-20").replanificationProposee).toBe(false);
    expect(calculerEtat(r, "2027-01-21").replanificationProposee).toBe(true);
  });
});

describe("RP5 · rien n'est modifié sur place", () => {
  it("le suivi d'origine et son plan restent intacts", () => {
    const s = enCours();
    const avant = copie(s);
    ok(decalerDates(s, "2027-01-10T20:00", 5));
    ok(allegerRythme(s, "2027-01-10T20:00", 2));
    expect(s).toEqual(avant);
  });

  it("le plan replanifié n'est pas partagé avec le plan d'origine", () => {
    const plan = planTest();
    const s = suiviTest(plan);
    const r = ok(decalerDates(s, "2027-01-02T20:00", 3));
    expect(r.plan).not.toBe(plan);
    expect(plan.competences[0]!.etapes[0]!.jalon.date).toBe("2027-01-05");
  });
});
