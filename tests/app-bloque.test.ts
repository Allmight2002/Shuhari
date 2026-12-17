import { describe, expect, it } from "vitest";
import { recours } from "../app/src/logique/bloque";
import { apercu, optionsProposees, preselection } from "../app/src/logique/replanification";
import { MENU } from "../app/src/menu";
import { REGLAGES_PAR_DEFAUT, nouveauParcours, type Parcours } from "../app/src/parcours";
import { type Suivi, ajouterJours, calculerEtat } from "../src/index.js";
import { avancer, ok, suivreLePlan } from "./outils.js";

/**
 * « Je suis bloqué » (lots A9 et R) : la séance ou l'épreuve en cours, et le
 * renvoi vers l'écran de replanification (lot A4) avec l'option présélectionnée.
 * Depuis le lot R, aucune ressource n'est proposée. Plan Python fictif, aucun testeur réel.
 */

const JOUR = "2026-12-17";
const QUAND = `${JOUR}T19:00`;

const depart = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const avecPlan = (s: Suivi, plan: Partial<Suivi["plan"]>): Suivi => ({ ...s, plan: { ...s.plan, ...plan } });
describe("BQ1 · où en est la personne, sans ressource à ouvrir (lot R)", () => {
  it("pendant une séance : la séance en cours et sa compétence", () => {
    const p = depart();
    const r = recours(p.suivi, QUAND);
    const premiere = p.suivi.plan.competences[0]!.etapes[0]!.seances[0]!;
    expect(r.moment).toBe("seance");
    expect(r.contexte).toContain(premiere.titre);
    expect(r.competence).toBe(0);
    expect(r).not.toHaveProperty("aRevoir");
    expect(r).not.toHaveProperty("alternatives");
  });

  it("suit l'avancement : après une séance, la séance suivante", () => {
    const p = depart();
    const s = avancer(p.suivi, QUAND);
    const seconde = p.suivi.plan.competences[0]!.etapes[0]!.seances[1]!;
    expect(recours(s, `${JOUR}T19:30`).contexte).toContain(seconde.titre);
  });

  it("épreuve due : l'étape et sa compétence", () => {
    const p = depart();
    const etape = p.suivi.plan.competences[0]!.etapes[0]!;
    const quands = etape.seances.map((_, i) => `${JOUR}T19:0${i}`);
    const s = avancer(p.suivi, ...quands);
    expect(calculerEtat(s, JOUR).epreuveDisponible).toBe(true);
    const r = recours(s, `${JOUR}T20:00`);
    expect(r.moment).toBe("epreuve");
    expect(r.contexte).toContain(etape.titre);
    expect(r.competence).toBe(0);
  });

  it("parcours terminé : rien à replanifier, pas de compétence", () => {
    const p = depart();
    const fin = ajouterJours(p.suivi.plan.date_cible, 30);
    const s = suivreLePlan(p.suivi, JOUR, fin);
    expect(calculerEtat(s, fin).termine).toBe(true);
    const r = recours(s, `${fin}T21:00`);
    expect(r).toMatchObject({ moment: "termine", competence: null, replanifier: [], revoirLePlan: null });
  });
});

describe("BQ3 · alléger ou décaler via l'écran de replanification", () => {
  it("date souple : alléger puis décaler, avec l'option présélectionnée sur l'écran d'A4", () => {
    const p = depart();
    const r = recours(p.suivi, QUAND);
    expect(r.replanifier.map((o) => [o.option, o.route])).toEqual([
      ["alleger", "/replanifier?option=alleger"],
      ["decaler", "/replanifier?option=decaler"],
    ]);
    expect(r.sansReplanification).toBeNull();
    expect(r.revoirLePlan).toBeNull();
    for (const o of r.replanifier) {
      const pre = preselection({ option: o.option }, p.suivi, JOUR);
      expect(pre?.choix).toBe(o.option);
      // L'effet annoncé est celui que l'écran d'A4 affichera pour la valeur par défaut.
      expect(o.effet).toBe(ok(apercu(p.suivi, o.option, pre!.valeur, QUAND)));
    }
  });

  it("au rythme d'une séance par semaine, pas d'allègement : seulement décaler", () => {
    const p = depart();
    const lent = avecPlan(p.suivi, { rythme: { seances_par_semaine: 1 } });
    expect(recours(lent, QUAND).replanifier.map((o) => o.option)).toEqual(["decaler"]);
  });

  it("date fixe : ni alléger ni décaler ; renvoi vers l'écran sans présélection", () => {
    const p = depart();
    const fixe = avecPlan(p.suivi, { echeance: "fixe" });
    expect(optionsProposees(fixe, JOUR).map((o) => o.choix)).not.toContain("alleger");
    const r = recours(fixe, QUAND);
    expect(r.replanifier).toEqual([]);
    expect(r.sansReplanification).toContain("date est fixe");
    expect(r.revoirLePlan).toBe("/replanifier");
  });
});

describe("BQ4 · aucune écriture", () => {
  it("calculer le recours ne modifie ni le suivi ni son journal", () => {
    const p = depart();
    const avant = structuredClone(p.suivi);
    recours(p.suivi, QUAND);
    expect(p.suivi).toEqual(avant);
  });

  it("l'entrée « Je bloque » figure au menu (libellé du lot C)", () => {
    expect(MENU).toContainEqual({ libelle: "Je bloque", route: "/bloque" });
  });
});
