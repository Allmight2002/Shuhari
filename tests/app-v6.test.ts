import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { ONGLETS, entreesPlus } from "../app/src/logique/aujourdhui";
import { MENU } from "../app/src/menu";

/**
 * Lot V6 (docs/spec-visuel.md, section 14) : aucune couleur écrite en dur hors du thème,
 * anciens styles retirés, et l'onglet « Carte » partout où l'utilisateur le voit.
 */

const RACINE = join(__dirname, "..", "app", "src");
const THEME = join(RACINE, "theme") + sep;

function sources(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return sources(chemin);
    return /\.(ts|tsx)$/.test(nom) ? [chemin] : [];
  });
}

const FICHIERS = sources(RACINE);
const HORS_THEME = FICHIERS.filter((f) => !f.startsWith(THEME));

/** Lignes d'un fichier qui contiennent le motif, en « chemin:ligne ». */
function trouver(motif: RegExp, fichiers: readonly string[]): string[] {
  return fichiers.flatMap((f) =>
    readFileSync(f, "utf8")
      .split("\n")
      .flatMap((ligne, i) => (motif.test(ligne) ? [`${relative(RACINE, f)}:${i + 1}`] : [])),
  );
}

describe("V6-1 · aucune couleur en dur hors de app/src/theme/", () => {
  it("le parcours des sources trouve bien des fichiers, dans et hors du thème", () => {
    expect(HORS_THEME.length).toBeGreaterThan(30);
    expect(FICHIERS.length).toBeGreaterThan(HORS_THEME.length);
  });

  it("aucune couleur hexadécimale", () => {
    expect(trouver(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{1,5})?\b/, HORS_THEME)).toEqual([]);
  });

  it("aucune couleur rgb(), hsl() ou nommée", () => {
    expect(trouver(/\b(?:rgba?|hsla?)\(/, HORS_THEME)).toEqual([]);
    expect(trouver(/(?:color|Color)\s*[:=]\s*['"](?!transparent)[a-z]+['"]/, HORS_THEME)).toEqual([]);
  });

  it("le motif reconnaît bien une couleur écrite en dur", () => {
    expect(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{1,5})?\b/.test("color: '#fff'")).toBe(true);
    expect(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{1,5})?\b/.test("color: '#1f1424'")).toBe(true);
  });
});

describe("V6-2 · anciens styles retirés", () => {
  it("plus de COULEURS ni de feuille de style « s » partagée", () => {
    expect(trouver(/\bCOULEURS\b/, FICHIERS)).toEqual([]);
    expect(trouver(/import\s*\{[^}]*\bs\b[^}]*\}\s*from\s*'[./]*theme'/, FICHIERS)).toEqual([]);
  });

  it("l'ancien composant Bouton n'existe plus", () => {
    expect(existsSync(join(RACINE, "composants", "Bouton.tsx"))).toBe(false);
    expect(trouver(/composants\/Bouton'|from '\.\/Bouton'/, FICHIERS)).toEqual([]);
  });
});

describe("V6-3 · l'onglet s'appelle « Carte »", () => {
  it("libellé de l'onglet et du registre, route /galaxie inchangée", () => {
    expect(ONGLETS.find((o) => o.route === "/galaxie")?.libelle).toBe("Carte");
    expect(MENU.find((e) => e.route === "/galaxie")?.libelle).toBe("Carte");
    expect(entreesPlus(MENU).some((e) => e.route === "/galaxie")).toBe(false);
  });

  it("aucun texte affiché ne dit « Galaxie »", () => {
    // Les commentaires, les noms internes et la route peuvent garder le mot.
    const textes = HORS_THEME.flatMap((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .filter((l) => !/^\s*(\*|\/\/|\/\*|import\b)|\bfrom\s+['"]/.test(l))
        .flatMap((l) => [...l.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`\n]*)`|>([^<>{}\n]+)</g)])
        .map((m) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? "")
        .filter((t) => /Galaxie/.test(t) || (/galaxie/.test(t) && /\s/.test(t))),
    );
    expect(textes).toEqual([]);
  });
});
