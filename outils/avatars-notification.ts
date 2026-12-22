/**
 * Produit les photos de profil des rappels affichés comme une conversation
 * (docs/spec-notifications.md, section 14) : le portrait de Mira, celui de Rigel et le repère
 * du registre sobre, en PNG ronds de 256 px, rangés dans le module Android
 * app/modules/rappels-conversation. Le portrait reprend le dessin du compagnon au palier 1,
 * cadré sur le visage, sur les couleurs du jeu « Aube ». Conversion avec rsvg-convert
 * (paquet librsvg2-bin). Depuis la racine du dépôt :
 *
 *     npx tsc -p tsconfig.outil.json && node dist/outils/avatars-notification.js
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { THEMES } from "../app/src/theme/themes.js";
import { UNIVERS } from "../app/src/univers/index.js";

const TAILLE = 256;
/** Cadrage « photo de profil » dans la boîte de 120 : la tête et les épaules. */
const CADRE = { x: 32, y: 17, cote: 56 };
const DOSSIER = "app/modules/rappels-conversation/android/src/main/res/drawable-nodpi";

const COULEURS = THEMES.aube.couleurs;

/** Découpe en rond et pose le fond : `dedans` est dessiné dans le repère `boite`. */
function rond(dedans: string, boite: string): string {
  const r = TAILLE / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TAILLE}" height="${TAILLE}" viewBox="0 0 ${TAILLE} ${TAILLE}">` +
    `<clipPath id="rond"><circle cx="${r}" cy="${r}" r="${r}"/></clipPath>` +
    `<g clip-path="url(#rond)"><rect width="${TAILLE}" height="${TAILLE}" fill="${COULEURS.surfaceAlt}"/>` +
    `<svg width="${TAILLE}" height="${TAILLE}" viewBox="${boite}">${dedans}</svg></g></svg>`
  );
}

/** Le dessin du personnage sans son médaillon, cadré sur le visage. */
export function portrait(dessin: string): string {
  const dedans = dessin
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>$/, "")
    .replace(/^<circle [^>]*\/>/, "")
    // Agrandi à ce point, le contour du croquis serait trop épais.
    .replace('stroke-width="2.5"', 'stroke-width="1.4"');
  return rond(dedans, `${CADRE.x} ${CADRE.y} ${CADRE.cote} ${CADRE.cote}`);
}

/** Le repère du registre sobre : un cercle, sans personnage. */
export function repere(): string {
  return rond(
    `<circle cx="60" cy="60" r="30" fill="none" stroke="${COULEURS.accent}" stroke-width="10"/>` +
      `<circle cx="60" cy="60" r="10" fill="${COULEURS.texte}"/>`,
    "0 0 120 120",
  );
}

export function avatars(): Record<string, string> {
  const couleurs = { contour: COULEURS.texte, fond: COULEURS.surfaceAlt };
  return {
    ...Object.fromEntries(UNIVERS.personnages.map((p) => [p.id, portrait(p.paliers[0].image(couleurs))])),
    cercle: repere(),
  };
}

function principal(): void {
  const travail = mkdtempSync(join(tmpdir(), "avatars-"));
  for (const [nom, svg] of Object.entries(avatars())) {
    const source = join(travail, `${nom}.svg`);
    const sortie = join(process.cwd(), DOSSIER, `shuhari_avatar_${nom}.png`);
    writeFileSync(source, svg);
    execFileSync("rsvg-convert", ["--format", "png", "--output", sortie, source], { stdio: "inherit" });
    console.log(`Portrait écrit : ${sortie}`);
  }
}

if (process.argv[1]?.endsWith("avatars-notification.js") || process.argv[1]?.endsWith("avatars-notification.ts")) {
  principal();
}
