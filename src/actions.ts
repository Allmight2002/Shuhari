import { type DateJour, type Instant, estDateValide, jourDe } from "./dates.js";
import {
  type Evaluation,
  type ReponseEpreuve,
  evaluerEpreuve,
  numeroTentative,
  questionsDeTentative,
} from "./epreuves.js";
import { calculerEtat } from "./etat.js";
import { type ErreurAction, ajouter, verifierInstant } from "./journal.js";
import { fileDeRevision } from "./revisions.js";
import type { CleMessage, Etape, Evenement, Plan, Resultat, Suivi } from "./types.js";

/** La réponse a le type de l'épreuve et, pour un quiz, une réponse par question posée. */
function reponseConforme(etape: Etape, reponse: ReponseEpreuve, tentative: number): boolean {
  const type = etape.jalon.epreuve.type;
  if (type === "quiz") {
    return reponse.type === "quiz" && reponse.reponses.length === questionsDeTentative(etape, tentative).length;
  }
  return type === "sortie" ? reponse.type === "sortie" : reponse.type === "auto";
}

/**
 * Actions de l'utilisateur. Chacune renvoie un nouveau suivi (rien n'est
 * modifié sur place) ou une erreur ; une action refusée n'écrit rien.
 */

export function demarrerSuivi(plan: Plan, dateDebut: DateJour): Resultat<Suivi, ErreurAction> {
  const premierJalon = plan.competences[0]?.etapes[0]?.jalon.date;
  if (!estDateValide(dateDebut) || premierJalon === undefined || dateDebut >= premierJalon) {
    return { ok: false, erreur: "date_invalide" };
  }
  return { ok: true, valeur: { plan, dateDebut, journal: [] } };
}

/** « J'ai avancé » : déclare la séance suivante. Refusé tant que l'épreuve de l'étape n'est pas réussie. */
export function declarerSeance(suivi: Suivi, quand: Instant, note?: string): Resultat<Suivi, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  const etat = calculerEtat(suivi, jourDe(quand));
  if (etat.termine) return { ok: false, erreur: "parcours_termine" };
  if (etat.epreuveDisponible) return { ok: false, erreur: "epreuve_requise" };
  const evenement: Evenement = note === undefined ? { type: "seance", quand } : { type: "seance", quand, note };
  return { ok: true, valeur: ajouter(suivi, evenement) };
}

/**
 * Passe l'épreuve de l'étape en cours. Un échec n'a aucune pénalité : on peut
 * retenter, et la tentative suivante pose d'autres questions.
 */
export function passerEpreuve(
  suivi: Suivi,
  quand: Instant,
  reponse: ReponseEpreuve,
): Resultat<{ suivi: Suivi; evaluation: Evaluation }, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  const etat = calculerEtat(suivi, jourDe(quand));
  if (!etat.epreuveDisponible || !etat.etapeCourante) return { ok: false, erreur: "epreuve_indisponible" };
  const tentative = numeroTentative(suivi, etat.etapeCourante.index);
  if (!reponseConforme(etat.etapeCourante.etape, reponse, tentative)) return { ok: false, erreur: "reponses_invalides" };
  const evaluation = evaluerEpreuve(etat.etapeCourante.etape, reponse, tentative);
  const nouveau = ajouter(suivi, {
    type: "epreuve",
    quand,
    etape: etat.etapeCourante.index,
    reussie: evaluation.reussie,
  });
  return { ok: true, valeur: { suivi: nouveau, evaluation } };
}

/** Enregistre une révision. Elle ne change ni la position de l'utilisateur ni celle du compagnon. */
export function enregistrerRevision(
  suivi: Suivi,
  quand: Instant,
  notion: string,
  reussie: boolean,
): Resultat<Suivi, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  if (!fileDeRevision(suivi).some((c) => c.notion === notion)) return { ok: false, erreur: "notion_inconnue" };
  return { ok: true, valeur: ajouter(suivi, { type: "revision", quand, notion, reussie }) };
}

/** Note qu'un message du compagnon a été envoyé (fréquence et rotation des formulations). */
export function noterMessage(
  suivi: Suivi,
  quand: Instant,
  cle: CleMessage,
  variante: number,
): Resultat<Suivi, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  return { ok: true, valeur: ajouter(suivi, { type: "message", quand, cle, variante }) };
}

/** L'utilisateur refuse la replanification proposée : rien ne change, et on ne la repropose pas tout de suite. */
export function refuserReplanification(suivi: Suivi, quand: Instant): Resultat<Suivi, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  return { ok: true, valeur: ajouter(suivi, { type: "replanification_refusee", quand }) };
}
