import * as mots from './mots';
import { majuscule, personnage, phraseChangement } from '../univers';
import { type Palier, palierPersonnage } from '../../../src/personnage.js';
import { compagnonDe } from '../compagnon-choisi';
import {
  type ComparaisonEvaluations,
  type DateJour,
  type Evenement,
  type Plan,
  type Registre,
  type Suivi,
  type Ton,
  ajouterJours,
  calculerEtat,
  comparerEvaluations,
  dureeEnMots,
  ecartJours,
  indexerEtapes,
  jourDe,
  pluriel,
  tonEffectif,
} from '../../../src/index.js';
import type { Parcours } from '../parcours';
import { phraseEvolution } from './evaluation';

/**
 * Bilans (lot A7), sans React Native : le bilan d'une compétence, affiché à
 * chaque soleil atteint, et le bilan final du parcours. Ce module ne fait que
 * lire le journal : il n'écrit rien et n'a besoin d'aucune donnée stockée en
 * plus du parcours.
 *
 * Deux choix d'interprétation, isolés ici pour être changés facilement :
 *
 * 1. Le texte du bilan de compétence. Le cahier des charges parle d'un
 *    « texte du moteur » affiché à chaque soleil, mais la banque de messages
 *    (data/messages-fr.json, gelée) n'a pas de clé pour le bilan. Les
 *    formulations sont donc dans TEXTES_BILAN ci-dessous, avec les règles de
 *    la banque : aucun point d'exclamation, formulations neutres en genre,
 *    pas de culpabilisation, première personne seulement en registre
 *    « personnage ». Les déplacer un jour vers data/ ne changera que
 *    texteBilanCompetence.
 *
 * 2. La carte « nouveau bilan ». Savoir qu'un bilan a été vu demanderait
 *    d'écrire un marqueur dans le parcours, or parcours.ts et stockage.ts sont
 *    gelés. La carte est donc calculée sans rien stocker : elle s'affiche tant
 *    que la compétence a été acquise il y a moins de JOURS_CARTE_BILAN jours.
 *    Seule nouveauBilan dépend de ce choix.
 */

/** Durée (jours) pendant laquelle la carte d'Aujourd'hui signale un bilan de compétence récent. */
export const JOURS_CARTE_BILAN = 7;

/** Formulations du bilan de compétence, par ton (registre « personnage ») ou en registre sobre. */
export const TEXTES_BILAN: Record<Ton | 'sobre', (v: { competence: string; dernier: boolean }) => string> = {
  encourageant: ({ competence, dernier }) =>
    dernier
      ? `${mots.Objectif()} ${mots.atteintObjectif()} : « ${competence} » est acquise, et tout le parcours avec. On l’a fait ensemble.`
      : `${majuscule(mots.unCompetence())} ${mots.competence()} de plus : « ${competence} » est acquise. On l’a eue ensemble, et la suite nous attend.`,
  exigeant: ({ competence, dernier }) =>
    dernier
      ? `« ${competence} » est acquise : c’était le ${mots.objectif()}. Le parcours est bouclé.`
      : `« ${competence} » est acquise. Voilà ce que tu sais faire maintenant. On garde cet élan pour la suite.`,
  sobre: ({ competence, dernier }) =>
    dernier
      ? `Compétence acquise : « ${competence} ». C’était la dernière du plan.`
      : `Compétence acquise : « ${competence} ».`,
};

// ---------------------------------------------------------------------------
// Lecture du journal
// ---------------------------------------------------------------------------

type EvenementDe<T extends Evenement['type']> = Extract<Evenement, { type: T }>;

function evenements<T extends Evenement['type']>(s: Suivi, type: T): EvenementDe<T>[] {
  return s.journal.filter((e): e is EvenementDe<T> => e.type === type);
}

/** Place d'une compétence dans le plan : ses étapes et ses séances. */
interface PlaceCompetence {
  index: number;
  titre: string;
  capacites: string[];
  /** Index global de la première étape et de la dernière (incluse). */
  premiereEtape: number;
  derniereEtape: number;
  /** Séances du plan avant la compétence, et jusqu'à sa fin. */
  debutSeances: number;
  finSeances: number;
}

function placesCompetences(plan: Plan): PlaceCompetence[] {
  const etapes = indexerEtapes(plan);
  return plan.competences.map((c, index) => {
    const siennes = etapes.filter((e) => e.competence === index);
    const premiere = siennes[0];
    const derniere = siennes[siennes.length - 1];
    return {
      index,
      titre: c.titre,
      capacites: c.capacites,
      premiereEtape: premiere?.index ?? 0,
      derniereEtape: derniere?.index ?? -1,
      debutSeances: premiere?.debut ?? 0,
      finSeances: derniere?.fin ?? 0,
    };
  });
}

/**
 * Jour où une compétence a été acquise : celui de l'épreuve réussie qui a
 * validé le dernier jalon de la compétence (comptée comme calculerEtat compte
 * les jalons validés). `null` si elle n'est pas encore acquise.
 */
function jourAcquise(s: Suivi, place: PlaceCompetence): DateJour | null {
  const reussies = evenements(s, 'epreuve').filter((e) => e.reussie);
  const e = reussies[place.derniereEtape];
  return e ? jourDe(e.quand) : null;
}

// ---------------------------------------------------------------------------
// Bilan d'une compétence
// ---------------------------------------------------------------------------

export interface EpreuveDuBilan {
  etape: string;
  /** Tentatives jusqu'à la réussite comprise. */
  tentatives: number;
}

export interface BilanCompetence {
  index: number;
  competence: string;
  /** Ce que la compétence permet de faire, tel qu'écrit dans le plan. */
  capacites: string[];
  /** Phrase d'ouverture, selon le ton et le registre. */
  texte: string;
  /** Dernière compétence du plan : le parcours est terminé. */
  derniere: boolean;
  seances: number;
  /** Jour de la première séance de la compétence (null si elle n'en a aucune). */
  commencee: DateJour | null;
  acquise: DateJour;
  /** Date prévue par le plan en cours pour le dernier jalon de la compétence. */
  prevue: DateJour;
  /** Jours entre la première séance et le jalon, bornes comprises. */
  jours: number;
  epreuves: EpreuveDuBilan[];
  tentatives: number;
  /**
   * Lot U2 (section 6.4) : quand cette compétence fait changer le compagnon de palier, le
   * nouveau palier et la phrase « Mira a changé : + carnet d'étoiles. » ; sinon null (et
   * toujours null en registre sobre).
   */
  changement: { palier: Palier; phrase: string } | null;
}

/** Index des compétences acquises, dans l'ordre du plan. */
export function competencesAcquises(p: Parcours, aujourdhui: DateJour): number[] {
  const n = calculerEtat(p.suivi, aujourdhui).competencesAcquises;
  return Array.from({ length: n }, (_, i) => i);
}

/** Phrase d'ouverture du bilan de compétence, selon le registre et le ton effectif. */
export function texteBilanCompetence(competence: string, dernier: boolean, registre: Registre, ton: Ton): string {
  return TEXTES_BILAN[registre === 'sobre' ? 'sobre' : ton]({ competence, dernier });
}

/** Bilan de la compétence `index`, ou `null` si elle n'existe pas ou n'est pas encore acquise. */
export function bilanCompetence(p: Parcours, index: number, aujourdhui: DateJour): BilanCompetence | null {
  const s = p.suivi;
  const places = placesCompetences(s.plan);
  const place = places[index];
  if (!place) return null;
  const acquise = jourAcquise(s, place);
  if (!acquise) return null;

  const seances = evenements(s, 'seance').slice(place.debutSeances, place.finSeances);
  const premiere = seances[0];
  const commencee = premiere ? jourDe(premiere.quand) : null;

  const tentatives = evenements(s, 'epreuve');
  const etapes = indexerEtapes(s.plan).filter((e) => e.competence === index);
  const epreuves = etapes.map((e) => ({
    etape: e.etape.titre,
    tentatives: tentatives.filter((t) => t.etape === e.index).length,
  }));

  const derniere = index === places.length - 1;
  const etat = calculerEtat(s, aujourdhui);
  const derniereEtape = etapes[etapes.length - 1];
  return {
    index,
    competence: place.titre,
    capacites: place.capacites,
    texte: texteBilanCompetence(place.titre, derniere, p.reglages.registre ?? 'personnage', tonEffectif(p.reglages, etat)),
    derniere,
    seances: seances.length,
    commencee,
    acquise,
    prevue: derniereEtape?.etape.jalon.date ?? acquise,
    jours: commencee ? ecartJours(commencee, acquise) + 1 : 1,
    epreuves,
    tentatives: epreuves.reduce((n, e) => n + e.tentatives, 0),
    changement: changementDePalier(p, index, places.length),
  };
}

/** Le palier change-t-il avec la compétence `index` ? Le personnage ne recule jamais (moteur). */
export function changementDePalier(p: Parcours, index: number, total: number): BilanCompetence['changement'] {
  if ((p.reglages.registre ?? 'personnage') === 'sobre') return null;
  const avant = palierPersonnage(index, total);
  const apres = palierPersonnage(index + 1, total);
  if (apres <= avant) return null;
  const c = compagnonDe(p);
  return { palier: apres, phrase: phraseChangement(personnage(c.personnage), apres, c.nom) };
}

/** « Épreuve réussie du premier coup », ou « réussie à la 3e tentative ». */
export function texteTentatives(n: number): string {
  return n <= 1 ? 'réussie du premier coup' : `réussie à la ${n}e tentative`;
}

/** « 3 jours avant la date prévue », « à la date prévue », « 5 jours après la date prévue ». */
export function texteAvancePrevue(atteinte: DateJour, prevue: DateJour, reference = 'la date prévue'): string {
  const d = ecartJours(atteinte, prevue);
  if (d === 0) return `à ${reference}`;
  return d > 0 ? `${pluriel(d, 'jour')} avant ${reference}` : `${pluriel(-d, 'jour')} après ${reference}`;
}

/**
 * Le bilan de compétence à signaler sur l'écran Aujourd'hui : la dernière
 * compétence acquise, si elle l'a été il y a moins de JOURS_CARTE_BILAN jours.
 * Calculé sans rien stocker (voir le choix 2 en tête de fichier).
 */
export function nouveauBilan(p: Parcours, aujourdhui: DateJour): BilanCompetence | null {
  const acquises = competencesAcquises(p, aujourdhui);
  const derniere = acquises[acquises.length - 1];
  if (derniere === undefined) return null;
  const b = bilanCompetence(p, derniere, aujourdhui);
  if (!b) return null;
  const age = ecartJours(b.acquise, aujourdhui);
  return age >= 0 && age < JOURS_CARTE_BILAN ? b : null;
}

// ---------------------------------------------------------------------------
// Bilan final
// ---------------------------------------------------------------------------

export interface Regularite {
  /** Séances par semaine en moyenne, sur toute la durée, arrondi au dixième. */
  seancesParSemaine: number;
  /** Semaines (de 7 jours à partir du départ) avec au moins une séance. */
  semainesActives: number;
  semaines: number;
  /** Plus longue période sans activité (séance, épreuve ou révision), en jours. */
  plusLonguePause: number;
}

export interface BilanFinal {
  objectif: string;
  debut: DateJour;
  fin: DateJour;
  /** Jours du départ au dernier jalon, bornes comprises. */
  jours: number;
  /** Date visée du plan en cours (après les éventuelles replanifications). */
  dateVisee: DateJour;
  replanifications: number;
  seances: number;
  jalons: number;
  tentatives: number;
  /** Jalons validés dès la première tentative. */
  premierCoup: number;
  revisions: number;
  regularite: Regularite;
  /** Comparaison des évaluations de départ et finale (moteur), et la phrase d'évolution d'A2. */
  evaluations: ComparaisonEvaluations;
  evolution: string | null;
  competences: string[];
}

/** Régularité du parcours entre `debut` et `fin`, bornes comprises. */
export function regularite(s: Suivi, debut: DateJour, fin: DateJour): Regularite {
  const jours = ecartJours(debut, fin) + 1;
  const semaines = Math.max(1, Math.ceil(jours / 7));
  const seances = evenements(s, 'seance').map((e) => jourDe(e.quand)).filter((j) => j >= debut && j <= fin);
  const actives = new Set(seances.map((j) => Math.floor(ecartJours(debut, j) / 7)));

  const activites = s.journal
    .filter((e) => e.type === 'seance' || e.type === 'epreuve' || e.type === 'revision')
    .map((e) => jourDe(e.quand))
    .filter((j) => j >= debut && j <= fin);
  // Jours sans activité entre deux activités, et depuis le départ jusqu'à la première.
  let pause = 0;
  let precedent = ajouterJours(debut, -1);
  for (const j of activites) {
    pause = Math.max(pause, ecartJours(precedent, j) - 1);
    precedent = j;
  }
  return {
    seancesParSemaine: Math.round((seances.length * 70) / jours) / 10,
    semainesActives: actives.size,
    semaines,
    plusLonguePause: pause,
  };
}

/** Bilan final, ou `null` tant que tous les jalons ne sont pas validés. */
export function bilanFinal(p: Parcours, aujourdhui: DateJour): BilanFinal | null {
  const s = p.suivi;
  if (!calculerEtat(s, aujourdhui).termine) return null;
  const reussies = evenements(s, 'epreuve').filter((e) => e.reussie);
  const derniere = reussies[reussies.length - 1];
  if (!derniere) return null;
  const fin = jourDe(derniere.quand);
  const tentatives = evenements(s, 'epreuve');
  const etapes = indexerEtapes(s.plan);
  const evaluations = comparerEvaluations(s);
  return {
    objectif: s.plan.objectif,
    debut: s.dateDebut,
    fin,
    jours: ecartJours(s.dateDebut, fin) + 1,
    dateVisee: s.plan.date_cible,
    replanifications: evenements(s, 'replanification').length,
    seances: evenements(s, 'seance').length,
    jalons: etapes.length,
    tentatives: tentatives.length,
    premierCoup: etapes.filter((e) => tentatives.filter((t) => t.etape === e.index).length === 1).length,
    revisions: evenements(s, 'revision').length,
    regularite: regularite(s, s.dateDebut, fin),
    evaluations,
    evolution: phraseEvolution(evaluations),
    competences: s.plan.competences.map((c) => c.titre),
  };
}

/** Durée en mots du moteur : jours, semaines ou mois. */
export function texteDuree(jours: number): string {
  return dureeEnMots(jours);
}

/** Ce que dit le bilan final quand le parcours n'est pas terminé. */
export function raisonBilanFinalIndisponible(p: Parcours, aujourdhui: DateJour): string {
  const e = calculerEtat(p.suivi, aujourdhui);
  const restants = indexerEtapes(p.suivi.plan).length - e.jalonsValides;
  return `Le bilan final sera disponible quand tous les jalons seront validés. Il en reste ${restants}.`;
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

export type CibleBilan = { type: 'liste' } | { type: 'competence'; index: number } | { type: 'final' };

/** Paramètres de route de l'écran bilan : `competence=<index>`, `final=1`, ou rien pour la liste. */
export function lireCible(params: { competence?: unknown; final?: unknown }): CibleBilan {
  const premier = (v: unknown) => (Array.isArray(v) ? v[0] : v);
  const c = premier(params.competence);
  if (typeof c === 'string' && /^\d+$/.test(c)) return { type: 'competence', index: Number(c) };
  if (premier(params.final) !== undefined) return { type: 'final' };
  return { type: 'liste' };
}

export function routeBilan(cible: CibleBilan): string {
  if (cible.type === 'competence') return `/bilan?competence=${cible.index}`;
  if (cible.type === 'final') return '/bilan?final=1';
  return '/bilan';
}
