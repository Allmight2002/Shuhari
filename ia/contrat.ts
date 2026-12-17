import { type DateJour, type Resultat, ecartJours, estDateValide } from "../src/index.js";

/**
 * Contrat entre l'application et la fonction serveur qui génère un plan avec l'IA (lot 3,
 * docs/spec-plan-ia.md). Partagé par les deux côtés : l'application vérifie la demande
 * avant de l'envoyer, la fonction la vérifie de nouveau à l'arrivée.
 *
 * La demande ne contient que les réponses du diagnostic, jamais de nom ni de prompt :
 * la fonction construit elle-même le prompt, pour qu'elle ne serve à rien d'autre qu'à
 * écrire un plan Shuhari.
 */

/** Limites d'une demande ; au-delà, refus sans appel à l'IA. */
export const LIMITES_DEMANDE = {
  objectif: { min: 5, max: 200 },
  /** Niveau, contraintes et remarque : texte libre court. */
  texte: 300,
  semaines: { min: 2, max: 26 },
  seancesParSemaine: { min: 1, max: 7 },
  dureeSeance: { min: 10, max: 90 },
  /** Taille du corps de la requête, en octets. */
  corps: 8 * 1024,
} as const;

export type Echeance = "fixe" | "souple";

/** Les réponses du diagnostic (F2), telles que l'application les envoie. */
export interface DemandePlan {
  objectif: string;
  /** Date visée, dans le calendrier du téléphone. */
  date_cible: DateJour;
  echeance: Echeance;
  seances_par_semaine: number;
  /** Durée souhaitée d'une séance, en minutes. */
  duree_seance: number;
  /** Jour pour lequel le plan est écrit : demain, dans le calendrier du téléphone. */
  depart: DateJour;
  niveau?: string;
  contraintes?: string;
  /** « Une autre version » (F4) : ce que la personne veut changer par rapport à la précédente. */
  remarque?: string;
}

/** Raisons d'un refus, pour que l'application choisisse son message. */
export type CodeErreur =
  /** La demande ne respecte pas les limites ci-dessus. */
  | "demande_invalide"
  /** Code d'invitation absent ou faux. */
  | "acces_refuse"
  /** Fonction sans clé, fournisseur en panne ou saturé. */
  | "service_indisponible"
  /** Crédit du compte du fournisseur épuisé. */
  | "quota"
  /** La génération a dépassé le temps permis. */
  | "trop_long"
  /** L'IA a répondu, mais son plan reste refusé après correction. */
  | "plan_refuse"
  | "interne";

export type ReponseGeneration =
  | {
      ok: true;
      /** Un fichier de plan au format « shuhari-plan » (section 3 de spec-plan-importe.md) ; l'application le vérifie de nouveau. */
      fichier: unknown;
      /** Règles de contenu qui ne bloquent pas, pour information. */
      avertissements: string[];
    }
  | { ok: false; code: CodeErreur; message: string };

export const CODES_ERREUR: readonly CodeErreur[] = [
  "demande_invalide",
  "acces_refuse",
  "service_indisponible",
  "quota",
  "trop_long",
  "plan_refuse",
  "interne",
];

/** En-tête qui porte le code d'invitation, quand la fonction en exige un. */
export const ENTETE_CODE = "x-shuhari-code";

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Texte facultatif : absent, ou chaîne d'au plus `max` caractères (vide = absent). */
function texteFacultatif(v: unknown, nom: string, erreurs: string[]): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") {
    erreurs.push(`${nom} : texte attendu`);
    return undefined;
  }
  const t = v.trim();
  if ([...t].length > LIMITES_DEMANDE.texte) erreurs.push(`${nom} : ${LIMITES_DEMANDE.texte} caractères au plus`);
  return t === "" ? undefined : t;
}

function entier(v: unknown, nom: string, min: number, max: number, erreurs: string[]): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
    erreurs.push(`${nom} : nombre entier entre ${min} et ${max} attendu`);
    return min;
  }
  return v;
}

/**
 * Vérifie une demande reçue (ou sur le point de partir). Rend la demande nettoyée : textes
 * sans espaces autour, champs facultatifs vides retirés, aucun champ inconnu.
 */
export function validerDemande(x: unknown): Resultat<DemandePlan, string[]> {
  if (!estObjet(x)) return { ok: false, erreur: ["demande : objet attendu"] };
  const erreurs: string[] = [];
  const L = LIMITES_DEMANDE;

  const objectif = typeof x.objectif === "string" ? x.objectif.trim() : "";
  const n = [...objectif].length;
  if (n < L.objectif.min || n > L.objectif.max) erreurs.push(`objectif : entre ${L.objectif.min} et ${L.objectif.max} caractères`);

  if (!estDateValide(x.depart)) erreurs.push("depart : date AAAA-MM-JJ attendue");
  if (!estDateValide(x.date_cible)) erreurs.push("date_cible : date AAAA-MM-JJ attendue");
  if (estDateValide(x.depart) && estDateValide(x.date_cible)) {
    const jours = ecartJours(x.depart, x.date_cible);
    if (jours < L.semaines.min * 7 || jours > L.semaines.max * 7) {
      erreurs.push(`date_cible : entre ${L.semaines.min} et ${L.semaines.max} semaines après le départ`);
    }
  }
  if (x.echeance !== "fixe" && x.echeance !== "souple") erreurs.push("echeance : « fixe » ou « souple »");
  const seances = entier(x.seances_par_semaine, "seances_par_semaine", L.seancesParSemaine.min, L.seancesParSemaine.max, erreurs);
  const duree = entier(x.duree_seance, "duree_seance", L.dureeSeance.min, L.dureeSeance.max, erreurs);
  const niveau = texteFacultatif(x.niveau, "niveau", erreurs);
  const contraintes = texteFacultatif(x.contraintes, "contraintes", erreurs);
  const remarque = texteFacultatif(x.remarque, "remarque", erreurs);

  if (erreurs.length > 0) return { ok: false, erreur: erreurs };
  const demande: DemandePlan = {
    objectif,
    date_cible: x.date_cible as DateJour,
    echeance: x.echeance as Echeance,
    seances_par_semaine: seances,
    duree_seance: duree,
    depart: x.depart as DateJour,
  };
  if (niveau !== undefined) demande.niveau = niveau;
  if (contraintes !== undefined) demande.contraintes = contraintes;
  if (remarque !== undefined) demande.remarque = remarque;
  return { ok: true, valeur: demande };
}

/** Lit la réponse de la fonction ; toute forme inattendue devient une erreur « interne ». */
export function lireReponse(x: unknown): ReponseGeneration {
  if (estObjet(x) && x.ok === true && "fichier" in x) {
    const av = Array.isArray(x.avertissements) ? x.avertissements.filter((a): a is string => typeof a === "string") : [];
    return { ok: true, fichier: x.fichier, avertissements: av };
  }
  if (estObjet(x) && x.ok === false && typeof x.code === "string" && (CODES_ERREUR as readonly string[]).includes(x.code)) {
    return { ok: false, code: x.code as CodeErreur, message: typeof x.message === "string" ? x.message : "" };
  }
  return { ok: false, code: "interne", message: "réponse illisible" };
}
