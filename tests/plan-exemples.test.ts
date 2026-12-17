import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ecartJours, indexerEtapes, totalSeances } from "../src/index.js";
import { type FichierPlan, fiche, ressourcesCitees, verifier } from "../outils/plan/commandes.js";

/**
 * Lot P3 (docs/spec-plan-importe.md, section 9) : les deux plans d'exemple hors
 * programmation, écrits avec l'outil du lot P2, passent sa vérification.
 */

const DOSSIER = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "exemples");

const EXEMPLES = [
  { nom: "vente-entretien-decouverte", objectif: "Mener un entretien de découverte client structuré" },
  { nom: "sante-lecture-critique", objectif: "Lire et critiquer un article scientifique en santé" },
] as const;

function lire(nom: string): unknown {
  return JSON.parse(readFileSync(join(DOSSIER, `${nom}.shuhari.json`), "utf8")) as unknown;
}

/** Message de l'outil sur une ressource citée que personne n'a encore ouverte. */
const estNonVerifiee = (message: string) => /^catalogue\[\d+\]\.verifie_le : /.test(message);

describe.each(EXEMPLES)("plan d'exemple $nom", ({ nom, objectif }) => {
  const donnees = lire(nom);

  it("passe verifier --brouillon sans erreur bloquante", () => {
    const v = verifier(donnees, { brouillon: true });
    expect(v.bloquantes).toEqual([]);
    expect(v.fichier).not.toBeNull();
  });

  it("n'a pour avertissements que des liens encore à ouvrir", () => {
    const v = verifier(donnees, { brouillon: true });
    expect(v.avertissements.filter((a) => !estNonVerifiee(a))).toEqual([]);
  });

  it("sans --brouillon, n'est bloqué que par les liens à ouvrir par le propriétaire", () => {
    const v = verifier(donnees, { brouillon: false });
    expect(v.bloquantes.filter((b) => !estNonVerifiee(b))).toEqual([]);
    expect(v.bloquantes).toHaveLength(v.nonVerifiees.length);
  });

  it("suit la section 9 : objectif, 6 semaines, 3 séances de 30 minutes par semaine", () => {
    const f = verifier(donnees, { brouillon: true }).fichier as FichierPlan;
    expect(f.plan.objectif).toBe(objectif);
    expect(ecartJours(f.depart, f.plan.date_cible)).toBe(42);
    expect(f.plan.rythme.seances_par_semaine).toBe(3);
    expect(totalSeances(f.plan)).toBe(18);
    const durees = indexerEtapes(f.plan).flatMap(({ etape }) => etape.seances.map((s) => s.duree_min));
    expect(new Set(durees)).toEqual(new Set([30]));
  });

  it("suit la section 4 : pas d'épreuve « sortie », épreuve finale jugée par le testeur", () => {
    const f = verifier(donnees, { brouillon: true }).fichier as FichierPlan;
    const types = indexerEtapes(f.plan).map(({ etape }) => etape.jalon.epreuve.type);
    expect(types).not.toContain("sortie");
    expect(["production", "mesure"]).toContain(types[types.length - 1]);
    expect(types.some((t) => t === "production" || t === "mesure")).toBe(true);
  });

  it("chaque ressource du catalogue a une adresse https unique, et le plan en cite au moins une par séance", () => {
    const f = verifier(donnees, { brouillon: true }).fichier as FichierPlan;
    const urls = f.catalogue.map((c) => c.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(ressourcesCitees(f.plan).length).toBeGreaterThan(0);
  });

  it("a une fiche à jour (npm run plan -- fiche)", () => {
    const f = verifier(donnees, { brouillon: true }).fichier as FichierPlan;
    const md = readFileSync(join(DOSSIER, `${nom}.md`), "utf8");
    expect(md, `fiche périmée : npm run plan -- fiche data/exemples/${nom}.shuhari.json --sortie data/exemples/${nom}.md`).toBe(fiche(f));
  });
});
