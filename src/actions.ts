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
import { dernieresMesures, estSansFin, mesuresCompletes, prolongerRoutine } from "./entrainement.js";
import { SEUILS } from "./seuils.js";
import type { CleMessage, Etape, Evenement, Plan, Resultat, ResultatsMesures, Suivi } from "./types.js";

/** La réponse a le type de l'épreuve et, pour un quiz, une réponse par question posée. */
function reponseConforme(etape: Etape, reponse: ReponseEpreuve, tentative: number): boolean {
  const type = etape.jalon.epreuve.type;
  const mesures = etape.jalon.epreuve.mesures;
  if (mesures) return reponse.type === "mesures" && mesuresCompletes(mesures, reponse.valeurs);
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

/**
 * « J'ai avancé » : déclare la séance suivante. Refusé tant que l'épreuve de l'étape n'est pas
 * réussie. `mesures` : les résultats du test de départ d'un entraînement.
 */
export function declarerSeance(suivi: Suivi, quand: Instant, note?: string, mesures?: ResultatsMesures): Resultat<Suivi, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  const etat = calculerEtat(suivi, jourDe(quand));
  if (etat.termine) return { ok: false, erreur: "parcours_termine" };
  if (etat.epreuveDisponible) return { ok: false, erreur: "epreuve_requise" };
  if (mesures !== undefined && !Object.values(mesures).every((v) => Number.isFinite(v) && v >= 0)) {
    return { ok: false, erreur: "valeur_invalide" };
  }
  const evenement: Evenement = {
    type: "seance",
    quand,
    ...(note === undefined ? {} : { note }),
    ...(mesures === undefined || Object.keys(mesures).length === 0 ? {} : { mesures }),
  };
  return { ok: true, valeur: ajouter(suivi, evenement) };
}

/**
 * Séances déclarables d'un coup à cette date (lot J2) : jusqu'à
 * SEUILS.seancesParDeclarationMax, sans dépasser les séances qui restent avant l'épreuve de
 * l'étape en cours. 0 quand l'épreuve est due ou le parcours terminé.
 */
export function seancesDeclarables(suivi: Suivi, aujourdhui: DateJour): number {
  const etat = calculerEtat(suivi, aujourdhui);
  if (etat.termine || etat.epreuveDisponible || !etat.etapeCourante) return 0;
  const restantes = etat.etapeCourante.fin - etat.seancesUtilisateur;
  return Math.max(0, Math.min(SEUILS.seancesParDeclarationMax, restantes));
}

/**
 * « J'en ai fait plusieurs » (lot J2) : déclare `nombre` séances au même instant, la note
 * facultative sur la dernière. Tout ou rien : si une seule séance serait refusée (épreuve
 * atteinte avant la fin, nombre hors de 1 à SEUILS.seancesParDeclarationMax), rien n'est écrit.
 */
export function declarerSeances(
  suivi: Suivi,
  quand: Instant,
  nombre: number,
  note?: string,
  mesures?: ResultatsMesures,
): Resultat<Suivi, ErreurAction> {
  if (!Number.isInteger(nombre) || nombre < 1 || nombre > SEUILS.seancesParDeclarationMax) {
    return { ok: false, erreur: "valeur_invalide" };
  }
  let courant = suivi;
  for (let i = 1; i <= nombre; i += 1) {
    // Le test de départ est la première des séances déclarées : ses mesures vont avec elle.
    const r = declarerSeance(courant, quand, i === nombre ? note : undefined, i === 1 ? mesures : undefined);
    if (!r.ok) return r;
    courant = r.valeur;
  }
  return { ok: true, valeur: courant };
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
  // Routine sans date de fin : le test règle les répétitions, à la hausse comme à la baisse ;
  // il ne bloque pas, sinon un jour de moins bonne forme arrêterait la routine.
  const sansFin = estSansFin(suivi.plan);
  const precedentes = sansFin ? {} : dernieresMesures(suivi.journal);
  const evaluation = evaluerEpreuve(etat.etapeCourante.etape, reponse, tentative, precedentes);
  const note = ajouter(suivi, {
    type: "epreuve",
    quand,
    etape: etat.etapeCourante.index,
    reussie: evaluation.reussie,
    ...(reponse.type === "mesures" ? { mesures: reponse.valeurs } : {}),
  });
  const nouveau =
    sansFin && evaluation.reussie
      ? { ...note, plan: prolongerRoutine(note.plan, etat.jalonsValides + 1, jourDe(quand)) }
      : note;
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
