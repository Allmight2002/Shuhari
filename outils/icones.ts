/**
 * Génère les PNG de l'icône, de l'écran de démarrage et de la petite icône de notification
 * (lot V2, docs/spec-visuel.md, section 3.2) à partir des SVG de docs/maquettes/icone/.
 *
 * Sans dépendance : le script lit le petit sous-ensemble de SVG employé par ces fichiers
 * (rect à coins arrondis, cercle, chemin fait de segments et d'arcs circulaires, groupes
 * translate/scale), calcule pour chaque pixel la distance à chaque forme (lissage sur un
 * pixel) et écrit les PNG avec node:zlib.
 *
 * Régénérer les images (Node 22.18 ou plus, qui exécute le TypeScript tel quel) :
 *
 *     node outils/icones.ts
 *
 * Contrôler que les PNG du dépôt correspondent aux SVG, sans rien écrire :
 *
 *     node outils/icones.ts --verifier
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

export const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DOSSIER_SVG = join(RACINE, "docs", "maquettes", "icone");
export const DOSSIER_ASSETS = join(RACINE, "app", "assets");

// ---------------------------------------------------------------------------------------
// Géométrie

/** Couleur sRGB, composantes de 0 à 1. */
export interface Couleur {
  readonly r: number;
  readonly v: number;
  readonly b: number;
}

interface Segment {
  readonly type: "segment";
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

interface Arc {
  readonly type: "arc";
  readonly cx: number;
  readonly cy: number;
  readonly rayon: number;
  /** Angle de départ et étendue signée, en radians (repère SVG, y vers le bas). */
  readonly depart: number;
  readonly etendue: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

type Morceau = Segment | Arc;

export type Forme =
  | {
      readonly type: "rect";
      readonly x: number;
      readonly y: number;
      readonly largeur: number;
      readonly hauteur: number;
      readonly rayon: number;
      readonly couleur: Couleur;
    }
  | { readonly type: "disque"; readonly cx: number; readonly cy: number; readonly r: number; readonly couleur: Couleur }
  | { readonly type: "trait"; readonly morceaux: readonly Morceau[]; readonly demiLargeur: number; readonly couleur: Couleur };

export interface Dessin {
  /** Boîte de vue du SVG : x, y, largeur, hauteur. */
  readonly vue: readonly [number, number, number, number];
  readonly formes: readonly Forme[];
}

export interface Boite {
  readonly x: number;
  readonly y: number;
  readonly largeur: number;
  readonly hauteur: number;
}

// ---------------------------------------------------------------------------------------
// Lecture du SVG

function attributs(balise: string): Map<string, string> {
  const resultat = new Map<string, string>();
  for (const m of balise.matchAll(/([a-zA-Z:-]+)\s*=\s*"([^"]*)"/g)) {
    const [, nom, valeur] = m;
    if (nom !== undefined && valeur !== undefined) resultat.set(nom, valeur);
  }
  return resultat;
}

function nombre(attrs: Map<string, string>, nom: string, defaut?: number): number {
  const brut = attrs.get(nom);
  if (brut === undefined) {
    if (defaut === undefined) throw new Error(`Attribut « ${nom} » manquant.`);
    return defaut;
  }
  const valeur = Number(brut);
  if (!Number.isFinite(valeur)) throw new Error(`Attribut « ${nom} » illisible : ${brut}`);
  return valeur;
}

export function lireCouleur(brut: string): Couleur | null {
  const texte = brut.trim().toLowerCase();
  if (texte === "none") return null;
  if (texte === "white") return { r: 1, v: 1, b: 1 };
  if (texte === "black") return { r: 0, v: 0, b: 0 };
  let hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(texte)?.[1];
  if (hex === undefined) throw new Error(`Couleur non prise en charge : ${brut}`);
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
  const canal = (i: number): number => parseInt(hex.slice(i, i + 2), 16) / 255;
  return { r: canal(0), v: canal(2), b: canal(4) };
}

/** Transformation affine réduite à une échelle uniforme suivie d'une translation. */
interface Transfo {
  readonly echelle: number;
  readonly dx: number;
  readonly dy: number;
}

const IDENTITE: Transfo = { echelle: 1, dx: 0, dy: 0 };

function composer(parent: Transfo, enfant: Transfo): Transfo {
  return {
    echelle: parent.echelle * enfant.echelle,
    dx: parent.dx + parent.echelle * enfant.dx,
    dy: parent.dy + parent.echelle * enfant.dy,
  };
}

function lireTransfo(brut: string | undefined): Transfo {
  let t = IDENTITE;
  if (brut === undefined) return t;
  for (const m of brut.matchAll(/(translate|scale)\s*\(([^)]*)\)/g)) {
    const args = (m[2] ?? "").trim().split(/[\s,]+/).map(Number);
    const [a = 0, b] = args;
    if (m[1] === "translate") {
      t = composer(t, { echelle: 1, dx: a, dy: b ?? 0 });
    } else {
      if (b !== undefined && b !== a) throw new Error("Échelle non uniforme non prise en charge.");
      t = composer(t, { echelle: a, dx: 0, dy: 0 });
    }
  }
  const reste = brut.replace(/(translate|scale)\s*\([^)]*\)/g, "").trim();
  if (reste !== "") throw new Error(`Transformation non prise en charge : ${brut}`);
  return t;
}

function appliquer(t: Transfo, x: number, y: number): [number, number] {
  return [t.dx + t.echelle * x, t.dy + t.echelle * y];
}

/** Arc SVG (rx = ry, sans rotation) donné par ses extrémités → centre, angle de départ, étendue. */
function arcDepuisExtremites(
  x1: number,
  y1: number,
  rayonDemande: number,
  grandArc: boolean,
  sens: boolean,
  x2: number,
  y2: number,
): Omit<Arc, "type"> {
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const d2 = dx * dx + dy * dy;
  let rayon = Math.abs(rayonDemande);
  if (d2 > rayon * rayon) rayon = Math.sqrt(d2); // rayon trop petit : SVG l'agrandit
  const facteur = Math.sqrt(Math.max(0, (rayon * rayon - d2) / d2)) * (grandArc === sens ? -1 : 1);
  const cx = facteur * dy + (x1 + x2) / 2;
  const cy = -facteur * dx + (y1 + y2) / 2;
  const depart = Math.atan2(y1 - cy, x1 - cx);
  let etendue = Math.atan2(y2 - cy, x2 - cx) - depart;
  if (sens && etendue < 0) etendue += 2 * Math.PI;
  if (!sens && etendue > 0) etendue -= 2 * Math.PI;
  return { cx, cy, rayon, depart, etendue, x1, y1, x2, y2 };
}

function lireChemin(d: string, t: Transfo): Morceau[] {
  const jetons = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const morceaux: Morceau[] = [];
  let i = 0;
  let x = 0;
  let y = 0;
  let commande = "";
  const lire = (): number => {
    const jeton = jetons[i++];
    const valeur = Number(jeton);
    if (jeton === undefined || !Number.isFinite(valeur)) throw new Error(`Chemin illisible : ${d}`);
    return valeur;
  };
  while (i < jetons.length) {
    const jeton = jetons[i] ?? "";
    if (/[a-zA-Z]/.test(jeton)) {
      commande = jeton;
      i++;
    }
    switch (commande) {
      case "M":
        x = lire();
        y = lire();
        commande = "L"; // des couples qui suivent un M sont des L
        break;
      case "L": {
        const nx = lire();
        const ny = lire();
        const [ax, ay] = appliquer(t, x, y);
        const [bx, by] = appliquer(t, nx, ny);
        morceaux.push({ type: "segment", x1: ax, y1: ay, x2: bx, y2: by });
        x = nx;
        y = ny;
        break;
      }
      case "A": {
        const rx = lire();
        const ry = lire();
        const rotation = lire();
        const grandArc = lire() !== 0;
        const sens = lire() !== 0;
        const nx = lire();
        const ny = lire();
        if (rx !== ry || rotation !== 0) throw new Error("Seuls les arcs de cercle sans rotation sont pris en charge.");
        const [ax, ay] = appliquer(t, x, y);
        const [bx, by] = appliquer(t, nx, ny);
        morceaux.push({ type: "arc", ...arcDepuisExtremites(ax, ay, rx * t.echelle, grandArc, sens, bx, by) });
        x = nx;
        y = ny;
        break;
      }
      default:
        throw new Error(`Commande de chemin non prise en charge : « ${commande} » dans ${d}`);
    }
  }
  return morceaux;
}

/** Lit un SVG du sous-ensemble décrit en tête de fichier. Toute autre construction est refusée. */
export function lireSvg(source: string): Dessin {
  const sansCommentaires = source.replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "");
  const formes: Forme[] = [];
  const pile: Transfo[] = [IDENTITE];
  let vue: [number, number, number, number] | null = null;
  for (const m of sansCommentaires.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    const [, fermante, nom, reste = "", autoFermante] = m;
    const attrs = attributs(reste);
    const courante = pile[pile.length - 1] ?? IDENTITE;
    if (fermante === "/") {
      if (nom === "g" || nom === "svg") pile.pop();
      continue;
    }
    switch (nom) {
      case "svg": {
        const v = (attrs.get("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
        const [vx = 0, vy = 0, vl, vh] = v;
        vue =
          vl !== undefined && vh !== undefined
            ? [vx, vy, vl, vh]
            : [0, 0, nombre(attrs, "width"), nombre(attrs, "height")];
        if (autoFermante !== "/") pile.push(courante);
        break;
      }
      case "g":
        if (autoFermante !== "/") pile.push(composer(courante, lireTransfo(attrs.get("transform"))));
        break;
      case "rect":
      case "circle":
      case "path": {
        const t = composer(courante, lireTransfo(attrs.get("transform")));
        const remplissage = lireCouleur(attrs.get("fill") ?? "#000000");
        const trait = lireCouleur(attrs.get("stroke") ?? "none");
        if (nom === "path") {
          if (remplissage !== null) throw new Error("Chemin rempli non pris en charge (fill=\"none\" attendu).");
          if (trait === null) break;
          if ((attrs.get("stroke-linecap") ?? "butt") !== "round") {
            throw new Error("Seuls les traits à bouts arrondis sont pris en charge.");
          }
          formes.push({
            type: "trait",
            morceaux: lireChemin(attrs.get("d") ?? "", t),
            demiLargeur: (nombre(attrs, "stroke-width", 1) * t.echelle) / 2,
            couleur: trait,
          });
          break;
        }
        if (trait !== null) throw new Error(`Contour de <${nom}> non pris en charge.`);
        if (remplissage === null) break;
        if (nom === "circle") {
          const [cx, cy] = appliquer(t, nombre(attrs, "cx", 0), nombre(attrs, "cy", 0));
          formes.push({ type: "disque", cx, cy, r: nombre(attrs, "r") * t.echelle, couleur: remplissage });
        } else {
          const [x, y] = appliquer(t, nombre(attrs, "x", 0), nombre(attrs, "y", 0));
          const rx = nombre(attrs, "rx", nombre(attrs, "ry", 0));
          formes.push({
            type: "rect",
            x,
            y,
            largeur: nombre(attrs, "width") * t.echelle,
            hauteur: nombre(attrs, "height") * t.echelle,
            rayon: rx * t.echelle,
            couleur: remplissage,
          });
        }
        break;
      }
      default:
        throw new Error(`Élément SVG non pris en charge : <${nom}>`);
    }
  }
  if (vue === null) throw new Error("Élément <svg> introuvable.");
  return { vue, formes };
}

// ---------------------------------------------------------------------------------------
// Distances

function angleDansArc(arc: Arc, angle: number): boolean {
  let delta = angle - arc.depart;
  if (arc.etendue >= 0) {
    delta = ((delta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    return delta <= arc.etendue;
  }
  delta = ((-delta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return delta <= -arc.etendue;
}

function distanceMorceau(m: Morceau, px: number, py: number): number {
  if (m.type === "segment") {
    const vx = m.x2 - m.x1;
    const vy = m.y2 - m.y1;
    const l2 = vx * vx + vy * vy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - m.x1) * vx + (py - m.y1) * vy) / l2));
    return Math.hypot(px - (m.x1 + t * vx), py - (m.y1 + t * vy));
  }
  if (angleDansArc(m, Math.atan2(py - m.cy, px - m.cx))) {
    return Math.abs(Math.hypot(px - m.cx, py - m.cy) - m.rayon);
  }
  return Math.min(Math.hypot(px - m.x1, py - m.y1), Math.hypot(px - m.x2, py - m.y2));
}

/** Distance signée au bord de la forme : négative à l'intérieur. */
export function distanceSignee(forme: Forme, px: number, py: number): number {
  switch (forme.type) {
    case "disque":
      return Math.hypot(px - forme.cx, py - forme.cy) - forme.r;
    case "rect": {
      const r = Math.min(forme.rayon, forme.largeur / 2, forme.hauteur / 2);
      const qx = Math.abs(px - (forme.x + forme.largeur / 2)) - forme.largeur / 2 + r;
      const qy = Math.abs(py - (forme.y + forme.hauteur / 2)) - forme.hauteur / 2 + r;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    }
    case "trait": {
      let d = Infinity;
      for (const m of forme.morceaux) d = Math.min(d, distanceMorceau(m, px, py));
      return d - forme.demiLargeur;
    }
  }
}

/** Boîte englobante exacte des formes (arcs compris). */
export function boiteEnglobante(formes: readonly Forme[]): Boite {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const ajouter = (x: number, y: number, marge: number): void => {
    x0 = Math.min(x0, x - marge);
    y0 = Math.min(y0, y - marge);
    x1 = Math.max(x1, x + marge);
    y1 = Math.max(y1, y + marge);
  };
  for (const f of formes) {
    if (f.type === "disque") ajouter(f.cx, f.cy, f.r);
    else if (f.type === "rect") {
      ajouter(f.x, f.y, 0);
      ajouter(f.x + f.largeur, f.y + f.hauteur, 0);
    } else {
      for (const m of f.morceaux) {
        ajouter(m.x1, m.y1, f.demiLargeur);
        ajouter(m.x2, m.y2, f.demiLargeur);
        if (m.type === "arc") {
          for (let k = 0; k < 4; k++) {
            const angle = (k * Math.PI) / 2;
            if (angleDansArc(m, angle)) {
              ajouter(m.cx + m.rayon * Math.cos(angle), m.cy + m.rayon * Math.sin(angle), f.demiLargeur);
            }
          }
        }
      }
    }
  }
  if (!Number.isFinite(x0)) throw new Error("Aucune forme à encadrer.");
  return { x: x0, y: y0, largeur: x1 - x0, hauteur: y1 - y0 };
}

/** Carré centré sur la boîte, dont le contenu occupe la fraction `remplissage` du côté. */
export function carreAutour(boite: Boite, remplissage: number): Boite {
  const cote = Math.max(boite.largeur, boite.hauteur) / remplissage;
  return {
    x: boite.x + boite.largeur / 2 - cote / 2,
    y: boite.y + boite.hauteur / 2 - cote / 2,
    largeur: cote,
    hauteur: cote,
  };
}

// ---------------------------------------------------------------------------------------
// Rendu

export interface Image {
  readonly largeur: number;
  readonly hauteur: number;
  /** RGBA 8 bits, non prémultiplié, ligne par ligne. */
  readonly pixels: Uint8Array;
}

/**
 * Dessine les formes dans une image carrée de `taille` pixels, la boîte `cadre` (repère du
 * SVG) couvrant toute l'image. Lissage : couverture linéaire sur un pixel autour du bord.
 */
export function rendre(formes: readonly Forme[], cadre: Boite, taille: number): Image {
  const pixels = new Uint8Array(taille * taille * 4);
  const pas = cadre.largeur / taille;
  if (Math.abs(cadre.hauteur / taille - pas) > 1e-9) throw new Error("Le cadre doit être carré.");
  for (let j = 0; j < taille; j++) {
    const py = cadre.y + (j + 0.5) * pas;
    for (let i = 0; i < taille; i++) {
      const px = cadre.x + (i + 0.5) * pas;
      // Composition « par-dessus », en prémultiplié.
      let a = 0;
      let r = 0;
      let v = 0;
      let b = 0;
      for (const f of formes) {
        const couverture = Math.max(0, Math.min(1, 0.5 - distanceSignee(f, px, py) / pas));
        if (couverture === 0) continue;
        r = f.couleur.r * couverture + r * (1 - couverture);
        v = f.couleur.v * couverture + v * (1 - couverture);
        b = f.couleur.b * couverture + b * (1 - couverture);
        a = couverture + a * (1 - couverture);
      }
      const k = (j * taille + i) * 4;
      if (a > 0) {
        pixels[k] = Math.round((r / a) * 255);
        pixels[k + 1] = Math.round((v / a) * 255);
        pixels[k + 2] = Math.round((b / a) * 255);
        pixels[k + 3] = Math.round(a * 255);
      }
    }
  }
  return { largeur: taille, hauteur: taille, pixels };
}

// ---------------------------------------------------------------------------------------
// PNG

const TABLE_CRC = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(octets: Uint8Array): number {
  let c = 0xffffffff;
  for (const o of octets) c = (TABLE_CRC[(c ^ o) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const SIGNATURE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function bloc(type: string, donnees: Uint8Array): Buffer {
  const entete = Buffer.alloc(8);
  entete.writeUInt32BE(donnees.length, 0);
  entete.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([entete.subarray(4), donnees])), 0);
  return Buffer.concat([entete, donnees, crc]);
}

/** PNG RGBA 8 bits ; chaque ligne utilise le filtre « Up ». */
export function encoderPng(image: Image): Buffer {
  const { largeur, hauteur, pixels } = image;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largeur, 0);
  ihdr.writeUInt32BE(hauteur, 4);
  ihdr[8] = 8; // profondeur
  ihdr[9] = 6; // RGBA
  const ligne = largeur * 4;
  const brut = Buffer.alloc((ligne + 1) * hauteur);
  for (let j = 0; j < hauteur; j++) {
    brut[j * (ligne + 1)] = 2;
    for (let i = 0; i < ligne; i++) {
      const haut = j > 0 ? (pixels[(j - 1) * ligne + i] ?? 0) : 0;
      brut[j * (ligne + 1) + 1 + i] = ((pixels[j * ligne + i] ?? 0) - haut) & 0xff;
    }
  }
  return Buffer.concat([
    SIGNATURE_PNG,
    bloc("IHDR", ihdr),
    bloc("IDAT", deflateSync(brut, { level: 9 })),
    bloc("IEND", new Uint8Array(0)),
  ]);
}

/** Lit un PNG 8 bits non entrelacé (gris, RGB, RGBA ou palette) et le rend en RGBA. */
export function decoderPng(fichier: Uint8Array): Image {
  const donnees = Buffer.from(fichier);
  if (!donnees.subarray(0, 8).equals(SIGNATURE_PNG)) throw new Error("Ce n'est pas un PNG.");
  let position = 8;
  let largeur = 0;
  let hauteur = 0;
  let typeCouleur = 0;
  let palette: Buffer | null = null;
  let transparence: Buffer | null = null;
  const idat: Buffer[] = [];
  while (position < donnees.length) {
    const longueur = donnees.readUInt32BE(position);
    const type = donnees.toString("ascii", position + 4, position + 8);
    const contenu = donnees.subarray(position + 8, position + 8 + longueur);
    if (type === "IHDR") {
      largeur = contenu.readUInt32BE(0);
      hauteur = contenu.readUInt32BE(4);
      typeCouleur = contenu[9] ?? 0;
      if (contenu[8] !== 8 || contenu[12] !== 0) throw new Error("PNG 8 bits non entrelacé attendu.");
    } else if (type === "PLTE") palette = contenu;
    else if (type === "tRNS") transparence = contenu;
    else if (type === "IDAT") idat.push(contenu);
    position += 12 + longueur;
  }
  const canaux = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[typeCouleur];
  if (canaux === undefined) throw new Error(`Type de couleur PNG non pris en charge : ${typeCouleur}`);
  const brut = inflateSync(Buffer.concat(idat));
  const ligne = largeur * canaux;
  const lignes = new Uint8Array(ligne * hauteur);
  for (let j = 0; j < hauteur; j++) {
    const filtre = brut[j * (ligne + 1)];
    for (let i = 0; i < ligne; i++) {
      const x = brut[j * (ligne + 1) + 1 + i] ?? 0;
      const a = i >= canaux ? (lignes[j * ligne + i - canaux] ?? 0) : 0;
      const b = j > 0 ? (lignes[(j - 1) * ligne + i] ?? 0) : 0;
      const c = i >= canaux && j > 0 ? (lignes[(j - 1) * ligne + i - canaux] ?? 0) : 0;
      let prediction = 0;
      if (filtre === 1) prediction = a;
      else if (filtre === 2) prediction = b;
      else if (filtre === 3) prediction = (a + b) >> 1;
      else if (filtre === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        prediction = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      lignes[j * ligne + i] = (x + prediction) & 0xff;
    }
  }
  const pixels = new Uint8Array(largeur * hauteur * 4);
  for (let p = 0; p < largeur * hauteur; p++) {
    const s = p * canaux;
    let rgba: [number, number, number, number];
    const o = (k: number): number => lignes[s + k] ?? 0;
    if (typeCouleur === 0) rgba = [o(0), o(0), o(0), 255];
    else if (typeCouleur === 4) rgba = [o(0), o(0), o(0), o(1)];
    else if (typeCouleur === 2) rgba = [o(0), o(1), o(2), 255];
    else if (typeCouleur === 6) rgba = [o(0), o(1), o(2), o(3)];
    else {
      const index = o(0);
      if (palette === null) throw new Error("Palette manquante.");
      rgba = [palette[index * 3] ?? 0, palette[index * 3 + 1] ?? 0, palette[index * 3 + 2] ?? 0, transparence?.[index] ?? 255];
    }
    pixels.set(rgba, p * 4);
  }
  return { largeur, hauteur, pixels };
}

// ---------------------------------------------------------------------------------------
// Ce que l'application attend

export interface Sortie {
  /** Nom du fichier dans app/assets/. */
  readonly fichier: string;
  /** SVG source dans docs/maquettes/icone/. */
  readonly source: string;
  readonly taille: number;
  readonly role: string;
  /** Retire le carré de fond (le premier rect du SVG). */
  readonly sansFond?: boolean;
  /**
   * Recadre sur le dessin : carré centré sur sa boîte englobante, dont le dessin occupe
   * cette fraction du côté. Sans recadrage, l'image couvre toute la boîte de vue du SVG.
   */
  readonly recadrage?: number;
}

export const SORTIES: readonly Sortie[] = [
  { fichier: "icon.png", source: "logo.svg", taille: 1024, role: "Icône (iOS et Android 7 et moins)" },
  {
    fichier: "android-icon-foreground.png",
    source: "android-premier-plan.svg",
    taille: 1024,
    role: "Icône adaptative Android, premier plan",
  },
  {
    fichier: "android-icon-monochrome.png",
    source: "android-monochrome.svg",
    taille: 1024,
    role: "Icône adaptative Android, calque monochrome (icônes à thème)",
  },
  {
    fichier: "splash-icon.png",
    source: "logo.svg",
    taille: 1024,
    sansFond: true,
    recadrage: 1,
    role: "Écran de démarrage : logo sans son carré, recadré sur le dessin",
  },
  {
    fichier: "notification-icon.png",
    source: "android-monochrome.svg",
    taille: 96,
    // Icône de 24 dp, dessin dans la zone utile de 20 dp (marge de 2 dp de chaque côté).
    recadrage: 20 / 24,
    role: "Petite icône de notification, blanc sur transparent",
  },
  { fichier: "favicon.png", source: "logo.svg", taille: 48, role: "Favicon (web)" },
];

export function produire(sortie: Sortie, dossierSvg = DOSSIER_SVG): Image {
  const dessin = lireSvg(readFileSync(join(dossierSvg, sortie.source), "utf8"));
  let formes = dessin.formes;
  if (sortie.sansFond === true) {
    const premier = formes[0];
    if (premier?.type !== "rect") throw new Error(`${sortie.source} : pas de carré de fond à retirer.`);
    formes = formes.slice(1);
  }
  const [vx, vy, vl, vh] = dessin.vue;
  const cadre =
    sortie.recadrage === undefined
      ? { x: vx, y: vy, largeur: vl, hauteur: vh }
      : carreAutour(boiteEnglobante(formes), sortie.recadrage);
  return rendre(formes, cadre, sortie.taille);
}

/** Plus grand écart d'un canal entre deux images de même taille (Infinity si tailles différentes). */
export function ecartMax(a: Image, b: Image): number {
  if (a.largeur !== b.largeur || a.hauteur !== b.hauteur) return Infinity;
  let ecart = 0;
  for (let k = 0; k < a.pixels.length; k += 4) {
    const alphaA = a.pixels[k + 3] ?? 0;
    const alphaB = b.pixels[k + 3] ?? 0;
    ecart = Math.max(ecart, Math.abs(alphaA - alphaB));
    // La couleur d'un pixel entièrement transparent n'a pas de sens.
    if (alphaA === 0 && alphaB === 0) continue;
    for (let c = 0; c < 3; c++) ecart = Math.max(ecart, Math.abs((a.pixels[k + c] ?? 0) - (b.pixels[k + c] ?? 0)));
  }
  return ecart;
}

function principal(args: readonly string[]): void {
  const verifier = args.includes("--verifier");
  let erreurs = 0;
  for (const sortie of SORTIES) {
    const image = produire(sortie);
    const chemin = join(DOSSIER_ASSETS, sortie.fichier);
    if (verifier) {
      const ecart = ecartMax(image, decoderPng(readFileSync(chemin)));
      const ok = ecart <= 1;
      if (!ok) erreurs++;
      console.log(`${ok ? "ok    " : "ÉCART "} ${sortie.fichier} (${sortie.taille} px, écart max ${ecart})`);
    } else {
      writeFileSync(chemin, encoderPng(image));
      console.log(`écrit ${sortie.fichier} (${sortie.taille} × ${sortie.taille}) : ${sortie.role}`);
    }
  }
  if (erreurs > 0) {
    console.error(`${erreurs} image(s) ne correspondent plus aux SVG : relancer « node outils/icones.ts ».`);
    process.exitCode = 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal(process.argv.slice(2));
}
