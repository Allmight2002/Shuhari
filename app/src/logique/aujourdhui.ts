import * as mots from './mots';
import { calculerEtat, type DateJour, type Palier, pluriel, type Registre, rythmeNecessaire, type Suivi } from '../../../src/index.js';
import { jourDe, type Parcours, type VueDuJour } from '../parcours';
import { nouveauBilan, routeBilan } from './bilan';
import { type Apparence, etatCompagnonDepuis, messageCompagnon, vueCompagnon } from './compagnon';
import { epreuveDuJour, libelleForme } from './epreuve';
import { evaluationAPasser, routeEvaluation } from './evaluation';
import { carteRetard, routeReplanifier } from './replanification';
import type { EntreeMenu } from '../menu';
import { dues } from './revision';

/**
 * Écran Aujourd'hui (lot V3, docs/spec-visuel.md, section 10.1) : ce qu'il montre et dans
 * quel ordre. Logique de présentation pure, sans React Native, testée par
 * tests/app-aujourdhui.test.ts. Les règles d'affichage de chaque carte restent celles de
 * leur lot d'origine (A1 à A7) : ce fichier ne fait que choisir entre elles.
 */

// ---------------------------------------------------------------------------
// Priorités des cartes
// ---------------------------------------------------------------------------

/** Place d'une carte : une principale toujours, au plus une de contexte, au plus deux pastilles. */
export type Place = 'principale' | 'contexte' | 'pastille';

export type IdCarte =
  | 'evaluation_finale'
  | 'termine'
  | 'epreuve'
  | 'seance'
  | 'replanification'
  | 'bilan'
  | 'evaluation_depart'
  | 'revisions';

export interface RegleCarte {
  id: IdCarte;
  place: Place;
  /** Rang dans sa place : la première visible l'emporte (1 d'abord). */
  rang: number;
  /** Prédicat pur : la carte a-t-elle quelque chose à montrer aujourd'hui ? */
  visible: (p: Parcours, aujourdhui: DateJour) => boolean;
}

export const PASTILLES_MAX = 2;

/** Règles des deux tableaux de priorité de la section 10.1, et des pastilles. */
export const REGLES_CARTES: Readonly<Record<IdCarte, RegleCarte>> = {
  evaluation_finale: {
    id: 'evaluation_finale',
    place: 'principale',
    rang: 1,
    visible: (p, j) => evaluationAPasser(p, 'finale', j) !== null,
  },
  termine: { id: 'termine', place: 'principale', rang: 2, visible: (p, j) => calculerEtat(p.suivi, j).termine },
  epreuve: { id: 'epreuve', place: 'principale', rang: 3, visible: (p, j) => epreuveDuJour(p, j) !== null },
  // Toujours visible : c'est la carte de repli, l'écran a toujours une carte principale.
  seance: { id: 'seance', place: 'principale', rang: 4, visible: () => true },
  replanification: {
    id: 'replanification',
    place: 'contexte',
    rang: 1,
    visible: (p, j) => carteRetard(p.suivi, j) !== null,
  },
  bilan: { id: 'bilan', place: 'contexte', rang: 2, visible: (p, j) => nouveauBilan(p, j) !== null },
  evaluation_depart: {
    id: 'evaluation_depart',
    place: 'contexte',
    rang: 3,
    visible: (p, j) => evaluationAPasser(p, 'depart', j) !== null,
  },
  revisions: { id: 'revisions', place: 'pastille', rang: 1, visible: (p, j) => dues(p, j).length > 0 },
};

export interface Selection<T> {
  principale: T | null;
  contexte: T | null;
  pastilles: T[];
}

/**
 * Choisit les cartes à montrer : pour chaque place, les entrées visibles par rang croissant ;
 * la première principale, la première de contexte, les deux premières pastilles.
 * Générique : le registre cartes.ts y passe ses entrées, qui portent aussi leur composant.
 */
export function choisirCartes<T extends Pick<RegleCarte, 'place' | 'rang' | 'visible'>>(
  entrees: readonly T[],
  p: Parcours,
  aujourdhui: DateJour,
): Selection<T> {
  const visibles = (place: Place) =>
    entrees
      .filter((e) => e.place === place)
      .sort((a, b) => a.rang - b.rang)
      .filter((e) => e.visible(p, aujourdhui));
  return {
    principale: visibles('principale')[0] ?? null,
    contexte: visibles('contexte')[0] ?? null,
    pastilles: visibles('pastille').slice(0, PASTILLES_MAX),
  };
}

// ---------------------------------------------------------------------------
// Dates en clair (section 9)
// ---------------------------------------------------------------------------

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

function partiesDe(jour: DateJour): { annee: number; mois: number; date: number; semaine: number } {
  const [a, m, d] = jour.split('-').map(Number);
  const annee = a ?? 1970;
  const mois = (m ?? 1) - 1;
  const date = d ?? 1;
  // Jour de la semaine calculé en UTC : ne dépend pas du fuseau du téléphone.
  return { annee, mois, date, semaine: new Date(Date.UTC(annee, mois, date)).getUTCDay() };
}

/** « jeudi 17 décembre » ; l'année seulement si ce n'est pas celle de `reference`. */
export function jourEnLong(jour: DateJour, reference: DateJour = jour): string {
  const j = partiesDe(jour);
  const annee = j.annee === partiesDe(reference).annee ? '' : ` ${j.annee}`;
  return `${JOURS[j.semaine]} ${j.date} ${MOIS[j.mois]}${annee}`;
}

/** « en mars » ; « en mars 2028 » si ce n'est pas l'année de `reference`. */
export function enMois(jour: DateJour, reference: DateJour): string {
  const j = partiesDe(jour);
  return `en ${MOIS[j.mois]}${j.annee === partiesDe(reference).annee ? '' : ` ${j.annee}`}`;
}

/** Première lettre en capitale, pour un début de ligne (« Jeudi 17 décembre »). */
export function capitale(texte: string): string {
  return texte.charAt(0).toLocaleUpperCase('fr') + texte.slice(1);
}

// ---------------------------------------------------------------------------
// Compagnon
// ---------------------------------------------------------------------------

export interface CompagnonDuJour {
  registre: Registre;
  palier: Palier;
  apparence: Apparence;
  /** Phrase de situation de vueDuJour (neutre en registre sobre, comme en A6). */
  situation: string;
  /** Barre de progression de la disposition large. */
  progression: { valeur: number; max: number; legende: string };
}

/**
 * Le compagnon en tête d'Aujourd'hui. La phrase est celle de la carte d'A6 : en registre
 * personnage la situation de vueDuJour, en registre sobre sa version neutre.
 */
export function compagnonDuJour(p: Parcours, vue: VueDuJour): CompagnonDuJour {
  const c = vueCompagnon(p, vue);
  const max = vue.etat.totalSeances;
  const valeur = Math.min(vue.etat.seancesUtilisateur, max);
  return {
    registre: c.registre,
    palier: c.palier,
    apparence: c.apparence,
    situation: c.situation,
    progression: { valeur, max, legende: `Séance ${valeur} sur ${max}` },
  };
}

/** Disposition du compagnon : compacte quand une carte de contexte est affichée (section 10.1). */
export function disposition(selection: Selection<unknown>): 'large' | 'compacte' {
  return selection.contexte ? 'compacte' : 'large';
}

// ---------------------------------------------------------------------------
// Contenu des cartes
// ---------------------------------------------------------------------------

export interface ContenuSeance {
  surtitre: string;
  titre: string;
  /** « 25 min · étape 3 sur 12 », ou la seule étape quand aucune séance ne reste. */
  details: string | null;
  url: string | null;
  peutAvancer: boolean;
}

export function contenuSeance(vue: VueDuJour): ContenuSeance {
  const s = vue.prochaineSeance;
  const etape = vue.etape ? `étape ${vue.etape.numero} sur ${vue.etape.total}` : null;
  return {
    surtitre: 'Prochaine séance',
    titre: s?.titre ?? vue.etape?.titre ?? vue.objectif,
    details: s ? [`${s.duree} min`, etape].filter(Boolean).join(' · ') : etape,
    url: s?.url ?? null,
    peutAvancer: vue.peutAvancer,
  };
}

export interface ContenuEpreuve {
  surtitre: string;
  titre: string;
  ligne: string;
  bouton: string;
}

export function contenuEpreuve(p: Parcours, aujourdhui: DateJour): ContenuEpreuve | null {
  const e = epreuveDuJour(p, aujourdhui);
  if (!e) return null;
  return {
    surtitre: `Épreuve · jalon ${e.numero}`,
    titre: e.titre,
    ligne: `${libelleForme(e)} · ${e.critere}`,
    bouton: e.tentative > 0 ? 'Retenter' : 'Passer l’épreuve',
  };
}

export interface ContenuAction {
  titre: string;
  ligne: string | null;
  bouton: string;
  route: string;
}

export function contenuEvaluationFinale(p: Parcours, aujourdhui: DateJour): ContenuAction | null {
  const e = evaluationAPasser(p, 'finale', aujourdhui);
  if (!e) return null;
  return { titre: 'Évaluation finale', ligne: pluriel(e.questions.length, 'question'), bouton: 'Commencer', route: routeEvaluation('finale') };
}

export function contenuTermine(): ContenuAction {
  return { titre: 'Parcours terminé', ligne: null, bouton: 'Voir le bilan', route: routeBilan({ type: 'final' }) };
}

export interface ContenuContexte {
  surtitre: string;
  puce: 'alerte' | 'lueur';
  phrase: string;
  lien: string;
  route: string;
}

/**
 * Phrase du plan qui glisse (corrige l'écart n° 3 d'A10) : un rythme et un mois plutôt
 * qu'une date d'arrivée lointaine. La règle d'affichage reste celle d'A4.
 */
export function phrasePlanQuiGlisse(suivi: Suivi, aujourdhui: DateJour): string {
  const n = rythmeNecessaire(suivi, aujourdhui);
  if (suivi.plan.echeance === 'fixe' && n && !n.tenable) return 'La date fixée ne peut plus être tenue.';
  if (!n || !n.tenable) return 'Décaler les dates te permet de garder ton rythme.';
  const verbe = n.seancesParSemaine > 1 ? 'suffisent' : 'suffit';
  return `${pluriel(n.seancesParSemaine, 'séance')} par semaine ${verbe} pour arriver ${enMois(suivi.plan.date_cible, aujourdhui)}.`;
}

export function contenuReplanification(p: Parcours, aujourdhui: DateJour): ContenuContexte | null {
  if (!carteRetard(p.suivi, aujourdhui)) return null;
  return {
    surtitre: 'Le plan glisse',
    puce: 'alerte',
    phrase: phrasePlanQuiGlisse(p.suivi, aujourdhui),
    lien: 'Revoir le plan',
    route: routeReplanifier(),
  };
}

export function contenuBilan(p: Parcours, aujourdhui: DateJour): ContenuContexte | null {
  const b = nouveauBilan(p, aujourdhui);
  if (!b) return null;
  return {
    surtitre: `${mots.Competence()} ${mots.atteintCompetence()}`,
    puce: 'lueur',
    phrase: `Tu maîtrises : ${b.competence}.`,
    lien: 'Voir le bilan',
    route: routeBilan({ type: 'competence', index: b.index }),
  };
}

export function contenuEvaluationDepart(p: Parcours, aujourdhui: DateJour): ContenuContexte | null {
  const e = evaluationAPasser(p, 'depart', aujourdhui);
  if (!e) return null;
  return {
    surtitre: 'Facultatif',
    puce: 'lueur',
    phrase: `Un point de départ en ${pluriel(e.questions.length, 'question')}.`,
    lien: 'Faire l’évaluation',
    route: routeEvaluation('depart'),
  };
}

/** « 2 notions à réviser », ou `null` sans révision due. */
export function textePastilleRevisions(p: Parcours, aujourdhui: DateJour): string | null {
  const n = dues(p, aujourdhui).length;
  return n > 0 ? `${pluriel(n, 'notion')} à réviser` : null;
}

// ---------------------------------------------------------------------------
// Ce qui quitte Aujourd'hui
// ---------------------------------------------------------------------------

export interface OuEnEs {
  /** Message du compagnon de la carte d'A6 (null s'il n'y en a pas aujourd'hui). */
  message: string | null;
  /** Trois lignes au plus : séances faites et prévues, jalons, date d'arrivée projetée. */
  lignes: string[];
  /** « Palier 2 sur 5 » en registre personnage ; null en registre sobre. */
  palier: string | null;
}

/**
 * Les chiffres retirés d'Aujourd'hui, pour la carte « Où tu en es » de l'onglet Bilans
 * (lot V4d, section 10.3). Mêmes informations que la carte d'A6, une idée par ligne.
 */
export function ouEnEs(p: Parcours, aujourdhui: DateJour): OuEnEs {
  const etat = calculerEtat(p.suivi, aujourdhui);
  const c = etatCompagnonDepuis(p, etat);
  const sobre = c.registre === 'sobre';
  const prevues = sobre ? 'prévues par le plan à ce jour' : `pour ${c.compagnon.nom}`;
  const lignes = [
    `${pluriel(etat.seancesUtilisateur, 'séance')} faite${etat.seancesUtilisateur > 1 ? 's' : ''} sur ${etat.totalSeances}, ${etat.seancesCompagnon} ${prevues}.`,
    `${pluriel(etat.jalonsValides, 'jalon')} validé${etat.jalonsValides > 1 ? 's' : ''} sur ${totalJalons(p)}.`,
  ];
  if (etat.dateProjetee) lignes.push(`Arrivée au rythme actuel : ${jourEnLong(etat.dateProjetee, aujourdhui)}.`);
  const message = messageCompagnon(p.suivi, p.reglages, etat);
  return {
    message: message ? capitale(message.texte) : null,
    lignes,
    palier: sobre ? null : `Palier ${c.palier} sur 5`,
  };
}

function totalJalons(p: Parcours): number {
  return p.suivi.plan.competences.reduce((n, c) => n + c.etapes.length, 0);
}

export interface MessageAVenir {
  /** « jeudi 17 décembre à 18:30 ». */
  quand: string;
  texte: string;
}

/** Notifications programmées des 7 prochains jours, pour la section « Messages » des Réglages (V4c). */
export function messagesAVenir(p: Parcours, aujourdhui: DateJour): MessageAVenir[] {
  return p.file.map((n) => ({ quand: `${jourEnLong(jourDe(n.quand), aujourdhui)} à ${n.quand.slice(11)}`, texte: n.texte }));
}

// ---------------------------------------------------------------------------
// Navigation (section 8)
// ---------------------------------------------------------------------------

export type CleOnglet = 'index' | 'galaxie' | 'bilan';

export interface OngletPrincipal {
  /** Nom de la route dans le groupe (onglets). */
  cle: CleOnglet;
  /** Route publique, inchangée par le groupe. */
  route: string;
  libelle: string;
  /** Nom d'icône de composants/ui/Icones.tsx (ce fichier reste sans React Native). */
  icone: 'aujourdhui' | 'galaxie' | 'bilans';
}

/** Les trois onglets, dans l'ordre de la barre. */
export const ONGLETS: readonly OngletPrincipal[] = [
  { cle: 'index', route: '/', libelle: 'Aujourd’hui', icone: 'aujourdhui' },
  { cle: 'galaxie', route: '/galaxie', libelle: 'Carte', icone: 'galaxie' },
  { cle: 'bilan', route: '/bilan', libelle: 'Bilans', icone: 'bilans' },
];

/** Entrées du registre MENU que les onglets ne couvrent pas : la section « Plus » des Réglages. */
export function entreesPlus(menu: readonly EntreeMenu[]): EntreeMenu[] {
  const routes = new Set(ONGLETS.map((o) => o.route));
  return menu.filter((e) => !routes.has(e.route));
}
