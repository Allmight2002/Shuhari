import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PALETTES_PERSONNAGES } from "../app/src/theme/personnages";
import { NOMS_THEMES, THEMES } from "../app/src/theme/themes";
import {
  BOITE,
  GALAXIE,
  IDS_PERSONNAGES,
  MIRA,
  PERSONNAGE_PAR_DEFAUT,
  RIGEL,
  UNIVERS,
  accorde,
  avecArticleDefini,
  avecArticleIndefini,
  avecDe,
  descriptionAccessible,
  estIdPersonnage,
  forme,
  majuscule,
  palierDe,
  personnage,
  phraseChangement,
  type CouleursMedaillon,
  type Mot,
  type Personnage,
} from "../app/src/univers";

/**
 * Lot U1 (docs/spec-univers.md, sections 3 à 5) : le paquet de l'univers galaxie, Mira et
 * Rigel, leurs cinq paliers et leurs croquis.
 */

const PALIERS = [1, 2, 3, 4, 5] as const;
const DOSSIER = join(__dirname, "..", "app", "src", "univers");
/** Couleurs du jeu courant, telles que l'écran les passe : contour « texte », fond « surfaceAlt ». */
const MEDAILLONS: CouleursMedaillon[] = NOMS_THEMES.map((n) => ({
  contour: THEMES[n].couleurs.texte,
  fond: THEMES[n].couleurs.surfaceAlt,
}));

/** Les éléments nommés d'un croquis, sans le suffixe des morceaux (« mira-manteau-2 »). */
function elements(svg: string): Set<string> {
  return new Set([...svg.matchAll(/<g id="([a-z-]+?)(?:-\d+)?"/g)].map((m) => m[1] ?? ""));
}

/** Toutes les couleurs employées par un croquis. */
function couleurs(svg: string): Set<string> {
  return new Set([...svg.matchAll(/(?:fill|stroke)="(#[0-9a-fA-F]{3,8})"/g)].map((m) => (m[1] ?? "").toLowerCase()));
}

/** Teinte d'une couleur hexadécimale, en degrés. */
function teinte(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, v, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255) as [number, number, number];
  const max = Math.max(r, v, b);
  const min = Math.min(r, v, b);
  if (max === min) return 0;
  const d = max - min;
  const h = max === r ? ((v - b) / d) % 6 : max === v ? (b - r) / d + 2 : (r - v) / d + 4;
  return (h * 60 + 360) % 360;
}

describe("U1-1 · l'univers galaxie", () => {
  it("est le seul univers, avec deux personnages : Mira et Rigel", () => {
    expect(UNIVERS).toBe(GALAXIE);
    expect(GALAXIE.id).toBe("galaxie");
    expect(GALAXIE.personnages.map((p) => p.id)).toEqual(["mira", "rigel"]);
    expect(IDS_PERSONNAGES).toEqual(["mira", "rigel"]);
  });

  it("le vocabulaire a toutes ses formes", () => {
    const mots: Mot[] = Object.values(GALAXIE.vocabulaire);
    expect(mots).toHaveLength(3);
    for (const mot of mots) {
      expect(mot.singulier.trim()).not.toBe("");
      expect(mot.pluriel.trim()).not.toBe("");
      expect(mot.pluriel).not.toBe(mot.singulier);
      expect(["f", "m"]).toContain(mot.genre);
      expect(typeof mot.elision).toBe("boolean");
      // Pas de mot affiché qui dise « Galaxie » (tests/app-v6.test.ts).
      expect(`${mot.singulier} ${mot.pluriel}`).not.toMatch(/galaxie/i);
    }
    expect(GALAXIE.vocabulaire.etape).toEqual({ singulier: "planète", pluriel: "planètes", genre: "f", elision: false });
    expect(GALAXIE.vocabulaire.competence).toEqual({ singulier: "soleil", pluriel: "soleils", genre: "m", elision: false });
    expect(GALAXIE.vocabulaire.objectif.singulier).toBe("dernier soleil");
  });

  it("les accords suivent le genre, le nombre et l'élision", () => {
    const { etape, competence, objectif } = GALAXIE.vocabulaire;
    const elide: Mot = { singulier: "objectif", pluriel: "objectifs", genre: "m", elision: true };
    expect(forme(etape)).toBe("planète");
    expect(forme(etape, "pluriel")).toBe("planètes");
    expect(avecArticleDefini(etape)).toBe("la planète");
    expect(avecArticleDefini(competence)).toBe("le soleil");
    expect(avecArticleDefini(objectif)).toBe("le dernier soleil");
    expect(avecArticleDefini(elide)).toBe("l'objectif");
    expect(avecArticleDefini(etape, "pluriel")).toBe("les planètes");
    expect(avecArticleIndefini(etape)).toBe("une planète");
    expect(avecArticleIndefini(competence)).toBe("un soleil");
    expect(avecArticleIndefini(competence, "pluriel")).toBe("des soleils");
    expect(avecDe(etape)).toBe("de la planète");
    expect(avecDe(competence)).toBe("du soleil");
    expect(avecDe(elide)).toBe("de l'objectif");
    const allume = { m: "allumé", f: "allumée", mp: "allumés", fp: "allumées" };
    expect(accorde(etape, "pluriel", allume)).toBe("allumées");
    expect(accorde(competence, "singulier", allume)).toBe("allumé");
    expect(majuscule(avecArticleDefini(etape))).toBe("La planète");
  });
});

describe("U1-2 · Mira et Rigel", () => {
  it("ont leur nom par défaut, leur titre et leur genre (cahier, onglet Personnages)", () => {
    expect([MIRA.nomParDefaut, MIRA.titre, MIRA.genre]).toEqual(["Mira", "apprentie mage des étoiles", "f"]);
    expect([RIGEL.nomParDefaut, RIGEL.titre, RIGEL.genre]).toEqual(["Rigel", "apprenti chevalier des étoiles", "m"]);
  });

  it("Mira par défaut (U-D3), et un identifiant se vérifie", () => {
    expect(PERSONNAGE_PAR_DEFAUT).toBe("mira");
    expect(personnage("rigel")).toBe(RIGEL);
    expect(personnage("mira")).toBe(MIRA);
    expect(estIdPersonnage("rigel")).toBe(true);
    expect(estIdPersonnage("ninja")).toBe(false);
    expect(estIdPersonnage(undefined)).toBe(false);
  });

  it.each([MIRA, RIGEL])("$nomParDefaut a 5 paliers, numérotés de 1 à 5, chacun avec une ligne non vide", (p: Personnage) => {
    expect(p.paliers.map((x) => x.palier)).toEqual([...PALIERS]);
    for (const x of p.paliers) {
      expect(x.ligne.trim()).not.toBe("");
      expect(x.element.trim()).not.toBe("");
    }
    // Du palier 2 au palier 5, la ligne dit ce qui s'ajoute.
    for (const x of p.paliers.slice(1)) expect(x.ligne).toBe(`+ ${x.element}`);
    for (const n of PALIERS) expect(palierDe(p, n).palier).toBe(n);
  });

  it("les lignes suivent le tableau des paliers du cahier", () => {
    expect(MIRA.paliers.map((x) => x.element)).toEqual([
      "tunique simple et plume de lumière",
      "carnet d'étoiles",
      "capuche semée d'étoiles",
      "petites étoiles qui flottent autour d'elle",
      "long manteau couleur de nuit",
    ]);
    expect(RIGEL.paliers.map((x) => x.element)).toEqual([
      "tenue de voyage et sac à dos",
      "astrolabe",
      "cape courte",
      "longue-vue à la ceinture",
      "cape longue et insigne de chevalier",
    ]);
  });

  it("description accessible et phrase du bilan, avec le nom choisi", () => {
    expect(descriptionAccessible(MIRA, 2)).toBe("Mira, apprentie mage des étoiles, palier 2 sur 5 : carnet d'étoiles");
    expect(descriptionAccessible(MIRA, 2, "Lumi")).toBe("Lumi, apprentie mage des étoiles, palier 2 sur 5 : carnet d'étoiles");
    expect(descriptionAccessible(RIGEL, 5)).toBe(
      "Rigel, apprenti chevalier des étoiles, palier 5 sur 5 : cape longue et insigne de chevalier",
    );
    expect(phraseChangement(MIRA, 2)).toBe("Mira a changé : + carnet d'étoiles.");
    expect(phraseChangement(RIGEL, 3, "Orion")).toBe("Orion a changé : + cape courte.");
  });

  it("garde-fous de propriété intellectuelle : aucun objet ni nom interdit par le cahier", () => {
    const interdits =
      /baguette|lunettes|cicatrice|blason|maison|sabre|moine|tresse|armure|constellation|jedi|sith|poudlard|hogwarts|chakra|zodiaque|python/i;
    for (const p of [MIRA, RIGEL]) {
      const textes = [p.nomParDefaut, p.titre, ...p.paliers.flatMap((x) => [x.element, x.ligne])];
      expect(textes.filter((t) => interdits.test(t))).toEqual([]);
      for (const x of p.paliers) expect(x.image(MEDAILLONS[0]!)).not.toMatch(/<text|<image|href=/);
    }
  });
});

describe("U1-3 · les croquis", () => {
  const cas = [MIRA, RIGEL].flatMap((p) => p.paliers.map((x) => [p.nomParDefaut, x.palier, p, x] as const));

  it.each(cas)("%s, palier %i : 20 Ko au plus, boîte de 120 × 120, dans chaque jeu de couleurs", (_n, _p, _perso, x) => {
    for (const c of MEDAILLONS) {
      const svg = x.image(c);
      expect(Buffer.byteLength(svg, "utf8")).toBeLessThanOrEqual(20 * 1024);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
      expect(svg.endsWith("</svg>")).toBe(true);
      expect(svg).toContain(`viewBox="0 0 ${BOITE} ${BOITE}"`);
      expect(BOITE).toBe(120);
      // Le médaillon prend le fond et le contour du jeu de couleurs.
      expect(svg).toContain(`fill="${c.fond}" stroke="${c.contour}"`);
    }
  });

  it.each(cas)("%s, palier %i : l'accent et trois couleurs du personnage, plus le contour et le fond", (_n, _p, perso, x) => {
    const palette = PALETTES_PERSONNAGES[perso.id];
    for (const c of MEDAILLONS) {
      const permises = new Set([palette.accent, palette.peau, palette.cheveux, palette.tenue, c.contour, c.fond].map((h) => h.toLowerCase()));
      expect([...couleurs(x.image(c))].filter((h) => !permises.has(h))).toEqual([]);
      expect(couleurs(x.image(c)).has(palette.accent.toLowerCase())).toBe(true);
    }
  });

  it.each([MIRA, RIGEL])("$nomParDefaut : chaque palier garde les éléments du précédent et en ajoute un", (p: Personnage) => {
    const c = MEDAILLONS[0]!;
    const parPalier = p.paliers.map((x) => elements(x.image(c)));
    expect(parPalier[0]!.size).toBe(2);
    for (let i = 1; i < 5; i++) {
      const avant = parPalier[i - 1]!;
      const apres = parPalier[i]!;
      expect([...avant].filter((e) => !apres.has(e))).toEqual([]);
      expect(apres.size).toBe(avant.size + 1);
    }
  });

  it("une couleur illisible ne passe pas dans le document", () => {
    const svg = MIRA.paliers[0].image({ contour: '"/><script', fond: "#3a2742" });
    expect(svg).not.toContain("<script");
    expect(svg).toContain('stroke="none"');
  });

  it("palettes : violet pour Mira, ambre pour Rigel, couleurs hexadécimales", () => {
    for (const palette of Object.values(PALETTES_PERSONNAGES)) {
      for (const hex of Object.values(palette)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    }
    const violet = teinte(PALETTES_PERSONNAGES.mira.accent);
    const ambre = teinte(PALETTES_PERSONNAGES.rigel.accent);
    expect(violet).toBeGreaterThan(250);
    expect(violet).toBeLessThan(290);
    expect(ambre).toBeGreaterThan(25);
    expect(ambre).toBeLessThan(50);
  });
});

describe("U1-4 · un paquet de données pur", () => {
  it("aucun fichier du paquet n'importe React Native, aucune couleur n'y est écrite en dur", () => {
    for (const nom of readdirSync(DOSSIER)) {
      const source = readFileSync(join(DOSSIER, nom), "utf8");
      expect(source, nom).not.toMatch(/from ['"]react-native|from ['"]react['"]/);
      expect(source, nom).not.toMatch(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{1,5})?\b/);
    }
  });
});
