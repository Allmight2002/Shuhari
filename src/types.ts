import type { DateJour, Instant } from "./dates.js";

// ---------------------------------------------------------------------------
// Plan (format version 1, voir « Format du plan » dans le cahier des charges)
// ---------------------------------------------------------------------------

export type TypeEpreuve = "quiz" | "sortie" | "mesure" | "production";

export interface QuestionQuiz {
  /** Notion vérifiée ; doit figurer dans les notions de l'étape. */
  notion: string;
  question: string;
  choix: string[];
  /** Index de la bonne réponse dans `choix`. */
  reponse: number;
}

export interface Epreuve {
  type: TypeEpreuve;
  consigne: string;
  /** Critère lisible, fixé avant le début ; c'est aussi le « résultat » du compagnon. */
  critere_reussite: string;
  /** Quiz seulement : part de bonnes réponses exigée, entre 0 et 1 (0,8 par défaut). */
  seuil?: number;
  /** Quiz seulement. */
  questions?: QuestionQuiz[];
  /** Épreuve « sortie » seulement : sortie exacte attendue du programme. */
  sortie_attendue?: string;
}

export interface Seance {
  titre: string;
  duree_min: number;
  /** Identifiant d'une entrée du catalogue de ressources. */
  ressource: string;
}

export interface Jalon {
  date: DateJour;
  epreuve: Epreuve;
}

export interface Etape {
  titre: string;
  notions: string[];
  seances: Seance[];
  jalon: Jalon;
}

export interface Competence {
  titre: string;
  capacites: string[];
  etapes: Etape[];
}

export interface Plan {
  version_format: 1;
  objectif: string;
  date_cible: DateJour;
  rythme: { seances_par_semaine: number };
  competences: Competence[];
}

// ---------------------------------------------------------------------------
// Catalogue de ressources (voir l'onglet « Catalogue »)
// ---------------------------------------------------------------------------

export type TypeRessource = "cours" | "exercices" | "interactif";

export interface EntreeCatalogue {
  id: string;
  source: string;
  titre: string;
  url: string;
  type: TypeRessource;
  duree_min: number;
  notions: string[];
  prerequis: string[];
  licence: string;
  /** Date à laquelle une personne a ouvert la page ; null tant que ce n'est pas fait. */
  verifie_le: DateJour | null;
}

// ---------------------------------------------------------------------------
// Suivi : le plan, sa date de départ et le journal des événements
// ---------------------------------------------------------------------------

export type CleMessage =
  | "ensemble"
  | "en_avance"
  | "retard"
  | "attend"
  | "absence"
  | "epreuve_disponible"
  | "epreuve_reussie"
  | "epreuve_echouee"
  | "revision"
  | "seance_difficile"
  | "replanification";

export type Ton = "encourageant" | "exigeant";

export type Evenement =
  /** L'utilisateur déclare la séance suivante du plan (« J'ai avancé »). */
  | { type: "seance"; quand: Instant; note?: string }
  /** Tentative d'épreuve sur l'étape `etape` (index global, à partir de 0). */
  | { type: "epreuve"; quand: Instant; etape: number; reussie: boolean }
  | { type: "revision"; quand: Instant; notion: string; reussie: boolean }
  | { type: "message"; quand: Instant; cle: CleMessage; variante: number }
  /** L'utilisateur accepte une replanification ; le plan du suivi est remplacé par le plan replanifié. */
  | { type: "replanification"; quand: Instant; option: OptionReplanification; valeur: number }
  | { type: "replanification_refusee"; quand: Instant };

/** « decaler » : valeur = jours de décalage ; « alleger » : valeur = séances par semaine. */
export type OptionReplanification = "decaler" | "alleger";

export interface Suivi {
  plan: Plan;
  /** Jour où l'utilisateur a validé son plan : départ de la trajectoire du compagnon. */
  dateDebut: DateJour;
  /** Événements dans l'ordre chronologique. */
  journal: Evenement[];
}

export interface Reglages {
  ton: Ton;
  /** Plage horaire des messages, « HH:MM ». Si debut > fin, la plage passe minuit. */
  plage: { debut: string; fin: string };
  /** Motivation donnée au diagnostic ; utilisée par certains messages exigeants. */
  motivation?: string;
}

export type Resultat<T, E = string> = { ok: true; valeur: T } | { ok: false; erreur: E };
