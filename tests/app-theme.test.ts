import { describe, expect, it } from "vitest";
import {
  CONTRASTE_MIN,
  ECHELLE_ESPACES,
  JETONS,
  NOMS_THEMES,
  PAIRES_CONTRASTE,
  THEMES,
  THEME_PAR_DEFAUT,
  contraste,
  lireNomTheme,
} from "../app/src/theme/themes";

/**
 * Fondations visuelles (lot V1, docs/spec-visuel.md, sections 4 à 6). Logique pure, sans
 * React Native : les trois thèmes, leurs contrastes et la lecture de la préférence.
 */

describe("thèmes", () => {
  it("le thème par défaut est Aube (décision D1)", () => {
    expect(THEME_PAR_DEFAUT).toBe("aube");
  });

  it("les trois thèmes ont exactement les mêmes dix jetons", () => {
    expect(JETONS).toHaveLength(10);
    for (const nom of NOMS_THEMES) {
      expect(Object.keys(THEMES[nom].couleurs).sort()).toEqual([...JETONS].sort());
      for (const j of JETONS) expect(THEMES[nom].couleurs[j]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("chaque thème porte son propre nom", () => {
    for (const nom of NOMS_THEMES) expect(THEMES[nom].nom).toBe(nom);
  });

  it("les jetons d'Aube sont ceux de la spécification", () => {
    expect(THEMES.aube.couleurs).toEqual({
      fond: "#1f1424",
      surface: "#2e1f35",
      surfaceAlt: "#3a2742",
      bord: "#47304f",
      texte: "#fff4ec",
      texteDoux: "#d6bfca",
      accent: "#ffa577",
      surAccent: "#1f1424",
      lueur: "#ffd9b8",
      alerte: "#ffcf6e",
    });
  });

  it.each(NOMS_THEMES)("%s : chaque paire texte / fond dépasse 4,5:1 (WCAG 2.1)", (nom) => {
    const c = THEMES[nom].couleurs;
    for (const [texte, fond] of PAIRES_CONTRASTE) {
      expect(contraste(c[texte], c[fond]), `${texte} sur ${fond}`).toBeGreaterThanOrEqual(CONTRASTE_MIN);
    }
  });

  it("les contrastes calculés concordent avec le tableau de la spécification", () => {
    const a = THEMES.aube.couleurs;
    expect(contraste(a.texte, a.fond)).toBeCloseTo(16.4, 1);
    expect(contraste(a.surAccent, a.accent)).toBeCloseTo(9.2, 1);
    const e = THEMES.encre.couleurs;
    expect(contraste(e.alerte, e.surfaceAlt)).toBeCloseTo(5.4, 1);
  });

  it("le calcul de contraste va de 1 (même couleur) à 21 (noir sur blanc)", () => {
    expect(contraste("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(() => contraste("rouge", "#ffffff")).toThrow();
  });

  it("les tailles de texte respectent les minimums de la spécification", () => {
    for (const nom of NOMS_THEMES) {
      const t = THEMES[nom].typo;
      expect(t.corps.fontSize).toBe(17);
      expect(t.secondaire.fontSize).toBe(15);
      expect(t.titreEcran.fontSize).toBe(28);
      expect(t.titreCarte.fontSize).toBe(22);
      expect(t.surtitre.textTransform).toBe("uppercase");
    }
  });

  it("l'échelle d'espacement est celle de la section 6", () => {
    expect(ECHELLE_ESPACES).toEqual([4, 8, 12, 16, 20, 24, 28, 40]);
  });
});

describe("préférence de thème", () => {
  it("lit un nom de thème connu", () => {
    for (const nom of NOMS_THEMES) expect(lireNomTheme(nom)).toBe(nom);
  });

  it.each([null, undefined, "", "AUBE", "jour", "{}", 3, {}, ["nuit"]])(
    "retombe sur Aube pour %j",
    (brut) => {
      expect(lireNomTheme(brut)).toBe("aube");
    },
  );
});
