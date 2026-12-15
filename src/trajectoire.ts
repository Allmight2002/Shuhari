import { type DateJour, ecartJours, jourDe } from "./dates.js";
import { indexerEtapes, totalSeances } from "./plan.js";
import type { Plan, Suivi } from "./types.js";

/**
 * Point de départ de la trajectoire du compagnon : une date et le nombre de
 * séances déjà faites à cette date. C'est le départ du suivi (0 séance), ou la
 * dernière replanification acceptée : le compagnon repart alors de la position
 * de l'utilisateur et suit le nouveau calendrier.
 */
export interface Ancre {
  date: DateJour;
  seances: number;
}

export function ancreDuSuivi(suivi: Suivi): Ancre {
  let ancre: Ancre = { date: suivi.dateDebut, seances: 0 };
  let seances = 0;
  for (const e of suivi.journal) {
    if (e.type === "seance") seances += 1;
    if (e.type === "replanification") ancre = { date: jourDe(e.quand), seances };
  }
  return { date: ancre.date, seances: Math.min(ancre.seances, totalSeances(suivi.plan)) };
}

/**
 * Trajectoire prévue : nombre de séances que le plan prévoit d'avoir faites à
 * une date donnée.
 *
 * Les séances restantes d'une étape sont réparties régulièrement entre le
 * début de l'étape (le jalon précédent, ou l'ancre pour l'étape de l'ancre) et
 * son jalon. La dernière séance d'une étape tombe le jour de son jalon.
 * Modifier les dates des jalons modifie donc la trajectoire.
 */
export function seancesPrevues(plan: Plan, ancre: Ancre, jour: DateJour): number {
  if (jour < ancre.date) return ancre.seances;
  let debutEtape = ancre.date;
  let total = ancre.seances;
  for (const x of indexerEtapes(plan)) {
    if (x.fin <= ancre.seances) continue;
    const dejaFaites = Math.max(0, ancre.seances - x.debut);
    const n = x.fin - x.debut - dejaFaites;
    const duree = Math.max(0, ecartJours(debutEtape, x.etape.jalon.date));
    const ecoule = ecartJours(debutEtape, jour);
    if (ecoule >= duree) {
      total += n;
    } else {
      // Séance k (1..n) prévue au jour floor(k * duree / n) après le début de l'étape.
      for (let k = 1; k <= n; k += 1) {
        if (Math.floor((k * duree) / n) <= ecoule) total += 1;
      }
      return total;
    }
    debutEtape = x.etape.jalon.date;
  }
  return total;
}
