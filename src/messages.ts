import { type DateJour, type Instant, ecartJours, estHeureValide, heureDe, jourDe } from "./dates.js";
import { type Etat, calculerEtat } from "./etat.js";
import { estReaction } from "./journal.js";
import { indexerEtapes } from "./plan.js";
import { rythmeNecessaire } from "./replanification.js";
import { revisionsDues } from "./revisions.js";
import { SEUILS } from "./seuils.js";
import type { CleMessage, Registre, Reglages, Suivi, Ton } from "./types.js";

/**
 * Choix des messages du compagnon. Les textes sont externalisés (fichier de
 * messages par langue) : le moteur choisit une clé, un ton et une formulation,
 * puis remplit les variables entre accolades. Le registre sobre (repère en
 * cercle) a une seule série de formulations, factuelles, sans « je ».
 */
export type TextesMessages = Record<CleMessage, Record<Ton | "sobre", string[]>>;

export interface MessageChoisi {
  cle: CleMessage;
  ton: Ton;
  registre: Registre;
  variante: number;
  texte: string;
}

type Variables = Record<string, string>;

/**
 * Lot J6 : filtre des messages permis, fourni par l'application (réglages par catégorie).
 * Un message refusé est passé : le candidat suivant est essayé ce jour-là. `suivi` est le
 * suivi simulé au moment du choix (les messages déjà programmés y sont notés).
 */
export type FiltreMessage = (cle: CleMessage, quand: Instant, suivi: Suivi) => boolean;

export function pluriel(n: number, mot: string): string {
  if (mot === "mois") return `${n} mois`;
  return `${n} ${mot}${Math.abs(n) > 1 ? "s" : ""}`;
}

export function dureeEnMots(jours: number): string {
  if (jours < 14) return pluriel(jours, "jour");
  if (jours < 60) return pluriel(Math.round(jours / 7), "semaine");
  return pluriel(Math.round(jours / 30), "mois");
}

export function estDansPlage(maintenant: Instant, plage: Reglages["plage"]): boolean {
  if (!estHeureValide(plage.debut) || !estHeureValide(plage.fin)) return false;
  const heure = heureDe(maintenant);
  return plage.debut <= plage.fin
    ? heure >= plage.debut && heure <= plage.fin
    : heure >= plage.debut || heure <= plage.fin;
}

/** Le ton exigeant cède la place au ton encourageant après une longue absence. */
export function tonEffectif(reglages: Reglages, etat: Etat): Ton {
  return etat.joursSansActivite >= SEUILS.joursAbsenceTonEncourageant ? "encourageant" : reglages.ton;
}

function remplir(modele: string, variables: Variables): string | null {
  let manquante = false;
  const texte = modele.replace(/\{(\w+)\}/g, (_, nom: string) => {
    const valeur = variables[nom];
    if (valeur === undefined) {
      manquante = true;
      return "";
    }
    return valeur;
  });
  return manquante ? null : texte;
}

/** Choisit une formulation remplissable, jamais la même que la dernière utilisée pour cette clé. */
function formuler(
  suivi: Suivi,
  cle: CleMessage,
  ton: Ton,
  registre: Registre,
  variables: Variables,
  textes: TextesMessages,
): MessageChoisi | null {
  const modeles = textes[cle][registre === "sobre" ? "sobre" : ton];
  const derniere = [...suivi.journal].reverse().find((e) => e.type === "message" && e.cle === cle);
  const precedente = derniere?.type === "message" ? derniere.variante : -1;
  for (let pas = 1; pas <= modeles.length; pas += 1) {
    const variante = (precedente + pas) % modeles.length;
    if (variante === precedente && modeles.length > 1) continue;
    const texte = remplir(modeles[variante] ?? "", variables);
    if (texte !== null) return { cle, ton, registre, variante, texte };
  }
  return null;
}

function variablesDeBase(etat: Etat, reglages: Reglages): Variables {
  const v: Variables = { jours: pluriel(etat.joursSansActivite, "jour") };
  if (etat.joursAttenteCompagnon >= 1) v["attente"] = pluriel(etat.joursAttenteCompagnon, "jour");
  if (etat.ecart > 0) v["ecart"] = pluriel(etat.ecart, "séance");
  if (etat.ecart < 0) v["avance"] = pluriel(-etat.ecart, "séance");
  if (etat.etapeCourante) {
    v["etape"] = etat.etapeCourante.etape.titre;
    v["jalon"] = String(etat.etapeCourante.index + 1);
    v["restantes"] = pluriel(Math.max(0, etat.etapeCourante.fin - etat.seancesUtilisateur), "séance");
  }
  if (reglages.motivation?.trim()) v["motivation"] = reglages.motivation.trim();
  return v;
}

/** Le compagnon peut signaler une séance difficile au plus une fois par étape, sans prétendre l'avoir vécue. */
function seanceDifficilePossible(suivi: Suivi, etat: Etat): boolean {
  if (!etat.etapeCourante || etat.seancesCompagnon <= etat.etapeCourante.debut) return false;
  const debutEtape = [...suivi.journal].reverse().find((e) => e.type === "epreuve" && e.reussie)?.quand ?? "";
  return !suivi.journal.some((e) => e.type === "message" && e.cle === "seance_difficile" && e.quand > debutEtape);
}

/**
 * Message du jour, ou null s'il ne faut rien envoyer.
 * Règles : un message par jour au plus, dans la plage horaire ; après 3
 * messages sans réaction, un message tous les 3 jours ; priorité à l'épreuve
 * disponible, puis à l'absence et au retard, puis aux révisions dues.
 * `filtre` (lot J6) : les messages qu'il refuse sont passés.
 */
export function choisirMessageDuJour(
  suivi: Suivi,
  reglages: Reglages,
  maintenant: Instant,
  textes: TextesMessages,
  filtre?: FiltreMessage,
): MessageChoisi | null {
  const aujourdhui: DateJour = jourDe(maintenant);
  if (!estDansPlage(maintenant, reglages.plage)) return null;

  const messages = suivi.journal.filter((e) => e.type === "message");
  const dernierMessage = messages[messages.length - 1];
  if (dernierMessage && jourDe(dernierMessage.quand) === aujourdhui) return null;

  const derniereReaction = [...suivi.journal].reverse().find(estReaction)?.quand ?? "";
  const sansReaction = messages.filter((m) => m.quand > derniereReaction).length;
  if (
    sansReaction >= SEUILS.messagesSansReaction &&
    dernierMessage &&
    ecartJours(jourDe(dernierMessage.quand), aujourdhui) < SEUILS.intervalleApresSilenceJours
  ) {
    return null;
  }

  const etat = calculerEtat(suivi, aujourdhui);
  if (etat.termine) return null;
  const ton = tonEffectif(reglages, etat);
  const registre = reglages.registre ?? "personnage";
  const v = variablesDeBase(etat, reglages);
  const essayer = (cle: CleMessage, extra: Variables = {}) =>
    filtre && !filtre(cle, maintenant, suivi) ? null : formuler(suivi, cle, ton, registre, { ...v, ...extra }, textes);
  const proposerReplanification = () => {
    if (suivi.plan.echeance !== "fixe") return essayer("replanification");
    const rythme = rythmeNecessaire(suivi, aujourdhui);
    return essayer("replanification_date_fixe", rythme ? { rythme: pluriel(rythme.seancesParSemaine, "séance") } : {});
  };

  const candidats: (() => MessageChoisi | null)[] = [
    () => (etat.situation === "epreuve_disponible" ? essayer("epreuve_disponible") : null),
    () => (etat.situation === "absence" ? essayer("absence") : null),
    () => (etat.replanificationProposee ? proposerReplanification() : null),
    () => (etat.situation === "attend" ? essayer("attend") : null),
    () => (etat.situation === "retard" ? essayer("retard") : null),
    () => {
      const carte = revisionsDues(suivi, aujourdhui)[0];
      if (!carte) return null;
      return essayer("revision", { notion: carte.notion, depuis: dureeEnMots(ecartJours(carte.derniere, aujourdhui)) });
    },
    () => {
      if (etat.situation !== "ensemble" && etat.situation !== "en_avance") return null;
      return seanceDifficilePossible(suivi, etat) ? essayer("seance_difficile") : null;
    },
    () => {
      // Pas de relance si l'utilisateur a déjà fait sa séance aujourd'hui.
      const seanceDuJour = suivi.journal.some((e) => e.type === "seance" && jourDe(e.quand) === aujourdhui);
      if (seanceDuJour) return null;
      if (etat.situation === "en_avance") return essayer("en_avance");
      if (etat.situation === "ensemble") return essayer("ensemble");
      return null;
    },
  ];
  for (const candidat of candidats) {
    const message = candidat();
    if (message) return message;
  }
  return null;
}

/** Réaction du compagnon juste après une tentative d'épreuve (dernier événement « epreuve » du journal). */
export function messageApresEpreuve(
  suivi: Suivi,
  reglages: Reglages,
  notionsARevoir: readonly string[],
  aujourdhui: DateJour,
  textes: TextesMessages,
): MessageChoisi | null {
  const tentative = [...suivi.journal].reverse().find((e) => e.type === "epreuve");
  if (tentative?.type !== "epreuve") return null;
  const etape = indexerEtapes(suivi.plan)[tentative.etape];
  if (!etape) return null;
  const etat = calculerEtat(suivi, aujourdhui);
  const variables: Variables = {
    ...variablesDeBase(etat, reglages),
    jalon: String(tentative.etape + 1),
    etape: etape.etape.titre,
    notion: notionsARevoir[0] ?? etape.etape.notions[0] ?? "",
  };
  return formuler(
    suivi,
    tentative.reussie ? "epreuve_reussie" : "epreuve_echouee",
    tonEffectif(reglages, etat),
    reglages.registre ?? "personnage",
    variables,
    textes,
  );
}
