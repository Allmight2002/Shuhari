import { describe, expect, it } from "vitest";
import {
  GEOMETRIE,
  type Galaxie,
  construireGalaxie,
  detail,
  detailPlanete,
  detailSoleil,
  disposer,
  galaxie,
  libelleAstre,
  selectionParDefaut,
} from "../app/src/logique/galaxie";
import { etatCompagnonDepuis } from "../app/src/logique/compagnon";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, type Parcours } from "../app/src/parcours";
import {
  type Plan,
  type Reglages,
  ajouterJours,
  calculerEtat,
  decalerDates,
  decalerPlan,
  indexerEtapes,
} from "../src/index.js";
import { DEBUT, REGLAGES, ok, planTest, reussir, suiviTest, suivreLePlan } from "./outils.js";

/**
 * Galaxie (lot A5) : planète = étape, soleil = compétence, dernier soleil =
 * objectif. États (à venir, en cours, acquise) tirés de calculerEtat ;
 * disposition déterministe, qui ne dépend que de la structure du plan.
 * Logique pure, données fictives.
 */

const JOUR = "2026-12-17";
const jour = (n: number) => ajouterJours(JOUR, n);
const parcours = (r: Partial<Reglages> = {}): Parcours => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, ...r }, JOUR));

/** Parcours sur le petit plan de test (2 compétences, 4 étapes), départ le 1er janvier 2027. */
const parcoursTest = (plan: Plan = planTest()): Parcours => ({ suivi: suiviTest(plan), reglages: REGLAGES, file: [] });
const carteTest = (p: Parcours, j: string): Galaxie => galaxie(p, j);

const etats = (g: Galaxie) => ({
  planetes: g.planetes.map((p) => p.etat),
  soleils: g.soleils.map((s) => s.etat),
});

describe("GX1 · astres : une planète par étape, un soleil par compétence", () => {
  it("plan Python : 12 planètes, 5 soleils, le dernier est l'objectif", () => {
    const p = parcours();
    const g = galaxie(p, JOUR);
    expect(g.planetes).toHaveLength(12);
    expect(g.soleils).toHaveLength(5);
    expect(g.soleils.map((s) => s.objectif)).toEqual([false, false, false, false, true]);
    const etapes = indexerEtapes(p.suivi.plan);
    g.planetes.forEach((pl, i) => {
      expect(pl.index).toBe(i);
      expect(pl.numero).toBe(i + 1);
      expect(pl.titre).toBe(etapes[i]!.etape.titre);
      expect(pl.competenceTitre).toBe(p.suivi.plan.competences[etapes[i]!.competence]!.titre);
      expect(pl.seancesTotal).toBe(etapes[i]!.fin - etapes[i]!.debut);
    });
    expect(g.soleils.map((s) => s.etapesTotal)).toEqual(p.suivi.plan.competences.map((c) => c.etapes.length));
  });

  it("la route relie les astres dans l'ordre : planètes d'une compétence, puis son soleil", () => {
    const g = galaxie(parcours(), JOUR);
    expect(g.traits).toHaveLength(12 + 5 - 1);
    const d = disposer(parcours().suivi.plan);
    expect(d.route.slice(0, 4)).toEqual([
      { type: "planete", index: 0 },
      { type: "planete", index: 1 },
      { type: "planete", index: 2 },
      { type: "soleil", index: 0 },
    ]);
    expect(d.route[d.route.length - 1]).toEqual({ type: "soleil", index: 4 });
  });
});

describe("GX2 · états à venir, en cours, acquise", () => {
  it("au départ : la première planète et le premier soleil en cours, tout le reste à venir", () => {
    const g = carteTest(parcoursTest(), DEBUT);
    expect(etats(g)).toEqual({ planetes: ["en_cours", "a_venir", "a_venir", "a_venir"], soleils: ["en_cours", "a_venir"] });
    expect(g.enCours).toBe(0);
    expect(g.traits.every((t) => !t.parcouru)).toBe(true);
  });

  it("une planète s'allume quand son jalon est validé, pas avant (séances faites ou épreuve ratée)", () => {
    let p = parcoursTest();
    p = { ...p, suivi: ok(avancer(p, "2027-01-02T19:00")).suivi };
    p = { ...p, suivi: ok(avancer(p, "2027-01-03T19:00")).suivi };
    const avant = carteTest(p, "2027-01-03");
    expect(avant.planetes[0]).toMatchObject({ etat: "en_cours", seancesFaites: 2, seancesTotal: 2 });
    p = { ...p, suivi: reussir(p.suivi, "2027-01-03T20:00") };
    const apres = carteTest(p, "2027-01-03");
    expect(etats(apres).planetes).toEqual(["acquise", "en_cours", "a_venir", "a_venir"]);
    expect(apres.soleils[0]!.etat).toBe("en_cours");
    expect(apres.soleils[0]!.etapesAcquises).toBe(1);
    expect(apres.traits[0]!.parcouru).toBe(true);
    expect(apres.traits[1]!.parcouru).toBe(false);
  });

  it("un soleil brille quand toutes les étapes de sa compétence sont acquises", () => {
    const p = parcoursTest();
    const s = suivreLePlan(p.suivi, DEBUT, "2027-01-13");
    const g = carteTest({ ...p, suivi: s }, "2027-01-13");
    expect(etats(g)).toEqual({ planetes: ["acquise", "acquise", "en_cours", "a_venir"], soleils: ["acquise", "en_cours"] });
    // Le trait qui part du soleil acquis vers la compétence suivante est parcouru.
    expect(g.traits.map((t) => t.parcouru)).toEqual([true, true, true, false, false]);
  });

  it("parcours terminé : tout est acquis, aucune planète en cours, le compagnon au dernier soleil", () => {
    const p = parcoursTest();
    const s = suivreLePlan(p.suivi, DEBUT, "2027-01-21");
    const g = carteTest({ ...p, suivi: s }, "2027-01-21");
    expect(etats(g)).toEqual({ planetes: ["acquise", "acquise", "acquise", "acquise"], soleils: ["acquise", "acquise"] });
    expect(g.enCours).toBeNull();
    expect(g.traits.every((t) => t.parcouru)).toBe(true);
    expect(g.compagnon.planete).toBeNull();
    expect(g.compagnon.y).toBe(g.soleils[1]!.y);
    expect(g.resume).toContain("Parcours terminé");
    expect(selectionParDefaut(g)).toEqual({ type: "soleil", index: 1 });
  });

  it("les états suivent calculerEtat sur tout le plan Python suivi au rythme prévu", () => {
    const p = parcours();
    let s = p.suivi;
    for (let n = 0; n <= 120; n += 7) {
      s = suivreLePlan(s, n === 0 ? JOUR : jour(n - 6), jour(n));
      const e = calculerEtat(s, jour(n));
      const g = galaxie({ ...p, suivi: s }, jour(n));
      expect(g.planetes.filter((x) => x.etat === "acquise")).toHaveLength(e.jalonsValides);
      expect(g.soleils.filter((x) => x.etat === "acquise")).toHaveLength(e.competencesAcquises);
      expect(g.planetes.filter((x) => x.etat === "en_cours")).toHaveLength(e.termine ? 0 : 1);
      expect(g.soleils.filter((x) => x.etat === "en_cours")).toHaveLength(e.termine ? 0 : 1);
      expect(g.compagnon.palier).toBe(e.palier);
    }
  });
});

describe("GX3 · disposition déterministe", () => {
  it("le même plan donne toujours la même carte", () => {
    const a = galaxie(parcours(), JOUR);
    const b = galaxie(parcours(), JOUR);
    expect(b).toEqual(a);
    expect(disposer(planTest())).toEqual(disposer(planTest()));
  });

  it("la disposition ne dépend ni des dates ni du journal : seuls les états changent", () => {
    const p = parcours();
    const reference = disposer(p.suivi.plan);
    // Plan daté autrement, puis replanifié (dates décalées) : même carte.
    expect(disposer(decalerPlan(p.suivi.plan, 40))).toEqual(reference);
    const decale = ok(decalerDates(p.suivi, `${jour(3)}T10:00`, 10));
    expect(disposer(decale.plan)).toEqual(reference);
    // Après des séances et une épreuve, les astres restent à leur place.
    const avance = suivreLePlan(p.suivi, JOUR, jour(30));
    const g = galaxie({ ...p, suivi: avance }, jour(30));
    expect(g.planetes.map(({ x, y }) => ({ x, y }))).toEqual(reference.planetes);
    expect(g.soleils.map(({ x, y }) => ({ x, y }))).toEqual(reference.soleils);
    expect(g.etoiles).toEqual(reference.etoiles);
  });

  it("un autre plan donne un autre ciel", () => {
    const plan = planTest();
    const autre = structuredClone(plan);
    autre.objectif = "Un autre objectif";
    expect(disposer(autre).etoiles).not.toEqual(disposer(plan).etoiles);
  });

  it("tous les astres et les étoiles tiennent dans la carte, sans se chevaucher", () => {
    for (const plan of [parcours().suivi.plan, planTest()]) {
      const d = disposer(plan);
      const astres = [...d.planetes, ...d.soleils];
      for (const a of [...astres, ...d.etoiles]) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x).toBeLessThanOrEqual(d.largeur);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeLessThanOrEqual(d.hauteur);
      }
      for (const a of astres) {
        expect(a.x).toBeGreaterThanOrEqual(GEOMETRIE.marge / 2);
        expect(a.x).toBeLessThanOrEqual(d.largeur - GEOMETRIE.marge / 2);
      }
      for (let i = 0; i < astres.length; i += 1) {
        for (let j = i + 1; j < astres.length; j += 1) {
          const dist = Math.hypot(astres[i]!.x - astres[j]!.x, astres[i]!.y - astres[j]!.y);
          expect(dist).toBeGreaterThanOrEqual(GEOMETRIE.pas - 1);
        }
      }
      // La route descend : chaque astre est plus bas que le précédent.
      const ys = d.route.map((r) => (r.type === "planete" ? d.planetes[r.index]! : d.soleils[r.index]!).y);
      expect(ys).toEqual([...ys].sort((a, b) => a - b));
      expect(new Set(ys).size).toBe(ys.length);
    }
  });
});

describe("GX4 · compagnon sur la carte (lot A6)", () => {
  it("il se tient près de la planète où le place etatCompagnon, dans le registre choisi", () => {
    for (const registre of ["personnage", "sobre"] as const) {
      const p = parcours({ registre });
      const e = calculerEtat(p.suivi, jour(9));
      const attendu = etatCompagnonDepuis(p, e);
      const g = galaxie(p, jour(9));
      expect(g.compagnon.registre).toBe(registre);
      expect(g.compagnon.planete).toBe(attendu.etapeCompagnon);
      const planete = g.planetes[attendu.etapeCompagnon!]!;
      expect(g.compagnon.y).toBe(planete.y);
      expect(Math.abs(g.compagnon.x - planete.x)).toBe(GEOMETRIE.ecartCompagnon);
      expect(g.compagnon.x).toBeGreaterThan(0);
      expect(g.compagnon.x).toBeLessThan(g.largeur);
    }
  });

  it("en avance, le compagnon reste sur une planète antérieure à celle de l'utilisateur", () => {
    let p = parcoursTest();
    for (const q of ["2027-01-01T19:00", "2027-01-01T19:10"]) p = { ...p, suivi: ok(avancer(p, q)).suivi };
    p = { ...p, suivi: reussir(p.suivi, "2027-01-01T20:00") };
    const g = carteTest(p, "2027-01-01");
    expect(g.enCours).toBe(1);
    expect(g.compagnon.planete).toBe(0);
    expect(g.compagnon.position).toBe("devant");
  });

  it("construireGalaxie et galaxie donnent la même carte", () => {
    const p = parcours();
    const e = calculerEtat(p.suivi, jour(4));
    expect(construireGalaxie(p.suivi.plan, e, etatCompagnonDepuis(p, e))).toEqual(galaxie(p, jour(4)));
  });
});

describe("GX5 · toucher un astre", () => {
  it("une planète affiche le titre de l'étape et sa compétence", () => {
    const p = parcours();
    const g = galaxie(p, JOUR);
    const etapes = indexerEtapes(p.suivi.plan);
    for (const pl of g.planetes) {
      const d = detail(g, { type: "planete", index: pl.index }, p.suivi.plan.objectif)!;
      expect(d.titre).toBe(`Étape ${pl.numero} · ${etapes[pl.index]!.etape.titre}`);
      expect(d.sousTitre).toBe(`Compétence : ${p.suivi.plan.competences[etapes[pl.index]!.competence]!.titre}`);
      expect(d.lignes.length).toBeGreaterThan(0);
    }
  });

  it("la phrase suit l'état de la planète", () => {
    let p = parcoursTest();
    p = { ...p, suivi: ok(avancer(p, "2027-01-02T19:00")).suivi };
    const g = carteTest(p, "2027-01-02");
    expect(detailPlanete(g.planetes[0]!).lignes[0]).toBe("En cours : 1 séance faite sur 2.");
    expect(detailPlanete(g.planetes[1]!).lignes[0]).toBe("À venir : 4 séances · jalon prévu le mer. 13 janv.");
    p = { ...p, suivi: ok(avancer(p, "2027-01-02T19:10")).suivi };
    const pret = carteTest(p, "2027-01-02");
    expect(detailPlanete(pret.planetes[0]!).lignes[0]).toBe("Séances faites : l’épreuve du jalon est disponible.");
    p = { ...p, suivi: reussir(p.suivi, "2027-01-02T20:00") };
    expect(detailPlanete(carteTest(p, "2027-01-02").planetes[0]!).lignes).toEqual(["Étape acquise : jalon validé."]);
  });

  it("un soleil affiche sa compétence ; le dernier rappelle l'objectif", () => {
    const p = parcoursTest();
    const g = carteTest(p, DEBUT);
    const premier = detailSoleil(g.soleils[0]!, p.suivi.plan.objectif);
    expect(premier.titre).toBe("Compétence 1 · Compétence A");
    expect(premier.lignes).toEqual(["En cours : 0 étape acquise sur 2."]);
    const dernier = detailSoleil(g.soleils[1]!, p.suivi.plan.objectif);
    expect(dernier.sousTitre).toBe("Dernier soleil, l’objectif : Objectif de test");
    expect(dernier.lignes).toEqual(["À venir : 2 étapes."]);
    expect(detail(g, { type: "soleil", index: 9 }, "x")).toBeNull();
  });

  it("à l'ouverture, la planète en cours est choisie ; chaque astre a un libellé pour le lecteur d'écran", () => {
    const g = galaxie(parcours(), JOUR);
    expect(selectionParDefaut(g)).toEqual({ type: "planete", index: 0 });
    expect(libelleAstre(g, { type: "planete", index: 0 })).toMatch(/^Planète, étape 1 : .+, en cours$/);
    expect(libelleAstre(g, { type: "soleil", index: 4 })).toMatch(/^Soleil de l’objectif, compétence 5 : .+, à venir$/);
    expect(g.resume).toBe("Étape 1 sur 12 · 0 compétence acquise sur 5");
  });
});
