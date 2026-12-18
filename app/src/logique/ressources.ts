import { type Instant, type Resultat, calculerEtat, estInstantValide, jourDe, pluriel } from '../../../src/index.js';
import type { Parcours } from '../parcours';

/**
 * Mes ressources (lot J8, docs/spec-mes-ressources.md) : les cours, vidéos, livres et exercices
 * que la personne choisit elle-même, rangés par compétence de son plan (ou pour tout le
 * parcours). Shuhari ne les suit pas : pas de case, pas de progression, rien dans le journal du
 * moteur. Elles sont rangées dans `Parcours.ressources` (clé « shuhari.p.<id>.ressources » et
 * champ « ressources » de la sauvegarde), comme les notes de Ma mémoire.
 *
 * Rien de ce module n'est envoyé à l'IA : la demande de plan ne lit que l'historique mesuré.
 */

export type GenreRessource = 'cours' | 'video' | 'livre' | 'exercices' | 'autre';

export const GENRES_RESSOURCE: readonly GenreRessource[] = ['cours', 'video', 'livre', 'exercices', 'autre'];

/** Libellé d'un genre, tel que l'écran le montre. */
export const LIBELLES_GENRE_RESSOURCE: Readonly<Record<GenreRessource, string>> = {
  cours: 'Cours ou site',
  video: 'Vidéo',
  livre: 'Livre',
  exercices: 'Exercices',
  autre: 'Autre',
};

/** Longueurs maximales, en caractères. */
export const TITRE_MAX = 120;
export const LIEN_MAX = 500;
export const NOTE_MAX = 300;
/** Au-delà, les ressources les plus anciennes ne sont plus gardées. */
export const RESSOURCES_MAX = 300;

/** Une ressource ajoutée par la personne. */
export interface RessourcePerso {
  /** Identifiant stable dans le parcours, par exemple « r202612180930a ». */
  id: string;
  /** Instant d'ajout (heure du téléphone), « AAAA-MM-JJTHH:MM ». */
  quand: Instant;
  /**
   * Index de la compétence du plan, ou null : pour tout le parcours. Un index qui ne correspond
   * plus à une compétence (plan modifié) est relu comme null : la ressource n'est jamais perdue.
   */
  competence: number | null;
  genre: GenreRessource;
  /** Ce que c'est, 1 à TITRE_MAX caractères. */
  titre: string;
  /** Adresse http ou https, facultative. */
  lien?: string;
  /** Pourquoi elle sert, quel chapitre, etc. ; facultative. */
  note?: string;
}

/** Ce que le formulaire envoie. */
export interface SaisieRessource {
  competence: number | null;
  genre: GenreRessource;
  titre: string;
  lien: string;
  note: string;
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Un texte sur une ligne : espaces de bord retirés, espaces répétés réduits. */
const uneLigne = (t: string): string => t.trim().replace(/\s+/g, ' ');

/** Une note : espaces de bord retirés, lignes vides en trop réduites. */
const nettoyerNote = (t: string): string => t.trim().replace(/\n{3,}/g, '\n\n');

/**
 * L'adresse saisie, prête à ouvrir : sans espaces, « https:// » ajouté devant une adresse qui
 * n'a pas de schéma (« fr.wikipedia.org/… »). Rend null pour une adresse vide ; rend « invalide »
 * pour ce qui n'est pas une adresse web (autre schéma, espaces au milieu, pas de domaine).
 */
export function normaliserLien(saisie: string): string | null | 'invalide' {
  const t = saisie.trim();
  if (t.length === 0) return null;
  if (/\s/.test(t)) return 'invalide';
  const avecSchema = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  const m = /^(https?):\/\/([^/?#]+)(.*)$/i.exec(avecSchema);
  if (!m) return 'invalide';
  const hote = m[2]!.replace(/^[^@]*@/, '').replace(/:\d+$/, '');
  if (!/^[a-z0-9\u00a0-\uffff-]+(\.[a-z0-9\u00a0-\uffff-]+)+$/i.test(hote)) return 'invalide';
  const lien = `${m[1]!.toLowerCase()}://${m[2]}${m[3]}`;
  return lien.length > LIEN_MAX ? 'invalide' : lien;
}

/** Vrai pour une adresse que l'écran peut ouvrir sans risque (http ou https seulement). */
export function lienOuvrable(lien: string | undefined): lien is string {
  return typeof lien === 'string' && normaliserLien(lien) === lien;
}

/**
 * Relit les ressources gardées sur le téléphone ou dans une sauvegarde : une valeur qui n'est
 * pas une liste donne une liste vide ; une entrée incomplète est écartée, jamais l'ensemble.
 * `competences` est le nombre de compétences du plan : un index au-delà devient null.
 * Rendues dans l'ordre d'ajout, sans doublon d'identifiant, RESSOURCES_MAX au plus.
 */
export function lireRessources(v: unknown, competences: number): RessourcePerso[] {
  if (!Array.isArray(v)) return [];
  const vus = new Set<string>();
  const liste: RessourcePerso[] = [];
  for (const r of v) {
    if (!estObjet(r)) continue;
    const { id, quand, competence, genre, titre, lien, note } = r;
    if (typeof id !== 'string' || id.length === 0 || id.length > 40 || vus.has(id)) continue;
    if (!estInstantValide(quand)) continue;
    if (typeof titre !== 'string') continue;
    const t = uneLigne(titre).slice(0, TITRE_MAX);
    if (t.length === 0) continue;
    const g = GENRES_RESSOURCE.includes(genre as GenreRessource) ? (genre as GenreRessource) : 'autre';
    const c = typeof competence === 'number' && Number.isInteger(competence) && competence >= 0 && competence < competences ? competence : null;
    const l = typeof lien === 'string' ? normaliserLien(lien) : null;
    const n = typeof note === 'string' ? nettoyerNote(note).slice(0, NOTE_MAX) : '';
    vus.add(id);
    liste.push({
      id,
      quand,
      competence: c,
      genre: g,
      titre: t,
      ...(l && l !== 'invalide' ? { lien: l } : {}),
      ...(n.length > 0 ? { note: n } : {}),
    });
  }
  liste.sort((a, b) => (a.quand < b.quand ? -1 : a.quand > b.quand ? 1 : 0));
  return liste.slice(-RESSOURCES_MAX);
}

export type ErreurRessource = 'titre_vide' | 'titre_long' | 'lien_invalide' | 'note_longue' | 'genre_inconnu' | 'competence_inconnue';

export function messageErreurRessource(e: ErreurRessource): string {
  switch (e) {
    case 'titre_vide':
      return 'Donne un nom à cette ressource.';
    case 'titre_long':
      return `${TITRE_MAX} caractères au plus pour le nom.`;
    case 'lien_invalide':
      return 'Cette adresse n’est pas une adresse web (https://…). Laisse le champ vide si tu n’en as pas.';
    case 'note_longue':
      return `${NOTE_MAX} caractères au plus pour la note.`;
    case 'genre_inconnu':
      return 'Choisis le genre de la ressource.';
    case 'competence_inconnue':
      return 'Choisis la compétence.';
  }
}

export type ChampErreur = 'titre' | 'lien' | 'note';

/** Le champ du formulaire sous lequel montrer l'erreur (genre et compétence : sous le nom). */
export function champDeLErreur(e: ErreurRessource): ChampErreur {
  if (e === 'lien_invalide') return 'lien';
  if (e === 'note_longue') return 'note';
  return 'titre';
}

/** Vérifie une saisie ; renvoie la première erreur ou null. */
export function erreurSaisie(s: SaisieRessource, competences: number): ErreurRessource | null {
  if (!GENRES_RESSOURCE.includes(s.genre)) return 'genre_inconnu';
  if (s.competence !== null && !(Number.isInteger(s.competence) && s.competence >= 0 && s.competence < competences)) {
    return 'competence_inconnue';
  }
  const t = uneLigne(s.titre);
  if (t.length === 0) return 'titre_vide';
  if (t.length > TITRE_MAX) return 'titre_long';
  if (normaliserLien(s.lien) === 'invalide') return 'lien_invalide';
  if (nettoyerNote(s.note).length > NOTE_MAX) return 'note_longue';
  return null;
}

/** Les ressources d'un parcours (aucune pour un parcours d'avant le lot J8). */
export function ressourcesDe(p: Pick<Parcours, 'ressources'>): RessourcePerso[] {
  return p.ressources ?? [];
}

/** Un identifiant libre dans le parcours, tiré de l'instant. */
function nouvelId(existants: readonly RessourcePerso[], quand: Instant): string {
  const base = `r${quand.replace(/\D/g, '')}`;
  const pris = new Set(existants.map((r) => r.id));
  for (let i = 0; i < 26; i += 1) {
    const id = `${base}${String.fromCharCode(97 + i)}`;
    if (!pris.has(id)) return id;
  }
  let n = pris.size;
  while (pris.has(`${base}${n}`)) n += 1;
  return `${base}${n}`;
}

/** Ajoute une ressource au parcours. Ne modifie pas le parcours reçu. */
export function ajouterRessource(p: Parcours, s: SaisieRessource, quand: Instant): Resultat<Parcours, ErreurRessource> {
  const competences = p.suivi.plan.competences.length;
  const erreur = erreurSaisie(s, competences);
  if (erreur) return { ok: false, erreur };
  const existantes = ressourcesDe(p);
  const lien = normaliserLien(s.lien);
  const note = nettoyerNote(s.note);
  const r: RessourcePerso = {
    id: nouvelId(existantes, quand),
    quand,
    competence: s.competence,
    genre: s.genre,
    titre: uneLigne(s.titre),
    ...(lien && lien !== 'invalide' ? { lien } : {}),
    ...(note.length > 0 ? { note } : {}),
  };
  return { ok: true, valeur: { ...p, ressources: [...existantes, r].slice(-RESSOURCES_MAX) } };
}

/** Retire une ressource ; rend le même parcours si elle n'existe pas. */
export function retirerRessource(p: Parcours, id: string): Parcours {
  const liste = ressourcesDe(p);
  if (!liste.some((r) => r.id === id)) return p;
  return { ...p, ressources: liste.filter((r) => r.id !== id) };
}

// ---------------------------------------------------------------------------
// Lecture pour l'écran et le bilan
// ---------------------------------------------------------------------------

/** Index de la compétence en cours, ou null si le parcours est terminé. */
export function competenceEnCours(p: Parcours, quand: Instant): number | null {
  return calculerEtat(p.suivi, jourDe(quand)).etapeCourante?.competence ?? null;
}

/** Les ressources rangées sous une compétence (null : pour tout le parcours), dans l'ordre d'ajout. */
export function ressourcesDeCompetence(p: Parcours, competence: number | null): RessourcePerso[] {
  return ressourcesDe(p).filter((r) => r.competence === competence);
}

export interface GroupeRessources {
  /** Index de la compétence, ou null pour « Tout le parcours ». */
  competence: number | null;
  titre: string;
  enCours: boolean;
  ressources: RessourcePerso[];
}

/**
 * Les groupes de l'écran : une compétence par groupe, dans l'ordre du plan, puis « Tout le
 * parcours ». La compétence en cours est toujours montrée, même vide (c'est là qu'on ajoute) ;
 * les autres groupes vides sont omis. `seule` : seulement ce groupe (lien depuis le bilan).
 */
export function groupesRessources(p: Parcours, enCours: number | null, seule?: number | null): GroupeRessources[] {
  const groupes: GroupeRessources[] = p.suivi.plan.competences.map((c, i) => ({
    competence: i,
    titre: c.titre,
    enCours: i === enCours,
    ressources: ressourcesDeCompetence(p, i),
  }));
  groupes.push({ competence: null, titre: TEXTES_RESSOURCES.toutLeParcours, enCours: false, ressources: ressourcesDeCompetence(p, null) });
  if (seule !== undefined) return groupes.filter((g) => g.competence === seule);
  return groupes.filter((g) => g.enCours || g.ressources.length > 0);
}

/** La ligne sous le titre d'une ressource : « Vidéo · ta note ». */
export function ligneRessource(r: RessourcePerso): string {
  return r.note ? `${LIBELLES_GENRE_RESSOURCE[r.genre]} · ${r.note}` : LIBELLES_GENRE_RESSOURCE[r.genre];
}

/** Résumé en haut de l'écran : « 3 ressources sur 2 compétences ». */
export function resumeRessources(p: Parcours): string {
  const liste = ressourcesDe(p);
  if (liste.length === 0) return TEXTES_RESSOURCES.aucune;
  const competences = new Set(liste.filter((r) => r.competence !== null).map((r) => r.competence)).size;
  const n = pluriel(liste.length, 'ressource');
  return competences > 0 ? `${n} sur ${pluriel(competences, 'compétence')}` : n;
}

/** Section du bilan d'une compétence : ses ressources, ou null s'il n'y en a pas. */
export function sectionRessources(p: Parcours, competence: number): { titre: string; lignes: string[] } | null {
  const liste = ressourcesDeCompetence(p, competence);
  if (liste.length === 0) return null;
  return { titre: TEXTES_RESSOURCES.dansLeBilan, lignes: liste.map((r) => `${r.titre} (${LIBELLES_GENRE_RESSOURCE[r.genre].toLowerCase()})`) };
}

/** Le paramètre `?competence=` : un index valide, « tout » pour le parcours, sinon undefined. */
export function competenceDuParametre(v: unknown, competences: number): number | null | undefined {
  if (v === 'tout') return null;
  if (typeof v !== 'string' || !/^\d+$/.test(v)) return undefined;
  const i = Number(v);
  return i < competences ? i : undefined;
}

export const TEXTES_RESSOURCES = {
  titre: 'Mes ressources',
  intro:
    'Les cours, vidéos, livres et exercices que tu choisis toi-même, rangés par compétence. Tu peux suivre tes séances avec elles : Shuhari ne les impose pas et ne suit pas ce que tu en fais.',
  aucune: 'Pas encore de ressource à toi.',
  videCompetence: 'Rien ici pour l’instant.',
  toutLeParcours: 'Tout le parcours',
  enCours: 'en cours',
  ajouter: 'Ajouter une ressource',
  nouvelle: 'Nouvelle ressource',
  ouvrir: 'Ouvrir',
  retirer: 'Retirer',
  confidentialite: 'Elle reste sur ce téléphone et dans ta sauvegarde. Elle n’est jamais envoyée à l’IA.',
  dansLeBilan: 'Tes ressources',
  voirToutes: 'Voir toutes mes ressources',
} as const;
