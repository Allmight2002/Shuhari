import {
  type ComparaisonEvaluations,
  type DateJour,
  type ErreurAction,
  type Instant,
  type MomentEvaluation,
  type QuestionQuiz,
  type Resultat,
  type ScoreEvaluation,
  comparerEvaluations,
  evaluationDisponible,
  jourDe,
  passerEvaluation,
  questionsEvaluation,
} from '../../../src/index.js';
import { type Parcours, type Transformation, actualiser, messageErreur } from '../parcours';

/**
 * Évaluations de départ et finale (lot A2), sans React Native : ce que
 * montrent la carte et l'écran, et l'enregistrement. Tout passe par
 * evaluations.ts du moteur ; une évaluation refusée ne change rien.
 *
 * Rappels du moteur (regles-et-tests.md, EV1 à EV3) : l'évaluation de départ
 * est facultative, proposée une seule fois avant la première séance ; la
 * finale, une seule fois, quand tous les jalons sont validés. Aucune ne valide
 * de jalon ni ne déplace personne.
 */

export const MOMENTS: readonly MomentEvaluation[] = ['depart', 'finale'];

/** Paramètre de route `moment` (« depart » ou « finale ») ; `null` s'il est absent ou inconnu. */
export function lireMoment(valeur: unknown): MomentEvaluation | null {
  const v = Array.isArray(valeur) ? valeur[0] : valeur;
  return v === 'depart' || v === 'finale' ? v : null;
}

/** Route de l'écran d'évaluation pour un moment. */
export function routeEvaluation(moment: MomentEvaluation): string {
  return `/evaluation?moment=${moment}`;
}

export function nomEvaluation(moment: MomentEvaluation): string {
  return moment === 'depart' ? 'Évaluation de départ' : 'Évaluation finale';
}

export interface EvaluationAPasser {
  moment: MomentEvaluation;
  questions: QuestionQuiz[];
}

/** L'évaluation `moment` si elle peut être passée aujourd'hui, sinon `null`. */
export function evaluationAPasser(p: Parcours, moment: MomentEvaluation, aujourdhui: DateJour): EvaluationAPasser | null {
  if (!evaluationDisponible(p.suivi, moment, aujourdhui)) return null;
  return { moment, questions: questionsEvaluation(p.suivi, moment) };
}

/**
 * L'évaluation proposée sur l'écran Aujourd'hui, ou `null`. Les deux ne
 * peuvent pas être disponibles le même jour (départ : aucune séance ; finale :
 * parcours terminé) ; le départ est vérifié d'abord.
 */
export function evaluationProposee(p: Parcours, aujourdhui: DateJour): EvaluationAPasser | null {
  for (const m of MOMENTS) {
    const e = evaluationAPasser(p, m, aujourdhui);
    if (e) return e;
  }
  return null;
}

/** L'évaluation `moment` a-t-elle déjà été passée ? */
export function evaluationPassee(p: Parcours, moment: MomentEvaluation): boolean {
  return p.suivi.journal.some((e) => e.type === 'evaluation' && e.moment === moment);
}

/** Ce que l'écran montre après une évaluation enregistrée. */
export interface BilanEvaluation {
  moment: MomentEvaluation;
  /** Score de l'évaluation qui vient d'être passée. */
  score: ScoreEvaluation;
  /** Comparaison du moteur : scores de départ et de fin, et notion par notion. */
  comparaison: ComparaisonEvaluations;
}

/** Bilan des évaluations déjà passées, pour revoir le résultat ; `null` si `moment` n'a pas été passée. */
export function bilanEvaluation(p: Parcours, moment: MomentEvaluation): BilanEvaluation | null {
  const comparaison = comparerEvaluations(p.suivi);
  const score = comparaison[moment];
  return score ? { moment, score, comparaison } : null;
}

/** Explication en clair quand une évaluation n'est pas (ou plus) disponible. */
export function raisonIndisponible(p: Parcours, moment: MomentEvaluation): string {
  if (questionsEvaluation(p.suivi, moment).length === 0) return 'Ce plan ne prévoit pas cette évaluation.';
  if (evaluationPassee(p, moment)) return `L’${nomEvaluation(moment).toLowerCase()} a déjà été passée : elle ne se passe qu’une fois.`;
  if (moment === 'depart') {
    return 'L’évaluation de départ n’est proposée qu’avant la première séance. Elle était facultative : ton parcours continue sans elle.';
  }
  return 'L’évaluation finale sera proposée quand tous les jalons seront validés.';
}

const ERREURS_EVALUATION: Partial<Record<ErreurAction, string>> = {
  reponses_invalides: 'Il manque une réponse, ou elle ne correspond pas à cette évaluation.',
};

/**
 * Enregistre une évaluation. `reponses` donne l'index choisi pour chaque
 * question, dans l'ordre du plan. Refusée sans rien écrire si l'évaluation
 * n'est plus disponible (déjà passée entre-temps, séance déclarée…).
 */
export function passer(
  p: Parcours,
  quand: Instant,
  moment: MomentEvaluation,
  reponses: readonly number[],
): Resultat<{ parcours: Parcours; bilan: BilanEvaluation }, string> {
  const base = actualiser(p, quand);
  if (!evaluationDisponible(base.suivi, moment, jourDe(quand))) {
    return { ok: false, erreur: `Rien n’a été noté. ${raisonIndisponible(base, moment)}` };
  }
  const r = passerEvaluation(base.suivi, quand, moment, reponses);
  if (!r.ok) return { ok: false, erreur: ERREURS_EVALUATION[r.erreur] ?? messageErreur(r.erreur) };
  const parcours = actualiser({ ...base, suivi: r.valeur }, quand);
  const bilan = bilanEvaluation(parcours, moment);
  if (!bilan) return { ok: false, erreur: 'L’évaluation n’a pas pu être enregistrée.' };
  return { ok: true, valeur: { parcours, bilan } };
}

/**
 * Transformation pour modifier() d'actions.ts : enregistre l'évaluation et
 * transmet son bilan à `recevoir` (appelée seulement si elle est acceptée).
 */
export function transformationEvaluation(
  moment: MomentEvaluation,
  reponses: readonly number[],
  recevoir: (b: BilanEvaluation) => void,
): Transformation {
  return (p, quand) => {
    const r = passer(p, quand, moment, reponses);
    if (!r.ok) return r;
    recevoir(r.valeur.bilan);
    return { ok: true, valeur: r.valeur.parcours };
  };
}

/** « 7 sur 10 », ou « non passée ». */
export function texteScore(score: ScoreEvaluation | null): string {
  return score ? `${score.bonnes} sur ${score.total}` : 'non passée';
}

/** Symbole d'une réponse dans la comparaison : juste, fausse, ou sans résultat. */
export function marque(r: boolean | null): string {
  return r === null ? '—' : r ? 'juste' : 'à revoir';
}

/** Une phrase sur l'évolution, sans jugement : un repère, pas une note. */
export function phraseEvolution(c: ComparaisonEvaluations): string | null {
  if (!c.depart || !c.finale) return null;
  const d = c.depart.bonnes / c.depart.total;
  const f = c.finale.bonnes / c.finale.total;
  const acquises = c.notions.filter((n) => n.depart === false && n.finale === true).length;
  const debut = f > d ? 'Tu as progressé depuis le départ.' : f === d ? 'Même score qu’au départ.' : 'Score plus bas qu’au départ.';
  return acquises > 0
    ? `${debut} ${acquises} question${acquises > 1 ? 's' : ''} manquée${acquises > 1 ? 's' : ''} au départ ${acquises > 1 ? 'sont' : 'est'} réussie${acquises > 1 ? 's' : ''} à la fin.`
    : debut;
}
