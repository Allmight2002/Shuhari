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
  /** Épreuve « mesure » d'un entraînement : les mesures du programme à saisir. */
  mesures?: string[];
}

// ---------------------------------------------------------------------------
// Entraînement (docs/spec-entrainement.md) : des séances d'exercices répétés
// ---------------------------------------------------------------------------

/** Ce que l'objectif demande : apprendre (étapes et quiz), s'entraîner, ou les deux. */
export type TypeParcours = "apprentissage" | "entrainement" | "mixte";

export type UniteExercice = "repetitions" | "secondes" | "minutes";

/** Un exercice d'une séance type. Les nombres et la règle de progression viennent de l'IA. */
export interface Exercice {
  nom: string;
  series: number;
  /** Quantité par série au niveau déclaré, tant qu'aucun test ne la règle. */
  quantite: number;
  unite: UniteExercice;
  repos_s?: number;
  consigne?: string;
  /** Ajouté à chaque série par semaine dans le bloc. */
  ajout_par_semaine?: number;
  /** Ajouté à chaque série par bloc dans la phase, pour un exercice qu'aucun test ne règle. */
  ajout_par_bloc?: number;
  /** Mesure du programme qui règle le niveau, avec `part_du_max`. */
  mesure?: string;
  /** Part du dernier résultat de `mesure` demandée à chaque série. */
  part_du_max?: number;
}

/** Ce qu'on mesure au test de fin de bloc (« Pompes d'affilée »). */
export interface Mesure {
  nom: string;
  unite: UniteExercice;
  consigne?: string;
}

/** Une séance qui revient (séance A, séance B). Sans exercice : une séance d'étude ou un test. */
export interface ModeleSeance {
  titre: string;
  duree_min: number;
  exercices: Exercice[];
  /** Test de départ : la séance demande les mesures du programme. */
  test?: boolean;
}

export interface ProgrammeEntrainement {
  /** Part de la quantité de base gardée la semaine allégée, qui précède le test. */
  allegement: number;
  mesures: Mesure[];
  modeles: ModeleSeance[];
  /**
   * Routine sans date de fin : un bloc de `semaines_par_bloc` semaines s'ajoute à la suite
   * avant qu'il n'en manque. Absent : un programme qui s'arrête à sa date visée.
   */
  sans_fin?: { semaines_par_bloc: number };
}

/** Résultats d'un test, par nom de mesure. */
export type ResultatsMesures = Record<string, number>;

export interface Seance {
  titre: string;
  duree_min: number;
  /** Place de la séance type dans `plan.programme.modeles`. */
  modele?: number;
  /** Semaine dans le bloc, à partir de 1. */
  semaine?: number;
  /** Bloc dans la phase, à partir de 0. */
  bloc?: number;
  /** Semaine allégée, avant le test. */
  allegee?: boolean;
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
  /** Deviné par l'IA à la création ; absent des plans d'avant. */
  type?: TypeParcours;
  /** Séances types et mesures d'un entraînement. */
  programme?: ProgrammeEntrainement;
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
  | { type: "seance"; quand: Instant; note?: string; mesures?: ResultatsMesures }
  /** Tentative d'épreuve sur l'étape `etape` (index global, à partir de 0). */
  | { type: "epreuve"; quand: Instant; etape: number; reussie: boolean; mesures?: ResultatsMesures }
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
