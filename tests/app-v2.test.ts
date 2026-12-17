import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { THEMES, THEME_PAR_DEFAUT } from "../app/src/theme/themes";
import {
  DOSSIER_ASSETS,
  type Image,
  RACINE,
  SORTIES,
  boiteEnglobante,
  decoderPng,
  ecartMax,
  encoderPng,
  lireSvg,
  produire,
} from "../outils/icones";

/**
 * Icône, démarrage et notifications (lot V2, docs/spec-visuel.md, section 3.2). Les PNG de
 * app/assets/ sont produits par outils/icones.ts à partir de docs/maquettes/icone/.
 */

const AUBE = THEMES[THEME_PAR_DEFAUT].couleurs;
const appJson = JSON.parse(readFileSync(join(RACINE, "app", "app.json"), "utf8")) as {
  expo: {
    name: string;
    icon: string;
    backgroundColor: string;
    android: { adaptiveIcon: Record<string, string> };
    web: { favicon: string };
    plugins: (string | [string, Record<string, unknown>])[];
  };
};
const expo = appJson.expo;

function plugin(nom: string): Record<string, unknown> | undefined {
  for (const p of expo.plugins) if (Array.isArray(p) && p[0] === nom) return p[1];
  return undefined;
}

function asset(fichier: string): Image {
  return decoderPng(readFileSync(join(DOSSIER_ASSETS, fichier)));
}

function pixel(image: Image, x: number, y: number): [number, number, number, number] {
  const k = (y * image.largeur + x) * 4;
  const p = image.pixels;
  return [p[k] ?? 0, p[k + 1] ?? 0, p[k + 2] ?? 0, p[k + 3] ?? 0];
}

function hex([r, v, b]: readonly number[]): string {
  return `#${[r, v, b].map((c) => (c ?? 0).toString(16).padStart(2, "0")).join("")}`;
}

/** Plus grande distance au centre, en fraction du côté, d'un pixel visible. */
function rayonOccupe(image: Image): number {
  const centre = image.largeur / 2;
  let max = 0;
  for (let y = 0; y < image.hauteur; y++) {
    for (let x = 0; x < image.largeur; x++) {
      if (pixel(image, x, y)[3] > 0) max = Math.max(max, Math.hypot(x + 0.5 - centre, y + 0.5 - centre));
    }
  }
  return max / image.largeur;
}

describe("PNG produits par outils/icones.ts", () => {
  for (const sortie of SORTIES) {
    it(`${sortie.fichier} correspond à ${sortie.source} (${sortie.taille} px)`, () => {
      const commite = asset(sortie.fichier);
      expect([commite.largeur, commite.hauteur]).toEqual([sortie.taille, sortie.taille]);
      // Régénérer donne la même image, à un niveau près par canal.
      expect(ecartMax(produire(sortie), commite)).toBeLessThanOrEqual(1);
    });
  }

  it("encoder puis décoder un PNG rend les mêmes pixels", () => {
    const image = produire({ fichier: "essai.png", source: "logo.svg", taille: 32, role: "essai" });
    expect(decoderPng(encoderPng(image)).pixels).toEqual(image.pixels);
  });
});

describe("couleurs du logo = jetons d'Aube", () => {
  it("les SVG sources utilisent fond, accent et lueur d'Aube", () => {
    const logo = lireSvg(readFileSync(join(RACINE, "docs", "maquettes", "icone", "logo.svg"), "utf8"));
    const couleurs = logo.formes.map((f) =>
      hex([f.couleur.r, f.couleur.v, f.couleur.b].map((c) => Math.round(c * 255))),
    );
    expect(couleurs).toEqual([AUBE.fond, AUBE.accent, AUBE.lueur]);
  });

  it("icon.png : fond Aube au centre, coins transparents (carré arrondi)", () => {
    const icone = asset("icon.png");
    expect(hex(pixel(icone, 512, 512))).toBe(AUBE.fond);
    expect(pixel(icone, 0, 0)[3]).toBe(0);
    expect(pixel(icone, 1023, 1023)[3]).toBe(0);
  });
});

describe("icône adaptative Android", () => {
  it("fond uni #1f1424, sans image de fond", () => {
    expect(expo.android.adaptiveIcon["backgroundColor"]).toBe(AUBE.fond);
    expect(expo.android.adaptiveIcon["backgroundImage"]).toBeUndefined();
  });

  it("le premier plan tient dans la zone sûre (disque de 66 dp sur 108)", () => {
    for (const fichier of ["android-icon-foreground.png", "android-icon-monochrome.png"]) {
      expect(rayonOccupe(asset(fichier))).toBeLessThanOrEqual(33 / 108);
    }
  });

  it("le calque monochrome est blanc sur transparent", () => {
    const mono = asset("android-icon-monochrome.png");
    for (let k = 0; k < mono.pixels.length; k += 4) {
      if ((mono.pixels[k + 3] ?? 0) > 0) expect(hex([...mono.pixels.subarray(k, k + 3)])).toBe("#ffffff");
    }
  });
});

describe("écran de démarrage", () => {
  const demarrage = plugin("expo-splash-screen");

  it("fond #1f1424, logo sans carré, 160 de large", () => {
    expect(demarrage).toEqual({
      image: "./assets/splash-icon.png",
      imageWidth: 160,
      resizeMode: "contain",
      backgroundColor: AUBE.fond,
    });
    const image = asset("splash-icon.png");
    // Sans carré : les coins et le centre du cercle sont transparents.
    expect(pixel(image, 0, 0)[3]).toBe(0);
    expect(pixel(image, 512, 512)[3]).toBe(0);
  });

  it("le logo est recadré : il occupe toute la largeur de l'image", () => {
    const image = asset("splash-icon.png");
    const colonneVisible = (x: number): boolean => {
      for (let y = 0; y < image.hauteur; y++) if (pixel(image, x, y)[3] > 0) return true;
      return false;
    };
    expect(colonneVisible(1)).toBe(true);
    expect(colonneVisible(image.largeur - 2)).toBe(true);
  });

  it("Android 12 et plus : le logo de 160 dp tient dans le disque visible de 192 dp", () => {
    // expo-splash-screen pose l'image de imageWidth dp au centre d'un carré de 288 dp ;
    // le système n'en montre qu'un disque de 192 dp de diamètre.
    const largeur = Number(demarrage?.["imageWidth"]);
    expect(rayonOccupe(asset("splash-icon.png")) * largeur).toBeLessThanOrEqual(192 / 2);
  });

  it("le fond de l'application avant le premier écran est celui d'Aube", () => {
    expect(expo.backgroundColor).toBe(AUBE.fond);
  });
});

describe("notifications", () => {
  const notifications = plugin("expo-notifications");

  it("petite icône et couleur #ffa577", () => {
    expect(notifications).toEqual({ icon: "./assets/notification-icon.png", color: AUBE.accent });
  });

  it("96 × 96, blanc sur transparent, dans la zone utile de 20 dp sur 24", () => {
    const image = asset("notification-icon.png");
    expect([image.largeur, image.hauteur]).toEqual([96, 96]);
    const marge = (2 / 24) * 96;
    let visibles = 0;
    for (let y = 0; y < 96; y++) {
      for (let x = 0; x < 96; x++) {
        const [r, v, b, a] = pixel(image, x, y);
        if (a === 0) continue;
        visibles++;
        expect([r, v, b]).toEqual([255, 255, 255]);
        expect(x >= Math.floor(marge) && x < 96 - Math.floor(marge)).toBe(true);
        expect(y >= Math.floor(marge) && y < 96 - Math.floor(marge)).toBe(true);
      }
    }
    expect(visibles).toBeGreaterThan(0);
  });
});

describe("app.json", () => {
  it("le nom affiché reste « Shuhari »", () => {
    expect(expo.name).toBe("Shuhari");
  });

  it("chaque image citée existe dans app/assets/", () => {
    const chemins = [
      expo.icon,
      expo.web.favicon,
      ...Object.entries(expo.android.adaptiveIcon)
        .filter(([cle]) => cle.endsWith("Image"))
        .map(([, valeur]) => valeur),
      String(plugin("expo-splash-screen")?.["image"]),
      String(plugin("expo-notifications")?.["icon"]),
    ];
    for (const chemin of chemins) expect(existsSync(join(RACINE, "app", chemin)), chemin).toBe(true);
  });
});

describe("lecture du SVG", () => {
  it("la boîte englobante du logo est celle attendue de la géométrie (section 3.1)", () => {
    const logo = lireSvg(readFileSync(join(RACINE, "docs", "maquettes", "icone", "logo.svg"), "utf8"));
    // Cercle de rayon 34 centré vers (60, 60), trait de 12 ; point de rayon 8 en (99, 37).
    // Le départ de l'arc, (77, 30.6), est arrondi : le centre réel bouge de quelques centièmes.
    const boite = boiteEnglobante(logo.formes.slice(1));
    expect(boite.x).toBeCloseTo(20, 1);
    expect(boite.y).toBeCloseTo(20, 1);
    expect(boite.x + boite.largeur).toBeCloseTo(107, 1);
    expect(boite.y + boite.hauteur).toBeCloseTo(100, 1);
  });
});
