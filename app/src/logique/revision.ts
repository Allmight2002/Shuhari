import {
  type CleMessage,
  type DateJour,
  type Instant,
  type NotificationProgrammee,
  type Plan,
  type QuestionQuiz,
  type Resultat,
  type Suivi,
  type CarteRevision,
  enregistrerRevision,
  indexerEtapes,
  jourDe,
  questionsPourNotion,
  revisionsDues,
} from '../../../src/index.js';
import { PLAN_EXEMPLE } from '../moteur';
import { type Parcours, actualiser, messageErreur } from '../parcours';
// Types seulement : reponses.ts importe ce fichier (registre), une valeur importée créerait un cycle.
import type { CategorieNotification, DonneesNotification, Habillage, ReponseNotification } from '../reponses';

/**
 * Révisions espacées (lot A3), sans React Native : la file et l'enregistrement
 * viennent du moteur (revisions.ts, enregistrerRevision). Ce module choisit la
 * question posée, l'évalue, et fournit les catégories de notification
 * « revision » ajoutées au registre reponses.ts.
 */

/** Mêmes limites que reponses.ts (LIBELLE_MAX, BOUTONS_MAX), recopiées pour éviter un import circulaire ; un test vérifie l'égalité. */
export const LIBELLE_BOUTON = 10;
export const BOUTONS_QUESTION = 3;

/** Clé du message du moteur qui annonce une révision due. */
export const CLE_REVISION: CleMessage = 'revision';
/** Catégorie générique : un bouton qui ouvre l'application sur l'écran de révision. */
export const CATEGORIE_REVISION = 'revision';
export const ACTION_OUVRIR = 'ouvrir';
/** Action reçue quand on touche la notification elle-même (expo-notifications). */
export const ACTION_TOUCHER = 'expo.modules.notifications.actions.DEFAULT';

/** Toutes les questions de quiz du plan, dans l'ordre des étapes. */
export function questionsDuPlan(plan: Plan): QuestionQuiz[] {
  return indexerEtapes(plan).flatMap(({ etape }) => etape.jalon.epreuve.questions ?? []);
}

/** Les choix tiennent dans des boutons de notification : trois au plus, de 10 caractères au plus chacun. */
export function tientEnBoutons(q: QuestionQuiz): boolean {
  return q.choix.length >= 1 && q.choix.length <= BOUTONS_QUESTION && q.choix.every((c) => [...c].length <= LIBELLE_BOUTON);
}

/** Nombre de questions du plan dont les choix tiennent en boutons. */
export function compterQuestionsEnBoutons(plan: Plan): { total: number; enBoutons: number } {
  const qs = questionsDuPlan(plan);
  return { total: qs.length, enBoutons: qs.filter(tientEnBoutons).length };
}

/**
 * Question posée pour réviser une notion : les questions des quiz du plan sur
 * la notion, à tour de rôle d'une révision à l'autre (comme l'outil Magicien
 * d'Oz). `null` si le plan n'en a pas (notions des épreuves « sortie » ou « production »).
 */
export function questionDeRevision(suivi: Suivi, notion: string): QuestionQuiz | null {
  const qs = questionsPourNotion(suivi.plan, notion);
  if (qs.length === 0) return null;
  const deja = suivi.journal.filter((e) => e.type === 'revision' && e.notion === notion).length;
  return qs[deja % qs.length] ?? null;
}

/** Révisions dues aujourd'hui, de la plus en retard à la moins en retard (moteur). */
export function dues(p: Parcours, aujourdhui: DateJour): CarteRevision[] {
  return revisionsDues(p.suivi, aujourdhui);
}

/** Étape du plan qui enseigne une notion (pour les notions sans question). */
export function etapeDeNotion(plan: Plan, notion: string): string | null {
  return indexerEtapes(plan).find(({ etape }) => etape.notions.includes(notion))?.etape.titre ?? null;
}

const MESSAGES: Partial<Record<string, string>> = {
  notion_inconnue: 'Cette notion n’est pas encore en révision.',
};

/** Enregistre une révision (réussie ou non) ; ne fait avancer ni l'utilisateur ni le compagnon. */
export function reviser(p: Parcours, quand: Instant, notion: string, reussie: boolean): Resultat<Parcours, string> {
  const base = actualiser(p, quand);
  const r = enregistrerRevision(base.suivi, quand, notion, reussie);
  if (!r.ok) return { ok: false, erreur: MESSAGES[r.erreur] ?? messageErreur(r.erreur) };
  return { ok: true, valeur: actualiser({ ...base, suivi: r.valeur }, quand) };
}

export interface ResultatQuestion {
  parcours: Parcours;
  reussie: boolean;
  bonneReponse: string;
}

/** Répond à une question de révision : la révision est réussie si le choix est la bonne réponse. */
export function repondreQuestion(
  p: Parcours,
  quand: Instant,
  q: QuestionQuiz,
  choix: number,
): Resultat<ResultatQuestion, string> {
  const reussie = choix === q.reponse;
  const r = reviser(p, quand, q.notion, reussie);
  if (!r.ok) return r;
  return { ok: true, valeur: { parcours: r.valeur, reussie, bonneReponse: q.choix[q.reponse] ?? '' } };
}

/** Phrase de résultat, à l'écran comme dans la notification « Noté ». */
export function phraseResultat(reussie: boolean, bonneReponse: string): string {
  return reussie
    ? `Bonne réponse : « ${bonneReponse} ». Révision notée.`
    : `La bonne réponse était « ${bonneReponse} ». Révision notée, la notion revient bientôt.`;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

const idChoix = (c: number) => `c${c}`;

/** Empreinte FNV-1a sur 32 bits, en base 36 : courte, stable, sans dépendance. */
function empreinte(texte: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i += 1) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * Identifiant de la catégorie d'une question (lot P1, section 8.2) : tiré de son contenu
 * (notion, question, choix), pas de son rang dans le plan. Après un changement de plan, un
 * identifiant ne peut donc pas désigner une autre question ; la réponse à une question qui
 * n'existe plus tombe sur une catégorie inconnue, sans effet sur le journal.
 */
export function idCategorieQuestion(q: QuestionQuiz): string {
  return `${CATEGORIE_REVISION}_${empreinte([q.notion, q.question, ...q.choix].join('\u0000'))}`;
}

/**
 * Une révision de cette notion a déjà été notée depuis l'envoi de la
 * notification : la réponse arrive en double (ou la révision a été faite dans
 * l'application). La notification ne prend alors aucune réponse.
 */
export function dejaRevisee(suivi: Suivi, notion: string, depuis: unknown): boolean {
  if (typeof depuis !== 'string') return false;
  return suivi.journal.some((e) => e.type === 'revision' && e.notion === notion && e.quand >= depuis);
}

/** Réponse à un bouton de choix : la question est celle de la catégorie, fixée au lancement. */
export function repondreChoix(
  q: QuestionQuiz,
  p: Parcours,
  action: string,
  quand: Instant,
  donnees: DonneesNotification = {},
): ReponseNotification {
  const choix = /^c(\d)$/.exec(action);
  const index = choix ? Number(choix[1]) : -1;
  if (index < 0 || index >= q.choix.length) return { parcours: actualiser(p, quand), confirmation: 'Pas noté : réponse inconnue.' };
  // Une notification programmée par une version précédente du plan ne correspond plus à cette catégorie.
  if (typeof donnees.question === 'string' && donnees.question !== q.question) {
    return { parcours: actualiser(p, quand), confirmation: 'Pas noté : la question a changé. Ouvre l’application pour réviser.' };
  }
  if (dejaRevisee(p.suivi, q.notion, donnees.quand)) {
    return { parcours: actualiser(p, quand), confirmation: `Déjà noté : « ${q.notion} » est révisée.` };
  }
  const r = repondreQuestion(p, quand, q, index);
  if (!r.ok) return { parcours: actualiser(p, quand), confirmation: `Pas noté : ${r.erreur}` };
  return { parcours: r.valeur.parcours, confirmation: phraseResultat(r.valeur.reussie, r.valeur.bonneReponse) };
}

/** À partir de ce nombre de notions dues, la notification rappelle combien attendent (écart A10 n° 1). */
export const RAPPEL_FILE = 3;

/** « Encore 4 notions à revoir dans l'application. », ou `null` sous RAPPEL_FILE notions dues. */
export function phraseFile(nombreDues: number): string | null {
  if (nombreDues < RAPPEL_FILE) return null;
  const autres = nombreDues - 1;
  return `Encore ${autres} notion${autres > 1 ? 's' : ''} à revoir dans l’application.`;
}

/**
 * Habillage d'une notification « revision ». Parmi les notions dues ce jour-là, de la plus en
 * retard à la moins en retard, la première dont la question tient en boutons est posée : une
 * notion sans question à boutons ne bloque plus les suivantes (écart A10 n° 2). Si aucune ne
 * tient en boutons, la notion du message du moteur garde la catégorie générique, qui ouvre
 * l'application. Quand la notion posée n'est pas celle du message du moteur, le texte est
 * réécrit pour la nommer. Au-delà de RAPPEL_FILE notions dues, une ligne dit combien attendent.
 */
export function habillerRevision(
  n: NotificationProgrammee,
  p: Parcours,
  questionsCategories: readonly QuestionQuiz[] = questionsDuPlan(p.suivi.plan),
): Habillage {
  const generique: Habillage = { texte: n.texte, categorie: CATEGORIE_REVISION, donnees: {} };
  // La file suppose que l'utilisateur ne fait rien : les révisions dues ce jour-là sont celles du suivi actuel.
  const toutes = revisionsDues(p.suivi, jourDe(n.quand));
  const premiere = toutes[0];
  if (!premiere) return generique;
  const rappel = phraseFile(toutes.length);
  const avecRappel = (texte: string) => (rappel ? `${texte}\n${rappel}` : texte);
  const indexDe = (q: QuestionQuiz) =>
    questionsCategories.findIndex(
      (c) => c.question === q.question && c.notion === q.notion && c.choix.join('\u0000') === q.choix.join('\u0000'),
    );
  for (const carte of toutes) {
    const q = questionDeRevision(p.suivi, carte.notion);
    if (!q || !tientEnBoutons(q)) continue;
    const index = indexDe(q);
    if (index < 0) continue;
    const entete = carte.notion === premiere.notion ? n.texte : `Révision de « ${carte.notion} ».`;
    return {
      texte: avecRappel(`${entete}\n${q.question}`),
      categorie: idCategorieQuestion(q),
      donnees: { notion: carte.notion, question: q.question },
    };
  }
  const q = questionDeRevision(p.suivi, premiere.notion);
  return {
    texte: avecRappel(n.texte),
    categorie: CATEGORIE_REVISION,
    donnees: q ? { notion: premiere.notion, question: q.question } : { notion: premiere.notion },
  };
}

/**
 * Catégorie générique « revision » : un bouton qui ouvre l'application. Fixe ; l'habillage
 * lit les questions du plan du parcours au moment de programmer la notification.
 */
export const CATEGORIE_GENERIQUE: CategorieNotification = {
  id: CATEGORIE_REVISION,
  boutons: [{ id: ACTION_OUVRIR, titre: 'Réviser', ouvreApplication: true }],
  cles: [CLE_REVISION],
  repondre: (p, _action, quand) => ({
    parcours: actualiser(p, quand),
    confirmation: 'La révision s’ouvre dans l’application.',
  }),
  habiller: (n, p) => habillerRevision(n, p),
};

/**
 * Une catégorie par question du plan dont les choix tiennent en boutons (lot P1 : calculées
 * à partir du plan du parcours enregistré, plus au chargement du module).
 */
export function categoriesQuestions(plan: Plan): CategorieNotification[] {
  const vues = new Set<string>();
  return questionsDuPlan(plan).flatMap((q): CategorieNotification[] => {
    const id = idCategorieQuestion(q);
    if (!tientEnBoutons(q) || vues.has(id)) return [];
    vues.add(id);
    return [
      {
        id,
        boutons: q.choix.map((titre, c) => ({ id: idChoix(c), titre })),
        // Choisie seulement par habillerRevision, jamais par la clé du message.
        cles: [],
        repondre: (p, action, quand, _texte, donnees) => repondreChoix(q, p, action, quand, donnees),
      },
    ];
  });
}

/** Catégories « revision » d'un plan : la générique, puis une par question à boutons. */
export function categoriesRevision(plan: Plan): CategorieNotification[] {
  return [CATEGORIE_GENERIQUE, ...categoriesQuestions(plan)];
}

/** Celles du parcours d'exemple (tests, compatibilité avec le lot 2). */
export const CATEGORIES_REVISION: readonly CategorieNotification[] = categoriesRevision(PLAN_EXEMPLE);

/**
 * Une réponse à une catégorie de question qui n'existe pas dans le plan du parcours (une
 * notification d'un ancien plan) : rien n'est noté, la confirmation invite à ouvrir
 * l'application. `null` pour toute autre catégorie.
 */
export function confirmationQuestionInconnue(categorie: string | null): string | null {
  return categorie?.startsWith(`${CATEGORIE_REVISION}_`) ? 'Pas noté : cette question n’est plus dans ton parcours. Ouvre l’application pour réviser.' : null;
}

/** La réponse reçue doit ouvrir l'écran de révision : bouton « Réviser », ou notification de révision touchée. */
export function ouvreRevision(donnees: DonneesNotification | undefined, action: string): boolean {
  if (!donnees || donnees.cle !== CLE_REVISION) return false;
  return action === ACTION_OUVRIR || action === ACTION_TOUCHER;
}
