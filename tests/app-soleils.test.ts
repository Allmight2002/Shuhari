import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { habillageCarte } from "../app/src/logique/carteEtBilans";
import { GEOMETRIE, type Galaxie, disposer, libellesSoleils } from "../app/src/logique/galaxie";
import { THEMES } from "../app/src/theme/themes";
import type { Plan } from "../src/index.js";

/**
 * Lot S, correction du 17 décembre 2026 : les soleils (compétences) ressemblaient trop aux
 * planètes (étapes). Ils sont plus de deux fois plus gros, entourés de rayons, et portent le nom
 * de leur compétence. On vérifie que ces noms restent dans la carte sans toucher une planète ni
 * un autre soleil, sur le plan Python (43 séances), les deux plans d'exemple et un plan de forme
 * libre comme ceux de l'IA. (La bulle et l'étiquette ne flottent plus sur la carte : elles sont
 * dans le bandeau du bas.)
 */

const H = habillageCarte(THEMES.aube.couleurs);
const RAYONS = {
  planete: H.planete.rayon + H.utilisateur.ecart,
  soleil: H.soleil.rayon + H.soleil.rayons.a,
  soleilObjectif: H.soleil.rayonObjectif + H.soleil.rayons.a,
  compagnon: H.compagnon,
};

const lire = (chemin: string): Plan => {
  const brut = JSON.parse(readFileSync(join(__dirname, "..", chemin), "utf8")) as { plan?: Plan };
  return (brut.plan ?? brut) as Plan;
};

/** Plan de forme libre : compétences de 1 à 5 étapes, titres longs. */
function planLibre(): Plan {
  const base = lire("data/plan-python-debutant.json");
  const modele = base.competences[0]!;
  const formes = [1, 4, 1, 3, 5, 2, 1];
  return {
    ...base,
    competences: formes.map((n, i) => ({
      ...modele,
      titre: `Compétence ${i + 1} au titre assez long pour tenir sur deux lignes au moins`,
      etapes: Array.from({ length: n }, (_, k) => ({ ...modele.etapes[0]!, titre: `Étape ${i + 1}.${k + 1}` })),
    })),
  };
}

const PLANS: [string, Plan][] = [
  ["plan Python (43 séances)", lire("data/plan-python-debutant.json")],
  ["exemple santé", lire("data/exemples/sante-lecture-critique.shuhari.json")],
  ["exemple vente", lire("data/exemples/vente-entretien-decouverte.shuhari.json")],
  ["plan de forme libre", planLibre()],
];

/** La carte telle que la dessine construireGalaxie, avec le compagnon à côté de la planète `ici`. */
function carteAvec(plan: Plan, ici: number): Galaxie {
  const d = disposer(plan);
  const p = d.planetes[ici]!;
  const cote = p.x > d.largeur / 2 ? -1 : 1;
  return {
    largeur: d.largeur,
    hauteur: d.hauteur,
    planetes: d.planetes.map((q, index) => ({ ...q, index })),
    soleils: d.soleils.map((s, index) => ({
      ...s,
      index,
      titre: plan.competences[index]!.titre,
      objectif: index === plan.competences.length - 1,
    })),
    compagnon: { x: p.x + cote * GEOMETRIE.ecartCompagnon, y: p.y, planete: ici },
    enCours: ici,
  } as unknown as Galaxie;
}

type Rect = { x: number; y: number; l: number; h: number };
const toucheRect = (a: Rect, b: Rect) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
const toucheDisque = (a: Rect, d: { x: number; y: number; r: number }) => {
  const px = Math.min(Math.max(d.x, a.x), a.x + a.l);
  const py = Math.min(Math.max(d.y, a.y), a.y + a.h);
  return Math.hypot(d.x - px, d.y - py) < d.r;
};

describe("S-AFF · noms des compétences à côté des soleils", () => {
  it.each(PLANS)("%s : dans la carte, sans toucher un astre ni un autre nom", (_, plan) => {
    const carte = carteAvec(plan, 0);
    const libelles = libellesSoleils(carte, H.soleil);
    expect(libelles).toHaveLength(plan.competences.length);
    for (const l of libelles) {
      expect(l.x).toBeGreaterThanOrEqual(0);
      expect(l.x + l.l).toBeLessThanOrEqual(carte.largeur);
      expect(l.l).toBeGreaterThanOrEqual(90);
      for (const p of carte.planetes) expect(toucheDisque(l, { x: p.x, y: p.y, r: RAYONS.planete })).toBe(false);
      for (const so of carte.soleils) {
        const r = so.objectif ? RAYONS.soleilObjectif : RAYONS.soleil;
        expect(toucheDisque(l, { x: so.x, y: so.y, r })).toBe(false);
      }
      for (const m of libelles) if (m !== l) expect(toucheRect(l, m)).toBe(false);
    }
  });

  it("un soleil est au moins deux fois plus gros qu'une planète", () => {
    expect(H.soleil.rayon).toBeGreaterThanOrEqual(2 * H.planete.rayon);
    expect(H.soleil.rayonObjectif).toBeGreaterThan(H.soleil.rayon);
  });
});
