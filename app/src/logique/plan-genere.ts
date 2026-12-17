import { type DateJour, ajouterJours } from '../../../src/index.js';
import {
  type CodeErreur,
  type DemandePlan,
  ENTETE_CODE,
  LIMITES_DEMANDE,
  lireReponse,
  validerDemande,
} from '../../../ia/contrat.js';
import type { SourcePlan } from '../parcours';
import { lireDonneesPlan } from './plan-importe';

/**
 * Plan sur mesure écrit par l'IA dans l'application (lot 3, docs/spec-plan-ia.md, sections 2
 * et 3) : le diagnostic (F2), l'appel à la fonction serveur, la lecture du plan rendu, et les
 * messages en clair. Logique pure, sans React Native : `fetch` est passé en paramètre.
 * Testée par tests/app-plan-ia.test.ts.
 */

// ---------------------------------------------------------------------------
// Diagnostic (F2) : cinq questions, puis une précision facultative
// ---------------------------------------------------------------------------

export interface Diagnostic {
  objectif: string;
  semaines: number;
  /** Date imposée (examen, concours) : la date ne pourra pas reculer. */
  dateImposee: boolean;
  seances: number;
  duree: number;
  niveau: string;
  contraintes: string;
}

export interface ChoixDiagnostic<T> {
  valeur: T;
  libelle: string;
}

export const QUESTIONS_DIAGNOSTIC = {
  objectif: {
    titre: 'Que veux-tu apprendre ?',
    aide: 'En une phrase, avec tes mots. Par exemple : « Mener un entretien de découverte client ».',
  },
  semaines: {
    titre: 'En combien de temps ?',
    choix: [
      { valeur: 4, libelle: '4 semaines' },
      { valeur: 6, libelle: '6 semaines' },
      { valeur: 8, libelle: '8 semaines' },
      { valeur: 12, libelle: '12 semaines' },
    ] as ChoixDiagnostic<number>[],
    dateImposee: 'C’est une date imposée (examen, concours)',
  },
  seances: {
    titre: 'Combien de séances par semaine ?',
    choix: [2, 3, 4, 5].map((n) => ({ valeur: n, libelle: `${n} par semaine` })) as ChoixDiagnostic<number>[],
  },
  duree: {
    titre: 'Combien de temps par séance ?',
    choix: [15, 30, 45, 60].map((n) => ({ valeur: n, libelle: `${n} minutes` })) as ChoixDiagnostic<number>[],
  },
  niveau: {
    titre: 'D’où pars-tu ?',
    choix: [
      { valeur: 'débutant complet', libelle: 'Je découvre' },
      { valeur: 'quelques bases', libelle: 'J’ai quelques bases' },
      { valeur: 'déjà à l’aise, veut progresser', libelle: 'Je suis déjà à l’aise' },
    ] as ChoixDiagnostic<string>[],
  },
  contraintes: {
    titre: 'Une précision ? (facultatif)',
    aide: 'Ce qui compte pour toi : pas d’anglais, seulement des vidéos, un matériel précis…',
  },
} as const;

export const DIAGNOSTIC_PAR_DEFAUT: Diagnostic = {
  objectif: '',
  semaines: 6,
  dateImposee: false,
  seances: 3,
  duree: 30,
  niveau: 'débutant complet',
  contraintes: '',
};

/** Ce qui part chez le fournisseur d'IA, dit avant d'envoyer (spec-plan-importe.md, section 10). */
export const PHRASE_CONSENTEMENT =
  'Tes réponses partent chez DeepSeek, un service d’IA, pour écrire ton plan. N’y mets ni ton nom, ni d’information sur ta santé ou sur une autre personne.';

/** Le plan est écrit pour commencer demain ; l'application le ramène au jour où il est choisi. */
export function demandeDepuisDiagnostic(d: Diagnostic, aujourdhui: DateJour, remarque?: string): DemandePlan {
  const depart = ajouterJours(aujourdhui, 1);
  const demande: DemandePlan = {
    objectif: d.objectif.trim(),
    date_cible: ajouterJours(depart, d.semaines * 7),
    echeance: d.dateImposee ? 'fixe' : 'souple',
    seances_par_semaine: d.seances,
    duree_seance: d.duree,
    depart,
  };
  if (d.niveau.trim() !== '') demande.niveau = d.niveau.trim();
  if (d.contraintes.trim() !== '') demande.contraintes = d.contraintes.trim();
  if (remarque !== undefined && remarque.trim() !== '') demande.remarque = remarque.trim();
  return demande;
}

/** Le premier problème du diagnostic, en clair ; null s'il peut partir. */
export function erreurDiagnostic(d: Diagnostic): string | null {
  const n = [...d.objectif.trim()].length;
  if (n < LIMITES_DEMANDE.objectif.min) return 'Écris ton objectif en une phrase.';
  if (n > LIMITES_DEMANDE.objectif.max) return `Ton objectif doit tenir en ${LIMITES_DEMANDE.objectif.max} caractères.`;
  if ([...d.contraintes.trim()].length > LIMITES_DEMANDE.texte) return `Ta précision doit tenir en ${LIMITES_DEMANDE.texte} caractères.`;
  return null;
}

// ---------------------------------------------------------------------------
// Appel à la fonction serveur
// ---------------------------------------------------------------------------

/** Ce que l'application montre après un appel. */
export type ResultatCreation =
  | { ok: true; source: Required<SourcePlan>; avertissements: string[] }
  | { ok: false; motif: MotifEchec; message: string };

export type MotifEchec = CodeErreur | 'hors_ligne' | 'pas_de_service' | 'plan_illisible';

/** Le serveur peut mettre jusqu'à 140 s ; on attend un peu plus avant d'abandonner. */
export const DELAI_CREATION_MS = 170_000;

export const MESSAGES_ECHEC: Record<MotifEchec, string> = {
  hors_ligne: 'Pas de connexion internet. Le plan sur mesure s’écrit en ligne : réessaie une fois connecté. Le reste de l’application marche sans internet.',
  pas_de_service: 'La création de plan n’est pas encore ouverte dans cette version de l’application.',
  demande_invalide: 'Une de tes réponses ne passe pas. Vérifie ton objectif et ta précision, puis réessaie.',
  acces_refuse: 'Il faut un code d’invitation pour créer un plan. Demande-le à la personne qui t’a fait essayer Shuhari.',
  service_indisponible: 'Le service d’IA ne répond pas pour le moment. Réessaie dans quelques minutes.',
  quota: 'Le service d’IA est en pause pour le moment. Préviens la personne qui t’a fait essayer Shuhari.',
  trop_long: 'L’écriture du plan a pris trop de temps. Réessaie, ou demande un plan plus court.',
  plan_refuse: 'L’IA n’a pas réussi à écrire un plan correct cette fois. Réessaie : chaque essai donne un plan différent.',
  plan_illisible: 'Le plan reçu n’a pas pu être lu. Réessaie.',
  interne: 'Quelque chose s’est mal passé de notre côté. Réessaie dans quelques minutes.',
};

const echec = (motif: MotifEchec): ResultatCreation => ({ ok: false, motif, message: MESSAGES_ECHEC[motif] });

export interface OptionsAppel {
  fetch: typeof fetch;
  code?: string;
  delaiMs?: number;
}

/** Erreur réseau de React Native ou du navigateur (pas une réponse HTTP). */
function estHorsLigne(e: unknown): boolean {
  return e instanceof TypeError || (e instanceof Error && /network|réseau|failed to fetch/i.test(e.message));
}

/**
 * Envoie la demande à la fonction serveur et lit le plan rendu, avec les mêmes règles qu'un
 * fichier reçu, sauf la vérification des liens par une personne. Ne lève jamais d'exception.
 */
export async function creerPlan(adresse: string | null, demande: DemandePlan, o: OptionsAppel): Promise<ResultatCreation> {
  if (!adresse) return echec('pas_de_service');
  const v = validerDemande(demande);
  if (!v.ok) return echec('demande_invalide');
  const controle = new AbortController();
  const minuterie = setTimeout(() => controle.abort(), o.delaiMs ?? DELAI_CREATION_MS);
  let corps: unknown;
  try {
    const reponse = await o.fetch(adresse, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(o.code?.trim() ? { [ENTETE_CODE]: o.code.trim() } : {}) },
      body: JSON.stringify(v.valeur),
      signal: controle.signal,
    });
    try {
      corps = await reponse.json();
    } catch {
      return echec(reponse.ok ? 'plan_illisible' : reponse.status === 401 ? 'acces_refuse' : 'service_indisponible');
    }
  } catch (e) {
    if (controle.signal.aborted) return echec('trop_long');
    return echec(estHorsLigne(e) ? 'hors_ligne' : 'service_indisponible');
  } finally {
    clearTimeout(minuterie);
  }
  const r = lireReponse(corps);
  if (!r.ok) return echec(r.code);
  const lecture = lireDonneesPlan(r.fichier, { liensVerifies: false, pied: 'Réessaie : chaque essai donne un plan différent.' });
  if (!lecture.ok) return { ok: false, motif: 'plan_illisible', message: lecture.raison };
  return { ok: true, source: lecture.source, avertissements: r.avertissements };
}

// ---------------------------------------------------------------------------
// Relecture (F4)
// ---------------------------------------------------------------------------

/** Dit sous l'aperçu d'un plan écrit par l'IA. */
export const NOTE_LIENS_IA =
  'Les liens des séances ont été choisis par l’IA et personne ne les a encore ouverts. Si l’un ne marche pas, « Je bloque » te propose une autre ressource.';

export const TEXTES_RELECTURE = {
  surtitre: 'Écrit par l’IA pour toi',
  utiliser: 'Utiliser ce plan',
  autreVersion: 'Demander une autre version',
  remarque: 'Qu’est-ce qui ne te va pas ?',
  aideRemarque: 'Par exemple : « moins de lecture, plus de pratique ».',
  envoyerRemarque: 'Écrire une autre version',
  attente: 'J’écris ton plan. Cela prend en général une à deux minutes ; garde l’application ouverte.',
} as const;

export interface LigneDetail {
  /** 0 : compétence, 1 : étape, 2 : séance. */
  niveau: 0 | 1 | 2;
  texte: string;
}

/** Le plan entier, ligne par ligne, pour le relire avant de commencer (F4). */
export function detailPlan(source: SourcePlan): LigneDetail[] {
  const lignes: LigneDetail[] = [];
  source.plan.competences.forEach((c, ic) => {
    lignes.push({ niveau: 0, texte: `${ic + 1}. ${c.titre}` });
    for (const e of c.etapes) {
      lignes.push({ niveau: 1, texte: `${e.titre} · épreuve : ${TYPES_EPREUVE[e.jalon.epreuve.type] ?? e.jalon.epreuve.type}` });
      for (const s of e.seances) lignes.push({ niveau: 2, texte: `${s.titre} (${s.duree_min} min)` });
    }
  });
  return lignes;
}

const TYPES_EPREUVE: Record<string, string> = {
  quiz: 'quiz',
  sortie: 'programme',
  mesure: 'mesure',
  production: 'production',
};
