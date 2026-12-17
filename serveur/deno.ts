import { configDepuis, traiterRequete } from "../ia/http.js";

/** Entrée Supabase Edge Functions (Deno). Variables : DEEPSEEK_API_KEY, et facultatives SHUHARI_CODES, SHUHARI_REFLEXION, SHUHARI_DUREE_MAX_S, SHUHARI_MODELE. */
declare const Deno: { env: { get(nom: string): string | undefined }; serve(f: (req: Request) => Promise<Response>): unknown };

Deno.serve((req) => traiterRequete(req, configDepuis((n) => Deno.env.get(n))));
