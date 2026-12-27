import {
  type DateJour,
  type Plan,
  type TypeParcours,
  TYPES_PARCOURS,
  ajouterJours,
  ecartJours,
  estDateValide,
  libelleQuantite,
  pluriel,
} from '../../../src/index.js';
import {
  type CodeErreur,
  type DemandePlan,
  type ParcoursPasse,
  type TypeDemande,
  ENTETE_CODE,
  LIMITES_DEMANDE,
  lireReponse,
  validerDemande,
} from '../../../ia/contrat.js';
import type { SourcePlan, SourceComplete } from '../parcours';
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
  /** Lot M : pourquoi la personne apprend, en une phrase qui suit « pour » ; facultatif. */
  pourquoi: string;
  /** Lot M : niveau visé à l'arrivée ; facultatif. */
  niveauVise: string;
  /** Lot M : date précise (examen), telle que tapée « JJ/MM/AAAA » ; facultative. Remplace la durée. */
  dateVisee: string;
}

export interface ChoixDiagnostic<T> {
  valeur: T;
  libelle: string;
}

export const QUESTIONS_DIAGNOSTIC = {
  objectif: {
    titre: 'Quel est ton objectif ?',
    aide: 'En une phrase, avec tes mots. Par exemple : « Comprendre la cardiologie » ou « Me renforcer avec des pompes et la corde ».',
  },
  pourquoi: {
    titre: 'Pourquoi ? (facultatif)',
    aide: 'Pour… Par exemple : « réussir le DELF B2 en juin ».',
    detail: 'Ton but décide de ce que ton plan garde et de ce qu’il saute.',
    exemples: [
      { valeur: 'réussir un examen', libelle: 'Un examen' },
      { valeur: 'mon travail', libelle: 'Le travail' },
      { valeur: 'un voyage', libelle: 'Un voyage' },
      { valeur: 'le plaisir', libelle: 'Pour le plaisir' },
    ] as ChoixDiagnostic<string>[],
    preciser: 'Ajouter une date précise ou un niveau visé',
  },
  dateVisee: {
    titre: 'Une date précise ? (facultatif)',
    aide: 'JJ/MM/AAAA, par exemple la date de ton examen',
    detail: 'Elle remplace « En combien de temps » et ne pourra pas reculer.',
  },
  niveauVise: {
    titre: 'Quel niveau vises-tu ? (facultatif)',
    aide: 'Par exemple : « B2 », « tenir une conversation de 10 minutes »',
  },
  semaines: {
    titre: 'En combien de temps ?',
    choix: [
      { valeur: 4, libelle: '4 semaines' },
      { valeur: 6, libelle: '6 semaines' },
      { valeur: 8, libelle: '8 semaines' },
      { valeur: 12, libelle: '12 semaines' },
      { valeur: 26, libelle: '6 mois' },
      { valeur: 52, libelle: '1 an' },
    ] as ChoixDiagnostic<number>[],
    dateImposee: 'C’est une date imposée (examen, concours)',
    detailSansFin: 'Pour t’entraîner, la durée ne compte pas : ta routine continue, sauf date précise ou imposée.',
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
    aide: 'Ce qui compte pour toi : ton matériel (corde à sauter, barre de traction), pas d’anglais…',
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
  pourquoi: '',
  niveauVise: '',
  dateVisee: '',
};

/**
 * Lot M : toucher un exemple de « Pourquoi ? ». Un champ vide, ou qui ne contient qu'un autre
 * exemple, prend l'exemple ; un texte déjà écrit le garde, précédé de l'exemple
 * (« réussir un examen : le TCF de juin »). Toucher l'exemple déjà choisi le retire.
 */
export function avecExemple(actuel: string, exemple: string): string {
  const t = actuel.trim();
  const exemples = QUESTIONS_DIAGNOSTIC.pourquoi.exemples.map((e) => e.valeur);
  const debut = exemples.find((e) => t === e || t.startsWith(`${e} : `));
  const reste = debut ? t.slice(debut.length).replace(/^ : /, '') : t;
  if (debut === exemple) return reste;
  return reste === '' ? exemple : `${exemple} : ${reste}`;
}

/** L'exemple choisi dans « Pourquoi ? », s'il y en a un. */
export function exempleChoisi(pourquoi: string): string | null {
  const t = pourquoi.trim();
  return QUESTIONS_DIAGNOSTIC.pourquoi.exemples.map((e) => e.valeur).find((e) => t === e || t.startsWith(`${e} : `)) ?? null;
}

/** Lit une date tapée « JJ/MM/AAAA » (ou « JJ-MM-AAAA », « JJ.MM.AAAA », « AAAA-MM-JJ ») ; null si elle n'existe pas. */
export function lireDateSaisie(texte: string): DateJour | null {
  const t = texte.trim();
  let j: string, m: string, a: string;
  const fr = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(t);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (fr) [, j, m, a] = fr as unknown as [string, string, string, string];
  else if (iso) [, a, m, j] = iso as unknown as [string, string, string, string];
  else return null;
  const d = `${a}-${m.padStart(2, '0')}-${j.padStart(2, '0')}`;
  return estDateValide(d) ? (d as DateJour) : null;
}

/** Une date AAAA-MM-JJ montrée comme on la tape : « 12/06/2027 ». */
export function dateEnSaisie(d: DateJour): string {
  const [a, m, j] = d.split('-');
  return `${j}/${m}/${a}`;
}

/** Ce qui part chez le fournisseur d'IA, dit avant d'envoyer (spec-plan-importe.md, section 10). */
export const PHRASE_CONSENTEMENT =
  'Tes réponses partent chez DeepSeek, un service d’IA, pour écrire ton plan. N’y mets ni ton nom, ni d’information sur ta santé ou sur une autre personne.';

/** Le plan est écrit pour commencer demain ; l'application le ramène au jour où il est choisi. */
export function demandeDepuisDiagnostic(
  d: Diagnostic,
  aujourdhui: DateJour,
  remarque?: string,
  historique?: ParcoursPasse[],
  type: TypeDemande = 'auto',
): DemandePlan {
  const depart = ajouterJours(aujourdhui, 1);
  const datePrecise = d.dateVisee.trim() === '' ? null : lireDateSaisie(d.dateVisee);
  const demande: DemandePlan = {
    objectif: d.objectif.trim(),
    date_cible: datePrecise ?? ajouterJours(depart, d.semaines * 7),
    echeance: datePrecise || d.dateImposee ? 'fixe' : 'souple',
    seances_par_semaine: d.seances,
    duree_seance: d.duree,
    depart,
    type,
  };
  if (d.niveau.trim() !== '') demande.niveau = d.niveau.trim();
  if (d.contraintes.trim() !== '') demande.contraintes = d.contraintes.trim();
  if (remarque !== undefined && remarque.trim() !== '') demande.remarque = remarque.trim();
  if (d.pourquoi.trim() !== '') demande.motivation = d.pourquoi.trim();
  if (d.niveauVise.trim() !== '') demande.niveau_vise = d.niveauVise.trim();
  if (historique && historique.length > 0) demande.historique = historique;
  // Sans date précise ni imposée, un entraînement n'a pas de fin (la fonction serveur ignore ce champ sinon).
  if (demande.echeance === 'souple') demande.sans_fin = true;
  return demande;
}

/** Le premier problème du diagnostic, en clair ; null s'il peut partir. */
export function erreurDiagnostic(d: Diagnostic, aujourdhui?: DateJour): string | null {
  const n = [...d.objectif.trim()].length;
  if (n < LIMITES_DEMANDE.objectif.min) return 'Écris ton objectif en une phrase.';
  if (n > LIMITES_DEMANDE.objectif.max) return `Ton objectif doit tenir en ${LIMITES_DEMANDE.objectif.max} caractères.`;
  if ([...d.contraintes.trim()].length > LIMITES_DEMANDE.texte) return `Ta précision doit tenir en ${LIMITES_DEMANDE.texte} caractères.`;
  return erreurMotif({ pourquoi: d.pourquoi, niveauVise: d.niveauVise, dateVisee: d.dateVisee }, aujourdhui);
}

/** Lot M : le but d'un parcours, tel qu'on le tape (création du plan, ou « Mon but » dans Mes parcours). */
export interface SaisieMotif {
  pourquoi: string;
  niveauVise: string;
  dateVisee: string;
}

/**
 * Le premier problème du but tapé ; null s'il va. Avec `aujourdhui`, la date précise doit
 * tomber entre 2 et 26 semaines après demain (le départ d'un plan écrit par l'IA).
 */
export function erreurMotif(m: SaisieMotif, aujourdhui?: DateJour): string | null {
  if ([...m.pourquoi.trim()].length > LIMITES_DEMANDE.texte) return `Ton « pourquoi » doit tenir en ${LIMITES_DEMANDE.texte} caractères.`;
  if ([...m.niveauVise.trim()].length > LIMITES_DEMANDE.texte) return `Ton niveau visé doit tenir en ${LIMITES_DEMANDE.texte} caractères.`;
  if (m.dateVisee.trim() === '') return null;
  const d = lireDateSaisie(m.dateVisee);
  if (d === null) return 'Écris la date sous la forme JJ/MM/AAAA, par exemple 12/06/2027.';
  if (aujourdhui !== undefined) {
    const jours = ecartJours(ajouterJours(aujourdhui, 1), d);
    if (jours < LIMITES_DEMANDE.semaines.min * 7) return `Ta date doit tomber au moins ${LIMITES_DEMANDE.semaines.min} semaines après demain.`;
    if (jours > LIMITES_DEMANDE.semaines.max * 7) return `Ta date doit tomber dans les ${LIMITES_DEMANDE.semaines.max} semaines.`;
  }
  return null;
}

/**
 * Lot M : ce qui est gardé avec le parcours, en plus du plan : le niveau de départ (lot R4),
 * le niveau visé et la date précise. Le « pourquoi » va dans les réglages du parcours
 * (`reglages.motivation`), là où le compagnon le lit déjà.
 */
export interface ContexteParcours {
  niveau?: string;
  motivation?: string;
  niveauVise?: string;
  echeance?: DateJour;
}

/** Le contexte d'un diagnostic, champs vides retirés. */
export function contexteDuDiagnostic(d: Diagnostic): ContexteParcours {
  const c: ContexteParcours = {};
  if (d.niveau.trim()) c.niveau = d.niveau.trim();
  if (d.pourquoi.trim()) c.motivation = d.pourquoi.trim();
  if (d.niveauVise.trim()) c.niveauVise = d.niveauVise.trim();
  const date = d.dateVisee.trim() ? lireDateSaisie(d.dateVisee) : null;
  if (date) c.echeance = date;
  return c;
}

// ---------------------------------------------------------------------------
// Appel à la fonction serveur
// ---------------------------------------------------------------------------

/** Ce que l'application montre après un appel. */
export type ResultatCreation =
  | { ok: true; source: SourceComplete; avertissements: string[] }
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

export const TEXTES_RELECTURE = {
  surtitre: 'Écrit par l’IA pour toi',
  utiliser: 'Utiliser ce plan',
  autreVersion: 'Demander une autre version',
  remarque: 'Qu’est-ce qui ne te va pas ?',
  aideRemarque: 'Par exemple : « moins de lecture, plus de pratique ».',
  envoyerRemarque: 'Écrire une autre version',
  adaptation: 'Selon ton but',
  attente: 'J’écris ton plan. Cela prend en général une à deux minutes ; garde l’application ouverte.',
  typeDevine: 'Type deviné d’après ton objectif',
  typeChoisi: 'Type choisi par toi',
  autreType: 'Ce n’est pas ça',
} as const;

export const LIBELLES_TYPE: Record<TypeParcours, string> = {
  apprentissage: 'Apprendre',
  entrainement: 'M’entraîner',
  mixte: 'Les deux',
};

export const PHRASES_TYPE: Record<TypeParcours, string> = {
  apprentissage: 'Apprendre : des étapes qui se suivent, avec des quiz et des réalisations.',
  entrainement: 'M’entraîner : des exercices répétés, plus durs avec le temps, et des tests.',
  mixte: 'Les deux : des exercices répétés et des séances d’étude.',
};

export const NOTE_APPRENTISSAGE_BORNE = 'Pour apprendre, le plan couvre 6 mois au plus.';

/** Les deux types proposés quand celui du plan ne convient pas. */
export function autresTypes(type: TypeParcours): TypeParcours[] {
  return TYPES_PARCOURS.filter((t) => t !== type);
}

/** Vrai quand le plan d'apprentissage rendu couvre moins que la durée demandée (26 semaines au plus). */
export function apprentissageBorne(type: TypeParcours, demande: Pick<DemandePlan, 'depart' | 'date_cible'>): boolean {
  return type === 'apprentissage' && ecartJours(demande.depart, demande.date_cible) > LIMITES_DEMANDE.semainesApprentissage * 7;
}

export interface LigneDetail {
  /** 0 : compétence, 1 : étape, 2 : séance. */
  niveau: 0 | 1 | 2;
  texte: string;
}

/** Le plan entier, ligne par ligne, pour le relire avant de commencer (F4). */
export function detailPlan(source: SourcePlan): LigneDetail[] {
  if (source.plan.programme) return detailEntrainement(source.plan);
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

/**
 * Un entraînement compte des dizaines de séances qui reviennent : on montre chaque phase une
 * fois, avec ses séances types et leurs exercices tels qu'ils commencent.
 */
function detailEntrainement(plan: Plan): LigneDetail[] {
  const programme = plan.programme!;
  const lignes: LigneDetail[] = [];
  plan.competences.forEach((c, ic) => {
    const seances = c.etapes.flatMap((e) => e.seances);
    const semaines = c.etapes.reduce((n, e) => n + Math.max(0, ...e.seances.map((s) => s.semaine ?? 0)), 0);
    const suite = programme.sans_fin && ic === plan.competences.length - 1 ? 'puis sans fin' : pluriel(c.etapes.length, 'test');
    lignes.push({ niveau: 0, texte: `${ic + 1}. ${c.titre} : ${pluriel(semaines, 'semaine')}, ${suite}` });
    const modeles = [...new Set(seances.flatMap((s) => (s.modele === undefined ? [] : [s.modele])))].sort((a, b) => a - b);
    for (const i of modeles) {
      const m = programme.modeles[i];
      if (!m || m.test) continue;
      lignes.push({ niveau: 1, texte: `${m.titre} (${m.duree_min} min)` });
      for (const x of m.exercices) lignes.push({ niveau: 2, texte: `${x.nom} : ${libelleQuantite(x.series, x.quantite, x.unite)}` });
    }
  });
  if (programme.mesures.length > 0) {
    lignes.push({ niveau: 0, texte: `Au test : ${programme.mesures.map((m) => m.nom).join(', ')}.` });
  }
  return lignes;
}

const TYPES_EPREUVE: Record<string, string> = {
  quiz: 'quiz',
  sortie: 'programme',
  mesure: 'mesure',
  production: 'production',
};

// ---------------------------------------------------------------------------
// Recalcul d'un parcours en cours (lot M)
// ---------------------------------------------------------------------------

/** La valeur de choix la plus proche de `x`. */
function plusProche(choix: readonly ChoixDiagnostic<number>[], x: number): number {
  return choix.reduce((a, c) => (Math.abs(c.valeur - x) < Math.abs(a - x) ? c.valeur : a), choix[0]!.valeur);
}

/**
 * Lot M : le diagnostic prérempli pour recalculer le plan d'un parcours en cours avec son but :
 * même objectif, rythme, durée moyenne d'une séance, niveau de départ, et le but noté.
 * La durée restante est arrondie au choix le plus proche ; une date précise est reprise
 * si elle tombe encore dans les limites.
 */
export function diagnosticPourRecalcul(
  p: { objectif: string; seancesParSemaine: number; dureesSeances: readonly number[]; dateCible: DateJour; echeanceFixe: boolean },
  c: ContexteParcours,
  aujourdhui: DateJour,
): Diagnostic {
  const Q = QUESTIONS_DIAGNOSTIC;
  const restantes = Math.max(1, ecartJours(aujourdhui, p.dateCible) / 7);
  const moyenne = p.dureesSeances.length > 0 ? p.dureesSeances.reduce((a, b) => a + b, 0) / p.dureesSeances.length : DIAGNOSTIC_PAR_DEFAUT.duree;
  const niveau = Q.niveau.choix.some((x) => x.valeur === c.niveau) ? c.niveau! : DIAGNOSTIC_PAR_DEFAUT.niveau;
  const d: Diagnostic = {
    ...DIAGNOSTIC_PAR_DEFAUT,
    objectif: [...p.objectif.trim()].slice(0, LIMITES_DEMANDE.objectif.max).join(''),
    semaines: plusProche(Q.semaines.choix, restantes),
    dateImposee: p.echeanceFixe,
    seances: Math.min(5, Math.max(2, p.seancesParSemaine)),
    duree: plusProche(Q.duree.choix, moyenne),
    niveau,
    pourquoi: c.motivation ?? '',
    niveauVise: c.niveauVise ?? '',
    dateVisee: c.echeance ? dateEnSaisie(c.echeance) : '',
  };
  // Une date passée ou trop proche n'est pas reprise : la durée choisie la remplace.
  return erreurMotif(d, aujourdhui) === null ? d : { ...d, dateVisee: '' };
}
