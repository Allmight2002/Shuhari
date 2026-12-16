import { describe, expect, it } from "vitest";
import {
  apercu,
  appliquerChoix,
  carteRetard,
  confirmation,
  optionsProposees,
  preselection,
  reglageDe,
  routeReplanifier,
  transformation,
} from "../app/src/logique/replanification";
import { REGLAGES_PAR_DEFAUT, appliquer, nouveauParcours, type Parcours } from "../app/src/parcours";
import {
  RYTHME_MAX,
  ajouterJours,
  calculerEtat,
  indexerEtapes,
  rythmeNecessaire,
  type Suivi,
} from "../src/index.js";
import { ok } from "./outils.js";

/**
 * Replanification dans l'application (lot A4) : carte « Retard », options de
 * l'écran, aperçu de leur effet, application par modifier() et présélection
 * par paramètre de route. Plan Python fictif, aucun testeur réel.
 */

const JOUR = "2026-12-17";
// Premier jalon le 2026-12-28 : sans aucune séance, le compagnon y attend depuis 7 jours le 2027-01-04.
const RETARD = "2027-01-05";
const QUAND = `${RETARD}T19:00`;

const depart = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const fixe = (p: Parcours): Parcours => ({
  ...p,
  suivi: { ...p.suivi, plan: { ...p.suivi.plan, echeance: "fixe" } },
});
const evenements = (s: Suivi, type: string) => s.journal.filter((e) => e.type === type);

describe("RA1 · carte « Retard »", () => {
  it("n'apparaît que lorsque le moteur propose une replanification", () => {
    const p = depart();
    expect(carteRetard(p.suivi, JOUR)).toBeNull();
    expect(calculerEtat(p.suivi, RETARD).replanificationProposee).toBe(true);
    const carte = carteRetard(p.suivi, RETARD);
    expect(carte?.constat).toContain("t’attend au jalon depuis 8 jours");
    expect(carte?.proposition).toContain("décaler les dates, alléger le rythme");
  });

  it("date fixe : annonce le rythme nécessaire, ou que la date ne peut plus être tenue", () => {
    const p = fixe(depart());
    const n = rythmeNecessaire(p.suivi, RETARD)!;
    expect(carteRetard(p.suivi, RETARD)?.proposition).toContain(`il faudrait ${n.seancesParSemaine} séances par semaine`);
    const serre = { ...p.suivi, plan: { ...p.suivi.plan, date_cible: ajouterJours(RETARD, 3) } };
    expect(carteRetard(serre, RETARD)?.proposition).toContain("ne peut plus être tenue");
  });
});

describe("RA2 · options de l'écran", () => {
  it("date souple : décaler, alléger, puis refuser", () => {
    const o = optionsProposees(depart().suivi, RETARD);
    expect(o.map((x) => x.choix)).toEqual(["decaler", "alleger", "refuser"]);
    expect(o.every((x) => x.disponible)).toBe(true);
    expect(o.find((x) => x.choix === "refuser")?.reglage).toBeNull();
  });

  it("date fixe : intensifier à partir du rythme nécessaire, ou indisponible si la date est intenable", () => {
    const p = fixe(depart());
    const o = optionsProposees(p.suivi, RETARD);
    expect(o.map((x) => x.choix)).toEqual(["intensifier", "refuser"]);
    const r = reglageDe(p.suivi, "intensifier", RETARD)!;
    expect(r.min).toBe(rythmeNecessaire(p.suivi, RETARD)!.seancesParSemaine);
    expect(r.max).toBe(RYTHME_MAX);
    expect(r.parDefaut).toBeGreaterThanOrEqual(r.min);

    const serre = { ...p.suivi, plan: { ...p.suivi.plan, date_cible: ajouterJours(RETARD, 3) } };
    const intensifier = optionsProposees(serre, RETARD).find((x) => x.choix === "intensifier")!;
    expect(intensifier.disponible).toBe(false);
    expect(intensifier.raison).toContain("ne peut plus être tenue");
  });

  it("alléger : du rythme du plan à une séance, un cran de moins par défaut", () => {
    const p = depart();
    expect(reglageDe(p.suivi, "alleger", RETARD)).toMatchObject({ min: 1, max: 4, parDefaut: 3 });
  });
});

describe("RA3 · valeurs proposées par défaut", () => {
  it("décaler par défaut rend le plan tenable au rythme prévu et cesse la proposition", () => {
    const p = depart();
    const jours = reglageDe(p.suivi, "decaler", RETARD)!.parDefaut;
    const apres = ok(appliquerChoix(p.suivi, "decaler", jours, QUAND));
    expect(rythmeNecessaire(apres, RETARD)!.seancesParSemaine).toBeLessThanOrEqual(apres.plan.rythme.seances_par_semaine);
    expect(indexerEtapes(apres.plan)[0]!.etape.jalon.date > RETARD).toBe(true);
    expect(calculerEtat(apres, RETARD).replanificationProposee).toBe(false);
  });

  it("intensifier par défaut est accepté par le moteur et garde la date visée", () => {
    const p = fixe(depart());
    const r = reglageDe(p.suivi, "intensifier", RETARD)!;
    const apres = ok(appliquerChoix(p.suivi, "intensifier", r.parDefaut, QUAND));
    expect(apres.plan.date_cible).toBe(p.suivi.plan.date_cible);
    expect(apres.plan.rythme.seances_par_semaine).toBe(r.parDefaut);
  });
});

describe("RA4 · aperçu de l'effet", () => {
  it("donne la nouvelle date d'arrivée et le rythme, sans rien modifier", () => {
    const p = depart();
    const avant = structuredClone(p.suivi);
    expect(ok(apercu(p.suivi, "decaler", 14, QUAND))).toBe(
      "Les dates à venir reculent de 14 jours : arrivée prévue le mar. 13 avr. 2027 au lieu du mar. 30 mars 2027, toujours 4 séances par semaine.",
    );
    expect(ok(apercu(p.suivi, "alleger", 2, QUAND))).toMatch(/^Passer à 2 séances par semaine, .* au lieu du mar\. 30 mars 2027\.$/);
    expect(ok(apercu(p.suivi, "refuser", 0, QUAND))).toBe(
      "Le plan reste tel quel : arrivée prévue le mar. 30 mars 2027, 4 séances par semaine. Pas de nouvelle proposition avant 7 jours.",
    );
    expect(ok(apercu(fixe(p).suivi, "intensifier", 10, QUAND))).toContain("arrivée toujours prévue le mar. 30 mars 2027");
    expect(p.suivi).toEqual(avant);
  });

  it("une valeur refusée par le moteur s'explique en clair", () => {
    const p = fixe(depart());
    const n = rythmeNecessaire(p.suivi, RETARD)!.seancesParSemaine;
    const r = apercu(p.suivi, "intensifier", n - 1, QUAND);
    expect(r).toEqual({ ok: false, erreur: expect.stringContaining("au moins le rythme nécessaire") });
    expect(apercu(p.suivi, "decaler", 7, QUAND)).toEqual({
      ok: false,
      erreur: "Cette option ne correspond pas à l’échéance du plan.",
    });
  });
});

describe("RA5 · application par modifier()", () => {
  it("décaler, alléger ou intensifier écrit une replanification acceptée", () => {
    const p = depart();
    const d = ok(appliquer(p, transformation("decaler", 10), QUAND));
    expect(evenements(d.suivi, "replanification")).toEqual([
      { type: "replanification", quand: QUAND, option: "decaler", valeur: 10 },
    ]);
    expect(confirmation("decaler", d.suivi)).toContain("Plan replanifié : arrivée prévue le");
    const a = ok(appliquer(p, transformation("alleger", 2), QUAND));
    expect(a.suivi.plan.rythme.seances_par_semaine).toBe(2);
    const i = ok(appliquer(fixe(p), transformation("intensifier", RYTHME_MAX), QUAND));
    expect(i.suivi.plan.rythme.seances_par_semaine).toBe(RYTHME_MAX);
  });

  it("refuser est un choix enregistré : la carte disparaît pour 7 jours", () => {
    const p = depart();
    const r = ok(appliquer(p, transformation("refuser", 0), QUAND));
    expect(evenements(r.suivi, "replanification_refusee")).toHaveLength(1);
    expect(r.suivi.plan).toEqual(p.suivi.plan);
    expect(carteRetard(r.suivi, ajouterJours(RETARD, 6))).toBeNull();
    expect(carteRetard(r.suivi, ajouterJours(RETARD, 7))).not.toBeNull();
    expect(confirmation("refuser", r.suivi)).toContain("le plan ne change pas");
  });

  it("refuser sans proposition en cours n'écrit rien", () => {
    const p = depart();
    const r = ok(appliquer(p, transformation("refuser", 0), `${JOUR}T19:00`));
    expect(evenements(r.suivi, "replanification_refusee")).toEqual([]);
    expect(ok(apercu(p.suivi, "refuser", 0, `${JOUR}T19:00`))).not.toContain("Pas de nouvelle proposition");
  });

  it("un choix refusé par le moteur n'écrit rien et donne une raison lisible", () => {
    const p = depart();
    expect(appliquer(p, transformation("intensifier", 5), QUAND)).toEqual({
      ok: false,
      erreur: "Cette option ne correspond pas à l’échéance du plan.",
    });
    expect(appliquer(p, transformation("alleger", RYTHME_MAX + 1), QUAND).ok).toBe(false);
  });

  it("une option reste applicable sans proposition en cours (ouverture depuis « Je suis bloqué »)", () => {
    const r = ok(appliquer(depart(), transformation("decaler", 3), `${JOUR}T08:00`));
    expect(evenements(r.suivi, "replanification")).toHaveLength(1);
  });
});

describe("RA6 · présélection par paramètre de route (pour A9)", () => {
  const p = depart();

  it("construit la route avec l'option et la valeur", () => {
    expect(routeReplanifier()).toBe("/replanifier");
    expect(routeReplanifier({ option: "alleger" })).toBe("/replanifier?option=alleger");
    expect(routeReplanifier({ option: "decaler", valeur: 14 })).toBe("/replanifier?option=decaler&valeur=14");
  });

  it("présélectionne une option offerte, avec sa valeur si elle est dans les bornes", () => {
    expect(preselection({ option: "alleger", valeur: "2" }, p.suivi, RETARD)).toEqual({ choix: "alleger", valeur: 2 });
    expect(preselection({ option: ["decaler"] }, p.suivi, RETARD)).toEqual({
      choix: "decaler",
      valeur: reglageDe(p.suivi, "decaler", RETARD)!.parDefaut,
    });
    expect(preselection({ option: "alleger", valeur: "9" }, p.suivi, RETARD)).toEqual({ choix: "alleger", valeur: 3 });
    expect(preselection({ option: "alleger", valeur: "2.5" }, p.suivi, RETARD)).toEqual({ choix: "alleger", valeur: 3 });
    expect(preselection({ option: "refuser" }, p.suivi, RETARD)).toEqual({ choix: "refuser", valeur: 0 });
  });

  it("ignore une option inconnue, absente ou que l'échéance du plan n'offre pas", () => {
    expect(preselection({}, p.suivi, RETARD)).toBeNull();
    expect(preselection({ option: "supprimer" }, p.suivi, RETARD)).toBeNull();
    expect(preselection({ option: "intensifier" }, p.suivi, RETARD)).toBeNull();
    expect(preselection({ option: "alleger" }, fixe(p).suivi, RETARD)).toBeNull();
  });
});
