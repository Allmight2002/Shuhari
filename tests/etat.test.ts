import { describe, expect, it } from "vitest";
import {
  calculerEtat,
  enregistrerRevision,
  noterMessage,
  refuserReplanification,
  validerCatalogue,
  validerPlanAvecCatalogue,
} from "../src/index.js";
import { avancer, catalogueDonnees, ok, planDonnees, planTest, reussir, suiviTest, suivreLePlan } from "./outils.js";

/** Suivi où l'étape 1 est validée le 01-03, puis une séance de l'étape 2 le 01-08. */
function apresEtape1() {
  let s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
  s = reussir(s, "2027-01-03T19:30");
  return avancer(s, "2027-01-08T19:00");
}

/** Suivi terminé : les 10 séances et les 4 épreuves réussies. */
function termine() {
  let s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
  s = reussir(s, "2027-01-03T19:30");
  s = avancer(s, "2027-01-06T19:00", "2027-01-08T19:00", "2027-01-10T19:00", "2027-01-12T19:00");
  s = reussir(s, "2027-01-12T19:30");
  s = avancer(s, "2027-01-14T19:00", "2027-01-16T19:00", "2027-01-18T19:00");
  s = reussir(s, "2027-01-18T19:30");
  s = avancer(s, "2027-01-20T19:00");
  return reussir(s, "2027-01-20T19:30");
}

describe("E1 · position du compagnon", () => {
  it("suit la trajectoire prévue", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    expect(calculerEtat(s, "2027-01-03").seancesCompagnon).toBe(1);
  });

  it("ne franchit jamais un jalon que l'utilisateur n'a pas validé", () => {
    const s = suiviTest();
    expect(calculerEtat(s, "2027-01-05").seancesCompagnon).toBe(2);
    expect(calculerEtat(s, "2027-01-15").seancesCompagnon).toBe(2); // 7 séances prévues, plafonnées au jalon 1
    expect(calculerEtat(s, "2027-01-15").compagnonAuJalon).toBe(true);
  });

  it("reprend la trajectoire prévue dès que le jalon est validé", () => {
    const s = apresEtape1();
    expect(calculerEtat(s, "2027-01-11").seancesCompagnon).toBe(5);
    expect(calculerEtat(s, "2027-01-20").seancesCompagnon).toBe(6); // plafonné au jalon 2
  });
});

describe("E2 · écart et situations", () => {
  it("écart = séances du compagnon moins séances de l'utilisateur", () => {
    const e = calculerEtat(apresEtape1(), "2027-01-11");
    expect([e.seancesCompagnon, e.seancesUtilisateur, e.ecart]).toEqual([5, 3, 2]);
  });

  it("ensemble : écart de 0", () => {
    const e = calculerEtat(suiviTest(), "2027-01-01");
    expect([e.ecart, e.situation]).toEqual([0, "ensemble"]);
  });

  it("ensemble : écart de 1", () => {
    const e = calculerEtat(suiviTest(), "2027-01-03");
    expect([e.ecart, e.situation]).toEqual([1, "ensemble"]);
  });

  it("en avance : l'utilisateur a dépassé le compagnon", () => {
    const e = calculerEtat(avancer(suiviTest(), "2027-01-02T19:00"), "2027-01-02");
    expect([e.ecart, e.situation]).toEqual([-1, "en_avance"]);
  });

  it("léger retard : écart de 2 séances ou plus, compagnon pas encore au jalon", () => {
    const e = calculerEtat(apresEtape1(), "2027-01-11");
    expect(e.situation).toBe("retard");
    expect(e.compagnonAuJalon).toBe(false);
  });

  it("le compagnon attend : il est au jalon, pas l'utilisateur", () => {
    const s = avancer(suiviTest(), "2027-01-04T19:00");
    const e = calculerEtat(s, "2027-01-05");
    expect([e.situation, e.compagnonAuJalon, e.joursAttenteCompagnon]).toEqual(["attend", true, 0]);
    expect(calculerEtat(s, "2027-01-07").joursAttenteCompagnon).toBe(2);
  });

  it("« attend » l'emporte sur « retard »", () => {
    const s = avancer(apresEtape1(), "2027-01-12T19:00");
    const e = calculerEtat(s, "2027-01-13");
    expect(e.ecart).toBe(2);
    expect(e.situation).toBe("attend");
  });

  it("épreuve disponible : toutes les séances de l'étape sont déclarées", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    const e = calculerEtat(s, "2027-01-03");
    expect([e.epreuveDisponible, e.situation]).toEqual([true, "epreuve_disponible"]);
  });

  it("terminé : tous les jalons sont validés", () => {
    const e = calculerEtat(termine(), "2027-01-21");
    expect([e.termine, e.situation, e.etapeCourante, e.jalonsValides]).toEqual([true, "termine", null, 4]);
  });
});

describe("E3 · absence", () => {
  it("absent à partir de 4 jours sans activité, comptés depuis le départ s'il n'y en a pas eu", () => {
    const s = suiviTest();
    expect(calculerEtat(s, "2027-01-04").situation).toBe("ensemble");
    const e = calculerEtat(s, "2027-01-05");
    expect([e.joursSansActivite, e.situation]).toEqual([4, "absence"]);
  });

  it("comptée depuis la dernière activité", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    expect(calculerEtat(s, "2027-01-05").situation).toBe("attend");
    expect(calculerEtat(s, "2027-01-06").situation).toBe("absence");
  });

  it("une révision compte comme activité", () => {
    let s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    s = reussir(s, "2027-01-03T19:30");
    expect(calculerEtat(s, "2027-01-09").situation).toBe("absence");
    s = ok(enregistrerRevision(s, "2027-01-06T19:00", "variables", true));
    expect(calculerEtat(s, "2027-01-09").joursSansActivite).toBe(3);
    expect(calculerEtat(s, "2027-01-09").situation).not.toBe("absence");
  });

  it("un message ou un refus de replanification ne compte pas comme activité", () => {
    let s = ok(noterMessage(suiviTest(), "2027-01-04T19:00", "ensemble", 0));
    s = ok(refuserReplanification(s, "2027-01-04T19:05"));
    expect(calculerEtat(s, "2027-01-05").situation).toBe("absence");
  });

  it("l'absence l'emporte sur « attend » et sur « retard »", () => {
    const e = calculerEtat(suiviTest(), "2027-01-05");
    expect(e.compagnonAuJalon).toBe(true);
    expect(e.situation).toBe("absence");
    const r = calculerEtat(apresEtape1(), "2027-01-12"); // écart 2, 4 jours sans activité
    expect(r.situation).toBe("absence");
  });

  it("l'épreuve disponible l'emporte sur l'absence", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    const e = calculerEtat(s, "2027-01-20");
    expect(e.joursSansActivite).toBe(17);
    expect(e.situation).toBe("epreuve_disponible");
  });
});

describe("E4 · jalons, compétences et palier", () => {
  it("seule une épreuve réussie valide un jalon", () => {
    const e = calculerEtat(apresEtape1(), "2027-01-08");
    expect(e.jalonsValides).toBe(1);
    expect(e.etapeCourante?.index).toBe(1);
  });

  it("le palier suit les compétences acquises", () => {
    let s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    expect(calculerEtat(s, "2027-01-03").palier).toBe(1);
    s = reussir(s, "2027-01-03T19:30");
    expect(calculerEtat(s, "2027-01-03").palier).toBe(1); // compétence A pas encore complète
    s = avancer(s, "2027-01-04T19:00", "2027-01-05T19:00", "2027-01-06T19:00", "2027-01-07T19:00");
    s = reussir(s, "2027-01-07T19:30");
    const e = calculerEtat(s, "2027-01-07");
    expect([e.competencesAcquises, e.palier]).toEqual([1, 3]);
    expect(calculerEtat(termine(), "2027-01-21").palier).toBe(5);
  });
});

describe("E5 · date d'arrivée projetée", () => {
  /** 3 séances : 01-02, 01-03 (étape 1 validée), 01-08. */
  const troisSeances = () => avancer(reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30"), "2027-01-08T19:00");

  it("aujourd'hui + séances restantes ÷ rythme des 14 derniers jours", () => {
    const s = avancer(troisSeances(), "2027-01-12T19:00");
    // 6 séances restantes, 4 séances en 14 jours : 6 × 14 ÷ 4 = 21 jours.
    expect(calculerEtat(s, "2027-01-14").dateProjetee).toBe("2027-02-04");
  });

  it("arrondit au jour supérieur", () => {
    // 7 séances restantes, 3 séances en 14 jours : 7 × 14 ÷ 3 = 32,7 → 33 jours.
    expect(calculerEtat(troisSeances(), "2027-01-14").dateProjetee).toBe("2027-02-16");
  });

  it("pas de projection avant 14 jours de suivi", () => {
    expect(calculerEtat(troisSeances(), "2027-01-13").dateProjetee).toBeNull();
  });

  it("la fenêtre couvre les 14 derniers jours, aujourd'hui compris", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    expect(calculerEtat(s, "2027-01-15").dateProjetee).toBe("2027-05-21"); // 9 × 14 = 126 jours
    expect(calculerEtat(s, "2027-01-16").dateProjetee).toBeNull();
  });

  it("aucune date sans séance récente", () => {
    expect(calculerEtat(suiviTest(), "2027-01-20").dateProjetee).toBeNull();
  });
});

describe("E6 · proposition de replanification", () => {
  function sansDateVisee() {
    const plan = planTest();
    plan.date_cible = "2027-12-31";
    return suiviTest(plan);
  }

  it("proposée quand le compagnon attend au jalon depuis 7 jours", () => {
    const s = sansDateVisee();
    expect(calculerEtat(s, "2027-01-11").replanificationProposee).toBe(false); // 6 jours
    const e = calculerEtat(s, "2027-01-12");
    expect([e.joursAttenteCompagnon, e.replanificationProposee]).toEqual([7, true]);
  });

  it("proposée quand la date projetée dépasse la date visée de plus de 14 jours", () => {
    // Projection au 01-14 : 2027-02-16 (voir E5).
    const suivre = (dateCible: string) => {
      const plan = planTest();
      plan.date_cible = dateCible;
      const s = reussir(avancer(suiviTest(plan), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
      return calculerEtat(avancer(s, "2027-01-08T19:00"), "2027-01-14");
    };
    expect(suivre("2027-02-02").replanificationProposee).toBe(false); // 14 jours de plus
    expect(suivre("2027-02-01").replanificationProposee).toBe(true); // 15 jours de plus
  });

  it("pas proposée par la projection si l'utilisateur n'a pas 2 séances de retard sur le compagnon", () => {
    // Plan réel suivi à la lettre : la projection fluctue avec les séances qui entrent dans la fenêtre.
    const cat = ok(validerCatalogue(catalogueDonnees()));
    const plan = ok(validerPlanAvecCatalogue(planDonnees(), cat));
    const s = suivreLePlan(suiviTest(plan, "2027-01-04"), "2027-01-04", "2027-01-22");
    const e = calculerEtat(s, "2027-01-22");
    expect([e.situation, e.ecart, e.dateProjetee]).toEqual(["ensemble", 0, "2027-05-03"]); // date visée : 04-17
    expect(e.replanificationProposee).toBe(false);
  });

  it("pas reproposée dans les 7 jours qui suivent un refus", () => {
    const s = ok(refuserReplanification(sansDateVisee(), "2027-01-12T20:00"));
    expect(calculerEtat(s, "2027-01-12").replanificationProposee).toBe(false);
    expect(calculerEtat(s, "2027-01-18").replanificationProposee).toBe(false);
    expect(calculerEtat(s, "2027-01-19").replanificationProposee).toBe(true);
  });

  it("jamais proposée une fois le parcours terminé", () => {
    expect(calculerEtat(termine(), "2027-03-01").replanificationProposee).toBe(false);
  });
});
