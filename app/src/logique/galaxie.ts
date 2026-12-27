import * as mots from './mots';
import {
  type DateJour,
  type Etat,
  type Plan,
  calculerEtat,
  indexerEtapes,
  pluriel,
} from '../../../src/index.js';
import { jourEnClair } from '../horloge';
import type { Parcours } from '../parcours';
import { type EtatCompagnon, etatCompagnonDepuis } from './compagnon';

/**
 * Galaxie (lot A5), sans React Native : la carte du parcours. Chaque planète
 * est une étape, chaque soleil une compétence, le dernier soleil l'objectif.
 * La route part du haut (première étape) et descend jusqu'à l'objectif : les
 * planètes d'une compétence, puis son soleil, puis la compétence suivante.
 *
 * Ce module ne calcule que des états (à venir, en cours, acquise) et une
 * disposition dans un repère fixe de GEOMETRIE.largeur unités de large.
 * Couleurs, tailles et formes sont dans le composant Galaxie.tsx : la carte
 * pourra être rhabillée après le test Magicien d'Oz sans toucher à ce module.
 *
 * La disposition ne dépend que de la structure du plan (titres et nombre
 * d'étapes), jamais des dates ni du journal : le même plan donne toujours la
 * même carte, y compris après une replanification, et seuls les états changent.
 */

export type EtatAstre = 'a_venir' | 'en_cours' | 'acquise';

export interface Point {
  x: number;
  y: number;
}

export interface Planete extends Point {
  /** Index global de l'étape, à partir de 0. */
  index: number;
  /** Numéro affiché, à partir de 1. */
  numero: number;
  /** Index de la compétence. */
  competence: number;
  titre: string;
  competenceTitre: string;
  etat: EtatAstre;
  seancesFaites: number;
  seancesTotal: number;
  /** Date du jalon dans le plan en cours (replanifications comprises). */
  jalon: DateJour;
}

export interface Soleil extends Point {
  /** Index de la compétence. */
  index: number;
  titre: string;
  etat: EtatAstre;
  /** Dernier soleil : l'objectif du parcours. */
  objectif: boolean;
  etapesAcquises: number;
  etapesTotal: number;
}

export interface Etoile extends Point {
  /** Rayon, en unités de la carte. */
  rayon: number;
  /** Éclat de 0 à 1 (opacité). */
  eclat: number;
}

/** Tronçon de la route entre deux astres consécutifs ; parcouru quand l'astre de départ est acquis. */
export interface Trait {
  de: Point;
  a: Point;
  parcouru: boolean;
}

export interface CompagnonSurLaCarte extends EtatCompagnon, Point {
  /** Planète près de laquelle il se tient, ou null s'il est au dernier soleil (parcours terminé). */
  planete: number | null;
}

export interface Galaxie {
  largeur: number;
  hauteur: number;
  planetes: Planete[];
  soleils: Soleil[];
  traits: Trait[];
  etoiles: Etoile[];
  compagnon: CompagnonSurLaCarte;
  /** Planète en cours (celle de l'utilisateur), ou null si le parcours est terminé. */
  enCours: number | null;
  /** Routine sans date de fin : le nombre d'étapes affiché n'est pas un total. */
  sansFin?: true;
  /** Une phrase : où en est le parcours. */
  resume: string;
}

/** Repère de la carte, en unités ; le composant met à l'échelle de l'écran. */
export const GEOMETRIE = {
  largeur: 360,
  /** Marge en haut et en bas. */
  marge: 56,
  /** Écart vertical entre deux planètes. */
  pas: 72,
  /** Écart vertical avant et après un soleil. */
  pasSoleil: 92,
  /** Amplitude du lacet de la route autour de l'axe. */
  amplitude: 104,
  /** Décalage horizontal du compagnon par rapport à sa planète. */
  ecartCompagnon: 46,
  /** Une étoile pour tant d'unités carrées de carte. */
  densiteEtoiles: 2600,
} as const;

// ---------------------------------------------------------------------------
// Disposition : ne dépend que de la structure du plan
// ---------------------------------------------------------------------------

export interface Disposition {
  largeur: number;
  hauteur: number;
  /** Position de chaque planète, dans l'ordre des étapes. */
  planetes: Point[];
  /** Position de chaque soleil, dans l'ordre des compétences. */
  soleils: Point[];
  /** Astres dans l'ordre de la route : planètes d'une compétence, puis son soleil. */
  route: { type: 'planete' | 'soleil'; index: number }[];
  etoiles: Etoile[];
}

/** Empreinte de la structure du plan : objectif, titres, nombre d'étapes. Les dates n'y entrent pas. */
function empreinte(plan: Plan): number {
  const texte = [plan.objectif, ...plan.competences.map((c) => `${c.titre}:${c.etapes.map((e) => e.titre).join('|')}`)].join('\n');
  // FNV-1a sur 32 bits.
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i += 1) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Générateur pseudo-aléatoire déterministe (mulberry32) : même graine, même suite. */
function generateur(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const arrondi = (x: number) => Math.round(x * 10) / 10;

export function disposer(plan: Plan): Disposition {
  const { largeur, marge, pas, pasSoleil, amplitude, densiteEtoiles } = GEOMETRIE;
  const centre = largeur / 2;
  const planetes: Point[] = [];
  const soleils: Point[] = [];
  const route: Disposition['route'] = [];

  let y = marge;
  let rang = 0;
  let precedent: 'planete' | 'soleil' | null = null;
  // Le lacet : chaque astre avance d'un sixième de tour ; les soleils reviennent vers l'axe.
  const lacet = (r: number) => centre + amplitude * Math.sin((r * Math.PI) / 3);

  plan.competences.forEach((competence, ic) => {
    for (let k = 0; k < competence.etapes.length; k += 1) {
      if (precedent !== null) y += precedent === 'soleil' ? pasSoleil : pas;
      planetes.push({ x: arrondi(lacet(rang)), y });
      route.push({ type: 'planete', index: planetes.length - 1 });
      precedent = 'planete';
      rang += 1;
    }
    if (precedent !== null) y += pasSoleil;
    soleils.push({ x: arrondi(centre + (lacet(rang) - centre) * 0.5), y });
    route.push({ type: 'soleil', index: ic });
    precedent = 'soleil';
    rang += 1;
  });

  const hauteur = y + marge;
  const hasard = generateur(empreinte(plan));
  const nombre = Math.round((largeur * hauteur) / densiteEtoiles);
  const etoiles: Etoile[] = Array.from({ length: nombre }, () => ({
    x: arrondi(hasard() * largeur),
    y: arrondi(hasard() * hauteur),
    rayon: arrondi(0.6 + hasard() * 1.1),
    eclat: arrondi(0.25 + hasard() * 0.55),
  }));

  return { largeur, hauteur, planetes, soleils, route, etoiles };
}

/** Place du nom d'une compétence à côté de son soleil, en unités de la carte. */
export interface LibelleSoleil {
  index: number;
  titre: string;
  x: number;
  y: number;
  l: number;
  h: number;
  /** Le texte est à gauche du soleil (aligné à droite, contre lui) ou à droite (aligné à gauche). */
  cote: 'gauche' | 'droite';
}

/**
 * Le nom de chaque compétence, écrit à côté de son soleil (retour du propriétaire du
 * 17 décembre 2026 : « savoir que les gros sont les compétences »). Le libellé va du côté où
 * il y a le plus de place, et jamais du côté du compagnon quand il se tient au soleil. Les
 * planètes voisines sont à un pas de soleil au-dessus et au-dessous : rien ne les touche.
 */
export function libellesSoleils(
  carte: Galaxie,
  dessin: { rayon: number; rayonObjectif: number; rayons: { a: number }; libelle: { ecart: number; largeurMax: number; hauteur: number } },
): LibelleSoleil[] {
  const bord = 8;
  return carte.soleils.map((s) => {
    const r = (s.objectif ? dessin.rayonObjectif : dessin.rayon) + dessin.rayons.a + dessin.libelle.ecart;
    const placeGauche = s.x - r - bord;
    const placeDroite = carte.largeur - (s.x + r) - bord;
    const compagnonIci = carte.compagnon.planete === null && Math.abs(carte.compagnon.y - s.y) < r;
    const cote: 'gauche' | 'droite' = compagnonIci
      ? carte.compagnon.x > s.x
        ? 'gauche'
        : 'droite'
      : placeGauche > placeDroite
        ? 'gauche'
        : 'droite';
    const l = Math.max(0, Math.min(dessin.libelle.largeurMax, cote === 'gauche' ? placeGauche : placeDroite));
    const h = dessin.libelle.hauteur;
    return { index: s.index, titre: s.titre, x: cote === 'gauche' ? s.x - r - l : s.x + r, y: s.y - h / 2, l, h, cote };
  });
}

// ---------------------------------------------------------------------------
// États : dépendent du jour et du journal
// ---------------------------------------------------------------------------

/** La carte complète, à partir de l'état du moteur et du compagnon (lot A6). */
export function construireGalaxie(plan: Plan, etat: Etat, compagnon: EtatCompagnon): Galaxie {
  const d = disposer(plan);
  const etapes = indexerEtapes(plan);
  const courante = etat.etapeCourante;

  const planetes: Planete[] = etapes.map((e) => {
    const pos = d.planetes[e.index] ?? { x: 0, y: 0 };
    const etatPlanete: EtatAstre =
      e.index < etat.jalonsValides ? 'acquise' : courante && e.index === courante.index ? 'en_cours' : 'a_venir';
    const total = e.fin - e.debut;
    return {
      ...pos,
      index: e.index,
      numero: e.index + 1,
      competence: e.competence,
      titre: e.etape.titre,
      competenceTitre: plan.competences[e.competence]?.titre ?? '',
      etat: etatPlanete,
      seancesFaites: Math.min(total, Math.max(0, etat.seancesUtilisateur - e.debut)),
      seancesTotal: total,
      jalon: e.etape.jalon.date,
    };
  });

  const soleils: Soleil[] = plan.competences.map((c, ic) => {
    const pos = d.soleils[ic] ?? { x: 0, y: 0 };
    const siennes = planetes.filter((p) => p.competence === ic);
    const etatSoleil: EtatAstre =
      ic < etat.competencesAcquises ? 'acquise' : courante && courante.competence === ic ? 'en_cours' : 'a_venir';
    return {
      ...pos,
      index: ic,
      titre: c.titre,
      etat: etatSoleil,
      objectif: ic === plan.competences.length - 1,
      etapesAcquises: siennes.filter((p) => p.etat === 'acquise').length,
      etapesTotal: siennes.length,
    };
  });

  const astre = (r: Disposition['route'][number]): Point & { etat: EtatAstre } =>
    r.type === 'planete' ? planetes[r.index]! : soleils[r.index]!;
  const traits: Trait[] = d.route.slice(1).map((r, i) => {
    const de = astre(d.route[i]!);
    const a = astre(r);
    return { de: { x: de.x, y: de.y }, a: { x: a.x, y: a.y }, parcouru: de.etat === 'acquise' };
  });

  // Le compagnon se tient à côté de sa planète, du côté de l'axe ; au dernier soleil s'il a tout fini.
  const ici = compagnon.etapeCompagnon !== null ? planetes[compagnon.etapeCompagnon] : undefined;
  const dernier = soleils[soleils.length - 1] ?? { x: d.largeur / 2, y: d.hauteur / 2 };
  const repere = ici ?? dernier;
  const cote = repere.x > d.largeur / 2 ? -1 : 1;
  const surLaCarte: CompagnonSurLaCarte = {
    ...compagnon,
    planete: ici ? ici.index : null,
    x: arrondi(repere.x + cote * GEOMETRIE.ecartCompagnon),
    y: repere.y,
  };

  return {
    largeur: d.largeur,
    hauteur: d.hauteur,
    planetes,
    soleils,
    traits,
    etoiles: d.etoiles,
    compagnon: surLaCarte,
    enCours: courante ? courante.index : null,
    ...(etat.sansFin ? { sansFin: true as const } : {}),
    resume: resume(etat, planetes.length, soleils.length),
  };
}

function resume(etat: Etat, totalEtapes: number, totalCompetences: number): string {
  if (etat.termine)
    return `Parcours terminé : toutes les ${mots.etape(true)} sont ${mots.allumeEtape(2)} et tous les ${mots.competence(true)} brillent.`;
  const acquises = `${etat.competencesAcquises} compétence${etat.competencesAcquises > 1 ? 's' : ''} acquise${etat.competencesAcquises > 1 ? 's' : ''} sur ${totalCompetences}`;
  const numero = (etat.etapeCourante?.index ?? 0) + 1;
  return `Étape ${numero}${etat.sansFin ? '' : ` sur ${totalEtapes}`} · ${acquises}`;
}

/** La galaxie du parcours un jour donné. */
export function galaxie(p: Parcours, aujourdhui: DateJour): Galaxie {
  const etat = calculerEtat(p.suivi, aujourdhui);
  return construireGalaxie(p.suivi.plan, etat, etatCompagnonDepuis(p, etat));
}

// ---------------------------------------------------------------------------
// Ce qu'affiche l'écran quand on touche un astre
// ---------------------------------------------------------------------------

export type Selection = { type: 'planete' | 'soleil'; index: number };

export interface Detail {
  titre: string;
  sousTitre: string;
  lignes: string[];
}

/** Astre montré à l'ouverture : la planète en cours, ou l'objectif quand tout est fini. */
export function selectionParDefaut(g: Galaxie): Selection {
  if (g.enCours !== null) return { type: 'planete', index: g.enCours };
  return { type: 'soleil', index: Math.max(0, g.soleils.length - 1) };
}

export function etatEnClair(e: EtatAstre): string {
  switch (e) {
    case 'acquise':
      return 'acquise';
    case 'en_cours':
      return 'en cours';
    case 'a_venir':
      return 'à venir';
  }
}

export function detailPlanete(p: Planete): Detail {
  const lignes: string[] = [];
  switch (p.etat) {
    case 'acquise':
      lignes.push('Étape acquise : jalon validé.');
      break;
    case 'en_cours':
      lignes.push(
        p.seancesFaites >= p.seancesTotal
          ? 'Séances faites : l’épreuve du jalon est disponible.'
          : `En cours : ${p.seancesFaites} séance${p.seancesFaites > 1 ? 's' : ''} faite${p.seancesFaites > 1 ? 's' : ''} sur ${p.seancesTotal}.`,
      );
      lignes.push(`Jalon prévu le ${jourEnClair(p.jalon)}`);
      break;
    case 'a_venir':
      lignes.push(`À venir : ${pluriel(p.seancesTotal, 'séance')} · jalon prévu le ${jourEnClair(p.jalon)}`);
      break;
  }
  return { titre: `Étape ${p.numero} · ${p.titre}`, sousTitre: `Compétence : ${p.competenceTitre}`, lignes };
}

export function detailSoleil(s: Soleil, objectif: string): Detail {
  const etapes = `${s.etapesAcquises} étape${s.etapesAcquises > 1 ? 's' : ''} acquise${s.etapesAcquises > 1 ? 's' : ''} sur ${s.etapesTotal}`;
  const lignes =
    s.etat === 'acquise'
      ? ['Compétence acquise : toutes ses étapes sont validées.']
      : s.etat === 'en_cours'
        ? [`En cours : ${etapes}.`]
        : [`À venir : ${pluriel(s.etapesTotal, 'étape')}.`];
  return {
    titre: `Compétence ${s.index + 1} · ${s.titre}`,
    sousTitre: s.objectif ? `${mots.Objectif()}, l’objectif : ${objectif}` : `${mots.Competence()} de la compétence`,
    lignes,
  };
}

export function detail(g: Galaxie, sel: Selection, objectif: string): Detail | null {
  if (sel.type === 'planete') {
    const p = g.planetes[sel.index];
    return p ? detailPlanete(p) : null;
  }
  const s = g.soleils[sel.index];
  return s ? detailSoleil(s, objectif) : null;
}

/** Libellé d'accessibilité d'un astre, lu par le lecteur d'écran. */
export function libelleAstre(g: Galaxie, sel: Selection): string {
  if (sel.type === 'planete') {
    const p = g.planetes[sel.index];
    return p ? `${mots.Etape()}, étape ${p.numero} : ${p.titre}, ${etatEnClair(p.etat)}` : '';
  }
  const s = g.soleils[sel.index];
  if (!s) return '';
  return `${s.objectif ? `${mots.Competence()} de l’objectif` : mots.Competence()}, compétence ${s.index + 1} : ${s.titre}, ${etatEnClair(s.etat)}`;
}

// ---------------------------------------------------------------------------
// Anneau de progression de la planète en cours (correctif du 18 décembre 2026)
// ---------------------------------------------------------------------------

/** Un arc de l'anneau : son tracé SVG et s'il compte une séance faite. */
export interface ArcProgression {
  d: string;
  faite: boolean;
}

/** Au-delà de ce nombre de séances, l'anneau n'a plus qu'un arc fait et un arc à faire. */
export const SEGMENTS_MAX = 12;

/** Tracé SVG d'un arc de cercle de l'angle a0 à a1 (radians, sens des aiguilles d'une montre). */
function tracerArc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const pt = (a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  if (a1 - a0 >= 2 * Math.PI - 1e-6) {
    // Un cercle entier ne tient pas dans une seule commande A : deux moitiés.
    const m = a0 + Math.PI;
    return `M ${pt(a0)} A ${r} ${r} 0 0 1 ${pt(m)} A ${r} ${r} 0 0 1 ${pt(a0)}`;
  }
  const grand = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${pt(a0)} A ${r} ${r} 0 ${grand} 1 ${pt(a1)}`;
}

/**
 * L'anneau autour de la planète en cours, qui se remplit à chaque séance faite : un segment
 * par séance de l'étape (12 au plus), en partant du haut, dans le sens des aiguilles d'une
 * montre. Sans lui, la carte ne bougeait qu'à l'épreuve du jalon : marquer « C'est fait »
 * ne changeait que le compteur (retour du 18 décembre 2026).
 */
export function anneauProgression(
  p: Pick<Planete, 'x' | 'y' | 'seancesFaites' | 'seancesTotal'>,
  rayon: number,
): ArcProgression[] {
  const total = Math.max(0, p.seancesTotal);
  if (total === 0) return [];
  const faites = Math.min(total, Math.max(0, p.seancesFaites));
  const haut = -Math.PI / 2;
  const tour = 2 * Math.PI;
  if (total > SEGMENTS_MAX) {
    const fin = haut + (tour * faites) / total;
    const arcs: ArcProgression[] = [];
    if (faites > 0) arcs.push({ d: tracerArc(p.x, p.y, rayon, haut, fin), faite: true });
    if (faites < total) arcs.push({ d: tracerArc(p.x, p.y, rayon, fin, haut + tour), faite: false });
    return arcs;
  }
  const part = tour / total;
  const ecart = total === 1 ? 0 : Math.min(0.35, part * 0.3);
  return Array.from({ length: total }, (_, k) => ({
    d: tracerArc(p.x, p.y, rayon, haut + k * part + ecart / 2, haut + (k + 1) * part - ecart / 2),
    faite: k < faites,
  }));
}
