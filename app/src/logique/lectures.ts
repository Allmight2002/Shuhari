import { ENTETE_CODE } from '../../../ia/contrat.js';
import {
  type DemandeLectures,
  type Lecture,
  type NiveauLecture,
  LIMITES_LECTURES,
  lireLectures,
  lireReponseLectures,
  validerDemandeLectures,
} from '../../../ia/lectures.js';
import type { DateJour, Plan } from '../../../src/index.js';
import lecturesExemple from '../../../data/lectures-python-fr.json';
import type { Parcours } from '../parcours';
import { competencesValidees } from './mesParcours';

/**
 * Lectures conseillées (lot R2, docs/spec-ressources-et-profil.md, section 5) : des livres,
 * vidéos et documentaires dont le titre a été confirmé par Open Library ou YouTube, classés
 * Shu, Ha, Ri. Shuhari ne suit pas ce qui est lu : ni case « lu », ni rappel, ni progression.
 * Logique pure, sans React Native.
 */

/** Les lectures vérifiées du parcours d'exemple (data/lectures-python-fr.json). */
export const LECTURES_EXEMPLE: Lecture[] = lireLectures((lecturesExemple as { lectures: unknown }).lectures);

/**
 * Les lectures d'un parcours : les siennes ; un plan importé ou écrit par l'IA sans lectures
 * n'en a pas ; le parcours d'exemple (sans catalogue propre) a celles du fichier d'exemple.
 */
export function lecturesDe(p: Pick<Parcours, 'lectures' | 'catalogue'>): Lecture[] {
  if (p.lectures && p.lectures.length > 0) return p.lectures;
  return p.catalogue ? [] : LECTURES_EXEMPLE;
}

export const GROUPES: readonly { niveau: NiveauLecture; titre: string }[] = [
  { niveau: 'shu', titre: 'Shu · Pour commencer' },
  { niveau: 'ha', titre: 'Ha · Pour approfondir' },
  { niveau: 'ri', titre: 'Ri · Pour aller plus loin' },
];

export const TEXTES_LECTURES = {
  titre: 'Lectures conseillées',
  intro: 'Des titres pour tes lectures, à ton rythme. Shuhari ne suit pas ce que tu lis.',
  verifie: 'Chaque titre a été retrouvé sur Open Library ou YouTube.',
  vide: 'Pas encore de lecture vérifiée pour ce parcours.',
  chercher: 'Chercher des lectures',
  recherche: 'Je cherche des titres et je les vérifie un par un…',
  aucuneTrouvee: 'Aucun titre n’a pu être confirmé cette fois. Tu peux réessayer plus tard.',
  echec: 'La recherche n’a pas abouti. Réessaie plus tard.',
  copier: 'Copier le titre',
  copie: 'Titre copié',
  regarder: 'Regarder',
  tonNiveau: 'Ton niveau',
  surCompetence: 'Pour cette compétence',
} as const;

/** Shu tant que moins d'un tiers des compétences est validé, Ha jusqu'aux deux tiers, puis Ri. */
export function niveauActuel(p: Parcours, aujourdhui: DateJour): NiveauLecture {
  const v = competencesValidees(p, aujourdhui);
  const part = v.length === 0 ? 0 : v.filter(Boolean).length / v.length;
  return part < 1 / 3 ? 'shu' : part < 2 / 3 ? 'ha' : 'ri';
}

export interface GroupeLectures {
  niveau: NiveauLecture;
  titre: string;
  lectures: Lecture[];
  /** Le niveau de la personne, d'après ses compétences validées. */
  actuel: boolean;
}

/** Les lectures groupées par niveau ; `competence` : seulement celles de cette compétence. */
export function groupes(lectures: readonly Lecture[], actuel: NiveauLecture, competence: number | null = null): GroupeLectures[] {
  const choisies = competence === null ? lectures : lectures.filter((l) => l.competence === competence);
  return GROUPES.map((g) => ({ ...g, lectures: choisies.filter((l) => l.niveau === g.niveau), actuel: g.niveau === actuel })).filter(
    (g) => g.lectures.length > 0,
  );
}

const FORMATS: Record<Lecture['format'], string> = { livre: 'Livre', video: 'Vidéo', documentaire: 'Documentaire' };

/** « Livre · Luciano Ramalho · 2015 » ; « Vidéo · freeCodeCamp.org ». */
export function ligneLecture(l: Lecture): string {
  return [FORMATS[l.format], l.auteurs.join(', '), l.annee !== null ? String(l.annee) : null].filter((x) => x).join(' · ');
}

/** Ce que « Copier le titre » met dans le presse-papiers : de quoi retrouver le livre ailleurs. */
export function texteACopier(l: Lecture): string {
  return l.auteurs.length > 0 ? `${l.titre}, ${l.auteurs.join(', ')}` : l.titre;
}

/** L'adresse de « Regarder » : la vidéo sur YouTube ; `null` pour un livre. */
export function lienVideo(l: Lecture): string | null {
  return l.reference.type === 'youtube' ? `https://www.youtube.com/watch?v=${l.reference.video}` : null;
}

/** « Je bloque » : une lecture sur la compétence en cours, s'il y en a une. */
export function lectureSurCompetence(lectures: readonly Lecture[], competence: number | null): boolean {
  return competence !== null && lectures.some((l) => l.competence === competence);
}

/** La demande envoyée au service pour un plan : objectif, niveau, compétences et notions. */
export function demandeLecturesDe(plan: Plan, niveau?: string): DemandeLectures | null {
  const L = LIMITES_LECTURES;
  const couper = (t: string) => [...t.trim()].slice(0, L.texte).join('');
  const brute = {
    objectif: couper(plan.objectif),
    ...(niveau && niveau.trim() !== '' ? { niveau: couper(niveau) } : {}),
    langue: 'fr',
    competences: plan.competences.slice(0, L.competences).map((c) => ({
      titre: couper(c.titre),
      notions: [...new Set(c.etapes.flatMap((e) => e.notions).map(couper))].filter((n) => n !== '').slice(0, L.notions),
    })),
  };
  const v = validerDemandeLectures(brute);
  return v.ok ? v.valeur : null;
}

/** Une minute pour la recherche du serveur, un peu plus pour le réseau. */
export const DELAI_LECTURES_MS = 75_000;

export type ResultatLectures = { ok: true; lectures: Lecture[] } | { ok: false };

/** Appelle `<adresse>/lectures` ; ne lève jamais d'exception. */
export async function chercherLectures(
  adresse: string | null,
  demande: DemandeLectures,
  competences: number,
  o: { fetch: typeof fetch; code?: string; delaiMs?: number },
): Promise<ResultatLectures> {
  if (!adresse) return { ok: false };
  const controle = new AbortController();
  const minuterie = setTimeout(() => controle.abort(), o.delaiMs ?? DELAI_LECTURES_MS);
  try {
    const reponse = await o.fetch(`${adresse.replace(/\/+$/, '')}/lectures`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(o.code?.trim() ? { [ENTETE_CODE]: o.code.trim() } : {}) },
      body: JSON.stringify(demande),
      signal: controle.signal,
    });
    const r = lireReponseLectures(await reponse.json(), competences);
    return r.ok ? { ok: true, lectures: r.lectures } : { ok: false };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(minuterie);
  }
}
