import type { ComparaisonEvaluations, MomentEvaluation, ScoreEvaluation } from '../../../src/index.js';
import type { BilanEpreuve, EpreuveDuJour } from './epreuve';
import { phraseEvolution } from './evaluation';

/**
 * Présentation des écrans d'épreuve et d'évaluation (lot V4a, docs/spec-visuel.md,
 * section 10.4), sans React Native : pagination du quiz (une question par écran),
 * découpage d'une question qui contient du code, et textes des écrans de résultat.
 * Testé par tests/app-v4a.test.ts. Rien ici n'évalue une réponse : c'est le moteur.
 */

// ---------------------------------------------------------------------------
// Pagination du quiz
// ---------------------------------------------------------------------------

export interface EtatQuiz {
  /** Question affichée, à partir de 0. */
  index: number;
  /** Choix retenu pour chaque question, dans l'ordre des questions ; null tant qu'il n'y en a pas. */
  reponses: (number | null)[];
}

export function etatInitial(nombre: number): EtatQuiz {
  return { index: 0, reponses: Array.from({ length: Math.max(0, nombre) }, () => null) };
}

/** Retient le choix `choix` pour la question affichée. */
export function choisir(e: EtatQuiz, choix: number): EtatQuiz {
  return { ...e, reponses: e.reponses.map((r, i) => (i === e.index ? choix : r)) };
}

export function estDerniere(e: EtatQuiz): boolean {
  return e.index >= e.reponses.length - 1;
}

/** La question affichée a une réponse : le bouton du bas est disponible. */
export function peutAvancer(e: EtatQuiz): boolean {
  return e.reponses[e.index] !== null && e.reponses[e.index] !== undefined;
}

/** Chaque question a une réponse : le quiz peut être validé. */
export function complet(e: EtatQuiz): boolean {
  return e.reponses.length > 0 && e.reponses.every((r) => r !== null);
}

/** Passe à la question suivante si la question affichée a une réponse ; sinon ne change rien. */
export function suivante(e: EtatQuiz): EtatQuiz {
  if (!peutAvancer(e) || estDerniere(e)) return e;
  return { ...e, index: e.index + 1 };
}

/** Revient à la question précédente, sa réponse conservée. */
export function precedente(e: EtatQuiz): EtatQuiz {
  return e.index > 0 ? { ...e, index: e.index - 1 } : e;
}

/** Les réponses à transmettre à onValider, ou null si une question n'a pas de réponse. */
export function reponsesFinales(e: EtatQuiz): number[] | null {
  return complet(e) ? e.reponses.map((r) => r ?? 0) : null;
}

/** « Question 2 sur 5 » (légende obligatoire des Etapes, section 7). */
export function legendeQuestion(e: EtatQuiz): string {
  return `Question ${e.index + 1} sur ${e.reponses.length}`;
}

/** Les Etapes ne s'affichent que s'il y a plusieurs questions (section 10.5 : une seule notion, pas d'Etapes). */
export function afficherEtapes(e: EtatQuiz): boolean {
  return e.reponses.length > 1;
}

/** Bouton du bas : « Question suivante », puis le titre de validation à la dernière. */
export function titreAction(e: EtatQuiz, titreValider: string): string {
  return estDerniere(e) ? titreValider : 'Question suivante';
}

// ---------------------------------------------------------------------------
// Question qui contient du code
// ---------------------------------------------------------------------------

export interface QuestionDecoupee {
  /** Lignes de code à afficher en chasse fixe, ou null s'il n'y en a pas. */
  code: string | null;
  /** La question elle-même, affichée en titre de carte. */
  intitule: string;
}

/**
 * Les questions de la banque mettent le programme d'abord et la question sur la dernière
 * ligne (« x = 4\nx = x * 2\nQue vaut x ? ») : le code s'affiche à part, en chasse fixe,
 * la question en titre. Sans retour à la ligne, tout est l'intitulé.
 */
export function decouperQuestion(question: string): QuestionDecoupee {
  const lignes = question.replace(/\s+$/, '').split('\n');
  if (lignes.length < 2) return { code: null, intitule: question.trim() };
  const intitule = (lignes.pop() ?? '').trim();
  const code = lignes.join('\n').replace(/^\n+/, '');
  if (intitule === '') return { code: null, intitule: question.trim() };
  return { code: code.trim() === '' ? null : code, intitule };
}

// ---------------------------------------------------------------------------
// Textes des écrans
// ---------------------------------------------------------------------------

/** Accord simple : « 1 bonne réponse », « 2 bonnes réponses », « 0 bonne réponse ». */
export function bonnesReponses(bonnes: number, total: number): string {
  const s = bonnes > 1 ? 's' : '';
  return `${bonnes} bonne${s} réponse${s} sur ${total}`;
}

/** Surtitre de l'épreuve : « Épreuve · jalon 3 », avec la tentative à partir de la deuxième. */
export function surtitreEpreuve(e: Pick<EpreuveDuJour, 'numero' | 'tentative'>): string {
  return `Épreuve · jalon ${e.numero}${e.tentative > 0 ? ` · tentative ${e.tentative + 1}` : ''}`;
}

export interface ResultatEpreuve {
  titre: string;
  /** La phrase du compagnon (réaction notée dans le journal), ou une phrase neutre. */
  phrase: string;
  /** « 3 bonnes réponses sur 4 » pour un quiz, sinon null. */
  score: string | null;
  /** Ce qui vient ensuite, en une ligne secondaire. */
  suite: string;
  notions: string[];
  /** Le seul bouton de l'écran. */
  action: { titre: string; type: 'continuer' | 'nouvelle' };
}

/**
 * Écran de résultat d'une tentative (section 10.4) : la figure, une phrase, le score s'il
 * y a lieu, les notions à revoir, un seul bouton. « Nouvelle tentative » seulement si une
 * épreuve reste à passer ; sinon « Continuer ».
 */
export function resultatEpreuve(b: BilanEpreuve, epreuveEncoreDisponible: boolean): ResultatEpreuve {
  const score = b.total !== undefined ? bonnesReponses(b.bonnes ?? 0, b.total) : null;
  if (b.mesures && !b.reussie) {
    return {
      titre: 'Pas encore',
      phrase: 'Une mesure est en baisse depuis ton dernier test.',
      score,
      suite: 'Aucune pénalité : refais le test quand tu veux.',
      notions: [],
      action: epreuveEncoreDisponible ? { titre: 'Refaire le test', type: 'nouvelle' } : { titre: 'Continuer', type: 'continuer' },
    };
  }
  if (b.reussie) {
    return {
      titre: 'Épreuve réussie',
      phrase: b.message ?? 'Jalon validé.',
      score,
      suite: b.etapeSuivante ? `Prochaine étape : ${b.etapeSuivante}.` : 'C’était le dernier jalon : le parcours est terminé.',
      notions: [],
      action: { titre: 'Continuer', type: 'continuer' },
    };
  }
  const autresQuestions = b.prochaineTentative !== null && b.total !== undefined;
  return {
    titre: 'Pas encore',
    phrase: b.message ?? 'Le jalon reste à valider.',
    score,
    suite: autresQuestions
      ? 'Aucune pénalité. La prochaine tentative peut poser d’autres questions.'
      : 'Aucune pénalité : tu peux retenter quand tu veux.',
    notions: b.notionsARevoir,
    action: epreuveEncoreDisponible
      ? { titre: 'Nouvelle tentative', type: 'nouvelle' }
      : { titre: 'Continuer', type: 'continuer' },
  };
}

/** Score d'une évaluation, accordé : « 7 bonnes réponses sur 10 ». */
export function texteScoreEvaluation(score: ScoreEvaluation): string {
  return bonnesReponses(score.bonnes, score.total);
}

/** « 1 question », « 10 questions ». */
export function nombreQuestions(n: number): string {
  return `${n} question${n > 1 ? 's' : ''}`;
}

export interface IntroEvaluation {
  titre: string;
  /** Deux phrases courtes au plus. */
  lignes: string[];
  avertissement: string;
}

/**
 * Écran d'avant l'évaluation : elle ne se passe qu'une fois, ce qui se dit avant la
 * première question plutôt qu'au milieu du quiz.
 */
export function introEvaluation(moment: MomentEvaluation, questions: number): IntroEvaluation {
  const n = nombreQuestions(questions);
  return moment === 'depart'
    ? {
        titre: `Un point de départ en ${n}.`,
        lignes: ['Réponds sans chercher : c’est un repère, pas une note.', 'Elle ne valide aucun jalon et ne change rien à ton parcours.'],
        avertissement: 'Une seule fois : les réponses sont enregistrées dès que tu valides.',
      }
    : {
        titre: `Les mêmes notions qu’au départ, en ${n}.`,
        lignes: ['Les questions changent, pas les notions.', 'Le résultat se compare à ton évaluation de départ, sans rien changer à ton parcours.'],
        avertissement: 'Une seule fois : les réponses sont enregistrées dès que tu valides.',
      };
}

/** La phrase sous le titre du résultat d'une évaluation. */
export function phraseResultatEvaluation(moment: MomentEvaluation, c: ComparaisonEvaluations): string {
  if (moment === 'depart') return 'C’est ton point de départ : un repère, pas une note.';
  return phraseEvolution(c) ?? 'C’est ton point d’arrivée.';
}
