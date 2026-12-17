import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

/**
 * `npm run ia:construire` (lot 3, docs/spec-plan-ia.md, section 4) :
 * 1. recopie le prompt du lot P (outils/plan/prompt.md) dans ia/modele-prompt.ts, que la
 *    fonction serveur embarque (un test vérifie que les deux restent égaux) ;
 * 2. assemble la fonction en un seul fichier JavaScript par plateforme, dans dist-serveur/ :
 *    generer-plan.deno.js (Supabase Edge Functions) et generer-plan.cloudflare.js (Workers).
 * `--prompt` ne fait que l'étape 1.
 */

const racine = fileURLToPath(new URL("../../../", import.meta.url));

export function moduleModelePrompt(modele: string): string {
  return [
    "// Fichier produit par `npm run ia:construire` à partir de outils/plan/prompt.md : ne pas modifier à la main.",
    `export const MODELE_PROMPT = ${JSON.stringify(modele)};`,
    "",
  ].join("\n");
}

async function main(): Promise<void> {
  const modele = readFileSync(`${racine}outils/plan/prompt.md`, "utf8");
  writeFileSync(`${racine}ia/modele-prompt.ts`, moduleModelePrompt(modele));
  console.log("ia/modele-prompt.ts à jour.");
  if (process.argv.includes("--prompt")) return;
  for (const [entree, sortie] of [
    ["serveur/deno.ts", "dist-serveur/generer-plan.deno.js"],
    ["serveur/cloudflare.ts", "dist-serveur/generer-plan.cloudflare.js"],
  ] as const) {
    await build({
      entryPoints: [`${racine}${entree}`],
      outfile: `${racine}${sortie}`,
      bundle: true,
      format: "esm",
      platform: "neutral",
      target: "es2022",
      charset: "utf8",
      legalComments: "none",
      logLevel: "warning",
    });
    console.log(`${sortie} construit.`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
