import { type DateJour, type Resultat, estDateValide } from "../src/index.js";
import type { CodeErreur } from "./contrat.js";
import type { Fournisseur, MessageIA, SortieFournisseur } from "./generation.js";

/**
 * Lectures conseillées (lot R2, docs/spec-ressources-et-profil.md, sections 5 et 7) : des
 * livres et des vidéos rangés par niveau, à côté du plan. Ce fichier est partagé par
 * l'application (lecture des lectures stockées ou importées), par la fonction serveur
 * (`POST /lectures`) et par l'outil `npm run lectures:verifier`.
 *
 * Règle : un titre affiché a été confirmé par une source (Open Library, YouTube) ou par une
 * personne. Le titre, l'auteur et l'année montrés sont ceux de la source, jamais ceux que
 * l'IA a écrits. Un candidat non confirmé est écarté, jamais corrigé.
 */

export type FormatLecture = "livre" | "video" | "documentaire";
export type NiveauLecture = "shu" | "ha" | "ri";
export const NIVEAUX_LECTURE: readonly NiveauLecture[] = ["shu", "ha", "ri"];
export const FORMATS_LECTURE: readonly FormatLecture[] = ["livre", "video", "documentaire"];

export type ReferenceLecture = { type: "openlibrary"; oeuvre: string } | { type: "youtube"; video: string };
export type VerifieurLecture = "openlibrary" | "youtube" | "personne";

export interface Lecture {
  id: string;
  format: FormatLecture;
  /** Celui de la source. */
  titre: string;
  /** Ceux de la source : auteurs d'un livre, ou nom de la chaîne d'une vidéo. */
  auteurs: string[];
  /** Première publication d'un livre ; `null` pour une vidéo. */
  annee: number | null;
  niveau: NiveauLecture;
  /** Index de la compétence du plan que la lecture accompagne, s'il y en a une. */
  competence: number | null;
  /** Pourquoi cette lecture, 120 caractères au plus. */
  pourquoi: string;
  reference: ReferenceLecture;
  verifie: { par: VerifieurLecture; le: DateJour };
}

export const LIMITES_LECTURES = {
  parParcours: 12,
  parNiveau: 4,
  pourquoi: 120,
  titre: 300,
  auteurs: 3,
  texteAuteur: 120,
  /** Candidats demandés à l'IA, au plus. */
  candidats: 12,
  /** Demande : compétences, notions par compétence, texte. */
  competences: 8,
  notions: 20,
  texte: 200,
  corps: 16 * 1024,
  /** Temps total permis pour une recherche, en millisecondes. */
  dureeMax: 60_000,
  /** Écart entre deux appels à Open Library sans contact déclaré (1 par seconde). */
  ecartOpenLibrary: 1_000,
} as const;

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const texteCourt = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() !== "" && [...v.trim()].length <= max ? v.trim() : null;

export const RE_OEUVRE = /^OL\d+W$/;
export const RE_VIDEO = /^[A-Za-z0-9_-]{11}$/;

/** Identifiant stable d'une lecture, tiré de sa référence. */
export function idLecture(r: ReferenceLecture): string {
  return r.type === "openlibrary" ? `ol-${r.oeuvre}` : `yt-${r.video}`;
}

function lireReference(v: unknown): ReferenceLecture | null {
  if (!estObjet(v)) return null;
  if (v.type === "openlibrary" && typeof v.oeuvre === "string" && RE_OEUVRE.test(v.oeuvre)) return { type: "openlibrary", oeuvre: v.oeuvre };
  if (v.type === "youtube" && typeof v.video === "string" && RE_VIDEO.test(v.video)) return { type: "youtube", video: v.video };
  return null;
}

/**
 * Lit une lecture ; rend `null` si elle est mal formée, sans vérification, ou si son format ne
 * va pas avec sa référence (un livre vient d'Open Library, une vidéo de YouTube).
 * `competences` : nombre de compétences du plan, pour écarter un index hors du plan.
 */
export function lireLecture(x: unknown, competences?: number): Lecture | null {
  if (!estObjet(x)) return null;
  const format = (FORMATS_LECTURE as readonly unknown[]).includes(x.format) ? (x.format as FormatLecture) : null;
  const niveau = (NIVEAUX_LECTURE as readonly unknown[]).includes(x.niveau) ? (x.niveau as NiveauLecture) : null;
  const titre = texteCourt(x.titre, LIMITES_LECTURES.titre);
  const pourquoi = texteCourt(x.pourquoi, LIMITES_LECTURES.pourquoi);
  const reference = lireReference(x.reference);
  if (!format || !niveau || !titre || !pourquoi || !reference) return null;
  if ((format === "livre") !== (reference.type === "openlibrary")) return null;
  if (!Array.isArray(x.auteurs)) return null;
  const auteurs = x.auteurs.map((a) => texteCourt(a, LIMITES_LECTURES.texteAuteur));
  if (auteurs.some((a) => a === null)) return null;
  const annee = x.annee === null || x.annee === undefined ? null : x.annee;
  if (annee !== null && (typeof annee !== "number" || !Number.isInteger(annee) || annee < 0 || annee > 3000)) return null;
  let competence: number | null = null;
  if (x.competence !== null && x.competence !== undefined) {
    if (typeof x.competence !== "number" || !Number.isInteger(x.competence) || x.competence < 0) return null;
    if (competences !== undefined && x.competence >= competences) return null;
    competence = x.competence;
  }
  const v = x.verifie;
  if (!estObjet(v) || !estDateValide(v.le)) return null;
  if (v.par !== "personne" && v.par !== reference.type) return null;
  const par = v.par as VerifieurLecture;
  return {
    id: idLecture(reference),
    format,
    titre,
    auteurs: (auteurs as string[]).slice(0, LIMITES_LECTURES.auteurs),
    annee: annee as number | null,
    niveau,
    competence,
    pourquoi,
    reference,
    verifie: { par, le: v.le },
  };
}

/**
 * Lit une liste de lectures (fichier de plan, stockage, réponse du serveur) : écarte sans
 * bruit les entrées invalides et les doublons, garde au plus 4 lectures par niveau et 12 en
 * tout, dans l'ordre reçu. Une liste absente ou illisible donne une liste vide : un plan reste
 * utilisable sans lectures.
 */
export function lireLectures(x: unknown, competences?: number): Lecture[] {
  if (!Array.isArray(x)) return [];
  const resultat: Lecture[] = [];
  const vus = new Set<string>();
  const parNiveau: Record<NiveauLecture, number> = { shu: 0, ha: 0, ri: 0 };
  for (const brut of x) {
    if (resultat.length >= LIMITES_LECTURES.parParcours) break;
    const l = lireLecture(brut, competences);
    if (!l || vus.has(l.id) || parNiveau[l.niveau] >= LIMITES_LECTURES.parNiveau) continue;
    vus.add(l.id);
    parNiveau[l.niveau] += 1;
    resultat.push(l);
  }
  return resultat;
}

// ---------------------------------------------------------------------------
// Demande et réponse de `POST /lectures`
// ---------------------------------------------------------------------------

export interface DemandeLectures {
  objectif: string;
  niveau?: string;
  langue: "fr";
  competences: { titre: string; notions: string[] }[];
}

export type ReponseLectures = { ok: true; lectures: Lecture[]; ecartees: number } | { ok: false; code: CodeErreur; message: string };

/** Vérifie une demande de lectures ; rend la demande nettoyée. */
export function validerDemandeLectures(x: unknown): Resultat<DemandeLectures, string[]> {
  if (!estObjet(x)) return { ok: false, erreur: ["demande : objet attendu"] };
  const L = LIMITES_LECTURES;
  const erreurs: string[] = [];
  const objectif = texteCourt(x.objectif, L.texte);
  if (!objectif) erreurs.push(`objectif : texte de ${L.texte} caractères au plus attendu`);
  let niveau: string | undefined;
  if (x.niveau !== undefined && x.niveau !== null && x.niveau !== "") {
    niveau = texteCourt(x.niveau, L.texte) ?? undefined;
    if (niveau === undefined) erreurs.push(`niveau : texte de ${L.texte} caractères au plus attendu`);
  }
  if (x.langue !== undefined && x.langue !== "fr") erreurs.push("langue : « fr » attendu");
  const competences: DemandeLectures["competences"] = [];
  if (!Array.isArray(x.competences) || x.competences.length === 0 || x.competences.length > L.competences) {
    erreurs.push(`competences : liste de 1 à ${L.competences} compétences attendue`);
  } else {
    x.competences.forEach((c, i) => {
      const titre = estObjet(c) ? texteCourt(c.titre, L.texte) : null;
      const notions = estObjet(c) && Array.isArray(c.notions) ? c.notions.map((n) => texteCourt(n, L.texte)) : null;
      if (!titre || !notions || notions.length > L.notions || notions.some((n) => n === null)) {
        erreurs.push(`competences[${i}] : titre et notions (${L.notions} au plus, ${L.texte} caractères chacune) attendus`);
      } else competences.push({ titre, notions: notions as string[] });
    });
  }
  if (erreurs.length > 0) return { ok: false, erreur: erreurs };
  return { ok: true, valeur: { objectif: objectif!, ...(niveau ? { niveau } : {}), langue: "fr", competences } };
}

export function lireReponseLectures(x: unknown, competences?: number): ReponseLectures {
  if (estObjet(x) && x.ok === true && Array.isArray(x.lectures)) {
    const ecartees = typeof x.ecartees === "number" && Number.isInteger(x.ecartees) && x.ecartees >= 0 ? x.ecartees : 0;
    return { ok: true, lectures: lireLectures(x.lectures, competences), ecartees };
  }
  if (estObjet(x) && x.ok === false && typeof x.code === "string") {
    return { ok: false, code: x.code as CodeErreur, message: typeof x.message === "string" ? x.message : "" };
  }
  return { ok: false, code: "interne", message: "réponse illisible" };
}

// ---------------------------------------------------------------------------
// Ce que l'IA propose
// ---------------------------------------------------------------------------

/** Un candidat proposé par l'IA, avant vérification. Rien de ce texte n'est montré tel quel, sauf « pourquoi ». */
export interface Candidat {
  format: FormatLecture;
  titre: string;
  /** Livre : l'auteur, tel que l'IA l'écrit. */
  auteur?: string;
  /** Vidéo : l'identifiant YouTube, tiré de l'adresse donnée. */
  video?: string;
  niveau: NiveauLecture;
  competence: number | null;
  pourquoi: string;
}

/** Identifiant d'une vidéo YouTube, depuis une adresse (watch, youtu.be, embed, shorts) ou l'identifiant seul. */
export function idVideoYoutube(adresse: string): string | null {
  const t = adresse.trim();
  if (RE_VIDEO.test(t)) return t;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return null;
  }
  const hote = u.hostname.replace(/^(www\.|m\.)/, "");
  let id: string | null = null;
  if (hote === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
  else if (hote === "youtube.com" || hote === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname);
      id = m ? m[1]! : null;
    }
  }
  return id && RE_VIDEO.test(id) ? id : null;
}

/**
 * Un candidat, depuis une proposition de l'IA (`titre`, `auteur` ou `video`) ou depuis une
 * lecture déjà écrite (`auteurs`, `reference`), pour la vérifier de nouveau. `null` s'il est
 * incomplet.
 */
export function candidatDepuis(c: unknown, competences: number): Candidat | null {
  if (!estObjet(c)) return null;
  const format = (FORMATS_LECTURE as readonly unknown[]).includes(c.format) ? (c.format as FormatLecture) : null;
  const niveau = (NIVEAUX_LECTURE as readonly unknown[]).includes(c.niveau) ? (c.niveau as NiveauLecture) : null;
  const titre = texteCourt(c.titre, LIMITES_LECTURES.titre);
  const pourquoi = typeof c.pourquoi === "string" ? c.pourquoi.trim() : "";
  if (!format || !niveau || !titre || pourquoi === "") return null;
  const competence =
    typeof c.competence === "number" && Number.isInteger(c.competence) && c.competence >= 0 && c.competence < competences ? c.competence : null;
  const base = { format, titre, niveau, competence, pourquoi: couper(pourquoi, LIMITES_LECTURES.pourquoi) };
  const reference = estObjet(c.reference) ? c.reference : {};
  if (format === "livre") {
    const premier = Array.isArray(c.auteurs) ? c.auteurs[0] : undefined;
    const auteur = texteCourt(c.auteur ?? premier, LIMITES_LECTURES.texteAuteur);
    return auteur ? { ...base, auteur } : null;
  }
  const adresse = typeof c.video === "string" ? c.video : typeof reference.video === "string" ? reference.video : null;
  const video = adresse ? idVideoYoutube(adresse) : null;
  return video ? { ...base, video } : null;
}

/** Lit la réponse de l'IA : `{ "lectures": [...] }`. Garde les candidats bien formés, 12 au plus. */
export function lireCandidats(texte: string, competences: number): Candidat[] {
  const debut = texte.indexOf("{");
  const fin = texte.lastIndexOf("}");
  if (debut === -1 || fin <= debut) return [];
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte.slice(debut, fin + 1));
  } catch {
    return [];
  }
  const liste = estObjet(donnees) && Array.isArray(donnees.lectures) ? donnees.lectures : [];
  return liste
    .map((c) => candidatDepuis(c, competences))
    .filter((c): c is Candidat => c !== null)
    .slice(0, LIMITES_LECTURES.candidats);
}

/** Coupe un texte à `max` caractères, au dernier mot entier, avec « … ». */
export function couper(t: string, max: number): string {
  const c = [...t];
  if (c.length <= max) return t;
  const debut = c.slice(0, max - 1).join("");
  const espace = debut.lastIndexOf(" ");
  return `${(espace > max / 2 ? debut.slice(0, espace) : debut).trimEnd()}…`;
}

export const SYSTEME_LECTURES =
  "Tu conseilles des livres et des vidéos pour l'application Shuhari. Tu réponds toujours par un seul objet JSON valide, sans texte autour.";

/** Le prompt de la recherche de lectures, construit par le serveur à partir de la demande. */
export function promptLectures(d: DemandeLectures): string {
  const competences = d.competences
    .map((c, i) => `${i}. ${c.titre}${c.notions.length > 0 ? ` (notions : ${c.notions.join(", ")})` : ""}`)
    .join("\n");
  return [
    "Une personne suit un parcours d'apprentissage dans Shuhari. Propose-lui des lectures pour aller plus loin, à son rythme, en dehors des séances.",
    "",
    `Objectif : ${d.objectif}`,
    ...(d.niveau ? [`Niveau de départ déclaré : ${d.niveau}`] : []),
    "Compétences du parcours (index, titre, notions) :",
    competences,
    "",
    "# Les règles",
    "",
    `1. Au plus ${LIMITES_LECTURES.candidats} propositions : des livres (\"livre\"), des vidéos (\"video\") ou des documentaires (\"documentaire\").`,
    "2. N'indique que des œuvres connues dont tu es certain qu'elles existent. Chaque proposition sera vérifiée dans Open Library (livres) ou sur YouTube (vidéos) ; une proposition inventée ou mal écrite est écartée.",
    "3. Livre : le titre exact de l'édition la plus connue, et le nom de l'auteur principal. En français de préférence, sinon en anglais.",
    "4. Vidéo ou documentaire : l'adresse YouTube complète (https://www.youtube.com/watch?v=…) d'une vidéo publique d'une chaîne reconnue. N'en donne aucune dont tu n'as pas l'adresse exacte.",
    "5. Niveau : \"shu\" pour commencer (vulgarisation, premières bases), \"ha\" pour approfondir, \"ri\" pour aller plus loin (référence, ouvrage exigeant). Au plus 4 par niveau, et au moins une proposition par niveau si possible.",
    "6. Compétence : l'index de la compétence que la lecture accompagne, ou null si elle porte sur tout le parcours.",
    `7. Pourquoi : une phrase de ${LIMITES_LECTURES.pourquoi} caractères au plus, en français, tutoiement, qui dit ce que la lecture apporte. Pas de lien d'achat, pas de prix.`,
    "",
    "# Le format exact",
    "",
    '{ "lectures": [ { "format": "livre", "titre": "…", "auteur": "…", "niveau": "shu", "competence": 0, "pourquoi": "…" },',
    '                { "format": "video", "titre": "…", "video": "https://www.youtube.com/watch?v=…", "niveau": "ha", "competence": null, "pourquoi": "…" } ] }',
    "",
    "Réponds avec ce seul objet JSON, sans texte ni commentaire autour.",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Vérification par les sources
// ---------------------------------------------------------------------------

/** Mots sans contenu, retirés avant de comparer deux titres (français et anglais). */
const MOTS_VIDES = new Set(
  (
    "le la les l un une des de du d au aux a à et ou en dans par pour sur sous avec sans ce cette ces son sa ses leur leurs " +
    "mon ma mes ton ta tes qui que quoi dont the an of and or to in on for with by at from into your you is are how what"
  ).split(" "),
);

/** Mots trop généraux pour dire qu'une vidéo parle du sujet. */
const MOTS_GENERAUX = new Set(
  (
    "apprendre comprendre savoir faire ecrire lire premiers premieres premier premiere bases base debutant debutants " +
    "cours introduction initiation guide notions niveau parcours mener utiliser pratique pratiquer exercices exercice " +
    "video videos complet complete partie learn learning beginner beginners course tutorial basics"
  ).split(" "),
);

/** Minuscules, sans accents ni ponctuation. */
export function normaliser(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Mots significatifs d'un texte : normalisés, sans les mots vides ni les lettres seules. */
export function motsSignificatifs(t: string): string[] {
  return normaliser(t)
    .split(" ")
    .filter((m) => m.length > 1 && !MOTS_VIDES.has(m));
}

/** Un titre trouvé est proche du titre demandé : 80 % au moins des mots significatifs demandés y sont. */
export function titreProche(demande: string, trouve: string): boolean {
  const voulus = [...new Set(motsSignificatifs(demande))];
  if (voulus.length === 0) return false;
  const presents = new Set(motsSignificatifs(trouve));
  return voulus.filter((m) => presents.has(m)).length / voulus.length >= 0.8;
}

/** Le nom de famille de l'auteur demandé (son dernier mot) figure parmi les auteurs trouvés. */
export function auteurCorrespond(demande: string, trouves: readonly string[]): boolean {
  const mots = motsSignificatifs(demande);
  const nom = mots[mots.length - 1];
  if (!nom) return false;
  return trouves.some((a) => motsSignificatifs(a).includes(nom));
}

/** Mots du sujet du parcours qu'un titre de vidéo doit contenir (au moins un). */
export function motsDuSujet(d: Pick<DemandeLectures, "objectif" | "competences">): string[] {
  const textes = [d.objectif, ...d.competences.flatMap((c) => [c.titre, ...c.notions])];
  return [...new Set(textes.flatMap(motsSignificatifs).filter((m) => m.length > 2 && !MOTS_GENERAUX.has(m)))];
}

export function videoSurLeSujet(titreVideo: string, sujet: readonly string[]): boolean {
  const mots = new Set(motsSignificatifs(titreVideo));
  return sujet.some((m) => mots.has(m));
}

export const ADRESSE_OPEN_LIBRARY = "https://openlibrary.org/search.json";
export const ADRESSE_OEMBED = "https://www.youtube.com/oembed";
/** Sans contact (R-D10) : Open Library compte alors 1 requête par seconde. */
export const AGENT_UTILISATEUR = "Shuhari/1.0 (application d'apprentissage)";

export function adresseOpenLibrary(titre: string, auteur: string): string {
  const q = new URLSearchParams({ title: titre, author: auteur, fields: "key,title,author_name,first_publish_year", limit: "3" });
  return `${ADRESSE_OPEN_LIBRARY}?${q.toString()}`;
}

export function adresseOembed(video: string): string {
  const q = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${video}`, format: "json" });
  return `${ADRESSE_OEMBED}?${q.toString()}`;
}

export interface DependancesVerification {
  fetch: typeof fetch;
  aujourdhui: DateJour;
  /** Attente entre deux appels à Open Library ; `setTimeout` par défaut. */
  attendre?: (ms: number) => Promise<void>;
  /** Horloge, en millisecondes ; `Date.now` par défaut. */
  maintenant?: () => number;
  signal?: AbortSignal;
}

async function lireJson(deps: DependancesVerification, adresse: string): Promise<unknown | null> {
  try {
    const r = await deps.fetch(adresse, {
      headers: { "User-Agent": AGENT_UTILISATEUR, Accept: "application/json" },
      ...(deps.signal ? { signal: deps.signal } : {}),
    });
    if (r.status !== 200) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/** Vérifie un livre dans Open Library ; rend la lecture avec les données de la source, ou `null`. */
export async function verifierLivre(c: Candidat, deps: DependancesVerification): Promise<Lecture | null> {
  if (c.format !== "livre" || !c.auteur) return null;
  const corps = await lireJson(deps, adresseOpenLibrary(c.titre, c.auteur));
  const docs = estObjet(corps) && Array.isArray(corps.docs) ? corps.docs : [];
  for (const doc of docs) {
    if (!estObjet(doc) || typeof doc.title !== "string" || typeof doc.key !== "string") continue;
    const auteurs = Array.isArray(doc.author_name) ? doc.author_name.filter((a): a is string => typeof a === "string") : [];
    const oeuvre = doc.key.replace(/^\/works\//, "");
    if (!RE_OEUVRE.test(oeuvre) || !titreProche(c.titre, doc.title) || !auteurCorrespond(c.auteur, auteurs)) continue;
    const annee = typeof doc.first_publish_year === "number" && Number.isInteger(doc.first_publish_year) ? doc.first_publish_year : null;
    const reference: ReferenceLecture = { type: "openlibrary", oeuvre };
    return {
      id: idLecture(reference),
      format: "livre",
      titre: doc.title.replace(/\s+/g, " ").trim().slice(0, LIMITES_LECTURES.titre),
      auteurs: auteurs.slice(0, LIMITES_LECTURES.auteurs).map((a) => a.slice(0, LIMITES_LECTURES.texteAuteur)),
      annee,
      niveau: c.niveau,
      competence: c.competence,
      pourquoi: c.pourquoi,
      reference,
      verifie: { par: "openlibrary", le: deps.aujourdhui },
    };
  }
  return null;
}

/** Vérifie une vidéo par oEmbed : elle existe, est publique, et son titre parle du sujet. */
export async function verifierVideo(c: Candidat, sujet: readonly string[], deps: DependancesVerification): Promise<Lecture | null> {
  if (c.format === "livre" || !c.video) return null;
  const corps = await lireJson(deps, adresseOembed(c.video));
  if (!estObjet(corps) || typeof corps.title !== "string" || corps.title.trim() === "") return null;
  if (!videoSurLeSujet(corps.title, sujet)) return null;
  const chaine = typeof corps.author_name === "string" && corps.author_name.trim() !== "" ? [corps.author_name.trim()] : [];
  const reference: ReferenceLecture = { type: "youtube", video: c.video };
  return {
    id: idLecture(reference),
    format: c.format,
    titre: corps.title.replace(/\s+/g, " ").trim().slice(0, LIMITES_LECTURES.titre),
    auteurs: chaine.map((a) => a.slice(0, LIMITES_LECTURES.texteAuteur)),
    annee: null,
    niveau: c.niveau,
    competence: c.competence,
    pourquoi: c.pourquoi,
    reference,
    verifie: { par: "youtube", le: deps.aujourdhui },
  };
}

const attenteParDefaut = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Vérifie les candidats : les vidéos en parallèle, les livres l'un après l'autre (1 par
 * seconde, règle d'Open Library sans contact). Passé `dureeMax`, plus aucun livre n'est
 * demandé et ce qui est confirmé est rendu. L'ordre des candidats est gardé.
 */
export async function verifierCandidats(
  candidats: readonly Candidat[],
  sujet: readonly string[],
  deps: DependancesVerification,
  dureeMax: number = LIMITES_LECTURES.dureeMax,
): Promise<{ lectures: Lecture[]; ecartees: number; nonConfirmes: Candidat[] }> {
  const horloge = deps.maintenant ?? Date.now;
  const attendre = deps.attendre ?? attenteParDefaut;
  const debut = horloge();
  const trouvees = new Map<Candidat, Lecture | null>();
  const videos = Promise.all(
    candidats.filter((c) => c.format !== "livre").map(async (c) => trouvees.set(c, await verifierVideo(c, sujet, deps))),
  );
  let premier = true;
  for (const c of candidats.filter((x) => x.format === "livre")) {
    if (horloge() - debut + (premier ? 0 : LIMITES_LECTURES.ecartOpenLibrary) > dureeMax) break;
    if (!premier) await attendre(LIMITES_LECTURES.ecartOpenLibrary);
    premier = false;
    trouvees.set(c, await verifierLivre(c, deps));
  }
  await videos;
  const confirmees = candidats.map((c) => trouvees.get(c)).filter((l): l is Lecture => l !== null && l !== undefined);
  const lectures = lireLectures(confirmees);
  const nonConfirmes = candidats.filter((c) => !trouvees.get(c));
  return { lectures, ecartees: candidats.length - lectures.length, nonConfirmes };
}

// ---------------------------------------------------------------------------
// La recherche complète, côté serveur
// ---------------------------------------------------------------------------

export const RAISONS: Record<Exclude<SortieFournisseur, { ok: true }>["raison"], CodeErreur> = {
  acces: "service_indisponible",
  quota: "quota",
  indisponible: "service_indisponible",
  trop_long: "trop_long",
  reponse: "service_indisponible",
};

/** Une demande à l'IA, une seule (pas de second tour), puis la vérification de chaque candidat. */
export async function chercherLectures(
  d: DemandeLectures,
  fournisseur: Fournisseur,
  deps: DependancesVerification & { dureeMax?: number },
): Promise<ReponseLectures> {
  const horloge = deps.maintenant ?? Date.now;
  const debut = horloge();
  const dureeMax = deps.dureeMax ?? LIMITES_LECTURES.dureeMax;
  const messages: MessageIA[] = [
    { role: "system", content: SYSTEME_LECTURES },
    { role: "user", content: promptLectures(d) },
  ];
  const sortie = await fournisseur.completer(messages, deps.signal);
  if (!sortie.ok) return { ok: false, code: RAISONS[sortie.raison], message: sortie.detail };
  const candidats = lireCandidats(sortie.texte, d.competences.length);
  if (candidats.length === 0) return { ok: true, lectures: [], ecartees: 0 };
  const reste = Math.max(0, dureeMax - (horloge() - debut));
  const v = await verifierCandidats(candidats, motsDuSujet(d), deps, reste);
  return { ok: true, lectures: v.lectures, ecartees: v.ecartees };
}
