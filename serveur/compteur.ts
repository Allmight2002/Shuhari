import { type Compte, type Limites, compter, reseauDe } from "../ia/limite.js";

/**
 * Le compteur du jour, sur Cloudflare : un seul Durable Object (SQLite, offre gratuite) pour
 * tout le service. Il est déclaré dans wrangler.jsonc : rien à régler dans le tableau de bord.
 */

/** Le peu qu'on utilise de l'API Durable Objects, sans dépendre des types Cloudflare. */
export interface EtatDurable {
  storage: {
    get<T>(cle: string): Promise<T | undefined>;
    put<T>(cle: string, valeur: T): Promise<void>;
  };
}

export interface EspaceCompteur {
  idFromName(nom: string): unknown;
  get(id: unknown): { fetch(url: string, init: { method: string; body: string }): Promise<Response> };
}

interface DemandeComptage {
  jour: string;
  adresse: string;
  limites: Limites;
}

export class Compteur {
  constructor(private readonly etat: EtatDurable) {}

  async fetch(req: Request): Promise<Response> {
    const { jour, adresse, limites } = (await req.json()) as DemandeComptage;
    // Rien d'autre que le stockage entre la lecture et l'écriture : deux demandes ne se croisent pas.
    const suite = compter(await this.etat.storage.get<Compte>("compte"), jour, adresse, limites);
    if (suite) await this.etat.storage.put("compte", suite);
    return new Response(JSON.stringify({ ok: suite !== null }));
  }
}

/** L'adresse n'est pas gardée en clair : une empreinte, différente chaque jour. */
async function empreinte(texte: string): Promise<string> {
  const octets = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return Array.from(new Uint8Array(octets).slice(0, 16), (o) => o.toString(16).padStart(2, "0")).join("");
}

/**
 * Rend la question « cette demande peut-elle partir vers l'IA ? » pour une requête. Lève une
 * exception si le compteur ne répond pas : la demande est alors refusée.
 */
export function limiteDe(req: Request, espace: EspaceCompteur, limites: Limites, maintenant: Date = new Date()): () => Promise<boolean> {
  return async () => {
    const jour = maintenant.toISOString().slice(0, 10);
    // Posé par Cloudflare sur chaque requête ; la personne ne peut pas le choisir.
    const ip = req.headers.get("cf-connecting-ip")?.trim() || "inconnue";
    const demande: DemandeComptage = { jour, adresse: await empreinte(`${jour} ${reseauDe(ip)}`), limites };
    const r = await espace.get(espace.idFromName("shuhari")).fetch("https://compteur/", { method: "POST", body: JSON.stringify(demande) });
    const corps = (await r.json()) as { ok?: unknown };
    if (typeof corps.ok !== "boolean") throw new Error("réponse du compteur illisible");
    return corps.ok;
  };
}
