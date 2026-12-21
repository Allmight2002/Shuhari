import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOUTONS_QUESTION as BOUTONS_APP, LIBELLE_BOUTON as LIBELLE_APP } from "../app/src/logique/revision";
import {
  BOUTONS_QUESTION,
  type EntreesPrompt,
  LIBELLE_BOUTON,
  LISTE_RELECTURE,
  assembler,
  construirePrompt,
  extraireJson,
  lendemain,
  verifier,
} from "../outils/plan/commandes.js";

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");
const MODELE = lire("outils/plan/prompt.md");
const TYPES = lire("src/types.ts");

/** Interfaces copiées dans le prompt (section 7) : elles doivent rester celles du moteur. */
const INTERFACES = ["Plan", "Competence", "Etape", "Seance", "Jalon", "Epreuve", "QuestionQuiz", "EntreeCatalogue"];
const ALIAS = ["TypeEpreuve", "NiveauQuestion", "TypeRessource"];

/**
 * Champs de l'entraînement (docs/spec-entrainement.md) : le prompt d'apprentissage ne les
 * demande pas, ils viennent de ia/prompt-entrainement.ts et de ia/entrainement.ts.
 */
const HORS_PROMPT: Record<string, readonly string[]> = {
  Plan: ["type", "programme"],
  Seance: ["modele", "semaine", "bloc", "allegee"],
  Epreuve: ["mesures"],
};

/** Champs d'une interface, « nom?: type », sans les commentaires ni les espaces. */
function champs(source: string, nom: string): string[] {
  const m = new RegExp(`interface ${nom} \\{\\n([\\s\\S]*?)\\n\\}`).exec(source);
  if (!m) throw new Error(`interface ${nom} introuvable`);
  return m[1]!
    .split("\n")
    .map((l) => l.replace(/\/\/.*$/, "").trim())
    .filter((l) => /^\w+\??:/.test(l))
    .map((l) => l.replace(/\s+/g, "").replace(/;$/, ""));
}

function alias(source: string, nom: string): string {
  const m = new RegExp(`type ${nom} = ([^;]+);`).exec(source);
  if (!m) throw new Error(`type ${nom} introuvable`);
  return m[1]!.replace(/\s+/g, "");
}

const ENTREES: EntreesPrompt = {
  objectif: "Préparer une présentation orale de dix minutes (exemple fictif)",
  date: "2027-02-15",
  echeance: "souple",
  rythme: 3,
  duree: 30,
  depart: "2027-01-04",
  niveau: "débutant",
};

describe("PL6 · le prompt suit le moteur", () => {
  it.each(INTERFACES)("l'interface %s du prompt a les champs de src/types.ts", (nom) => {
    const hors = HORS_PROMPT[nom] ?? [];
    expect(champs(MODELE, nom)).toEqual(champs(TYPES, nom).filter((c) => !hors.includes(c.split(/[?:]/)[0]!)));
  });
  it.each(ALIAS)("le type %s du prompt est celui de src/types.ts", (nom) => {
    expect(alias(MODELE, nom)).toBe(alias(TYPES, nom));
  });
  it("l'exemple du prompt est un plan valide (brouillon), avec une compétence et deux étapes", () => {
    const bloc = /```json\n([\s\S]*?)\n```/.exec(MODELE);
    expect(bloc).not.toBeNull();
    const f = assembler(bloc![1]!, "2027-01-04");
    expect(f.ok).toBe(true);
    if (!f.ok) return;
    expect(f.valeur.plan.competences).toHaveLength(1);
    expect(f.valeur.plan.competences[0]!.etapes).toHaveLength(2);
    expect(f.valeur.catalogue.every((c) => c.verifie_le === null)).toBe(true);
    expect(verifier(f.valeur, { brouillon: true }).bloquantes).toEqual([]);
  });
  it("contient les règles de la section 4 et la consigne de sortie", () => {
    for (const mot of ["4 à 12 semaines", "entre 10 et 90 minutes", "« production » ou une « mesure »", "2 ou 3 choix", "10 questions au plus", "un seul objet JSON", "tutoiement"]) {
      expect(MODELE).toContain(mot);
    }
  });
});

describe("PL7 · construire le prompt", () => {
  it("remplace toutes les entrées et enlève le commentaire destiné à l'animateur", () => {
    const r = construirePrompt(MODELE, ENTREES);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeur).not.toMatch(/\{\{|\}\}|<!--/);
    expect(r.valeur.startsWith("# Ton rôle")).toBe(true);
    expect(r.valeur).toContain("- Objectif : Préparer une présentation orale de dix minutes (exemple fictif)");
    expect(r.valeur).toContain("- Départ du plan : 2027-01-04, soit 6 semaines jusqu'à la date visée");
    expect(r.valeur).toContain("- Contraintes : aucune");
    expect(r.valeur).toContain("`echeance` vaut « souple »");
  });
  it("ne remplace pas une entrée qui contient elle-même des accolades", () => {
    const r = construirePrompt(MODELE, { ...ENTREES, contraintes: "pas le {{objectif}}" });
    expect(r.ok && r.valeur).toContain("- Contraintes : pas le {{objectif}}");
  });
  it("refuse des entrées incohérentes avec un message clair", () => {
    expect(construirePrompt(MODELE, { ...ENTREES, date: "2027-01-04" })).toEqual({ ok: false, erreur: "la date visée doit suivre le départ" });
    expect(construirePrompt(MODELE, { ...ENTREES, rythme: 0 }).ok).toBe(false);
    expect(construirePrompt(MODELE, { ...ENTREES, duree: 120 }).ok).toBe(false);
    expect(construirePrompt(MODELE, { ...ENTREES, objectif: " " }).ok).toBe(false);
    expect(construirePrompt("Objectif : {{inconnue}}", ENTREES)).toEqual({ ok: false, erreur: "le modèle du prompt cite des entrées inconnues : inconnue" });
  });
  it("le départ par défaut est le lendemain", () => {
    expect(lendemain("2026-12-31")).toBe("2027-01-01");
  });
  it("extraireJson prend le bloc de code, même avec du texte qui contient des accolades autour", () => {
    expect(extraireJson('Note {importante}.\n```json\n{"a": 1}\n```\nFin {ici}.')).toEqual({ ok: true, valeur: { a: 1 } });
  });
});

describe("PL8 · relecture et données des testeurs", () => {
  it("docs/relecture-plan.md reprend la liste de relecture de la fiche", () => {
    const doc = lire("docs/relecture-plan.md");
    for (const point of LISTE_RELECTURE) expect(doc).toContain(`- [ ] ${point}`);
    expect(LISTE_RELECTURE).toHaveLength(8);
  });
  it("plans-testeurs/ est ignoré par Git", () => {
    expect(lire(".gitignore").split("\n")).toContain("plans-testeurs/");
  });
  it("l'outil et l'application ont la même limite de bouton de notification", () => {
    expect(LIBELLE_BOUTON).toBe(LIBELLE_APP);
    expect(BOUTONS_QUESTION).toBe(BOUTONS_APP);
  });
});
