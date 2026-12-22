import { type MotAPlacer, FAIT_MAX, FAITS_MAX, IDEE_A_PLACER_MAX, MOT_A_PLACER_MAX, MOTS_A_PLACER_MAX } from "../src/index.js";
import type { CodeErreur } from "./contrat.js";
import type { Fournisseur, MessageIA } from "./generation.js";
import { RAISONS } from "./lectures.js";

/**
 * Faits « Le saviez-vous ? » et mots du jour écrits après le plan (22 décembre 2026,
 * docs/spec-notifications.md, section 15) : un appel à part, par lots d'étapes, pour que la
 * génération du plan reste courte. Partagé par l'application et par la fonction serveur
 * (`POST /savoirs`).
 */

/** Ce que chaque étape vise. L'IA peut en rendre moins : mieux vaut cela qu'un fait douteux. */
export const SAVOIRS_VISES = { faits: 10, mots: 5 } as const;

export const LIMITES_SAVOIRS = {
  /** Étapes par appel : au-delà, la réponse serait trop longue à écrire. */
  etapes: 3,
  notions: 20,
  autres: 40,
  texte: 200,
  corps: 32 * 1024,
  /** Temps permis pour un appel, en millisecondes. */
  dureeMax: 100_000,
} as const;

export interface EtapeDemandee {
  titre: string;
  notions: string[];
  /** Les faits et les mots que l'étape a déjà : à compléter, sans les redire. */
  faits: string[];
  mots: string[];
}

export interface DemandeSavoirs {
  objectif: string;
  niveau?: string;
  langue: "fr";
  etapes: EtapeDemandee[];
  /** Titres des autres étapes du parcours, pour que chaque fait reste sur son sujet. */
  autres: string[];
}

export interface SavoirsEtape {
  faits: string[];
  mots: MotAPlacer[];
}

export type ReponseSavoirs = { ok: true; etapes: SavoirsEtape[] } | { ok: false; code: CodeErreur; message: string };

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const texteCourt = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() !== "" && [...v.trim()].length <= max ? v.trim() : null;

/** Deux textes qui ne diffèrent que par la casse, les accents ou la ponctuation sont les mêmes. */
export function cleDe(t: string): string {
  const simple = t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return simple || t.trim().toLowerCase();
}

/** Liste de textes courts, ou `null` si elle est mal formée ou trop longue. */
function textes(v: unknown, combien: number, max: number): string[] | null {
  if (!Array.isArray(v) || v.length > combien) return null;
  const r = v.map((x) => texteCourt(x, max));
  return r.some((x) => x === null) ? null : (r as string[]);
}

export function validerDemandeSavoirs(x: unknown): { ok: true; valeur: DemandeSavoirs } | { ok: false; erreur: string[] } {
  if (!estObjet(x)) return { ok: false, erreur: ["demande : objet attendu"] };
  const L = LIMITES_SAVOIRS;
  const erreurs: string[] = [];
  const objectif = texteCourt(x.objectif, L.texte);
  if (!objectif) erreurs.push(`objectif : texte de ${L.texte} caractères au plus attendu`);
  let niveau: string | undefined;
  if (x.niveau !== undefined && x.niveau !== null && x.niveau !== "") {
    niveau = texteCourt(x.niveau, L.texte) ?? undefined;
    if (niveau === undefined) erreurs.push(`niveau : texte de ${L.texte} caractères au plus attendu`);
  }
  if (x.langue !== undefined && x.langue !== "fr") erreurs.push("langue : « fr » attendu");
  const etapes: EtapeDemandee[] = [];
  if (!Array.isArray(x.etapes) || x.etapes.length === 0 || x.etapes.length > L.etapes) {
    erreurs.push(`etapes : liste de 1 à ${L.etapes} étapes attendue`);
  } else {
    x.etapes.forEach((e, i) => {
      const titre = estObjet(e) ? texteCourt(e.titre, L.texte) : null;
      const notions = estObjet(e) ? textes(e.notions, L.notions, L.texte) : null;
      const faits = estObjet(e) ? textes(e.faits, FAITS_MAX, FAIT_MAX) : null;
      const mots = estObjet(e) ? textes(e.mots, MOTS_A_PLACER_MAX, MOT_A_PLACER_MAX) : null;
      if (!titre || !notions || !faits || !mots) erreurs.push(`etapes[${i}] : titre, notions, faits et mots attendus, dans leurs limites`);
      else etapes.push({ titre, notions, faits, mots });
    });
  }
  const autres = textes(x.autres ?? [], L.autres, L.texte);
  if (!autres) erreurs.push(`autres : ${L.autres} titres au plus attendus`);
  if (erreurs.length > 0) return { ok: false, erreur: erreurs };
  return { ok: true, valeur: { objectif: objectif!, ...(niveau ? { niveau } : {}), langue: "fr", etapes, autres: autres! } };
}

export const SYSTEME_SAVOIRS =
  "Tu écris des faits et des mots pour l'application Shuhari. Tu réponds toujours par un seul objet JSON valide, sans texte autour.";

/** Le prompt, construit par le serveur à partir de la demande. */
export function promptSavoirs(d: DemandeSavoirs): string {
  const etapes = d.etapes.map((e, i) =>
    [
      `${i}. ${e.titre}${e.notions.length > 0 ? ` (notions : ${e.notions.join(", ")})` : ""}`,
      `   à écrire : ${Math.max(0, SAVOIRS_VISES.faits - e.faits.length)} faits, ${Math.max(0, SAVOIRS_VISES.mots - e.mots.length)} mots`,
      ...(e.faits.length > 0 ? [`   faits déjà écrits : ${e.faits.map((f) => `« ${f} »`).join(" ")}`] : []),
      ...(e.mots.length > 0 ? [`   mots déjà écrits : ${e.mots.join(" ; ")}`] : []),
    ].join("\n"),
  );
  return [
    "Une personne suit un parcours d'apprentissage dans Shuhari. Pour chaque étape ci-dessous, écris des faits « Le saviez-vous ? » et des mots à placer dans la journée.",
    "",
    `Objectif : ${d.objectif}`,
    ...(d.niveau ? [`Niveau de départ déclaré : ${d.niveau}`] : []),
    "Étapes à compléter (index, titre, notions) :",
    ...etapes,
    ...(d.autres.length > 0 ? [`Autres étapes du parcours, traitées ailleurs : ${d.autres.join(" ; ")}`] : []),
    "",
    "# Les règles",
    "",
    `1. Faits : courts, surprenants et exacts, liés au sujet de l'étape (une origine, un chiffre, une anecdote vérifiable). Une ou deux phrases de ${FAIT_MAX} caractères au plus, en tutoiement si besoin. Pas de source inventée ni de chiffre approximatif présenté comme exact. Dans le doute sur un fait, n'en mets pas : mieux vaut en rendre moins qu'un seul faux.`,
    "2. Chaque fait n'est montré qu'une fois : tous différents, entre eux, de ceux déjà écrits et d'une étape à l'autre, sans redire la même idée avec d'autres mots.",
    `3. Mots : du vocabulaire de l'étape (${MOT_A_PLACER_MAX} caractères au plus), différents de ceux déjà écrits, chacun avec une idée concrète, légère et faisable en public pour l'utiliser dans la journée (${IDEE_A_PLACER_MAX} caractères au plus), en tutoiement, sans jargon, sans matériel ni écran.`,
    "4. En français, phrases courtes, aucun emoji.",
    "5. Domaines sensibles (santé, droit, finances) : de l'apprentissage, jamais un conseil sur un cas réel.",
    "",
    "# Le format",
    "",
    '{"etapes": [{"etape": 0, "faits": ["…"], "mots": [{"mot": "…", "idee": "…"}]}]}',
    "Un objet par étape à compléter, dans le même ordre.",
  ].join("\n");
}

/** Construit à l'usage : seul le serveur filtre les emojis, et `\p{…}` n'a pas à être lu par l'application. */
const sansEmoji = (t: string): boolean => !new RegExp("\\p{Extended_Pictographic}", "u").test(t);

/**
 * Lit la réponse de l'IA : écarte ce qui est mal formé, trop long, avec un emoji ou déjà dit,
 * et ne garde pas plus que ce qui manquait à l'étape.
 */
export function lireSavoirs(texte: string, d: DemandeSavoirs): SavoirsEtape[] {
  let liste: unknown[] = [];
  const debut = texte.indexOf("{");
  const fin = texte.lastIndexOf("}");
  if (debut !== -1 && fin > debut) {
    try {
      const x: unknown = JSON.parse(texte.slice(debut, fin + 1));
      if (estObjet(x) && Array.isArray(x.etapes)) liste = x.etapes;
    } catch {
      // Réponse illisible : rien à garder.
    }
  }
  const faitsDits = new Set(d.etapes.flatMap((e) => e.faits).map(cleDe));
  return d.etapes.map((e, i) => {
    const brut = liste.find((x) => estObjet(x) && x.etape === i) ?? liste[i];
    const faits: string[] = [];
    const mots: MotAPlacer[] = [];
    if (estObjet(brut)) {
      for (const f of Array.isArray(brut.faits) ? brut.faits : []) {
        if (faits.length >= SAVOIRS_VISES.faits - e.faits.length) break;
        const t = texteCourt(f, FAIT_MAX);
        if (!t || !sansEmoji(t) || faitsDits.has(cleDe(t))) continue;
        faitsDits.add(cleDe(t));
        faits.push(t);
      }
      const motsDits = new Set(e.mots.map(cleDe));
      for (const m of Array.isArray(brut.mots) ? brut.mots : []) {
        if (mots.length >= SAVOIRS_VISES.mots - e.mots.length) break;
        const mot = estObjet(m) ? texteCourt(m.mot, MOT_A_PLACER_MAX) : null;
        const idee = estObjet(m) ? texteCourt(m.idee, IDEE_A_PLACER_MAX) : null;
        if (!mot || !idee || !sansEmoji(`${mot} ${idee}`) || motsDits.has(cleDe(mot))) continue;
        motsDits.add(cleDe(mot));
        mots.push({ mot, idee });
      }
    }
    return { faits, mots };
  });
}

/** Une demande à l'IA, une seule. */
export async function genererSavoirs(d: DemandeSavoirs, fournisseur: Fournisseur, signal?: AbortSignal): Promise<ReponseSavoirs> {
  const messages: MessageIA[] = [
    { role: "system", content: SYSTEME_SAVOIRS },
    { role: "user", content: promptSavoirs(d) },
  ];
  const sortie = await fournisseur.completer(messages, signal);
  if (!sortie.ok) return { ok: false, code: RAISONS[sortie.raison], message: sortie.detail };
  const etapes = lireSavoirs(sortie.texte, d);
  if (etapes.every((e) => e.faits.length === 0 && e.mots.length === 0)) {
    return { ok: false, code: "service_indisponible", message: "réponse sans rien à garder" };
  }
  return { ok: true, etapes };
}

/** Lit la réponse du serveur côté application : `etapes` doit suivre la demande, une par une. */
export function lireReponseSavoirs(x: unknown, attendues: number): ReponseSavoirs {
  if (estObjet(x) && x.ok === true && Array.isArray(x.etapes) && x.etapes.length === attendues) {
    return {
      ok: true,
      etapes: x.etapes.map((e) => ({
        faits: (estObjet(e) && Array.isArray(e.faits) ? e.faits : []).map((f) => texteCourt(f, FAIT_MAX)).filter((f): f is string => f !== null),
        mots: (estObjet(e) && Array.isArray(e.mots) ? e.mots : []).flatMap((m) => {
          const mot = estObjet(m) ? texteCourt(m.mot, MOT_A_PLACER_MAX) : null;
          const idee = estObjet(m) ? texteCourt(m.idee, IDEE_A_PLACER_MAX) : null;
          return mot && idee ? [{ mot, idee }] : [];
        }),
      })),
    };
  }
  if (estObjet(x) && x.ok === false && typeof x.code === "string") {
    return { ok: false, code: x.code as CodeErreur, message: typeof x.message === "string" ? x.message : "" };
  }
  return { ok: false, code: "interne", message: "réponse illisible" };
}
