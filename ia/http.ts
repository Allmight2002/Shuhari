import { type CodeErreur, ENTETE_CODE, LIMITES_DEMANDE, type ReponseGeneration, validerDemande } from "./contrat.js";
import { fournisseurDeepSeek } from "./deepseek.js";
import { type Fournisseur, genererPlan } from "./generation.js";

/**
 * La fonction serveur (lot 3, docs/spec-plan-ia.md, section 4) : une requête HTTP standard
 * (`Request` → `Response`), pour tourner telle quelle sur Supabase Edge Functions (Deno),
 * Cloudflare Workers ou Node. Elle garde la clé du fournisseur : la clé n'est jamais dans
 * l'application.
 *
 * Elle ne journalise ni l'objectif ni les réponses du diagnostic.
 */

export interface ConfigServeur {
  /** Clé de l'API DeepSeek ; absente : la fonction répond « service_indisponible ». */
  cle?: string;
  /** Codes d'invitation acceptés ; liste vide : aucun code demandé. */
  codes: string[];
  reflexion: boolean;
  modele?: string;
  /** Temps permis pour une génération, en millisecondes. */
  dureeMax: number;
}

/** 140 s : sous la limite de 150 s d'une fonction Supabase gratuite. */
export const DUREE_MAX_DEFAUT = 140_000;

/** Lit la configuration dans les variables d'environnement de la plateforme. */
export function configDepuis(env: (nom: string) => string | undefined): ConfigServeur {
  const cle = env("DEEPSEEK_API_KEY")?.trim();
  const codes = (env("SHUHARI_CODES") ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c !== "");
  const secondes = Number(env("SHUHARI_DUREE_MAX_S"));
  const modele = env("SHUHARI_MODELE")?.trim();
  return {
    ...(cle ? { cle } : {}),
    codes,
    reflexion: env("SHUHARI_REFLEXION") === "1",
    ...(modele ? { modele } : {}),
    dureeMax: Number.isFinite(secondes) && secondes >= 10 ? secondes * 1000 : DUREE_MAX_DEFAUT,
  };
}

const STATUTS: Record<CodeErreur, number> = {
  demande_invalide: 400,
  acces_refuse: 401,
  service_indisponible: 503,
  quota: 503,
  trop_long: 504,
  plan_refuse: 502,
  interne: 500,
};

function repondre(corps: ReponseGeneration, statut?: number): Response {
  return new Response(JSON.stringify(corps), {
    status: statut ?? (corps.ok ? 200 : STATUTS[corps.code]),
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const refus = (code: CodeErreur, message: string) => repondre({ ok: false, code, message });

/** Comparaison en temps constant, pour ne rien laisser deviner d'un code par la durée de la réponse. */
function egaux(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export interface Dependances {
  /** Fournisseur à utiliser à la place de DeepSeek (tests, essai en local). */
  fournisseur?: Fournisseur;
  maintenant?: () => number;
}

export async function traiterRequete(req: Request, config: ConfigServeur, deps: Dependances = {}): Promise<Response> {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, code: "demande_invalide", message: "POST attendu" }), {
      status: 405,
      headers: { Allow: "POST", "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (config.codes.length > 0) {
    const code = req.headers.get(ENTETE_CODE)?.trim() ?? "";
    if (!config.codes.some((c) => egaux(c, code))) return refus("acces_refuse", "code d'invitation absent ou inconnu");
  }

  const taille = Number(req.headers.get("content-length") ?? "0");
  if (taille > LIMITES_DEMANDE.corps) return refus("demande_invalide", "demande trop grosse");
  let texte: string;
  try {
    texte = await req.text();
  } catch {
    return refus("demande_invalide", "demande illisible");
  }
  if (new TextEncoder().encode(texte).length > LIMITES_DEMANDE.corps) return refus("demande_invalide", "demande trop grosse");
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte);
  } catch {
    return refus("demande_invalide", "JSON attendu");
  }
  const demande = validerDemande(donnees);
  if (!demande.ok) return refus("demande_invalide", demande.erreur.join(" ; "));

  const fournisseur =
    deps.fournisseur ??
    (config.cle
      ? fournisseurDeepSeek({ cle: config.cle, reflexion: config.reflexion, ...(config.modele ? { modele: config.modele } : {}) })
      : null);
  if (!fournisseur) {
    console.error("generer-plan : DEEPSEEK_API_KEY absente");
    return refus("service_indisponible", "service pas encore configuré");
  }

  const controle = new AbortController();
  const minuterie = setTimeout(() => controle.abort(), config.dureeMax);
  try {
    const r = await genererPlan(demande.valeur, fournisseur, {
      signal: controle.signal,
      dureeMax: config.dureeMax,
      ...(deps.maintenant ? { maintenant: deps.maintenant } : {}),
    });
    if (!r.ok) console.error(`generer-plan : ${r.code}`);
    return repondre(r);
  } catch {
    console.error("generer-plan : erreur interne");
    return refus("interne", "erreur interne");
  } finally {
    clearTimeout(minuterie);
  }
}
