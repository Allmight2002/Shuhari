import { type DateJour, type Resultat, type TypeParcours, TYPES_PARCOURS, ecartJours, estDateValide } from "../src/index.js";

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
  /** Un entraînement peut couvrir un an ; un plan d'apprentissage est ramené à `semainesApprentissage`. */
  semaines: { min: 2, max: 52 },
  semainesApprentissage: 26,
  seancesParSemaine: { min: 1, max: 7 },
  dureeSeance: { min: 10, max: 90 },
  /** Taille du corps de la requête, en octets (16 Ko depuis le lot R4, pour l'historique). */
  corps: 16 * 1024,
  /** Lot R4 : parcours passés envoyés, notions au total, longueur de chaque texte. */
  historique: { parcours: 3, notions: 40, texte: 200, competences: 8 },
} as const;

export type IssueParcours = "en_cours" | "termine" | "arrete";

/**
 * Lot R4 (docs/spec-ressources-et-profil.md, section 7.1) : le résumé d'un parcours passé ou
 * en cours, coché par la personne avant l'envoi. Jamais les notes, l'humeur ni le prénom.
 */
export interface ParcoursPasse {
  objectif: string;
  issue: IssueParcours;
  niveau_declare?: string;
  /** Titres. */
  competences_validees: string[];
  notions_validees: string[];
  competences_non_validees: string[];
  rythme_demande: number;
  rythme_tenu: number;
}

export type Echeance = "fixe" | "souple";

/** « auto » : l'IA devine d'après l'objectif ; sinon le type est imposé (correction à l'aperçu). */
export type TypeDemande = "auto" | TypeParcours;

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
  /**
   * Lot M (docs/spec-motif.md) : pourquoi la personne apprend, en une phrase qui suit « pour »
   * (« réussir le DELF B2 en juin », « le plaisir »). Guide ce que le plan garde ou saute.
   */
  motivation?: string;
  /** Lot M : le niveau visé à l'arrivée, quand la personne en a un (« B2 », « tenir une conversation »). */
  niveau_vise?: string;
  /** « Une autre version » (F4) : ce que la personne veut changer par rapport à la précédente. */
  remarque?: string;
  /** Lot R4 : ce que la personne a déjà fait, 3 parcours au plus. */
  historique?: ParcoursPasse[];
  /** Absent : une application d'avant les entraînements, qui reçoit un plan d'apprentissage. */
  type?: TypeDemande;
  /**
   * Aucune date précise ni imposée, et l'application sait suivre une routine : un entraînement
   * n'a alors pas de date de fin (`date_cible` est ignorée). Absent : une application d'avant,
   * dont l'entraînement s'arrête à la date visée. Sans effet sur les autres types.
   */
  sans_fin?: boolean;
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
  const motivation = texteFacultatif(x.motivation, "motivation", erreurs);
  const niveauVise = texteFacultatif(x.niveau_vise, "niveau_vise", erreurs);

  const historique = x.historique === undefined ? undefined : lireHistoriqueEnvoye(x.historique, erreurs);
  const type = x.type;
  if (type !== undefined && type !== "auto" && !TYPES_PARCOURS.includes(type as TypeParcours)) {
    erreurs.push("type : « auto », « apprentissage », « entrainement » ou « mixte »");
  }
  const sansFin = x.sans_fin;
  if (sansFin !== undefined && typeof sansFin !== "boolean") erreurs.push("sans_fin : booléen attendu");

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
  if (motivation !== undefined) demande.motivation = motivation;
  if (niveauVise !== undefined) demande.niveau_vise = niveauVise;
  if (historique !== undefined && historique.length > 0) demande.historique = historique;
  if (type !== undefined) demande.type = type as TypeDemande;
  if (sansFin === true) demande.sans_fin = true;
  return { ok: true, valeur: demande };
}

function listeTextes(v: unknown, nom: string, max: number, erreurs: string[]): string[] {
  const L = LIMITES_DEMANDE.historique;
  if (!Array.isArray(v) || v.length > max) {
    erreurs.push(`${nom} : liste de ${max} textes au plus attendue`);
    return [];
  }
  const r: string[] = [];
  for (const t of v) {
    if (typeof t !== "string" || t.trim() === "" || [...t.trim()].length > L.texte) {
      erreurs.push(`${nom} : textes de 1 à ${L.texte} caractères attendus`);
      return [];
    }
    r.push(t.trim());
  }
  return r;
}

function lireHistoriqueEnvoye(v: unknown, erreurs: string[]): ParcoursPasse[] {
  const L = LIMITES_DEMANDE.historique;
  if (!Array.isArray(v) || v.length > L.parcours) {
    erreurs.push(`historique : ${L.parcours} parcours au plus`);
    return [];
  }
  const r: ParcoursPasse[] = [];
  let notions = 0;
  v.forEach((h, i) => {
    const nom = `historique[${i}]`;
    if (!estObjet(h)) return void erreurs.push(`${nom} : objet attendu`);
    const objectif = typeof h.objectif === "string" ? h.objectif.trim() : "";
    if (objectif === "" || [...objectif].length > L.texte) erreurs.push(`${nom}.objectif : 1 à ${L.texte} caractères`);
    if (h.issue !== "en_cours" && h.issue !== "termine" && h.issue !== "arrete") erreurs.push(`${nom}.issue : en_cours, termine ou arrete`);
    const niveau = h.niveau_declare === undefined ? undefined : texteFacultatif(h.niveau_declare, `${nom}.niveau_declare`, erreurs);
    const validees = listeTextes(h.competences_validees, `${nom}.competences_validees`, L.competences, erreurs);
    const nonValidees = listeTextes(h.competences_non_validees, `${nom}.competences_non_validees`, L.competences, erreurs);
    const n = listeTextes(h.notions_validees, `${nom}.notions_validees`, L.notions, erreurs);
    notions += n.length;
    const tenu = typeof h.rythme_tenu === "number" && Number.isFinite(h.rythme_tenu) && h.rythme_tenu >= 0 && h.rythme_tenu <= 14;
    if (!tenu) erreurs.push(`${nom}.rythme_tenu : nombre entre 0 et 14`);
    const demande = entier(h.rythme_demande, `${nom}.rythme_demande`, 1, 7, erreurs);
    r.push({
      objectif,
      issue: h.issue as IssueParcours,
      ...(niveau !== undefined ? { niveau_declare: niveau } : {}),
      competences_validees: validees,
      notions_validees: n,
      competences_non_validees: nonValidees,
      rythme_demande: demande,
      rythme_tenu: tenu ? Math.round((h.rythme_tenu as number) * 10) / 10 : 0,
    });
  });
  if (notions > L.notions) erreurs.push(`historique : ${L.notions} notions au plus au total`);
  return r;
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
