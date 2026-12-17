import {
  type DateJour,
  type Instant,
  type Suivi,
  SEUILS,
  ajouterJours,
  calculerEtat,
  ecartJours,
  estReaction,
  jourDe,
} from '../../../src/index.js';

/**
 * Le score d'humeur du jour (lot N, docs/spec-notifications.md, section 4) : des questions en
 * oui / non, des points qui s'additionnent avec deux signaux tirés du journal, et un niveau qui
 * adapte la séance. Règles fixes, sans IA ; logique pure, sans React Native, testée par
 * tests/app-rappels.test.ts.
 *
 * Les réponses sont rangées sous la clé « shuhari.humeur », hors du parcours et de la
 * sauvegarde, pour les 14 derniers jours.
 */

export const CLE_HUMEUR = 'shuhari.humeur';
/** Jours gardés dans le stockage. */
export const JOURS_GARDES = 14;
/** Le score est borné entre −3 et +3. */
export const SCORE_MAX = 3;
/** Questions de suite sans réponse avant que celles de l'après-midi se taisent (section 4.6). */
export const SILENCES_MAX = 3;
/** Journées difficiles sur les 7 derniers jours avant de proposer de revoir le plan (section 4.6). */
export const JOURS_DIFFICILES_MAX = 3;

export type Moment = 'matin' | 'apresmidi';
export type ReponseHumeur = 'oui' | 'bof' | 'non';
export type Niveau = 'elan' | 'normal' | 'fatigue' | 'difficile';

export interface EntreeHumeur {
  jour: DateJour;
  moment: Moment;
  reponse: ReponseHumeur;
  quand: Instant;
}

export interface QuestionPosee {
  jour: DateJour;
  moment: Moment;
  quand: Instant;
}

export interface Humeur {
  reponses: EntreeHumeur[];
  /** Questions programmées lors du dernier calcul : celles dont l'heure est passée sont notées posées. */
  programmees: QuestionPosee[];
  /** Questions déjà parties. */
  posees: QuestionPosee[];
}

export function humeurVide(): Humeur {
  return { reponses: [], programmees: [], posees: [] };
}

// ---------------------------------------------------------------------------
// Les questions (section 4.1)
// ---------------------------------------------------------------------------

const QUESTIONS_MATIN = ['Bien dormi', 'Réveil en forme', 'Bonne nuit de sommeil'] as const;
const QUESTIONS_APRES_MIDI = ['Ta journée se passe bien ?', 'Encore de l’énergie pour ce soir ?', 'Journée plutôt calme ?'] as const;

/** Rang du jour, pour faire tourner les textes d'un jour à l'autre. */
export function rangDuJour(jour: DateJour): number {
  return ((ecartJours('2000-01-01', jour) % 3) + 3) % 3;
}

/** La question du jour pour ce moment, avec le prénom le matin (« Bien dormi, Bonheur ? »). */
export function question(moment: Moment, jour: DateJour, prenom?: string): string {
  const i = rangDuJour(jour);
  if (moment === 'apresmidi') return QUESTIONS_APRES_MIDI[i]!;
  return `${QUESTIONS_MATIN[i]!}${prenom ? `, ${prenom}` : ''} ?`;
}

/** Les réponses possibles : oui / non le matin, oui / bof / non l'après-midi. */
export function reponsesPossibles(moment: Moment): readonly ReponseHumeur[] {
  return moment === 'matin' ? ['oui', 'non'] : ['oui', 'bof', 'non'];
}

export const LIBELLES_REPONSES: Readonly<Record<ReponseHumeur, string>> = { oui: 'Oui', bof: 'Bof', non: 'Non' };

export function points(r: ReponseHumeur): number {
  return r === 'oui' ? 1 : r === 'non' ? -1 : 0;
}

// ---------------------------------------------------------------------------
// Stockage
// ---------------------------------------------------------------------------

const MOMENTS: readonly Moment[] = ['matin', 'apresmidi'];
const REPONSES: readonly ReponseHumeur[] = ['oui', 'bof', 'non'];
const estJour = (x: unknown): x is DateJour => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
const estInstant = (x: unknown): x is Instant => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x);

function posee(x: unknown): QuestionPosee | null {
  if (typeof x !== 'object' || x === null) return null;
  const o = x as Record<string, unknown>;
  if (!estJour(o.jour) || !MOMENTS.includes(o.moment as Moment) || !estInstant(o.quand)) return null;
  return { jour: o.jour, moment: o.moment as Moment, quand: o.quand };
}

function entree(x: unknown): EntreeHumeur | null {
  const p = posee(x);
  if (!p) return null;
  const r = (x as Record<string, unknown>).reponse;
  return REPONSES.includes(r as ReponseHumeur) ? { ...p, reponse: r as ReponseHumeur } : null;
}

const liste = <T>(x: unknown, f: (y: unknown) => T | null): T[] =>
  Array.isArray(x) ? x.map(f).filter((y): y is T => y !== null) : [];

/** Valeur brute de la clé « shuhari.humeur » ; absente ou illisible, vide. */
export function lireHumeurStockee(brut: string | null): Humeur {
  if (brut === null) return humeurVide();
  try {
    const o = JSON.parse(brut) as Record<string, unknown>;
    return { reponses: liste(o.reponses, entree), programmees: liste(o.programmees, posee), posees: liste(o.posees, posee) };
  } catch {
    return humeurVide();
  }
}

/** Retire ce qui a plus de 14 jours. */
export function elaguer(h: Humeur, aujourdhui: DateJour): Humeur {
  const limite = ajouterJours(aujourdhui, -(JOURS_GARDES - 1));
  return {
    reponses: h.reponses.filter((r) => r.jour >= limite),
    programmees: h.programmees,
    posees: h.posees.filter((q) => q.jour >= limite),
  };
}

/** Avant chaque programmation : les questions programmées dont l'heure est passée sont notées posées. */
export function noterQuestionsPassees(h: Humeur, maintenant: Instant): Humeur {
  const parties = h.programmees.filter((q) => q.quand <= maintenant);
  const nouvelles = parties.filter((q) => !h.posees.some((x) => x.jour === q.jour && x.moment === q.moment));
  return elaguer({ ...h, programmees: h.programmees.filter((q) => q.quand > maintenant), posees: [...h.posees, ...nouvelles] }, jourDe(maintenant));
}

/** Note une réponse ; une réponse déjà donnée pour ce jour et ce moment est remplacée. */
export function repondreHumeur(h: Humeur, jour: DateJour, moment: Moment, reponse: ReponseHumeur, quand: Instant): Humeur {
  const autres = h.reponses.filter((r) => !(r.jour === jour && r.moment === moment));
  return elaguer({ ...h, reponses: [...autres, { jour, moment, reponse, quand }] }, jourDe(quand));
}

export function reponseDu(h: Humeur, jour: DateJour, moment: Moment): ReponseHumeur | null {
  return h.reponses.find((r) => r.jour === jour && r.moment === moment)?.reponse ?? null;
}

// ---------------------------------------------------------------------------
// Le score (sections 4.2 à 4.4)
// ---------------------------------------------------------------------------

function seanceLe(s: Suivi, jour: DateJour): boolean {
  return s.journal.some((e) => e.type === 'seance' && jourDe(e.quand) === jour);
}

/**
 * Signal de l'activité : +1 si une séance a été déclarée hier ; −1 si l'utilisateur a répondu
 * « Pas aujourd'hui » hier, ou si les 3 derniers jours du parcours n'ont aucune séance (sauf
 * en absence, que le moteur traite déjà) ; 0 sinon.
 */
export function signalActivite(s: Suivi, jour: DateJour, reporte: DateJour | null): number {
  const hier = ajouterJours(jour, -1);
  if (seanceLe(s, hier)) return 1;
  if (reporte === hier) return -1;
  const jours = [1, 2, 3].map((i) => ajouterJours(jour, -i));
  if (jours.some((j) => j < s.dateDebut)) return 0;
  if (jours.some((j) => seanceLe(s, j))) return 0;
  if (calculerEtat(s, jour).situation === 'absence') return 0;
  return -1;
}

export function niveauDe(score: number): Niveau {
  if (score >= 2) return 'elan';
  if (score >= 0) return 'normal';
  if (score === -1) return 'fatigue';
  return 'difficile';
}

export interface ScoreDuJour {
  score: number;
  niveau: Niveau;
  /** Au moins une réponse ou un signal ce jour-là : sinon l'indicateur ne s'affiche pas. */
  aDesDonnees: boolean;
}

const NEUTRE: ScoreDuJour = { score: 0, niveau: 'normal', aDesDonnees: false };

/**
 * Score du jour : réponse du matin + réponse de l'après-midi + signal de l'activité, borné.
 * Petites questions coupées : pas de score (niveau normal, rien à afficher).
 */
export function scoreDuJour(h: Humeur, s: Suivi, jour: DateJour, reporte: DateJour | null, questions = true): ScoreDuJour {
  if (!questions) return NEUTRE;
  const matin = reponseDu(h, jour, 'matin');
  const apm = reponseDu(h, jour, 'apresmidi');
  const signal = signalActivite(s, jour, reporte);
  const brut = (matin ? points(matin) : 0) + (apm ? points(apm) : 0) + signal;
  const score = Math.max(-SCORE_MAX, Math.min(SCORE_MAX, brut));
  return { score, niveau: niveauDe(score), aDesDonnees: matin !== null || apm !== null || signal !== 0 };
}

/** Durée de la séance du jour selon le niveau : 2/3 arrondis à 5 min (10 au moins), ou 10 min. */
export function dureeAdaptee(duree: number, niveau: Niveau): number {
  if (niveau === 'fatigue') return Math.min(duree, Math.max(10, Math.round((duree * 2) / 3 / 5) * 5));
  if (niveau === 'difficile') return Math.min(duree, 10);
  return duree;
}

export interface Indicateur {
  /** Points allumés sur 3. */
  points: 1 | 2 | 3;
  mot: string;
}

const INDICATEURS: Readonly<Record<Niveau, Indicateur>> = {
  elan: { points: 3, mot: 'en forme' },
  normal: { points: 2, mot: 'normale' },
  fatigue: { points: 1, mot: 'un peu basse' },
  difficile: { points: 1, mot: 'basse' },
};

/** L'indicateur d'énergie à côté de la salutation ; null sans réponse ni signal. */
export function indicateur(s: ScoreDuJour): Indicateur | null {
  return s.aDesDonnees ? INDICATEURS[s.niveau] : null;
}

// ---------------------------------------------------------------------------
// Quand les questions se taisent (section 4.6)
// ---------------------------------------------------------------------------

/**
 * Vrai après 3 questions parties de suite sans réponse : la question de l'après-midi se tait.
 * Une réponse ou une séance déclarée relance les questions.
 */
export function questionsEnSilence(h: Humeur, s: Suivi): boolean {
  const derniereReponse = h.reponses.reduce<Instant | ''>((m, r) => (r.quand > m ? r.quand : m), '');
  const derniereSeance = [...s.journal].reverse().find((e) => e.type === 'seance')?.quand ?? '';
  const depuis = derniereReponse > derniereSeance ? derniereReponse : derniereSeance;
  const sansReponse = h.posees.filter((q) => q.quand > depuis && reponseDu(h, q.jour, q.moment) === null);
  return sansReponse.length >= SILENCES_MAX;
}

/** Journées « difficiles » parmi les 7 derniers jours, aujourd'hui compris. */
export function joursDifficiles(h: Humeur, s: Suivi, jour: DateJour, reporte: DateJour | null): number {
  let n = 0;
  for (let i = 0; i < 7; i += 1) {
    const j = ajouterJours(jour, -i);
    if (j < s.dateDebut) break;
    if (scoreDuJour(h, s, j, reporte).niveau === 'difficile') n += 1;
  }
  return n;
}

/**
 * Le moteur est-il ralenti (3 messages sans réaction) ? La question de l'après-midi saute
 * alors (section 3.2).
 */
export function moteurRalenti(s: Suivi): boolean {
  const derniereReaction = [...s.journal].reverse().find(estReaction)?.quand ?? '';
  const sansReaction = s.journal.filter((e) => e.type === 'message' && e.quand > derniereReaction).length;
  return sansReaction >= SEUILS.messagesSansReaction;
}
