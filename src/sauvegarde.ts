import { type Instant, estDateValide, estHeureValide, estInstantValide, jourDe } from "./dates.js";
import type { NotificationProgrammee } from "./notifications.js";
import { type EtapeIndexee, indexerEtapes } from "./plan.js";
import type { ActionModification, CleMessage, EntreeCatalogue, Evenement, Reglages, Resultat, Suivi } from "./types.js";
import { validerPlanAvecCatalogue } from "./validation.js";

/**
 * Export et import du journal.
 *
 * Tout reste sur l'appareil : l'export est la seule sauvegarde. Le fichier
 * contient le plan en cours (replanifications déjà appliquées), la date de
 * départ, le journal et les réglages. L'import refuse tout fichier incohérent,
 * avec la liste des erreurs, et ne remplace alors rien.
 */

export const FORMAT_SAUVEGARDE = "shuhari-journal";
export const VERSION_SAUVEGARDE = 1;

export interface Sauvegarde {
  suivi: Suivi;
  reglages: Reglages;
}

const CLES_MESSAGE: readonly CleMessage[] = [
  "ensemble",
  "en_avance",
  "retard",
  "attend",
  "absence",
  "epreuve_disponible",
  "epreuve_reussie",
  "epreuve_echouee",
  "revision",
  "seance_difficile",
  "replanification",
  "replanification_date_fixe",
];

const ACTIONS_MODIFICATION: readonly ActionModification[] = [
  "renommer_etape",
  "retirer_etape",
  "ajouter_etape",
  "renommer_capacite",
  "retirer_capacite",
  "ajouter_capacite",
];

type Objet = Record<string, unknown>;

function estObjet(v: unknown): v is Objet {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function estEntier(v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

/**
 * Relit une file de notifications gardée sur le téléphone : seules les entrées complètes
 * (instant, clé de message connue, variante, texte) restent. Une valeur qui n'est pas une
 * liste donne une file vide, recalculée à la prochaine ouverture. Une clé inconnue entrerait
 * dans le journal (noterNotificationsPassees) et le rendrait illisible : elle est écartée.
 */
export function lireFileProgrammee(v: unknown): NotificationProgrammee[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (n): n is NotificationProgrammee =>
      estObjet(n) &&
      estInstantValide(n["quand"]) &&
      CLES_MESSAGE.includes(n["cle"] as CleMessage) &&
      estEntier(n["variante"], 0) &&
      typeof n["texte"] === "string",
  );
}

export function exporterJournal(suivi: Suivi, reglages: Reglages, maintenant: Instant): string {
  return JSON.stringify(
    { format: FORMAT_SAUVEGARDE, version: VERSION_SAUVEGARDE, exporte_le: maintenant, suivi, reglages },
    null,
    2,
  );
}

const mesuresLisibles = (v: unknown) =>
  v === undefined || (estObjet(v) && Object.values(v).every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0));

/** Vérifie un événement ; renvoie un message d'erreur ou null. */
function erreurEvenement(e: unknown, nbEtapes: number, notions: ReadonlySet<string>): string | null {
  if (!estObjet(e)) return "objet attendu";
  if (!estInstantValide(e["quand"])) return "instant AAAA-MM-JJTHH:MM attendu";
  switch (e["type"]) {
    case "seance":
      if (!mesuresLisibles(e["mesures"])) return "mesures : nombres attendus";
      return e["note"] === undefined || typeof e["note"] === "string" ? null : "note : texte attendu";
    case "epreuve":
      if (!estEntier(e["etape"], 0, nbEtapes - 1)) return "étape inconnue";
      if (!mesuresLisibles(e["mesures"])) return "mesures : nombres attendus";
      return typeof e["reussie"] === "boolean" ? null : "reussie : booléen attendu";
    case "revision":
      if (typeof e["notion"] !== "string" || !notions.has(e["notion"])) return "notion inconnue";
      return typeof e["reussie"] === "boolean" ? null : "reussie : booléen attendu";
    case "evaluation":
      if (e["moment"] !== "depart" && e["moment"] !== "finale") return "moment : « depart » ou « finale » attendu";
      if (!Array.isArray(e["resultats"]) || !e["resultats"].every((r) => typeof r === "boolean")) {
        return "resultats : liste de booléens attendue";
      }
      return null;
    case "message":
      if (!CLES_MESSAGE.includes(e["cle"] as CleMessage)) return "clé de message inconnue";
      return estEntier(e["variante"], 0) ? null : "variante : entier attendu";
    case "replanification":
      if (!["decaler", "alleger", "intensifier"].includes(e["option"] as string)) return "option inconnue";
      return estEntier(e["valeur"], 1) ? null : "valeur : entier positif attendu";
    case "replanification_refusee":
      return null;
    case "modification":
      // Lot J9. Les places désignent le plan d'avant la modification : elles ne se vérifient
      // pas contre le plan du fichier, qui est celui d'après.
      if (!ACTIONS_MODIFICATION.includes(e["action"] as ActionModification)) return "action de modification inconnue";
      if (!estEntier(e["competence"], 0)) return "competence : entier attendu";
      if (e["etape"] !== undefined && !estEntier(e["etape"], 0)) return "etape : entier attendu";
      if (e["capacite"] !== undefined && !estEntier(e["capacite"], 0)) return "capacite : entier attendu";
      return typeof e["texte"] === "string" ? null : "texte : texte attendu";
    default:
      return "type d'événement inconnu";
  }
}

/**
 * Rejoue le journal avec les règles du moteur (déclarer une séance, passer une épreuve) :
 * une épreuve porte sur l'étape en cours, toutes ses séances déclarées ; aucune séance tant
 * que l'épreuve de l'étape attend ou une fois le parcours terminé. Un fichier modifié à la
 * main ne peut donc pas valider plusieurs fois la même étape ni sauter des séances.
 * Les replanifications ne changent que des dates : les bornes des étapes restent celles du plan.
 * Les modifications du lot J9 ne touchent que des étapes encore sans séance ni épreuve : les
 * événements écrits avant elles se relisent donc aussi contre le plan du fichier.
 */
function erreursSequence(journal: readonly Evenement[], etapes: readonly EtapeIndexee[]): string[] {
  const erreurs: string[] = [];
  let seances = 0;
  let jalons = 0;
  journal.forEach((e, i) => {
    const courante = etapes[jalons];
    if (e.type === "seance") {
      if (!courante) erreurs.push(`suivi.journal[${i}] : séance après la fin du parcours`);
      else if (seances >= courante.fin) erreurs.push(`suivi.journal[${i}] : séance avant l'épreuve de l'étape ${jalons + 1}`);
      seances += 1;
    } else if (e.type === "epreuve") {
      if (!courante) erreurs.push(`suivi.journal[${i}] : épreuve après la fin du parcours`);
      else if (e.etape !== courante.index) erreurs.push(`suivi.journal[${i}] : épreuve de l'étape ${e.etape + 1} pendant l'étape ${jalons + 1}`);
      else if (seances < courante.fin) erreurs.push(`suivi.journal[${i}] : épreuve avant la fin des séances de l'étape`);
      else if (e.reussie) jalons += 1;
    }
  });
  return erreurs;
}

function erreursReglages(r: unknown): string[] {
  if (!estObjet(r)) return ["reglages : objet attendu"];
  const erreurs: string[] = [];
  if (r["ton"] !== "encourageant" && r["ton"] !== "exigeant") erreurs.push("reglages.ton : « encourageant » ou « exigeant » attendu");
  if (r["registre"] !== undefined && r["registre"] !== "personnage" && r["registre"] !== "sobre") {
    erreurs.push("reglages.registre : « personnage » ou « sobre » attendu");
  }
  const plage = r["plage"];
  if (!estObjet(plage) || !estHeureValide(plage["debut"]) || !estHeureValide(plage["fin"])) {
    erreurs.push("reglages.plage : heures HH:MM attendues");
  }
  if (r["heureEnvoi"] !== undefined && !estHeureValide(r["heureEnvoi"])) erreurs.push("reglages.heureEnvoi : heure HH:MM attendue");
  if (r["motivation"] !== undefined && typeof r["motivation"] !== "string") erreurs.push("reglages.motivation : texte attendu");
  return erreurs;
}

/** Relit un fichier exporté. Le plan est vérifié contre le catalogue de l'application. */
export function importerJournal(texte: string, catalogue: readonly EntreeCatalogue[]): Resultat<Sauvegarde, string[]> {
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte);
  } catch {
    return { ok: false, erreur: ["fichier : JSON illisible"] };
  }
  if (!estObjet(donnees) || donnees["format"] !== FORMAT_SAUVEGARDE) {
    return { ok: false, erreur: ["fichier : ce n'est pas un journal Shuhari"] };
  }
  if (donnees["version"] !== VERSION_SAUVEGARDE) {
    return { ok: false, erreur: [`fichier : version ${String(donnees["version"])} non prise en charge`] };
  }
  const suivi = donnees["suivi"];
  if (!estObjet(suivi)) return { ok: false, erreur: ["suivi : objet attendu"] };

  const plan = validerPlanAvecCatalogue(suivi["plan"], catalogue);
  if (!plan.ok) return { ok: false, erreur: plan.erreur.map((x) => `suivi.${x}`) };
  const erreurs: string[] = [];
  const dateDebut = suivi["dateDebut"];
  if (!estDateValide(dateDebut)) erreurs.push("suivi.dateDebut : date AAAA-MM-JJ attendue");

  const journal = suivi["journal"];
  if (!Array.isArray(journal)) {
    erreurs.push("suivi.journal : liste attendue");
  } else {
    const etapes = indexerEtapes(plan.valeur);
    const notions = new Set(etapes.flatMap((x) => x.etape.notions));
    let precedent = "";
    journal.forEach((e, i) => {
      const chemin = `suivi.journal[${i}]`;
      const erreur = erreurEvenement(e, etapes.length, notions);
      if (erreur) return erreurs.push(`${chemin} : ${erreur}`);
      const quand = (e as { quand: string }).quand;
      if (estDateValide(dateDebut) && jourDe(quand) < dateDebut) erreurs.push(`${chemin} : avant le départ`);
      if (quand < precedent) erreurs.push(`${chemin} : hors de l'ordre chronologique`);
      precedent = quand;
    });
    if (erreurs.length === 0) erreurs.push(...erreursSequence(journal as Evenement[], etapes));
  }
  erreurs.push(...erreursReglages(donnees["reglages"]));

  if (erreurs.length > 0) return { ok: false, erreur: erreurs };
  return {
    ok: true,
    valeur: {
      suivi: { plan: plan.valeur, dateDebut: dateDebut as string, journal: journal as Evenement[] },
      reglages: donnees["reglages"] as Reglages,
    },
  };
}
