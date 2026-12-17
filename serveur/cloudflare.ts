import { configDepuis, traiterRequete } from "../ia/http.js";

/** Entrée Cloudflare Workers. Mêmes variables que l'entrée Deno, en secrets du Worker. */
export default {
  fetch(req: Request, env: Record<string, string | undefined>): Promise<Response> {
    return traiterRequete(req, configDepuis((n) => env[n]));
  },
};
