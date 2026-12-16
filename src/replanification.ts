import { type DateJour, type Instant, ajouterJours, ecartJours, jourDe, maxDate } from "./dates.js";
import { type Etat, calculerEtat } from "./etat.js";
import { type ErreurAction, ajouter, verifierInstant } from "./journal.js";
import { indexerEtapes } from "./plan.js";
import type { OptionReplanification, Plan, Resultat, Suivi } from "./types.js";

/**
 * Replanification simple, sans IA. Rien n'est automatique : ces fonctions ne
 * s'appliquent que si l'utilisateur choisit une option. Les jalons déjà
 * validés ne bougent pas. Le compagnon repart de la position de l'utilisateur
 * et suit le nouveau calendrier (voir `ancreDuSuivi`).
 */

/** Options proposées selon l'échéance : intensifier pour une date fixe, décaler ou alléger sinon. */
export function optionsDeReplanification(plan: Plan): OptionReplanification[] {
  return plan.echeance === "fixe" ? ["intensifier"] : ["decaler", "alleger"];
}

/** Rythme maximal accepté, en séances par semaine. */
export const RYTHME_MAX = 14;

export interface RythmeNecessaire {
  /** Séances par semaine pour finir les séances restantes au plus tard à la date visée. */
  seancesParSemaine: number;
  /** Faux si ce rythme dépasse le maximum accepté : la date ne peut plus être tenue. */
  tenable: boolean;
}

/**
 * Rythme nécessaire pour tenir la date visée à partir de `jour` :
 * ceil(séances restantes × 7 ÷ jours restants), avec au moins un jour restant.
 * null si toutes les séances sont faites.
 */
export function rythmeNecessaire(suivi: Suivi, jour: DateJour): RythmeNecessaire | null {
  const etat = calculerEtat(suivi, jour);
  const restantes = etat.totalSeances - etat.seancesUtilisateur;
  if (restantes <= 0) return null;
  const jours = Math.max(1, ecartJours(jour, suivi.plan.date_cible));
  const seancesParSemaine = Math.max(1, Math.ceil((restantes * 7) / jours));
  return { seancesParSemaine, tenable: seancesParSemaine <= RYTHME_MAX };
}

function preparer(
  suivi: Suivi,
  quand: Instant,
  option: OptionReplanification,
  valeur: number,
  max: number,
): Resultat<{ etat: Etat & { etapeCourante: NonNullable<Etat["etapeCourante"]> }; plan: Plan }, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  if (!optionsDeReplanification(suivi.plan).includes(option)) return { ok: false, erreur: "option_indisponible" };
  if (!Number.isInteger(valeur) || valeur < 1 || valeur > max) return { ok: false, erreur: "valeur_invalide" };
  const etat = calculerEtat(suivi, jourDe(quand));
  const etapeCourante = etat.etapeCourante;
  if (etat.termine || !etapeCourante) return { ok: false, erreur: "parcours_termine" };
  return { ok: true, valeur: { etat: { ...etat, etapeCourante }, plan: structuredClone(suivi.plan) } };
}

function conclure(suivi: Suivi, plan: Plan, quand: Instant, option: OptionReplanification, valeur: number): Suivi {
  return ajouter({ ...suivi, plan }, { type: "replanification", quand, option, valeur });
}

/** Option 1 (date souple) : décaler de `jours` (1 à 365) toutes les dates à venir : jalons non validés et date visée. */
export function decalerDates(suivi: Suivi, quand: Instant, jours: number): Resultat<Suivi, ErreurAction> {
  const prep = preparer(suivi, quand, "decaler", jours, 365);
  if (!prep.ok) return prep;
  const { etat, plan } = prep.valeur;
  for (const x of indexerEtapes(plan)) {
    if (x.index >= etat.etapeCourante.index) x.etape.jalon.date = ajouterJours(x.etape.jalon.date, jours);
  }
  plan.date_cible = ajouterJours(plan.date_cible, jours);
  return { ok: true, valeur: conclure(suivi, plan, quand, "decaler", jours) };
}

/**
 * Option 2 (date souple) : alléger le rythme à `seancesParSemaine` (1 à 14). Les jalons à
 * venir sont recalculés à partir d'aujourd'hui (ou du dernier jalon validé
 * s'il est plus tard) : chaque étape reçoit ceil(séances restantes × 7 ÷ rythme)
 * jours, au moins un. La date visée recule si nécessaire ; elle n'avance jamais.
 */
export function allegerRythme(
  suivi: Suivi,
  quand: Instant,
  seancesParSemaine: number,
): Resultat<Suivi, ErreurAction> {
  const prep = preparer(suivi, quand, "alleger", seancesParSemaine, RYTHME_MAX);
  if (!prep.ok) return prep;
  const { etat, plan } = prep.valeur;
  const etapes = indexerEtapes(plan);
  const courante = etat.etapeCourante.index;
  const precedente = etapes[courante - 1];
  let curseur = precedente ? maxDate(jourDe(quand), precedente.etape.jalon.date) : jourDe(quand);

  for (const x of etapes.slice(courante)) {
    const faites = x.index === courante ? Math.max(0, etat.seancesUtilisateur - x.debut) : 0;
    const restantes = x.etape.seances.length - faites;
    curseur = ajouterJours(curseur, Math.max(1, Math.ceil((restantes * 7) / seancesParSemaine)));
    x.etape.jalon.date = curseur;
  }
  plan.rythme.seances_par_semaine = seancesParSemaine;
  plan.date_cible = maxDate(plan.date_cible, curseur);
  return { ok: true, valeur: conclure(suivi, plan, quand, "alleger", seancesParSemaine) };
}

/**
 * Option 3 (date fixe) : passer à `seancesParSemaine`, au moins le rythme
 * nécessaire pour tenir la date (`rythmeNecessaire`) et au plus 14. La date
 * visée ne bouge pas. Les jalons à
 * venir sont répartis à partir d'aujourd'hui (ou du dernier jalon validé s'il
 * est plus tard) : le jalon d'une étape tombe floor(séances restantes cumulées
 * × 7 ÷ rythme) jours après ce départ, au moins un jour après le jalon
 * précédent. Avec au moins le rythme nécessaire, le dernier jalon tombe au plus
 * tard à la date visée (sauf rythme intenable, plus de 14 séances par semaine).
 */
export function intensifierRythme(
  suivi: Suivi,
  quand: Instant,
  seancesParSemaine: number,
): Resultat<Suivi, ErreurAction> {
  const prep = preparer(suivi, quand, "intensifier", seancesParSemaine, RYTHME_MAX);
  if (!prep.ok) return prep;
  const { etat, plan } = prep.valeur;
  const necessaire = rythmeNecessaire(suivi, jourDe(quand));
  if (necessaire && seancesParSemaine < necessaire.seancesParSemaine) return { ok: false, erreur: "valeur_invalide" };
  const etapes = indexerEtapes(plan);
  const courante = etat.etapeCourante.index;
  const precedente = etapes[courante - 1];
  const depart = precedente ? maxDate(jourDe(quand), precedente.etape.jalon.date) : jourDe(quand);

  let cumul = 0;
  let dernier = depart;
  for (const x of etapes.slice(courante)) {
    const faites = x.index === courante ? Math.max(0, etat.seancesUtilisateur - x.debut) : 0;
    cumul += x.etape.seances.length - faites;
    const jalon = maxDate(ajouterJours(depart, Math.floor((cumul * 7) / seancesParSemaine)), ajouterJours(dernier, 1));
    x.etape.jalon.date = jalon;
    dernier = jalon;
  }
  plan.rythme.seances_par_semaine = seancesParSemaine;
  return { ok: true, valeur: conclure(suivi, plan, quand, "intensifier", seancesParSemaine) };
}
