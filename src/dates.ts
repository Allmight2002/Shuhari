/**
 * Dates du moteur.
 *
 * Le moteur raisonne en jours calendaires de l'appareil, sans fuseau horaire :
 * - DateJour : "AAAA-MM-JJ" ;
 * - Instant : "AAAA-MM-JJTHH:MM" (heure locale de l'appareil).
 * Les calculs passent par l'UTC pour éviter les décalages d'heure d'été.
 */

export type DateJour = string;
export type Instant = string;

const MS_PAR_JOUR = 86_400_000;
const RE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_INSTANT = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/;
const RE_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function estDateValide(valeur: unknown): valeur is DateJour {
  if (typeof valeur !== "string") return false;
  const m = RE_DATE.exec(valeur);
  if (!m) return false;
  const annee = Number(m[1]);
  const mois = Number(m[2]);
  const jour = Number(m[3]);
  const d = new Date(Date.UTC(annee, mois - 1, jour));
  return d.getUTCFullYear() === annee && d.getUTCMonth() === mois - 1 && d.getUTCDate() === jour;
}

export function estInstantValide(valeur: unknown): valeur is Instant {
  if (typeof valeur !== "string") return false;
  const m = RE_INSTANT.exec(valeur);
  return m !== null && estDateValide(m[1]);
}

export function estHeureValide(valeur: unknown): valeur is string {
  return typeof valeur === "string" && RE_HEURE.test(valeur);
}

function versNumeroJour(date: DateJour): number {
  const m = RE_DATE.exec(date);
  if (!m) throw new Error(`Date invalide : ${date}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_PAR_JOUR;
}

/** Nombre de jours pour aller de `de` à `a` (négatif si `a` est avant `de`). */
export function ecartJours(de: DateJour, a: DateJour): number {
  return versNumeroJour(a) - versNumeroJour(de);
}

export function ajouterJours(date: DateJour, jours: number): DateJour {
  return new Date((versNumeroJour(date) + jours) * MS_PAR_JOUR).toISOString().slice(0, 10);
}

export function jourDe(instant: Instant): DateJour {
  return instant.slice(0, 10);
}

export function heureDe(instant: Instant): string {
  return instant.slice(11, 16);
}

export function maxDate(a: DateJour, b: DateJour): DateJour {
  return a >= b ? a : b;
}
