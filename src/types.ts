import type { DateJour, Instant } from "./dates.js";

// ---------------------------------------------------------------------------
// Plan (format version 1, voir « Format du plan » dans le cahier des charges)
// ---------------------------------------------------------------------------

export type TypeEpreuve = "quiz" | "sortie" | "mesure" | "production";

/** Niveau d'une question : comprendre une notion, prédire un résultat, ou appliquer la notion. */
export type NiveauQuestion = "comprehension" | "prediction" | "application";

export interface QuestionQuiz {
  /** Notion vérifiée ; doit figurer dans les notions de l'étape. */
  notion: string;
  niveau: NiveauQuestion;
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
  /**
   * Quiz seulement : la banque de l'épreuve, au moins 2 questions par notion.
   * Chaque tentative pose une question par notion, différente de la tentative précédente.
   */
  questions?: QuestionQuiz[];
  /** Épreuve « sortie » seulement : sortie exacte attendue du programme. */
  sortie_attendue?: string;
}

export interface Seance {
  titre: string;
  duree_min: number;
  /**
   * Identifiant d'une entrée du catalogue de ressources. Facultatif depuis le lot J8 : une séance
   * peut n'avoir aucune ressource (la personne travaille avec les siennes, « Mes ressources »).
   */
  ressource?: string;
}

export interface Jalon {
  date: DateJour;
  epreuve: Epreuve;
}

/**
 * Mot à placer dans la journée (lot N, docs/spec-notifications.md, section 6) : un mot de
 * l'étape et une idée concrète pour l'utiliser hors de l'application.
 */
export interface MotAPlacer {
  mot: string;
  idee: string;
}

export interface Etape {
  titre: string;
  notions: string[];
  seances: Seance[];
  jalon: Jalon;
  /** Facultatif (lot N) : 0 à 5 mots à placer. Un élément mal formé est ignoré, jamais refusé. */
  a_placer?: MotAPlacer[];
  /** Facultatif (lot N) : 0 à 12 faits surprenants et vérifiables (« Le saviez-vous ? »). */
  faits?: string[];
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
  /**
   * « fixe » : la date visée ne peut pas reculer (examen, concours) ; la
   * replanification propose d'intensifier le rythme. « souple » (par défaut) :
   * décaler les dates ou alléger le rythme.
   */
  echeance?: "fixe" | "souple";
  /**
   * Facultatif (lot M, docs/spec-motif.md) : une phrase écrite par l'IA qui dit ce que le plan
   * garde ou saute à cause de la motivation de la personne. Montrée telle quelle, jamais exigée.
   */
  adaptation?: string;
  /**
   * Évaluation de départ, facultative pour l'utilisateur, et évaluation finale :
   * au plus 10 questions chacune, sur les mêmes notions, avec des questions différentes.
   */
  evaluation?: { depart: QuestionQuiz[]; finale: QuestionQuiz[] };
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
  | "replanification"
  | "replanification_date_fixe";

export type Ton = "encourageant" | "exigeant";

/** « personnage » : le compagnon parle à la première personne ; « sobre » : repère en cercle, messages factuels. */
export type Registre = "personnage" | "sobre";

export type MomentEvaluation = "depart" | "finale";

export type Evenement =
  /** L'utilisateur déclare la séance suivante du plan (« J'ai avancé »). */
  | { type: "seance"; quand: Instant; note?: string }
  /** Tentative d'épreuve sur l'étape `etape` (index global, à partir de 0). */
  | { type: "epreuve"; quand: Instant; etape: number; reussie: boolean }
  | { type: "revision"; quand: Instant; notion: string; reussie: boolean }
  /** Évaluation de départ ou finale : le résultat de chaque question, dans l'ordre du plan. */
  | { type: "evaluation"; quand: Instant; moment: MomentEvaluation; resultats: boolean[] }
  | { type: "message"; quand: Instant; cle: CleMessage; variante: number }
  /** L'utilisateur accepte une replanification ; le plan du suivi est remplacé par le plan replanifié. */
  | { type: "replanification"; quand: Instant; option: OptionReplanification; valeur: number }
  | { type: "replanification_refusee"; quand: Instant }
  /**
   * Lot J9 : l'utilisateur modifie son plan après l'adoption (renommer, retirer ou ajouter une
   * étape ou une capacité) ; le plan du suivi est remplacé par le plan modifié. `competence`,
   * `etape` (place dans la compétence) et `capacite` désignent l'élément dans le plan d'avant
   * la modification ; `texte` est le titre concerné (nouveau, ou celui retiré).
   */
  | {
      type: "modification";
      quand: Instant;
      action: ActionModification;
      competence: number;
      etape?: number;
      capacite?: number;
      texte: string;
    };

export type ActionModification =
  | "renommer_etape"
  | "retirer_etape"
  | "ajouter_etape"
  | "renommer_capacite"
  | "retirer_capacite"
  | "ajouter_capacite";

/**
 * « decaler » : valeur = jours de décalage ; « alleger » et « intensifier » :
 * valeur = séances par semaine.
 */
export type OptionReplanification = "decaler" | "alleger" | "intensifier";

export interface Suivi {
  plan: Plan;
  /** Jour où l'utilisateur a validé son plan : départ de la trajectoire du compagnon. */
  dateDebut: DateJour;
  /** Événements dans l'ordre chronologique. */
  journal: Evenement[];
}

export interface Reglages {
  ton: Ton;
  /** « personnage » par défaut. */
  registre?: Registre;
  /** Plage horaire des messages, « HH:MM ». Si debut > fin, la plage passe minuit. */
  plage: { debut: string; fin: string };
  /** Heure d'envoi des notifications, « HH:MM », dans la plage. Début de la plage par défaut. */
  heureEnvoi?: string;
  /** Motivation donnée au diagnostic ; utilisée par certains messages exigeants. */
  motivation?: string;
}

export type Resultat<T, E = string> = { ok: true; valeur: T } | { ok: false; erreur: E };
