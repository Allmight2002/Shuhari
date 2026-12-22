import { configDepuis, traiterRequete } from "../ia/http.js";
import { limitesDepuis } from "../ia/limite.js";
import { type EspaceCompteur, limiteDe } from "./compteur.js";

export { Compteur } from "./compteur.js";

/** Les variables et les secrets du Worker, et le compteur du jour (wrangler.jsonc). */
export interface Environnement {
  COMPTEUR?: EspaceCompteur;
  [nom: string]: unknown;
}

/** Entrée Cloudflare Workers. Mêmes variables que l'entrée Deno, plus la limite du jour. */
export default {
  fetch(req: Request, env: Environnement): Promise<Response> {
    const lire = (nom: string) => {
      const v = env[nom];
      return typeof v === "string" ? v : undefined;
    };
    return traiterRequete(req, configDepuis(lire), env.COMPTEUR ? { limite: limiteDe(req, env.COMPTEUR, limitesDepuis(lire)) } : {});
  },
};
