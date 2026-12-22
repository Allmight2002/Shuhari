import type { DateJour } from "../src/index.js";
import { type CodeErreur, ENTETE_CODE, LIMITES_DEMANDE, type ReponseGeneration, validerDemande } from "./contrat.js";
import { fournisseurDeepSeek } from "./deepseek.js";
import { type Fournisseur, genererPlan } from "./generation.js";
import { LIMITES_LECTURES, type ReponseLectures, chercherLectures, validerDemandeLectures } from "./lectures.js";
import { LIMITES_SAVOIRS, type ReponseSavoirs, genererSavoirs, validerDemandeSavoirs } from "./savoirs.js";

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

function repondre(corps: ReponseGeneration | ReponseLectures | ReponseSavoirs, statut?: number): Response {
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
  /** `fetch` des vérifications de lectures (Open Library, YouTube) ; celui de la plateforme par défaut. */
  fetch?: typeof fetch;
  /** Attente entre deux appels à Open Library (tests). */
  attendre?: (ms: number) => Promise<void>;
  /** Jour de la vérification des lectures ; celui du serveur (UTC) par défaut. */
  aujourdhui?: () => string;
  /**
   * Compte une demande juste avant l'appel à l'IA ; `false` : limite du jour atteinte.
   * Absent (essai en local, entrée Deno) : pas de limite.
   */
  limite?: () => Promise<boolean>;
}

/** Chemin de la recherche de lectures (lot R2) ; toute autre adresse génère un plan. */
export const CHEMIN_LECTURES = "/lectures";
/** Chemin des faits et des mots écrits après le plan (section 15 de docs/spec-notifications.md). */
export const CHEMIN_SAVOIRS = "/savoirs";

/**
 * Lit le corps JSON d'une requête POST après le contrôle du code d'invitation ; rend la
 * réponse de refus à envoyer telle quelle si quelque chose ne va pas.
 */
async function lireCorps(req: Request, config: ConfigServeur, limite: number): Promise<{ ok: true; donnees: unknown } | { ok: false; reponse: Response }> {
  if (req.method !== "POST") {
    return {
      ok: false,
      reponse: new Response(JSON.stringify({ ok: false, code: "demande_invalide", message: "POST attendu" }), {
        status: 405,
        headers: { Allow: "POST", "Content-Type": "application/json; charset=utf-8" },
      }),
    };
  }
  if (config.codes.length > 0) {
    const code = req.headers.get(ENTETE_CODE)?.trim() ?? "";
    if (!config.codes.some((c) => egaux(c, code))) return { ok: false, reponse: refus("acces_refuse", "code d'invitation absent ou inconnu") };
  }
  const taille = Number(req.headers.get("content-length") ?? "0");
  if (taille > limite) return { ok: false, reponse: refus("demande_invalide", "demande trop grosse") };
  let texte: string;
  try {
    texte = await req.text();
  } catch {
    return { ok: false, reponse: refus("demande_invalide", "demande illisible") };
  }
  if (new TextEncoder().encode(texte).length > limite) return { ok: false, reponse: refus("demande_invalide", "demande trop grosse") };
  try {
    return { ok: true, donnees: JSON.parse(texte) };
  } catch {
    return { ok: false, reponse: refus("demande_invalide", "JSON attendu") };
  }
}

function fournisseurDe(config: ConfigServeur, deps: Dependances): Fournisseur | null {
  return (
    deps.fournisseur ??
    (config.cle ? fournisseurDeepSeek({ cle: config.cle, reflexion: config.reflexion, ...(config.modele ? { modele: config.modele } : {}) }) : null)
  );
}

/**
 * À appeler quand la demande est valable et va coûter un appel à l'IA : un refus plus tôt
 * (code, format, clé absente) n'entame pas la limite. Compteur en panne : on refuse, pour ne
 * pas laisser le crédit sans protection. Le code « quota » est déjà connu des applications
 * installées : elles disent que le service est en pause.
 */
async function refusDeLimite(deps: Dependances, origine: string): Promise<Response | null> {
  if (!deps.limite) return null;
  try {
    if (await deps.limite()) return null;
  } catch {
    console.error(`${origine} : compteur indisponible`);
    return refus("service_indisponible", "service momentanément indisponible");
  }
  console.error(`${origine} : limite du jour atteinte`);
  return repondre({ ok: false, code: "quota", message: "limite du jour atteinte" }, 429);
}

export async function traiterRequete(req: Request, config: ConfigServeur, deps: Dependances = {}): Promise<Response> {
  let chemin = "/";
  try {
    chemin = new URL(req.url).pathname.replace(/\/+$/, "");
  } catch {
    // Adresse relative (essai local) : génération d'un plan.
  }
  if (chemin.endsWith(CHEMIN_LECTURES)) return traiterLectures(req, config, deps);
  if (chemin.endsWith(CHEMIN_SAVOIRS)) return traiterSavoirs(req, config, deps);
  return traiterPlan(req, config, deps);
}

/** `POST /lectures` : lectures conseillées, vérifiées par Open Library et YouTube (lot R2). */
async function traiterLectures(req: Request, config: ConfigServeur, deps: Dependances): Promise<Response> {
  const corps = await lireCorps(req, config, LIMITES_LECTURES.corps);
  if (!corps.ok) return corps.reponse;
  const demande = validerDemandeLectures(corps.donnees);
  if (!demande.ok) return refus("demande_invalide", demande.erreur.join(" ; "));
  const fournisseur = fournisseurDe(config, deps);
  if (!fournisseur) {
    console.error("lectures : DEEPSEEK_API_KEY absente");
    return refus("service_indisponible", "service pas encore configuré");
  }
  const refuse = await refusDeLimite(deps, "lectures");
  if (refuse) return refuse;
  const dureeMax = Math.min(config.dureeMax, LIMITES_LECTURES.dureeMax);
  const controle = new AbortController();
  const minuterie = setTimeout(() => controle.abort(), dureeMax);
  try {
    const r = await chercherLectures(demande.valeur, fournisseur, {
      fetch: deps.fetch ?? fetch,
      aujourdhui: (deps.aujourdhui?.() ?? new Date().toISOString().slice(0, 10)) as DateJour,
      signal: controle.signal,
      dureeMax,
      ...(deps.maintenant ? { maintenant: deps.maintenant } : {}),
      ...(deps.attendre ? { attendre: deps.attendre } : {}),
    });
    if (!r.ok) console.error(`lectures : ${r.code}`);
    return repondre(r);
  } catch {
    console.error("lectures : erreur interne");
    return refus("interne", "erreur interne");
  } finally {
    clearTimeout(minuterie);
  }
}

/** `POST /savoirs` : faits et mots de quelques étapes. */
async function traiterSavoirs(req: Request, config: ConfigServeur, deps: Dependances): Promise<Response> {
  const corps = await lireCorps(req, config, LIMITES_SAVOIRS.corps);
  if (!corps.ok) return corps.reponse;
  const demande = validerDemandeSavoirs(corps.donnees);
  if (!demande.ok) return refus("demande_invalide", demande.erreur.join(" ; "));
  const fournisseur = fournisseurDe(config, deps);
  if (!fournisseur) {
    console.error("savoirs : DEEPSEEK_API_KEY absente");
    return refus("service_indisponible", "service pas encore configuré");
  }
  const refuse = await refusDeLimite(deps, "savoirs");
  if (refuse) return refuse;
  const controle = new AbortController();
  const minuterie = setTimeout(() => controle.abort(), Math.min(config.dureeMax, LIMITES_SAVOIRS.dureeMax));
  try {
    const r = await genererSavoirs(demande.valeur, fournisseur, controle.signal);
    if (!r.ok) console.error(`savoirs : ${r.code}`);
    return repondre(r);
  } catch {
    console.error("savoirs : erreur interne");
    return refus("interne", "erreur interne");
  } finally {
    clearTimeout(minuterie);
  }
}

/** Génération d'un plan (lot 3). */
async function traiterPlan(req: Request, config: ConfigServeur, deps: Dependances): Promise<Response> {
  const corps = await lireCorps(req, config, LIMITES_DEMANDE.corps);
  if (!corps.ok) return corps.reponse;
  const donnees = corps.donnees;
  const demande = validerDemande(donnees);
  if (!demande.ok) return refus("demande_invalide", demande.erreur.join(" ; "));

  const fournisseur = fournisseurDe(config, deps);
  if (!fournisseur) {
    console.error("generer-plan : DEEPSEEK_API_KEY absente");
    return refus("service_indisponible", "service pas encore configuré");
  }
  const refuse = await refusDeLimite(deps, "generer-plan");
  if (refuse) return refuse;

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
