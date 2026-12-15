import { type Instant, ajouterJours, jourDe, maxDate } from "./dates.js";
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

function preparer(
  suivi: Suivi,
  quand: Instant,
  valeur: number,
  max: number,
): Resultat<{ etat: Etat & { etapeCourante: NonNullable<Etat["etapeCourante"]> }; plan: Plan }, ErreurAction> {
  const erreur = verifierInstant(suivi, quand);
  if (erreur) return { ok: false, erreur };
  if (!Number.isInteger(valeur) || valeur < 1 || valeur > max) return { ok: false, erreur: "valeur_invalide" };
  const etat = calculerEtat(suivi, jourDe(quand));
  const etapeCourante = etat.etapeCourante;
  if (etat.termine || !etapeCourante) return { ok: false, erreur: "parcours_termine" };
  return { ok: true, valeur: { etat: { ...etat, etapeCourante }, plan: structuredClone(suivi.plan) } };
}

function conclure(suivi: Suivi, plan: Plan, quand: Instant, option: OptionReplanification, valeur: number): Suivi {
  return ajouter({ ...suivi, plan }, { type: "replanification", quand, option, valeur });
}

/** Option 1 : décaler de `jours` (1 à 365) toutes les dates à venir : jalons non validés et date visée. */
export function decalerDates(suivi: Suivi, quand: Instant, jours: number): Resultat<Suivi, ErreurAction> {
  const prep = preparer(suivi, quand, jours, 365);
  if (!prep.ok) return prep;
  const { etat, plan } = prep.valeur;
  for (const x of indexerEtapes(plan)) {
    if (x.index >= etat.etapeCourante.index) x.etape.jalon.date = ajouterJours(x.etape.jalon.date, jours);
  }
  plan.date_cible = ajouterJours(plan.date_cible, jours);
  return { ok: true, valeur: conclure(suivi, plan, quand, "decaler", jours) };
}

/**
 * Option 2 : alléger le rythme à `seancesParSemaine` (1 à 14). Les jalons à
 * venir sont recalculés à partir d'aujourd'hui (ou du dernier jalon validé
 * s'il est plus tard) : chaque étape reçoit ceil(séances restantes × 7 ÷ rythme)
 * jours, au moins un. La date visée recule si nécessaire ; elle n'avance jamais.
 */
export function allegerRythme(
  suivi: Suivi,
  quand: Instant,
  seancesParSemaine: number,
): Resultat<Suivi, ErreurAction> {
  const prep = preparer(suivi, quand, seancesParSemaine, 14);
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
