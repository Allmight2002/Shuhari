import { type DateJour, ajouterJours, ecartJours, jourDe } from "./dates.js";
import { type Palier, palierPersonnage } from "./personnage.js";
import { type EtapeIndexee, competencesAcquises, indexerEtapes, totalSeances } from "./plan.js";
import { SEUILS } from "./seuils.js";
import { estActivite } from "./journal.js";
import { estSansFin } from "./entrainement.js";
import { ancreDuSuivi, seancesPrevues } from "./trajectoire.js";
import type { Suivi } from "./types.js";

/** Situation du duo, dans l'ordre de priorité des règles de gestion. */
export type Situation =
  | "termine"
  | "epreuve_disponible"
  | "absence"
  | "attend"
  | "retard"
  | "en_avance"
  | "ensemble";

export interface Etat {
  aujourdhui: DateJour;
  totalSeances: number;
  seancesUtilisateur: number;
  seancesCompagnon: number;
  /** Séances du compagnon moins séances de l'utilisateur. */
  ecart: number;
  /** Étape en cours (la première dont le jalon n'est pas validé), ou null si tout est validé. */
  etapeCourante: EtapeIndexee | null;
  jalonsValides: number;
  /** Toutes les séances de l'étape en cours sont déclarées, son épreuve reste à réussir. */
  epreuveDisponible: boolean;
  /** Le compagnon a fini les séances de l'étape en cours et attend au jalon. */
  compagnonAuJalon: boolean;
  /** Jours depuis que le compagnon attend au jalon (0 s'il n'y est pas). */
  joursAttenteCompagnon: number;
  /** Jours depuis la dernière activité (séance, épreuve ou révision), ou depuis le départ. */
  joursSansActivite: number;
  situation: Situation;
  competencesAcquises: number;
  palier: Palier;
  /** Date d'arrivée au rythme réel ; null avant 14 jours de suivi, sans séance dans les 14 derniers jours, ou pour une routine. */
  dateProjetee: DateJour | null;
  replanificationProposee: boolean;
  termine: boolean;
  /** Routine sans date de fin : `totalSeances` ne compte que les séances déjà écrites. */
  sansFin: boolean;
}

export function calculerEtat(suivi: Suivi, aujourdhui: DateJour): Etat {
  const { plan, dateDebut, journal } = suivi;
  const etapes = indexerEtapes(plan);
  const total = totalSeances(plan);

  const seancesUtilisateur = Math.min(journal.filter((e) => e.type === "seance").length, total);
  // Les étapes validées à la suite depuis la première : une même étape réussie deux fois ne
  // compte qu'une fois (l'import refuse déjà un tel journal, voir importerJournal).
  const reussies = new Set(journal.flatMap((e) => (e.type === "epreuve" && e.reussie ? [e.etape] : [])));
  let jalonsValides = 0;
  while (jalonsValides < etapes.length && reussies.has(jalonsValides)) jalonsValides += 1;
  const termine = jalonsValides >= etapes.length;
  const etapeCourante = termine ? null : (etapes[jalonsValides] ?? null);
  // Le compagnon ne franchit jamais un jalon que l'utilisateur n'a pas validé.
  const plafond = etapeCourante ? etapeCourante.fin : total;
  const seancesCompagnon = Math.min(seancesPrevues(plan, ancreDuSuivi(suivi), aujourdhui), plafond);
  const ecart = seancesCompagnon - seancesUtilisateur;

  const epreuveDisponible = etapeCourante !== null && seancesUtilisateur >= plafond;
  const compagnonAuJalon = etapeCourante !== null && seancesCompagnon >= plafond;
  const joursAttenteCompagnon =
    compagnonAuJalon && etapeCourante ? Math.max(0, ecartJours(etapeCourante.etape.jalon.date, aujourdhui)) : 0;

  const derniereActivite = [...journal].reverse().find(estActivite);
  const joursSansActivite = Math.max(
    0,
    ecartJours(derniereActivite ? jourDe(derniereActivite.quand) : dateDebut, aujourdhui),
  );

  let situation: Situation;
  if (termine) situation = "termine";
  else if (epreuveDisponible) situation = "epreuve_disponible";
  else if (joursSansActivite >= SEUILS.joursAbsence) situation = "absence";
  else if (compagnonAuJalon) situation = "attend";
  else if (ecart >= SEUILS.ecartRetard) situation = "retard";
  else if (ecart < 0) situation = "en_avance";
  else situation = "ensemble";

  const acquises = competencesAcquises(plan, jalonsValides);
  const sansFin = estSansFin(plan);
  const dateProjetee = sansFin ? null : projeterArrivee(suivi, aujourdhui, total - seancesUtilisateur);

  // Après un refus ou une replanification acceptée, on laisse le temps au nouveau rythme de s'installer.
  const derniereReponse = [...journal]
    .reverse()
    .find((e) => e.type === "replanification_refusee" || e.type === "replanification");
  const reponseRecente =
    derniereReponse !== undefined &&
    ecartJours(jourDe(derniereReponse.quand), aujourdhui) < SEUILS.delaiApresReponseJours;
  // La projection sur 14 jours fluctue de plusieurs semaines d'un jour à l'autre selon les séances
  // qui entrent dans la fenêtre : elle ne déclenche une proposition que si l'utilisateur est
  // réellement derrière le compagnon.
  const depasseDateCible =
    dateProjetee !== null &&
    ecartJours(plan.date_cible, dateProjetee) > SEUILS.margeDateCibleJours &&
    ecart >= SEUILS.ecartRetard;
  const replanificationProposee =
    !termine &&
    !reponseRecente &&
    (joursAttenteCompagnon >= SEUILS.joursAttenteReplanification || depasseDateCible);

  return {
    aujourdhui,
    totalSeances: total,
    seancesUtilisateur,
    seancesCompagnon,
    ecart,
    etapeCourante,
    jalonsValides,
    epreuveDisponible,
    compagnonAuJalon,
    joursAttenteCompagnon,
    joursSansActivite,
    situation,
    competencesAcquises: acquises,
    palier: palierPersonnage(acquises, plan.competences.length),
    dateProjetee,
    replanificationProposee,
    termine,
    sansFin,
  };
}

/**
 * Date d'arrivée projetée = aujourd'hui + séances restantes ÷ rythme réel, le
 * rythme réel étant la moyenne des séances par jour sur les 14 derniers jours,
 * aujourd'hui compris. Tant que le suivi n'a pas 14 jours, ce rythme n'existe
 * pas encore : pas de projection (sinon 1 séance le 2e jour vaudrait 1 séance
 * en 14 jours).
 */
function projeterArrivee(suivi: Suivi, aujourdhui: DateJour, restantes: number): DateJour | null {
  if (restantes <= 0) return aujourdhui;
  if (ecartJours(suivi.dateDebut, aujourdhui) < SEUILS.fenetreRythmeJours - 1) return null;
  const debutFenetre = ajouterJours(aujourdhui, -SEUILS.fenetreRythmeJours);
  const recentes = suivi.journal.filter(
    (e) => e.type === "seance" && jourDe(e.quand) > debutFenetre && jourDe(e.quand) <= aujourdhui,
  ).length;
  if (recentes === 0) return null;
  // restantes ÷ (recentes ÷ fenêtre), en entiers pour éviter les arrondis flottants.
  return ajouterJours(aujourdhui, Math.ceil((restantes * SEUILS.fenetreRythmeJours) / recentes));
}
