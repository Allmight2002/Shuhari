import type { Fournisseur, MessageIA, SortieFournisseur } from "./generation.js";

/**
 * Fournisseur DeepSeek (choix du propriétaire, 17 décembre 2026), par son API au format
 * OpenAI : POST {base}/chat/completions, sortie JSON (`response_format: json_object`).
 * Documentation : https://api-docs.deepseek.com (modèles, sortie JSON, mode réflexion).
 *
 * `deepseek-flash` est l'identifiant du modèle « Flash » (DeepSeek-V4.1-Flash, mis à jour
 * sous le même nom) ; `deepseek-v4-flash` est un ancien nom, encore accepté.
 */

export const MODELE_DEEPSEEK = "deepseek-flash";
export const BASE_DEEPSEEK = "https://api.deepseek.com";
/** Large : un plan d'exemple de 6 semaines (data/exemples) pèse environ 20 Ko de JSON. */
export const JETONS_MAX = 32_000;

export interface OptionsDeepSeek {
  cle: string;
  modele?: string;
  base?: string;
  /** Mode réflexion : plans parfois meilleurs, mais génération plus lente et plus chère. Désactivé par défaut. */
  reflexion?: boolean;
  jetonsMax?: number;
  /** `fetch` à utiliser ; celui de la plateforme par défaut. */
  fetch?: typeof fetch;
}

/** Corps de la requête, exposé pour les tests. */
export function corpsRequete(messages: MessageIA[], o: OptionsDeepSeek): Record<string, unknown> {
  return {
    model: o.modele ?? MODELE_DEEPSEEK,
    messages,
    response_format: { type: "json_object" },
    thinking: { type: o.reflexion ? "enabled" : "disabled" },
    max_tokens: o.jetonsMax ?? JETONS_MAX,
    stream: false,
  };
}

/** Raison d'un refus HTTP ; le détail ne contient jamais la clé. */
export function raisonHttp(statut: number): Exclude<SortieFournisseur, { ok: true }>["raison"] {
  if (statut === 401 || statut === 403) return "acces";
  if (statut === 402) return "quota";
  return "indisponible";
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Lit le corps d'une réponse réussie de l'API. */
export function lireCompletion(corps: unknown): SortieFournisseur {
  const choix = estObjet(corps) && Array.isArray(corps.choices) ? corps.choices[0] : undefined;
  const message = estObjet(choix) ? choix.message : undefined;
  const texte = estObjet(message) && typeof message.content === "string" ? message.content : null;
  if (texte === null) return { ok: false, raison: "reponse", detail: "réponse du fournisseur sans contenu" };
  return { ok: true, texte, coupee: estObjet(choix) && choix.finish_reason === "length" };
}

export function fournisseurDeepSeek(o: OptionsDeepSeek): Fournisseur {
  const f = o.fetch ?? fetch;
  const base = (o.base ?? BASE_DEEPSEEK).replace(/\/+$/, "");
  return {
    nom: "deepseek",
    async completer(messages, signal) {
      let reponse: Response;
      try {
        reponse = await f(`${base}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${o.cle}` },
          body: JSON.stringify(corpsRequete(messages, o)),
          ...(signal ? { signal } : {}),
        });
      } catch (e) {
        const nom = e instanceof Error ? e.name : "";
        if (nom === "AbortError" || nom === "TimeoutError") return { ok: false, raison: "trop_long", detail: "délai dépassé" };
        return { ok: false, raison: "indisponible", detail: "fournisseur injoignable" };
      }
      if (!reponse.ok) return { ok: false, raison: raisonHttp(reponse.status), detail: `fournisseur : statut ${reponse.status}` };
      let corps: unknown;
      try {
        corps = await reponse.json();
      } catch (e) {
        const nom = e instanceof Error ? e.name : "";
        if (nom === "AbortError" || nom === "TimeoutError") return { ok: false, raison: "trop_long", detail: "délai dépassé" };
        return { ok: false, raison: "reponse", detail: "réponse du fournisseur illisible" };
      }
      return lireCompletion(corps);
    },
  };
}
