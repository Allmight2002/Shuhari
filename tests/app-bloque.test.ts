import { describe, expect, it } from "vitest";
import { ALTERNATIVES_MAX, alternatives, recours } from "../app/src/logique/bloque";
import { apercu, optionsProposees, preselection } from "../app/src/logique/replanification";
import { MENU } from "../app/src/menu";
import { CATALOGUE } from "../app/src/moteur";
import { REGLAGES_PAR_DEFAUT, nouveauParcours, type Parcours } from "../app/src/parcours";
import { type EntreeCatalogue, type Suivi, ajouterJours, calculerEtat } from "../src/index.js";
import { avancer, ok, suivreLePlan } from "./outils.js";

/**
 * « Je suis bloqué » (lot A9) : ressource à revoir, alternatives du catalogue
 * sur la même notion, renvoi vers l'écran de replanification (lot A4) avec
 * l'option présélectionnée. Plan Python fictif, aucun testeur réel.
 */

const JOUR = "2026-12-17";
const QUAND = `${JOUR}T19:00`;

const depart = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const avecPlan = (s: Suivi, plan: Partial<Suivi["plan"]>): Suivi => ({ ...s, plan: { ...s.plan, ...plan } });
const parId = (id: string) => CATALOGUE.find((c) => c.id === id)!;

/** Fausse entrée de catalogue, pour tester le tri et les prérequis. */
const entree = (id: string, notions: string[], prerequis: string[] = []): EntreeCatalogue => ({
  id,
  source: "Source fictive",
  titre: `Ressource ${id}`,
  url: `https://exemple.invalid/${id}`,
  type: "cours",
  duree_min: 10,
  notions,
  prerequis,
  licence: "fictive",
  verifie_le: null,
});

describe("BQ1 · revoir la ressource", () => {
  it("pendant une séance : la ressource de la séance en cours", () => {
    const p = depart();
    const r = recours(p.suivi, QUAND);
    const premiere = p.suivi.plan.competences[0]!.etapes[0]!.seances[0]!;
    expect(r.moment).toBe("seance");
    expect(r.contexte).toContain(premiere.titre);
    expect(r.aRevoir.map((x) => x.id)).toEqual([premiere.ressource]);
    expect(r.aRevoir[0]!.url).toBe(parId(premiere.ressource).url);
  });

  it("suit l'avancement : après une séance, la ressource de la séance suivante", () => {
    const p = depart();
    const s = avancer(p.suivi, QUAND);
    const seconde = p.suivi.plan.competences[0]!.etapes[0]!.seances[1]!;
    expect(recours(s, `${JOUR}T19:30`).aRevoir.map((x) => x.id)).toEqual([seconde.ressource]);
  });

  it("épreuve due : les ressources de toute l'étape, sans doublon", () => {
    const p = depart();
    const etape = p.suivi.plan.competences[0]!.etapes[0]!;
    const quands = etape.seances.map((_, i) => `${JOUR}T19:0${i}`);
    const s = avancer(p.suivi, ...quands);
    expect(calculerEtat(s, JOUR).epreuveDisponible).toBe(true);
    const r = recours(s, `${JOUR}T20:00`);
    expect(r.moment).toBe("epreuve");
    expect(r.contexte).toContain(etape.titre);
    expect(r.aRevoir.map((x) => x.id)).toEqual([...new Set(etape.seances.map((x) => x.ressource))]);
  });

  it("parcours terminé : rien à revoir ni à replanifier", () => {
    const p = depart();
    const fin = ajouterJours(p.suivi.plan.date_cible, 30);
    const s = suivreLePlan(p.suivi, JOUR, fin);
    expect(calculerEtat(s, fin).termine).toBe(true);
    const r = recours(s, `${fin}T21:00`);
    expect(r).toMatchObject({ moment: "termine", aRevoir: [], alternatives: [], replanifier: [], revoirLePlan: null });
  });
});

describe("BQ2 · autres ressources sur la même notion", () => {
  it("partagent une notion, excluent la ressource revue, ont leurs prérequis déjà vus", () => {
    const p = depart();
    const r = recours(p.suivi, QUAND);
    const revue = parId(r.aRevoir[0]!.id);
    expect(r.alternatives.length).toBeGreaterThan(0);
    expect(r.alternatives.length).toBeLessThanOrEqual(ALTERNATIVES_MAX);
    for (const a of r.alternatives) {
      expect(a.id).not.toBe(revue.id);
      expect(a.notions.some((n) => revue.notions.includes(n))).toBe(true);
      // Au début du parcours, seule la ressource en cours est « vue ».
      expect(parId(a.id).prerequis.every((x) => x === revue.id)).toBe(true);
    }
  });

  it("le plus de notions en commun d'abord, puis l'ordre du catalogue ; au plus trois", () => {
    const revue = entree("a", ["x", "y"]);
    const catalogue = [revue, entree("b", ["x"]), entree("c", ["z"]), entree("d", ["x", "y"]), entree("e", ["y"]), entree("f", ["x"])];
    expect(alternatives([revue], new Set(["a"]), catalogue).map((x) => x.id)).toEqual(["d", "b", "e"]);
  });

  it("écarte une ressource dont un prérequis n'est pas encore vu", () => {
    const revue = entree("a", ["x"]);
    const catalogue = [revue, entree("b", ["x"], ["plus-tard"]), entree("c", ["x"], ["a"])];
    expect(alternatives([revue], new Set(["a"]), catalogue).map((x) => x.id)).toEqual(["c"]);
  });

  it("aucune alternative quand le catalogue n'a rien d'autre sur la notion", () => {
    const revue = entree("a", ["x"]);
    expect(alternatives([revue], new Set(["a"]), [revue, entree("b", ["y"])])).toEqual([]);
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
