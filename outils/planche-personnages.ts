/**
 * Rend la planche des personnages (lot U1, docs/spec-univers.md, section 8) :
 * docs/maquettes/personnages.png. Les 10 croquis de Mira et Rigel, à 160 px et à 48 px, sur
 * le fond de chacun des trois jeux de couleurs, avec le nom et le palier sous chaque image.
 *
 * Le script assemble la planche en un seul SVG (les croquis y sont posés tels que
 * l'application les reçoit, contour « texte » et médaillon « surfaceAlt » du jeu de
 * couleurs), puis le convertit en PNG avec rsvg-convert (paquet librsvg2-bin). Depuis la
 * racine du dépôt :
 *
 *     npx tsc -p tsconfig.outil.json && node dist/outils/planche-personnages.js
 *
 * Options : `--svg <fichier>` écrit aussi le SVG de la planche ; `--sortie <fichier>` change
 * le PNG produit (par défaut docs/maquettes/personnages.png).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NOMS_THEMES, THEMES, type Theme } from "../app/src/theme/themes.js";
import { type Personnage, UNIVERS } from "../app/src/univers/index.js";

const GRAND = 160;
const PETIT = 48;
const MARGE = 32;
const ECART_IMAGES = 14;
const CELLULE = GRAND + ECART_IMAGES + PETIT + 30;
const HAUTEUR_LIGNE = GRAND + 62;
const ENTETE_THEME = 56;
const POLICE = "Inter, DejaVu Sans, sans-serif";

function echapper(texte: string): string {
  return texte.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Pose un document SVG complet à la place et à la taille voulues. */
function poser(svg: string, x: number, y: number, taille: number): string {
  return svg.replace("<svg ", `<svg x="${x}" y="${y}" width="${taille}" height="${taille}" `);
}

function texte(x: number, y: number, contenu: string, couleur: string, taille: number, graisse = 400): string {
  return `<text x="${x}" y="${y}" fill="${couleur}" font-family="${POLICE}" font-size="${taille}" font-weight="${graisse}">${echapper(contenu)}</text>`;
}

function lignePersonnage(perso: Personnage, theme: Theme, y: number): string {
  const c = theme.couleurs;
  return perso.paliers
    .map((p, i) => {
      const x = MARGE + i * CELLULE;
      const svg = p.image({ contour: c.texte, fond: c.surfaceAlt });
      return (
        poser(svg, x, y, GRAND) +
        poser(svg, x + GRAND + ECART_IMAGES, y + GRAND - PETIT, PETIT) +
        texte(x, y + GRAND + 24, `${perso.nomParDefaut} · palier ${p.palier}`, c.texte, 16, 600) +
        texte(x, y + GRAND + 44, p.ligne, c.texteDoux, 13)
      );
    })
    .join("");
}

/** Le SVG de toute la planche. */
export function planche(): string {
  const personnages = UNIVERS.personnages;
  const largeur = MARGE * 2 + 5 * CELLULE - 30;
  const hauteurTheme = ENTETE_THEME + personnages.length * HAUTEUR_LIGNE + 16;
  const hauteur = NOMS_THEMES.length * hauteurTheme;
  const blocs = NOMS_THEMES.map((nom, t) => {
    const theme = THEMES[nom];
    const y0 = t * hauteurTheme;
    return (
      `<rect x="0" y="${y0}" width="${largeur}" height="${hauteurTheme}" fill="${theme.couleurs.fond}"/>` +
      texte(MARGE, y0 + 36, `Jeu de couleurs : ${theme.libelle}`, theme.couleurs.texte, 20, 600) +
      personnages.map((p, i) => lignePersonnage(p, theme, y0 + ENTETE_THEME + i * HAUTEUR_LIGNE)).join("")
    );
  }).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}" viewBox="0 0 ${largeur} ${hauteur}">` +
    blocs +
    `</svg>`
  );
}

function principal(args: readonly string[]): void {
  const option = (nom: string): string | undefined => {
    const i = args.indexOf(nom);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const sortie = option("--sortie") ?? join(process.cwd(), "docs", "maquettes", "personnages.png");
  const fichierSvg = option("--svg") ?? join(mkdtempSync(join(tmpdir(), "planche-")), "personnages.svg");
  writeFileSync(fichierSvg, planche());
  execFileSync("rsvg-convert", ["--format", "png", "--output", sortie, fichierSvg], { stdio: "inherit" });
  console.log(`Planche écrite : ${sortie}`);
}

if (process.argv[1]?.endsWith("planche-personnages.js") || process.argv[1]?.endsWith("planche-personnages.ts")) {
  principal(process.argv.slice(2));
}
