import { type Instant, estInstantValide, jourDe } from "./dates.js";
import type { Evenement, Suivi } from "./types.js";

/** Erreurs des actions de l'utilisateur. Une action refusée n'écrit rien dans le journal. */
export type ErreurAction =
  | "date_invalide"
  | "avant_le_depart"
  | "ordre_chronologique"
  | "parcours_termine"
  | "epreuve_requise"
  | "epreuve_indisponible"
  | "notion_inconnue"
  | "valeur_invalide"
  | "option_indisponible"
  | "evaluation_indisponible"
  | "reponses_invalides";

/** Un événement doit avoir un instant valide, après le départ, et ne pas précéder le dernier événement. */
export function verifierInstant(suivi: Suivi, quand: Instant): ErreurAction | null {
  if (!estInstantValide(quand)) return "date_invalide";
  if (jourDe(quand) < suivi.dateDebut) return "avant_le_depart";
  const dernier = suivi.journal[suivi.journal.length - 1];
  if (dernier && quand < dernier.quand) return "ordre_chronologique";
  return null;
}

/** Ajoute un événement sans modifier le suivi reçu. */
export function ajouter(suivi: Suivi, evenement: Evenement): Suivi {
  return { ...suivi, journal: [...suivi.journal, evenement] };
}

const ACTIVITES = new Set<Evenement["type"]>(["seance", "epreuve", "revision"]);
const REACTIONS = new Set<Evenement["type"]>([
  ...ACTIVITES,
  "evaluation",
  "replanification",
  "replanification_refusee",
  "modification",
]);

/** Activité d'apprentissage : séance, épreuve ou révision. Sert à mesurer l'absence. */
export function estActivite(e: Evenement): boolean {
  return ACTIVITES.has(e.type);
}

/** Réaction de l'utilisateur : une activité, une évaluation, une réponse à une proposition de replanification, ou une modification du plan (lot J9). */
export function estReaction(e: Evenement): boolean {
  return REACTIONS.has(e.type);
}
