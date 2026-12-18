import { type DateJour, type Plan, ecartJours, estDateValide, jourDe } from '../../../src/index.js';
import { LIMITES_DEMANDE, type ParcoursPasse } from '../../../ia/contrat.js';
import type { Parcours } from '../parcours';
import { type EntreeParcours, competencesValidees } from './mesParcours';
import { dureeMoyenne } from './reglages';

/**
 * Le profil mesuré par l'application (lot R3 et R4, docs/spec-ressources-et-profil.md,
 * sections 6.4 et 6.5) : un résumé par parcours, écrit dans « shuhari.historique » quand le
 * parcours se termine ou s'arrête, calculé à la demande pour un parcours en cours.
 *
 * N'y entrent jamais : les notes de Ma mémoire (lot J4) et « Ce que je retiens », Mes ressources
 * (lot J8), l'humeur, le prénom, les heures de rappel. Seul ce que l'application a mesuré, et l'objectif que la personne a écrit.
 */

export type IssueParcours = 'en_cours' | 'termine' | 'arrete';

export interface ResumeParcours {
  id: string;
  objectif: string;
  issue: IssueParcours;
  debut: DateJour;
  fin: DateJour | null;
  niveauDeclare: string | null;
  competences: { titre: string; notions: string[]; validee: boolean }[];
  seancesFaites: number;
  rythmeDemande: number;
  /** Séances faites par semaine écoulée, arrondi au dixième. */
  rythmeTenu: number;
  /** Minutes, moyenne du plan. */
  dureeSeance: number;
  /** Part de bonnes réponses à l'évaluation finale, de 0 à 1, si elle a été passée. */
  evaluationFinale: number | null;
}

/** Séances par semaine, arrondi au dixième ; une semaine au moins. */
export function rythmeTenu(seances: number, debut: DateJour, fin: DateJour): number {
  const semaines = Math.max(1, ecartJours(debut, fin) / 7);
  return Math.round((seances / semaines) * 10) / 10;
}

export function resumerParcours(p: Parcours, e: EntreeParcours, aujourdhui: DateJour): ResumeParcours {
  const { plan, journal } = p.suivi;
  const validees = competencesValidees(p, aujourdhui);
  const seances = journal.filter((x) => x.type === 'seance').length;
  const finale = [...journal].reverse().find((x) => x.type === 'evaluation' && x.moment === 'finale');
  const evaluationFinale =
    finale && finale.type === 'evaluation' && finale.resultats.length > 0
      ? Math.round((finale.resultats.filter(Boolean).length / finale.resultats.length) * 100) / 100
      : null;
  const debut = p.suivi.dateDebut;
  const derniere = journal.length > 0 ? jourDe(journal[journal.length - 1]!.quand) : debut;
  const fin = e.etat === 'en_cours' ? aujourdhui : (e.fin ?? derniere);
  return {
    id: e.id,
    objectif: plan.objectif,
    issue: e.etat,
    debut,
    fin: e.etat === 'en_cours' ? null : (e.fin ?? derniere),
    niveauDeclare: e.niveau ?? null,
    competences: plan.competences.map((c, i) => ({
      titre: c.titre,
      notions: [...new Set(c.etapes.flatMap((x) => x.notions))],
      validee: validees[i] ?? false,
    })),
    seancesFaites: seances,
    rythmeDemande: plan.rythme.seances_par_semaine,
    rythmeTenu: rythmeTenu(seances, debut, fin),
    dureeSeance: dureeMoyenne(plan),
    evaluationFinale,
  };
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const estNombre = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

function lireResume(x: unknown): ResumeParcours | null {
  if (!estObjet(x)) return null;
  if (typeof x.id !== 'string' || typeof x.objectif !== 'string' || !estDateValide(x.debut)) return null;
  if (x.issue !== 'en_cours' && x.issue !== 'termine' && x.issue !== 'arrete') return null;
  if (x.fin !== null && !estDateValide(x.fin)) return null;
  if (!Array.isArray(x.competences)) return null;
  const competences: ResumeParcours['competences'] = [];
  for (const c of x.competences) {
    if (!estObjet(c) || typeof c.titre !== 'string' || typeof c.validee !== 'boolean' || !Array.isArray(c.notions)) return null;
    competences.push({ titre: c.titre, notions: c.notions.filter((n): n is string => typeof n === 'string'), validee: c.validee });
  }
  if (!estNombre(x.seancesFaites, 0, 10_000) || !estNombre(x.rythmeDemande, 0, 14) || !estNombre(x.rythmeTenu, 0, 100)) return null;
  if (!estNombre(x.dureeSeance, 0, 600)) return null;
  if (x.evaluationFinale !== null && !estNombre(x.evaluationFinale, 0, 1)) return null;
  return {
    id: x.id,
    objectif: x.objectif,
    issue: x.issue,
    debut: x.debut,
    fin: x.fin as DateJour | null,
    niveauDeclare: typeof x.niveauDeclare === 'string' ? x.niveauDeclare : null,
    competences,
    seancesFaites: x.seancesFaites,
    rythmeDemande: x.rythmeDemande,
    rythmeTenu: x.rythmeTenu,
    dureeSeance: x.dureeSeance,
    evaluationFinale: x.evaluationFinale as number | null,
  };
}

/** Lit « shuhari.historique » : les résumés illisibles sont écartés, sans erreur. */
export function lireHistorique(x: unknown): ResumeParcours[] {
  let d = x;
  if (typeof x === 'string') {
    try {
      d = JSON.parse(x);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(d)) return [];
  const vus = new Set<string>();
  const r: ResumeParcours[] = [];
  for (const e of d) {
    const l = lireResume(e);
    if (l && !vus.has(l.id)) {
      vus.add(l.id);
      r.push(l);
    }
  }
  return r;
}

/** Ajoute ou remplace le résumé d'un parcours. */
export function noterResume(h: readonly ResumeParcours[], r: ResumeParcours): ResumeParcours[] {
  return [...h.filter((x) => x.id !== r.id), r];
}

// ---------------------------------------------------------------------------
// « Ce que Shuhari sait de toi » (section 6.5)
// ---------------------------------------------------------------------------

export const TEXTES_PROFIL = {
  titre: 'Ce que Shuhari sait de toi',
  intro: 'Ce que l’application a mesuré, rien d’autre. C’est ce qui peut aider à écrire ton prochain plan.',
  acquis: 'Acquis',
  rythme: 'Rythme',
  parcours: 'Parcours',
  aucunAcquis: 'Pas encore de compétence validée.',
  aucunParcours: 'Pas encore de parcours terminé ou arrêté.',
  retirer: 'Retirer ce parcours du profil',
  jamais: 'Jamais gardé ni envoyé : tes notes de Ma mémoire et « Ce que je retiens », tes ressources, ton humeur, ton prénom, tes heures de rappel.',
} as const;

const ISSUES: Record<IssueParcours, string> = { en_cours: 'en cours', termine: 'terminé', arrete: 'arrêté' };

/** « 2,4 » : un nombre au dixième, à la française. */
export const dixieme = (n: number): string => String(Math.round(n * 10) / 10).replace('.', ',');

/** « Tu as tenu 2,4 séances par semaine sur 3 prévues (Algèbre, terminé). » */
export function phraseRythme(r: ResumeParcours): string {
  const s = r.rythmeTenu >= 2 ? 'séances' : 'séance';
  return `Tu as tenu ${dixieme(r.rythmeTenu)} ${s} par semaine sur ${r.rythmeDemande} ${r.rythmeDemande > 1 ? 'prévues' : 'prévue'} (${r.objectif}, ${ISSUES[r.issue]}).`;
}

export function confirmationRetrait(objectif: string): { titre: string; message: string; bouton: string } {
  return {
    titre: 'Retirer ce parcours du profil ?',
    message: `« ${objectif} » et son bilan seront effacés de ce téléphone. Shuhari ne s’en servira plus pour tes prochains plans. Ce n’est pas réversible.`,
    bouton: 'Retirer',
  };
}

// ---------------------------------------------------------------------------
// Lot R4 : ce qui part avec la demande de plan (section 7.1)
// ---------------------------------------------------------------------------

/** Les parcours proposés à l'envoi : les plus récents d'abord, trois au plus. */
export function parcoursProposes(resumes: readonly ResumeParcours[]): ResumeParcours[] {
  return [...resumes].sort((a, b) => (b.fin ?? '9999-12-31').localeCompare(a.fin ?? '9999-12-31') || b.debut.localeCompare(a.debut)).slice(0, LIMITES_DEMANDE.historique.parcours);
}

const couperTexte = (t: string) => [...t.trim()].slice(0, LIMITES_DEMANDE.historique.texte).join('');

/**
 * Le résumé envoyé à l'IA pour les parcours cochés : objectif, compétences validées ou non,
 * notions validées (40 au plus au total), niveau déclaré, rythme demandé et tenu.
 */
export function historiqueAEnvoyer(resumes: readonly ResumeParcours[]): ParcoursPasse[] {
  const L = LIMITES_DEMANDE.historique;
  let reste: number = L.notions;
  return resumes.slice(0, L.parcours).map((r) => {
    const validees = r.competences.filter((c) => c.validee);
    const notions = [...new Set(validees.flatMap((c) => c.notions).map(couperTexte).filter((n) => n !== ''))].slice(0, Math.max(0, reste));
    reste -= notions.length;
    return {
      objectif: couperTexte(r.objectif),
      issue: r.issue,
      ...(r.niveauDeclare ? { niveau_declare: [...r.niveauDeclare.trim()].slice(0, LIMITES_DEMANDE.texte).join('') } : {}),
      competences_validees: validees.map((c) => couperTexte(c.titre)).slice(0, L.competences),
      notions_validees: notions,
      competences_non_validees: r.competences.filter((c) => !c.validee).map((c) => couperTexte(c.titre)).slice(0, L.competences),
      rythme_demande: Math.min(7, Math.max(1, r.rythmeDemande)),
      rythme_tenu: Math.min(14, r.rythmeTenu),
    };
  });
}

/** La phrase de consentement, complétée quand des parcours sont cochés. */
export function phraseConsentement(base: string, coches: number): string {
  return coches > 0 ? `${base.replace(/\.$/, '')}, et le résumé des parcours cochés.` : base;
}

/**
 * Rythme prérempli : celui tenu sur le dernier parcours terminé ou arrêté, arrondi, entre 1 et
 * 7, avec la phrase qui l'explique ; `null` sans parcours passé avec au moins une séance.
 */
export function rythmePropose(resumes: readonly ResumeParcours[]): { valeur: number; phrase: string } | null {
  const dernier = parcoursProposes(resumes.filter((r) => r.issue !== 'en_cours' && r.seancesFaites > 0))[0];
  if (!dernier) return null;
  const s = dernier.rythmeTenu >= 2 ? 'séances' : 'séance';
  return {
    valeur: Math.min(7, Math.max(1, Math.round(dernier.rythmeTenu))),
    phrase: `Sur ton dernier parcours, tu as tenu ${dixieme(dernier.rythmeTenu)} ${s} par semaine.`,
  };
}

const MOTS_VIDES = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'l', 'et', 'ou', 'en', 'à', 'a', 'au', 'aux', 'pour', 'son', 'sa', 'ses', 'ton', 'ta', 'tes', 'sur', 'avec', 'dans', 'par']);

function mots(t: string): Set<string> {
  return new Set(
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length > 2 && !MOTS_VIDES.has(m)),
  );
}

/**
 * Plan importé (rien n'est envoyé) : les compétences déjà validées dont le titre ou les
 * notions recoupent une compétence du nouveau plan, par comparaison de mots, sans IA.
 * Au moins deux mots en commun, ou une notion identique.
 */
export function dejaValidees(plan: Plan, resumes: readonly ResumeParcours[]): string[] {
  const acquises = resumes.flatMap((r) => r.competences.filter((c) => c.validee));
  const r: string[] = [];
  for (const c of plan.competences) {
    const motsNouveau = mots(`${c.titre} ${c.etapes.flatMap((e) => e.notions).join(' ')}`);
    const notionsNouveau = new Set(c.etapes.flatMap((e) => e.notions).map((n) => n.toLowerCase().trim()));
    for (const a of acquises) {
      const communs = [...mots(`${a.titre} ${a.notions.join(' ')}`)].filter((m) => motsNouveau.has(m)).length;
      const memeNotion = a.notions.some((n) => notionsNouveau.has(n.toLowerCase().trim()));
      if ((communs >= 2 || memeNotion) && !r.includes(a.titre)) r.push(a.titre);
    }
  }
  return r;
}

export const phraseDejaValidees = (titres: readonly string[]): string | null =>
  titres.length === 0 ? null : `Tu as déjà validé : ${titres.join(' ; ')}`;
