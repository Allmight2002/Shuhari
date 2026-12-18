import {
  type DateJour,
  type Instant,
  type Resultat,
  calculerEtat,
  estInstantValide,
  indexerEtapes,
  jourDe,
  pluriel,
} from '../../../src/index.js';
import type { Parcours } from '../parcours';
import { jourCourt } from './carteEtBilans';
import { texteModification } from './modifierPlan';

/**
 * Ma mémoire (lot J4, docs/spec-memoire.md) : les notes de la personne sur son parcours et la
 * chronologie qui les mêle aux jalons, aux compétences acquises et aux changements de plan.
 *
 * Deux sources de notes :
 * - les notes libres, rangées dans `Parcours.memoire` (clé « shuhari.p.<id>.memoire » et champ
 *   « memoire » de la sauvegarde), chacune avec son genre ;
 * - les notes « Ce que je retiens » écrites en déclarant une séance, gardées dans le journal du
 *   moteur (événement « seance », champ « note ») comme avant : elles sont lues ici comme des
 *   notes de genre « retiens », sans être recopiées.
 *
 * Rien de ce module n'est envoyé à l'IA : la demande de plan ne lit que l'historique mesuré
 * (logique/historique.ts), qui ne contient aucune note.
 */

export type GenreNote = 'retiens' | 'difficulte' | 'reussite' | 'astuce';

export const GENRES: readonly GenreNote[] = ['retiens', 'difficulte', 'reussite', 'astuce'];

/** Libellé d'un genre, tel que l'écran le montre. */
export const LIBELLES_GENRE: Readonly<Record<GenreNote, string>> = {
  retiens: 'Je retiens',
  difficulte: 'Difficulté',
  reussite: 'Réussite',
  astuce: 'Astuce',
};

/** La ligne d'aide sous chaque genre, dans le formulaire. */
export const AIDES_GENRE: Readonly<Record<GenreNote, string>> = {
  retiens: 'Une idée à garder',
  difficulte: 'Ce qui bloque ou résiste',
  reussite: 'Ce qui a marché, ce dont tu es fier',
  astuce: 'Une façon de faire qui t’aide',
};

/** Longueur maximale d'une note, en caractères. */
export const TEXTE_MAX = 500;
/** Au-delà, les notes les plus anciennes ne sont plus gardées (quelques dizaines de ko au plus). */
export const NOTES_MAX = 1000;

/** Une note libre de Ma mémoire. */
export interface NoteMemoire {
  /** Identifiant stable dans le parcours, par exemple « 202612172105a ». */
  id: string;
  /** Instant d'écriture (heure du téléphone), « AAAA-MM-JJTHH:MM ». */
  quand: Instant;
  genre: GenreNote;
  /** Texte de la personne, sans espaces en trop, 1 à TEXTE_MAX caractères. */
  texte: string;
  /**
   * Index global de l'étape en cours quand la note a été écrite (comme dans les épreuves du
   * journal), ou null si le parcours était déjà terminé.
   */
  etape: number | null;
}

/** Une note lue pour l'affichage : une note libre ou une note de séance du journal. */
export interface NoteVue {
  id: string;
  quand: Instant;
  genre: GenreNote;
  texte: string;
  etape: number | null;
  /** Index de la compétence de l'étape, ou null. */
  competence: number | null;
  /** « libre » : Ma mémoire, peut être retirée ; « seance » : note du journal, gardée par le moteur. */
  source: 'libre' | 'seance';
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Relit les notes gardées sur le téléphone ou dans une sauvegarde : une valeur qui n'est pas une
 * liste donne une liste vide ; une note incomplète est écartée, jamais l'ensemble. Les notes sont
 * rendues dans l'ordre chronologique, sans doublon d'identifiant, NOTES_MAX au plus.
 */
export function lireMemoire(v: unknown): NoteMemoire[] {
  if (!Array.isArray(v)) return [];
  const vus = new Set<string>();
  const notes: NoteMemoire[] = [];
  for (const n of v) {
    if (!estObjet(n)) continue;
    const { id, quand, genre, texte, etape } = n;
    if (typeof id !== 'string' || id.length === 0 || id.length > 40 || vus.has(id)) continue;
    if (!estInstantValide(quand)) continue;
    if (!GENRES.includes(genre as GenreNote)) continue;
    if (typeof texte !== 'string') continue;
    const propre = nettoyer(texte);
    if (propre.length === 0) continue;
    const e = typeof etape === 'number' && Number.isInteger(etape) && etape >= 0 ? etape : null;
    vus.add(id);
    notes.push({ id, quand, genre: genre as GenreNote, texte: propre.slice(0, TEXTE_MAX), etape: e });
  }
  notes.sort((a, b) => (a.quand < b.quand ? -1 : a.quand > b.quand ? 1 : 0));
  return notes.slice(-NOTES_MAX);
}

/** Le texte d'une note : espaces de début et de fin retirés, lignes vides en trop réduites. */
export function nettoyer(texte: string): string {
  return texte.trim().replace(/\n{3,}/g, '\n\n');
}

/** Un identifiant libre dans le parcours, tiré de l'instant. */
function nouvelId(existants: readonly NoteMemoire[], quand: Instant): string {
  const base = quand.replace(/\D/g, '');
  const pris = new Set(existants.map((n) => n.id));
  for (let i = 0; i < 26 * 26; i += 1) {
    const suffixe = i < 26 ? String.fromCharCode(97 + i) : `${String.fromCharCode(97 + Math.floor(i / 26) - 1)}${String.fromCharCode(97 + (i % 26))}`;
    if (!pris.has(`${base}${suffixe}`)) return `${base}${suffixe}`;
  }
  return `${base}${pris.size}`;
}

export type ErreurNote = 'vide' | 'trop_longue' | 'genre_inconnu';

export function messageErreurNote(e: ErreurNote): string {
  switch (e) {
    case 'vide':
      return 'Écris quelques mots avant d’enregistrer.';
    case 'trop_longue':
      return `${TEXTE_MAX} caractères au plus.`;
    case 'genre_inconnu':
      return 'Choisis le genre de la note.';
  }
}

/** Vérifie le texte saisi ; renvoie l'erreur ou null. */
export function erreurTexte(texte: string): ErreurNote | null {
  const t = nettoyer(texte);
  if (t.length === 0) return 'vide';
  if (t.length > TEXTE_MAX) return 'trop_longue';
  return null;
}

/** Les notes libres d'un parcours (aucune pour un parcours d'avant le lot J4). */
export function memoireDe(p: Pick<Parcours, 'memoire'>): NoteMemoire[] {
  return p.memoire ?? [];
}

/** Ajoute une note au parcours, rattachée à l'étape en cours. Ne modifie pas le parcours reçu. */
export function ajouterNote(p: Parcours, genre: GenreNote, texte: string, quand: Instant): Resultat<Parcours, ErreurNote> {
  if (!GENRES.includes(genre)) return { ok: false, erreur: 'genre_inconnu' };
  const erreur = erreurTexte(texte);
  if (erreur) return { ok: false, erreur };
  const notes = memoireDe(p);
  const etat = calculerEtat(p.suivi, jourDe(quand));
  const note: NoteMemoire = {
    id: nouvelId(notes, quand),
    quand,
    genre,
    texte: nettoyer(texte),
    etape: etat.etapeCourante?.index ?? null,
  };
  return { ok: true, valeur: { ...p, memoire: [...notes, note].slice(-NOTES_MAX) } };
}

/** Retire une note libre ; une note de séance (journal) ne se retire pas d'ici. */
export function retirerNote(p: Parcours, id: string): Parcours {
  const notes = memoireDe(p);
  if (!notes.some((n) => n.id === id)) return p;
  return { ...p, memoire: notes.filter((n) => n.id !== id) };
}

// ---------------------------------------------------------------------------
// Lecture : toutes les notes, par compétence, difficultés surmontées
// ---------------------------------------------------------------------------

/**
 * Toutes les notes du parcours, dans l'ordre chronologique : notes libres et notes « Ce que je
 * retiens » des séances. Une note de séance est rattachée à l'étape de sa séance.
 */
export function toutesLesNotes(p: Parcours): NoteVue[] {
  const etapes = indexerEtapes(p.suivi.plan);
  const competenceDe = (etape: number | null) => (etape === null ? null : (etapes[etape]?.competence ?? null));
  const libres: NoteVue[] = memoireDe(p).map((n) => ({
    ...n,
    etape: n.etape !== null && n.etape < etapes.length ? n.etape : null,
    competence: competenceDe(n.etape !== null && n.etape < etapes.length ? n.etape : null),
    source: 'libre' as const,
  }));
  const deSeance: NoteVue[] = [];
  let rang = 0;
  p.suivi.journal.forEach((e, i) => {
    if (e.type !== 'seance') return;
    const etape = etapes.find((x) => rang >= x.debut && rang < x.fin)?.index ?? null;
    rang += 1;
    const texte = e.note ? nettoyer(e.note) : '';
    if (texte.length === 0) return;
    deSeance.push({ id: `seance-${i}`, quand: e.quand, genre: 'retiens', texte, etape, competence: competenceDe(etape), source: 'seance' });
  });
  return [...deSeance, ...libres].sort((a, b) => (a.quand < b.quand ? -1 : a.quand > b.quand ? 1 : 0));
}

/** Les notes rattachées à une compétence, dans l'ordre chronologique. */
export function notesDeCompetence(p: Parcours, competence: number): NoteVue[] {
  return toutesLesNotes(p).filter((n) => n.competence === competence);
}

/** Instant où l'étape `etape` a été validée (première épreuve réussie), ou null. */
export function jalonPasse(p: Parcours, etape: number): Instant | null {
  const e = p.suivi.journal.find((x) => x.type === 'epreuve' && x.reussie && x.etape === etape);
  return e ? e.quand : null;
}

/**
 * Pour le lot J5 (rappels tirés de la mémoire) : les difficultés notées sur une étape dont le
 * jalon a été validé après la note. Chaque entrée dit quand le jalon a été passé.
 */
export function difficultesSurmontees(p: Parcours): { note: NoteVue; jalon: Instant }[] {
  return toutesLesNotes(p).flatMap((note) => {
    if (note.genre !== 'difficulte' || note.etape === null) return [];
    const jalon = jalonPasse(p, note.etape);
    return jalon && jalon >= note.quand ? [{ note, jalon }] : [];
  });
}

// ---------------------------------------------------------------------------
// Chronologie
// ---------------------------------------------------------------------------

export type TypeEntree = 'depart' | 'note' | 'jalon' | 'competence' | 'plan' | 'evaluation';

export interface EntreeChronologie {
  /** Clé stable pour la liste. */
  cle: string;
  type: TypeEntree;
  quand: Instant;
  /** Surtitre : le genre de la note, « Jalon », « Compétence acquise », « Plan revu »… */
  surtitre: string;
  texte: string;
  /** Ligne secondaire facultative : l'étape d'une note, le détail d'un changement. */
  detail: string | null;
  /** Note libre seulement : l'identifiant pour la retirer. */
  idNote: string | null;
  genre: GenreNote | null;
  /** Compétence acquise : l'index pour ouvrir son bilan. */
  competence: number | null;
}

export type FiltreChronologie = 'tout' | GenreNote;

export const FILTRES: readonly FiltreChronologie[] = ['tout', ...GENRES];

export function libelleFiltre(f: FiltreChronologie): string {
  return f === 'tout' ? 'Tout' : LIBELLES_GENRE[f];
}

function texteReplanification(option: 'decaler' | 'alleger' | 'intensifier', valeur: number): string {
  switch (option) {
    case 'decaler':
      return `Dates décalées de ${pluriel(valeur, 'jour')}.`;
    case 'alleger':
      return `Rythme allégé à ${pluriel(valeur, 'séance')} par semaine.`;
    case 'intensifier':
      return `Rythme porté à ${pluriel(valeur, 'séance')} par semaine.`;
  }
}

/**
 * La chronologie du parcours, la plus récente en premier : le départ, les notes, les jalons
 * validés, les compétences acquises, les plans revus et les évaluations. Les séances sans note,
 * les révisions et les messages n'y figurent pas (trop nombreux, rien à raconter).
 * Avec un filtre de genre, seules les notes de ce genre.
 */
export function chronologie(p: Parcours, filtre: FiltreChronologie = 'tout'): EntreeChronologie[] {
  const etapes = indexerEtapes(p.suivi.plan);
  const { plan } = p.suivi;
  const nomEtape = (i: number | null) => (i === null ? null : (etapes[i]?.etape.titre ?? null));
  const entrees: EntreeChronologie[] = toutesLesNotes(p).map((n) => ({
    cle: `note-${n.id}`,
    type: 'note' as const,
    quand: n.quand,
    surtitre: LIBELLES_GENRE[n.genre],
    texte: n.texte,
    detail: nomEtape(n.etape),
    idNote: n.source === 'libre' ? n.id : null,
    genre: n.genre,
    competence: null,
  }));
  if (filtre !== 'tout') return entrees.filter((e) => e.genre === filtre).reverse();

  const vide = { idNote: null, genre: null, competence: null } as const;
  entrees.push({
    ...vide,
    cle: 'depart',
    type: 'depart',
    quand: `${p.suivi.dateDebut}T00:00`,
    surtitre: 'Départ',
    texte: plan.objectif,
    detail: null,
  });
  const reussies = new Set<number>();
  p.suivi.journal.forEach((e, i) => {
    if (e.type === 'epreuve' && e.reussie && !reussies.has(e.etape)) {
      reussies.add(e.etape);
      const x = etapes[e.etape];
      if (!x) return;
      entrees.push({ ...vide, cle: `jalon-${i}`, type: 'jalon', quand: e.quand, surtitre: 'Jalon validé', texte: x.etape.titre, detail: null });
      const derniere = etapes.filter((y) => y.competence === x.competence).pop();
      if (derniere?.index === x.index) {
        entrees.push({
          ...vide,
          cle: `competence-${x.competence}`,
          type: 'competence',
          quand: e.quand,
          surtitre: 'Compétence acquise',
          texte: plan.competences[x.competence]?.titre ?? '',
          detail: null,
          competence: x.competence,
        });
      }
    } else if (e.type === 'replanification') {
      entrees.push({ ...vide, cle: `plan-${i}`, type: 'plan', quand: e.quand, surtitre: 'Plan revu', texte: texteReplanification(e.option, e.valeur), detail: null });
    } else if (e.type === 'modification') {
      // Lot J9 : une modification du plan après l'adoption.
      entrees.push({ ...vide, cle: `plan-${i}`, type: 'plan', quand: e.quand, surtitre: 'Plan modifié', texte: texteModification(e), detail: null });
    } else if (e.type === 'evaluation') {
      const justes = e.resultats.filter(Boolean).length;
      entrees.push({
        ...vide,
        cle: `evaluation-${i}`,
        type: 'evaluation',
        quand: e.quand,
        surtitre: e.moment === 'depart' ? 'Évaluation de départ' : 'Évaluation finale',
        texte: `${justes} bonne${justes > 1 ? 's' : ''} réponse${justes > 1 ? 's' : ''} sur ${e.resultats.length}.`,
        detail: null,
      });
    }
  });
  // Tri stable : à instant égal, l'ordre d'ajout (jalon avant compétence, départ avant le reste).
  const ordre = new Map(entrees.map((e, i) => [e.cle, i]));
  const rangType = (t: TypeEntree) => (t === 'depart' ? 0 : 1);
  return entrees
    .sort((a, b) => (a.quand < b.quand ? -1 : a.quand > b.quand ? 1 : rangType(a.type) - rangType(b.type) || ordre.get(a.cle)! - ordre.get(b.cle)!))
    .reverse();
}

/** Les entrées regroupées par jour, le plus récent en premier, avec un titre de jour lisible. */
export function parJour(entrees: readonly EntreeChronologie[], aujourdhui: DateJour): { jour: DateJour; titre: string; entrees: EntreeChronologie[] }[] {
  const groupes: { jour: DateJour; titre: string; entrees: EntreeChronologie[] }[] = [];
  for (const e of entrees) {
    const jour = jourDe(e.quand);
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier.jour === jour) dernier.entrees.push(e);
    else groupes.push({ jour, titre: titreJour(jour, aujourdhui), entrees: [e] });
  }
  return groupes;
}

function titreJour(jour: DateJour, aujourdhui: DateJour): string {
  if (jour === aujourdhui) return 'Aujourd’hui';
  return jourCourt(jour, aujourdhui);
}

/** Ce que dit l'écran quand il n'y a encore aucune note. */
export const PHRASE_VIDE =
  'Tes difficultés, tes réussites et tes astuces, notées quand tu veux. Elles restent sur ce téléphone et ne sont jamais envoyées à l’IA.';

/** Résumé court sous le titre : « 3 notes · 2 jalons validés ». */
export function resumeMemoire(p: Parcours): string {
  const notes = toutesLesNotes(p).length;
  const jalons = new Set(p.suivi.journal.flatMap((e) => (e.type === 'epreuve' && e.reussie ? [e.etape] : []))).size;
  return `${pluriel(notes, 'note')} · ${pluriel(jalons, 'jalon')} validé${jalons > 1 ? 's' : ''}`;
}

/** Lu depuis les paramètres de l'écran : le genre à présélectionner pour une nouvelle note. */
export function genreDuParametre(v: unknown): GenreNote | null {
  return typeof v === 'string' && GENRES.includes(v as GenreNote) ? (v as GenreNote) : null;
}

// ---------------------------------------------------------------------------
// Mon parcours : capacités de la compétence en cours, notes dans le bilan de compétence
// ---------------------------------------------------------------------------

/**
 * La compétence en cours et ce qu'elle doit permettre de faire (capacités du plan), pour
 * « Mon parcours » ; null quand le parcours est terminé ou que la compétence n'a aucune capacité.
 */
export function capacitesEnCours(p: Parcours, aujourdhui: DateJour): { competence: string; capacites: string[] } | null {
  const courante = calculerEtat(p.suivi, aujourdhui).etapeCourante;
  if (!courante) return null;
  const c = p.suivi.plan.competences[courante.competence];
  return c && c.capacites.length > 0 ? { competence: c.titre, capacites: c.capacites } : null;
}

/** La section « Tes notes » d'un bilan de compétence ; null sans note sur cette compétence. */
export function sectionNotes(p: Parcours, competence: number): { titre: string; lignes: string[] } | null {
  const notes = notesDeCompetence(p, competence);
  if (notes.length === 0) return null;
  return { titre: 'Tes notes', lignes: notes.map((n) => `${LIBELLES_GENRE[n.genre]} · ${n.texte}`) };
}
