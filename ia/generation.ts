import { assembler, construirePrompt, verifier } from "../outils/plan/commandes.js";
import type { CodeErreur, DemandePlan, ParcoursPasse, ReponseGeneration } from "./contrat.js";
import { MODELE_PROMPT } from "./modele-prompt.js";

/**
 * Génération d'un plan par l'IA (lot 3, docs/spec-plan-ia.md) : construit le prompt du lot P
 * à partir du diagnostic, appelle le fournisseur, tire le fichier de plan de la réponse, le
 * vérifie comme l'outil `npm run plan -- verifier --brouillon`, et redemande une fois une
 * version corrigée si le plan est refusé. Aucune entrée-sortie ici : le fournisseur est passé
 * en paramètre, ce qui permet de tout tester avec un faux fournisseur.
 */

export interface MessageIA {
  role: "system" | "user" | "assistant";
  content: string;
}

export type SortieFournisseur =
  /** `coupee` : la réponse a atteint la limite de longueur avant la fin. */
  | { ok: true; texte: string; coupee: boolean }
  | { ok: false; raison: "acces" | "quota" | "indisponible" | "trop_long" | "reponse"; detail: string };

/** Un service d'IA qui sait répondre à une conversation par un objet JSON. */
export interface Fournisseur {
  nom: string;
  completer(messages: MessageIA[], signal?: AbortSignal): Promise<SortieFournisseur>;
}

/** Consigne système, courte : tout le reste est dans le prompt du lot P. */
export const SYSTEME =
  "Tu écris des plans de progression pour l'application Shuhari. Tu réponds toujours par un seul objet JSON valide, sans texte autour.";

/** Erreurs du programme renvoyées à l'IA pour correction, au plus. */
export const ERREURS_POUR_CORRECTION = 25;

export interface OptionsGeneration {
  /** Appels au fournisseur au plus : 1 = pas de correction. 2 par défaut. */
  essais?: number;
  signal?: AbortSignal;
  /** Temps total permis, en millisecondes ; une correction n'est tentée que s'il en reste plus de la moitié. */
  dureeMax?: number;
  /** Horloge, en millisecondes ; `Date.now` par défaut. */
  maintenant?: () => number;
}

/** Les entrées du prompt du lot P, à partir du diagnostic. La remarque d'une nouvelle version va avec les contraintes. */
export function entreesDuPrompt(d: DemandePlan) {
  const contraintes = [d.contraintes, d.remarque ? `Par rapport à une version précédente, la personne demande : ${d.remarque}` : undefined]
    .filter((x): x is string => x !== undefined)
    .join(" ");
  return {
    objectif: d.objectif,
    date: d.date_cible,
    echeance: d.echeance,
    rythme: d.seances_par_semaine,
    duree: d.duree_seance,
    depart: d.depart,
    ...(d.niveau !== undefined ? { niveau: d.niveau } : {}),
    ...(contraintes !== "" ? { contraintes } : {}),
    ...(d.motivation !== undefined ? { motivation: d.motivation } : {}),
    ...(d.niveau_vise !== undefined ? { niveau_vise: d.niveau_vise } : {}),
  };
}

const ISSUES: Record<ParcoursPasse["issue"], string> = { en_cours: "en cours", termine: "terminé", arrete: "arrêté" };
const virgule = (n: number) => String(n).replace(".", ",");

/**
 * Lot R4 (docs/spec-ressources-et-profil.md, section 7.1) : la section ajoutée au prompt quand
 * la personne a coché des parcours. Chaîne vide sans historique.
 */
export function sectionHistorique(h: readonly ParcoursPasse[] | undefined): string {
  if (!h || h.length === 0) return "";
  const lignes = h.map((p) => {
    const morceaux = [
      `- « ${p.objectif} » (${ISSUES[p.issue]})`,
      p.niveau_declare ? `  - Niveau déclaré au départ : ${p.niveau_declare}` : null,
      `  - Compétences validées : ${p.competences_validees.length > 0 ? p.competences_validees.join(" ; ") : "aucune"}`,
      p.notions_validees.length > 0 ? `  - Notions validées : ${p.notions_validees.join(", ")}` : null,
      p.competences_non_validees.length > 0 ? `  - Compétences non validées : ${p.competences_non_validees.join(" ; ")}` : null,
      `  - Rythme : ${virgule(p.rythme_tenu)} séances par semaine tenues sur ${p.rythme_demande} prévues`,
    ];
    return morceaux.filter((x): x is string => x !== null).join("\n");
  });
  return [
    "",
    "# Ce que la personne a déjà fait",
    "",
    "Mesuré par l'application, sur ses parcours précédents :",
    "",
    ...lignes,
    "",
    "Trois règles en plus :",
    "",
    "1. Ne refais pas une compétence validée : au plus une séance de rappel au début de l'étape qui s'en sert.",
    "2. Pars du niveau prouvé par les compétences validées plutôt que du niveau déclaré, quand les deux diffèrent.",
    "3. Une compétence non validée d'un parcours arrêté peut être reprise, mais autrement (autre angle, autres exercices).",
    "",
  ].join("\n");
}

/** Message qui renvoie à l'IA les erreurs du programme de vérification. */
export function messageCorrection(erreurs: readonly string[]): string {
  const liste = erreurs.slice(0, ERREURS_POUR_CORRECTION).map((e) => `- ${e}`);
  const reste = erreurs.length - liste.length;
  if (reste > 0) liste.push(`- et ${reste} autres erreurs du même genre`);
  return [
    "Le programme de vérification de Shuhari a refusé ce plan pour ces raisons :",
    ...liste,
    "",
    "Corrige ces points en gardant les mêmes règles et le même format, et renvoie l'objet JSON complet { \"plan\": …, \"catalogue\": … }, sans texte autour.",
  ].join("\n");
}

/** Après une réponse coupée par la limite de longueur. */
export const RACCOURCIR =
  "Ta réponse précédente a été coupée avant la fin. Renvoie un plan plus court qui respecte les mêmes règles : moins d'étapes, deux questions par notion, sans évaluations de départ et finale. Un seul objet JSON, sans texte autour.";

const echec = (code: CodeErreur, message: string): ReponseGeneration => ({ ok: false, code, message });

const RAISONS: Record<Exclude<SortieFournisseur, { ok: true }>["raison"], CodeErreur> = {
  acces: "service_indisponible",
  quota: "quota",
  indisponible: "service_indisponible",
  trop_long: "trop_long",
  reponse: "service_indisponible",
};

/**
 * Pour trouver la faute d'une réponse illisible sans la relire : sa longueur, l'erreur de
 * `JSON.parse` sur le texte du premier « { » au dernier « } », et quelques caractères autour.
 * Vide si ce texte se lit (la faute est alors ailleurs que dans la syntaxe).
 */
export function diagnosticJson(texte: string): string {
  const debut = texte.indexOf("{");
  const fin = texte.lastIndexOf("}");
  const objet = debut !== -1 && fin > debut ? texte.slice(debut, fin + 1) : texte;
  let message: string;
  try {
    JSON.parse(objet);
    return "";
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  const m = /position (\d+)/.exec(message);
  const lieu = m ? Number(m[1]) : -1;
  const autour = (a: number, b: number) => objet.slice(Math.max(0, a), b).replace(/\s+/g, " ");
  const extrait = lieu >= 0 ? ` ; près de « ${autour(lieu - 40, lieu + 40)} »` : "";
  return ` [${texte.length} caractères ; ${message.slice(0, 120)}${extrait} ; début « ${autour(0, 40)} » ; fin « ${autour(objet.length - 40, objet.length)} »]`;
}

/**
 * Avertissements renvoyés à l'IA pour correction tant qu'il reste un essai : un plan dont le
 * nombre de séances ne suit pas le rythme demandé trahit la demande (premier essai réel, 17/12 :
 * 12 séances en 8 semaines pour 3 par semaine). Au dernier essai, le plan passe avec l'avertissement.
 */
export const A_CORRIGER = ["plan.rythme.seances_par_semaine :"] as const;

type Examen =
  | { ok: true; fichier: unknown; avertissements: string[]; aCorriger: string[] }
  | { ok: false; erreurs: string[] };

/** Résultat d'une réponse de l'IA : le fichier s'il passe, sinon les erreurs à lui renvoyer. */
function examiner(texte: string, d: DemandePlan): Examen {
  const a = assembler(texte, d.depart);
  if (!a.ok) return { ok: false, erreurs: [a.erreur + diagnosticJson(texte)] };
  const v = verifier(a.valeur, { brouillon: true });
  if (v.bloquantes.length > 0 || v.fichier === null) return { ok: false, erreurs: v.bloquantes };
  // Les liens ne sont pas encore ouverts par une personne : c'est dit à l'écran, pas répété ici.
  const avertissements = v.avertissements.filter((x) => !x.includes(".verifie_le :"));
  const aCorriger = avertissements.filter((x) => A_CORRIGER.some((debut) => x.startsWith(debut)));
  return { ok: true, fichier: v.fichier, avertissements, aCorriger };
}

/** Génère un plan à partir d'une demande déjà vérifiée par `validerDemande`. */
/** Place la section de l'historique juste avant « # Ta réponse », ou à la fin. */
export function avecHistorique(prompt: string, h: readonly ParcoursPasse[] | undefined): string {
  const section = sectionHistorique(h);
  if (section === "") return prompt;
  const i = prompt.lastIndexOf("# Ta réponse");
  return i < 0 ? `${prompt}\n${section}` : `${prompt.slice(0, i)}${section.trimStart()}\n${prompt.slice(i)}`;
}

export async function genererPlan(d: DemandePlan, fournisseur: Fournisseur, options: OptionsGeneration = {}): Promise<ReponseGeneration> {
  const essais = Math.max(1, options.essais ?? 2);
  const horloge = options.maintenant ?? Date.now;
  const debut = horloge();
  const prompt = construirePrompt(MODELE_PROMPT, entreesDuPrompt(d));
  if (!prompt.ok) return echec("demande_invalide", prompt.erreur);

  const messages: MessageIA[] = [
    { role: "system", content: SYSTEME },
    { role: "user", content: avecHistorique(prompt.valeur, d.historique) },
  ];
  let derniereErreur: string[] = [];
  /** Plan valide gardé en réserve quand on demande une correction du rythme : rendu si la correction échoue. */
  let reserve: { fichier: unknown; avertissements: string[] } | null = null;
  for (let essai = 1; essai <= essais; essai += 1) {
    if (essai > 1 && options.dureeMax !== undefined && horloge() - debut > options.dureeMax / 2) break;
    const sortie = await fournisseur.completer(messages, options.signal);
    if (!sortie.ok) return reserve !== null ? { ok: true, ...reserve } : echec(RAISONS[sortie.raison], sortie.detail);
    if (sortie.coupee) {
      derniereErreur = ["la réponse a été coupée avant la fin : le plan est trop long"];
      // On repart du prompt seul : la réponse coupée est trop longue pour être renvoyée.
      messages.splice(2, messages.length - 2, { role: "user", content: RACCOURCIR });
      continue;
    }
    if (sortie.texte.trim() === "") {
      derniereErreur = ["réponse vide"];
      continue;
    }
    const r = examiner(sortie.texte, d);
    if (r.ok && (r.aCorriger.length === 0 || essai === essais)) return { ok: true, fichier: r.fichier, avertissements: r.avertissements };
    const erreurs = r.ok ? r.aCorriger : r.erreurs;
    if (r.ok) reserve = { fichier: r.fichier, avertissements: r.avertissements };
    derniereErreur = erreurs;
    messages.push({ role: "assistant", content: sortie.texte }, { role: "user", content: messageCorrection(erreurs) });
  }
  if (reserve !== null) return { ok: true, ...reserve };
  return echec("plan_refuse", derniereErreur.slice(0, 3).join(" ; "));
}
