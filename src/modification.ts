import { type DateJour, type Instant, ajouterJours, ecartJours, jourDe, maxDate } from "./dates.js";
import { prolongerRoutine } from "./entrainement.js";
import { calculerEtat } from "./etat.js";
import { type ErreurAction, ajouter, verifierInstant } from "./journal.js";
import { indexerEtapes } from "./plan.js";
import type { ActionModification, Etape, Plan, Resultat, Seance, Suivi } from "./types.js";
import { validerPlan } from "./validation.js";

/**
 * Modifier son plan (lot J9, docs/spec-modifier-plan.md) : renommer, retirer ou ajouter une
 * étape ou une capacité, avant l'adoption (aperçu du plan) comme après (parcours en cours).
 *
 * Ce qui reste figé une fois commencé (décision J9-a) : les étapes validées, l'étape en cours
 * dès qu'une séance y est déclarée ou une épreuve tentée, et les compétences acquises. Elles
 * peuvent être renommées, jamais retirées, et aucune étape ne s'insère avant elles ni dans
 * une compétence acquise. Le journal compte les séances et désigne les épreuves par la
 * position des étapes : c'est ce qui garde la progression, les révisions et la relecture
 * d'une sauvegarde cohérentes. Les capacités ne touchent pas au journal : elles restent
 * modifiables, une au moins par compétence.
 *
 * Après l'adoption, chaque modification est notée dans le journal (événement
 * « modification ») et remplace le plan du suivi, comme une replanification.
 */

export type ModificationPlan =
  | { action: "renommer_etape"; competence: number; etape: number; titre: string }
  | { action: "retirer_etape"; competence: number; etape: number }
  | {
      action: "ajouter_etape";
      competence: number;
      /** Place de la nouvelle étape dans sa compétence, de 0 à son nombre d'étapes. */
      position: number;
      titre: string;
      notions: string[];
      /** Nombre de séances de l'étape, de 1 à SEANCES_ETAPE_MAX. */
      seances: number;
      /** Durée de chaque séance ; la durée moyenne du plan par défaut. */
      duree_min?: number;
    }
  | { action: "renommer_capacite"; competence: number; capacite: number; texte: string }
  | { action: "retirer_capacite"; competence: number; capacite: number }
  | { action: "ajouter_capacite"; competence: number; texte: string };

export type ErreurModification =
  | ErreurAction
  /** Compétence, étape ou capacité inexistante, ou place d'insertion hors du plan. */
  | "position_invalide"
  /** Titre, capacité ou notion vide ou trop long. */
  | "texte_invalide"
  /** Étape validée ou commencée : elle se renomme, mais ne se retire pas et rien ne s'insère avant. */
  | "etape_figee"
  /** Compétence acquise (toutes ses étapes validées) : aucune étape ne s'y ajoute. */
  | "competence_acquise"
  /** Retirer la dernière étape d'une compétence la laisserait vide. */
  | "competence_vide"
  /** Une compétence garde au moins une capacité. */
  | "capacite_unique"
  /** L'étape porte une notion d'une évaluation déjà passée : la retirer fausserait ses résultats. */
  | "notion_evaluee"
  /** Échéance fixe : l'étape ajoutée finirait après la date visée. */
  | "date_fixe_depassee"
  /** Le plan obtenu ne passerait pas la vérification (ne devrait pas arriver). */
  | "plan_invalide";

/** Longueur maximale d'un titre d'étape, en caractères. */
export const TITRE_ETAPE_MAX = 120;
/** Longueur maximale d'une capacité, en caractères. */
export const CAPACITE_MAX = 200;
/** Longueur maximale d'une notion, en caractères. */
export const NOTION_MAX = 60;
/** Notions d'une étape ajoutée, au plus. */
export const NOTIONS_ETAPE_MAX = 8;
/** Séances d'une étape ajoutée, au plus. */
export const SEANCES_ETAPE_MAX = 20;

/** Ce que l'on sait du parcours au moment de modifier le plan. */
export interface ContexteModification {
  /** Jour de départ : celui pour lequel le plan est daté avant l'adoption, le départ du suivi après. */
  depart: DateJour;
  /** Étapes figées, comptées depuis la première (0 avant l'adoption). */
  figees: number;
  /** Après l'adoption : une étape ajoutée ne finit jamais avant aujourd'hui + sa durée. */
  aujourdhui?: DateJour;
  /** Après l'adoption : une évaluation (départ ou finale) a déjà été passée. */
  evaluationPassee?: boolean;
}

function texteNettoye(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t.length > 0 && [...t].length <= max ? t : null;
}

const estIndex = (v: unknown, longueur: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v < longueur;

/** Index global d'une étape (ou d'une place d'insertion) à partir de sa compétence et de sa place. */
function indexGlobal(plan: Plan, competence: number, place: number): number {
  let n = 0;
  for (let i = 0; i < competence; i += 1) n += plan.competences[i]?.etapes.length ?? 0;
  return n + place;
}

/** Une compétence est acquise quand toutes ses étapes sont parmi les étapes validées. */
function competenceAcquise(plan: Plan, competence: number, validees: number): boolean {
  const fin = indexGlobal(plan, competence, plan.competences[competence]?.etapes.length ?? 0);
  return fin <= validees;
}

/**
 * Étapes figées d'un parcours à cette date : les étapes validées, plus l'étape en cours si une
 * séance y est déclarée ou une épreuve y a été tentée. Toutes les étapes une fois le parcours terminé.
 */
export function etapesFigees(suivi: Suivi, aujourdhui: DateJour): number {
  const etat = calculerEtat(suivi, aujourdhui);
  const courante = etat.etapeCourante;
  if (!courante) return indexerEtapes(suivi.plan).length;
  const commencee =
    etat.seancesUtilisateur > courante.debut ||
    suivi.journal.some((e) => e.type === "epreuve" && e.etape === courante.index);
  return commencee ? courante.index + 1 : courante.index;
}

/** Étapes validées (jalons passés), pour savoir quelles compétences sont acquises. */
function etapesValidees(suivi: Suivi, aujourdhui: DateJour): number {
  return calculerEtat(suivi, aujourdhui).jalonsValides;
}

/** Durée moyenne des séances du plan, arrondie, entre 1 et 240 minutes. */
export function dureeMoyenneSeances(plan: Plan): number {
  const durees = indexerEtapes(plan).flatMap((x) => x.etape.seances.map((s) => s.duree_min));
  if (durees.length === 0) return 30;
  return Math.min(240, Math.max(1, Math.round(durees.reduce((a, b) => a + b, 0) / durees.length)));
}

/**
 * Ressource des séances d'une étape ajoutée : celle de la séance qui la précède dans le plan
 * (aucune si cette séance n'en a pas, lot J8), sinon celle de la toute première séance.
 * Reprendre une ressource déjà placée plus tôt respecte l'ordre des prérequis du catalogue.
 */
function ressourceVoisine(plan: Plan, global: number): string | undefined {
  const etapes = indexerEtapes(plan);
  const avant = etapes[global - 1]?.etape.seances.at(-1);
  return avant ? avant.ressource : etapes[0]?.etape.seances[0]?.ressource;
}

/** Étape ajoutée : séances numérotées, épreuve de production évaluée par la personne. */
export function nouvelleEtape(
  titre: string,
  notions: readonly string[],
  seances: number,
  duree_min: number,
  ressource: string | undefined,
  date: DateJour,
): Etape {
  const liste: Seance[] = Array.from({ length: seances }, (_, i) => ({
    titre: seances > 1 ? `${titre} (${i + 1}/${seances})` : titre,
    duree_min,
    ...(ressource === undefined ? {} : { ressource }),
  }));
  return {
    titre,
    notions: [...notions],
    seances: liste,
    jalon: {
      date,
      epreuve: {
        type: "production",
        consigne: `Montre ce que tu sais faire sur : ${notions.join(", ")}.`,
        critere_reussite: "Tu peux expliquer et appliquer chaque notion de l’étape sans aide.",
      },
    },
  };
}

/** Retire des évaluations les questions dont la notion n'est plus dans le plan ; les retire toutes si un côté se vide. */
function elaguerEvaluation(plan: Plan): boolean {
  if (!plan.evaluation) return false;
  const notions = new Set(indexerEtapes(plan).flatMap((x) => x.etape.notions));
  const depart = plan.evaluation.depart.filter((q) => notions.has(q.notion));
  const finale = plan.evaluation.finale.filter((q) => notions.has(q.notion));
  const change = depart.length !== plan.evaluation.depart.length || finale.length !== plan.evaluation.finale.length;
  if (!change) return false;
  if (depart.length === 0 || finale.length === 0) delete plan.evaluation;
  else plan.evaluation = { depart, finale };
  return true;
}

/** Vérifie le plan modifié avec les ressources qu'il cite déjà (le catalogue a été vérifié à l'adoption). */
function verifier(plan: Plan): boolean {
  const ids = new Set(indexerEtapes(plan).flatMap((x) => x.etape.seances.flatMap((s) => (s.ressource === undefined ? [] : [s.ressource]))));
  return validerPlan(plan, ids).ok;
}

/**
 * Applique une modification à un plan, sans modifier le plan reçu. C'est le cœur commun à
 * l'aperçu (`modifierPlanAvantAdoption`) et au parcours en cours (`modifierSuivi`).
 *
 * Dates : une étape ajoutée dure ceil(séances × 7 ÷ rythme) jours, au moins un ; son jalon
 * tombe après le jalon précédent (ou le départ, ou aujourd'hui après l'adoption) et les jalons
 * suivants reculent d'autant. La date visée recule si nécessaire, sauf échéance fixe, où
 * l'ajout est refusé. Une étape retirée rend son temps : les jalons suivants avancent de sa
 * durée ; la date visée ne bouge pas.
 */
export function appliquerModification(
  plan: Plan,
  m: ModificationPlan,
  contexte: ContexteModification,
  validees = 0,
): Resultat<Plan, ErreurModification> {
  const copie = structuredClone(plan);
  const competence = copie.competences[m.competence];
  if (!estIndex(m.competence, copie.competences.length) || !competence) return { ok: false, erreur: "position_invalide" };

  switch (m.action) {
    case "renommer_etape": {
      const etape = competence.etapes[m.etape];
      if (!estIndex(m.etape, competence.etapes.length) || !etape) return { ok: false, erreur: "position_invalide" };
      const titre = texteNettoye(m.titre, TITRE_ETAPE_MAX);
      if (titre === null) return { ok: false, erreur: "texte_invalide" };
      etape.titre = titre;
      break;
    }

    case "retirer_etape": {
      if (!estIndex(m.etape, competence.etapes.length)) return { ok: false, erreur: "position_invalide" };
      const global = indexGlobal(copie, m.competence, m.etape);
      if (global < contexte.figees) return { ok: false, erreur: "etape_figee" };
      if (competence.etapes.length === 1) return { ok: false, erreur: "competence_vide" };
      const etapes = indexerEtapes(copie);
      const retiree = etapes[global]!.etape;
      const debut = etapes[global - 1]?.etape.jalon.date ?? contexte.depart;
      const rendu = Math.max(0, ecartJours(debut, retiree.jalon.date));
      for (const x of etapes.slice(global + 1)) x.etape.jalon.date = ajouterJours(x.etape.jalon.date, -rendu);
      competence.etapes.splice(m.etape, 1);
      if (elaguerEvaluation(copie) && contexte.evaluationPassee) return { ok: false, erreur: "notion_evaluee" };
      break;
    }

    case "ajouter_etape": {
      if (!Number.isInteger(m.position) || m.position < 0 || m.position > competence.etapes.length) {
        return { ok: false, erreur: "position_invalide" };
      }
      const titre = texteNettoye(m.titre, TITRE_ETAPE_MAX);
      const notions = Array.isArray(m.notions) ? m.notions.map((n) => texteNettoye(n, NOTION_MAX)) : [];
      const uniques = [...new Set(notions)];
      if (titre === null || uniques.length === 0 || uniques.length > NOTIONS_ETAPE_MAX || uniques.some((n) => n === null)) {
        return { ok: false, erreur: "texte_invalide" };
      }
      if (!Number.isInteger(m.seances) || m.seances < 1 || m.seances > SEANCES_ETAPE_MAX) {
        return { ok: false, erreur: "valeur_invalide" };
      }
      const duree = m.duree_min ?? dureeMoyenneSeances(copie);
      if (!Number.isInteger(duree) || duree < 1 || duree > 240) return { ok: false, erreur: "valeur_invalide" };
      if (validees > 0 && competenceAcquise(copie, m.competence, validees)) return { ok: false, erreur: "competence_acquise" };
      const global = indexGlobal(copie, m.competence, m.position);
      if (global < contexte.figees) return { ok: false, erreur: "etape_figee" };

      const etapes = indexerEtapes(copie);
      const precedent = etapes[global - 1]?.etape.jalon.date ?? contexte.depart;
      const base = contexte.aujourdhui ? maxDate(precedent, contexte.aujourdhui) : precedent;
      const duree_jours = Math.max(1, Math.ceil((m.seances * 7) / copie.rythme.seances_par_semaine));
      const date = ajouterJours(base, duree_jours);
      const recul = ecartJours(precedent, date);
      for (const x of etapes.slice(global)) x.etape.jalon.date = ajouterJours(x.etape.jalon.date, recul);
      const dernier = indexerEtapes(copie).at(-1)?.etape.jalon.date ?? date;
      const fin = maxDate(dernier, date);
      if (fin > copie.date_cible) {
        if (copie.echeance === "fixe") return { ok: false, erreur: "date_fixe_depassee" };
        copie.date_cible = fin;
      }
      competence.etapes.splice(
        m.position,
        0,
        nouvelleEtape(titre, uniques as string[], m.seances, duree, ressourceVoisine(plan, global), date),
      );
      break;
    }

    case "renommer_capacite": {
      if (!estIndex(m.capacite, competence.capacites.length)) return { ok: false, erreur: "position_invalide" };
      const texte = texteNettoye(m.texte, CAPACITE_MAX);
      if (texte === null) return { ok: false, erreur: "texte_invalide" };
      competence.capacites[m.capacite] = texte;
      break;
    }

    case "retirer_capacite": {
      if (!estIndex(m.capacite, competence.capacites.length)) return { ok: false, erreur: "position_invalide" };
      if (competence.capacites.length === 1) return { ok: false, erreur: "capacite_unique" };
      competence.capacites.splice(m.capacite, 1);
      break;
    }

    case "ajouter_capacite": {
      const texte = texteNettoye(m.texte, CAPACITE_MAX);
      if (texte === null) return { ok: false, erreur: "texte_invalide" };
      competence.capacites.push(texte);
      break;
    }

    default:
      return { ok: false, erreur: "position_invalide" };
  }

  return verifier(copie) ? { ok: true, valeur: copie } : { ok: false, erreur: "plan_invalide" };
}

/** Avant l'adoption : rien n'est figé, rien n'est noté. `depart` est le jour pour lequel le plan est daté. */
export function modifierPlanAvantAdoption(
  plan: Plan,
  depart: DateJour,
  m: ModificationPlan,
): Resultat<Plan, ErreurModification> {
  return appliquerModification(plan, m, { depart, figees: 0 });
}

/** Ce que l'événement du journal retient d'une modification : le texte concerné (nouveau titre, ou celui retiré). */
function texteDeLaModification(plan: Plan, m: ModificationPlan): string {
  const c = plan.competences[m.competence];
  switch (m.action) {
    case "renommer_etape":
    case "ajouter_etape":
      return texteNettoye(m.titre, TITRE_ETAPE_MAX) ?? "";
    case "retirer_etape":
      return c?.etapes[m.etape]?.titre ?? "";
    case "renommer_capacite":
    case "ajouter_capacite":
      return texteNettoye(m.texte, CAPACITE_MAX) ?? "";
    case "retirer_capacite":
      return c?.capacites[m.capacite] ?? "";
  }
}

/**
 * Après l'adoption : applique la modification au plan du suivi et la note dans le journal.
 * Refusée (et rien n'est écrit) si elle touche une partie figée.
 */
export function modifierSuivi(suivi: Suivi, quand: Instant, m: ModificationPlan): Resultat<Suivi, ErreurModification> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  const jour = jourDe(quand);
  const contexte: ContexteModification = {
    depart: suivi.dateDebut,
    figees: etapesFigees(suivi, jour),
    aujourdhui: jour,
    evaluationPassee: suivi.journal.some((e) => e.type === "evaluation"),
  };
  const r = appliquerModification(suivi.plan, m, contexte, etapesValidees(suivi, jour));
  if (!r.ok) return r;
  const action: ActionModification = m.action;
  const evenement = {
    type: "modification" as const,
    quand,
    action,
    competence: m.competence,
    ...("etape" in m ? { etape: m.etape } : {}),
    ...(m.action === "ajouter_etape" ? { etape: m.position } : {}),
    ...("capacite" in m ? { capacite: m.capacite } : {}),
    texte: texteDeLaModification(suivi.plan, m),
  };
  // Une routine sans date de fin garde son avance, même après une étape retirée.
  const plan = prolongerRoutine(r.valeur, etapesValidees(suivi, jour), jour);
  return { ok: true, valeur: ajouter({ ...suivi, plan }, evenement) };
}

/** Ce qui est permis sur une étape, pour l'écran : la renommer, toujours ; la retirer, si elle n'est pas figée. */
export interface DroitsEtape {
  index: number;
  figee: boolean;
  /** Raison du refus de la retirer, ou null si elle peut l'être. */
  retrait: ErreurModification | null;
}

/** Droits sur chaque étape d'une compétence, et place à partir de laquelle on peut y insérer une étape (null : aucune). */
export function droitsCompetence(
  plan: Plan,
  competence: number,
  figees: number,
  validees = 0,
): { etapes: DroitsEtape[]; insertionDes: number | null } {
  const c = plan.competences[competence];
  if (!c) return { etapes: [], insertionDes: null };
  const etapes = c.etapes.map((_, i) => {
    const index = indexGlobal(plan, competence, i);
    const figee = index < figees;
    const retrait: ErreurModification | null = figee ? "etape_figee" : c.etapes.length === 1 ? "competence_vide" : null;
    return { index, figee, retrait };
  });
  if (validees > 0 && competenceAcquise(plan, competence, validees)) return { etapes, insertionDes: null };
  const debut = indexGlobal(plan, competence, 0);
  const insertionDes = Math.max(0, figees - debut);
  return { etapes, insertionDes: insertionDes <= c.etapes.length ? insertionDes : null };
}

/** Droits d'un parcours en cours : étapes figées et validées à cette date. */
export function droitsDuSuivi(suivi: Suivi, aujourdhui: DateJour): { figees: number; validees: number } {
  return { figees: etapesFigees(suivi, aujourdhui), validees: etapesValidees(suivi, aujourdhui) };
}
