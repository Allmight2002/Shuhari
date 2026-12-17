import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type DateJour, estDateValide } from "../../src/index.js";
import {
  type FichierPlan,
  type Sortie,
  EXTENSION,
  assembler,
  construirePrompt,
  fiche,
  lendemain,
  liens,
  marquer,
  verifier,
} from "./commandes.js";

/** dist/outils/plan/main.js → racine du dépôt. */
const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const MODELE = join(RACINE, "outils", "plan", "prompt.md");

const AIDE = `Outil du plan importé (docs/spec-plan-importe.md). Usage : npm run plan -- <commande> ...

  prompt --objectif "texte" --date AAAA-MM-JJ --echeance souple|fixe --rythme <n> --duree <min>
         [--niveau "texte"] [--contraintes "texte"] [--motivation "texte"] [--niveau-vise "texte"]
         [--depart AAAA-MM-JJ]
         [--sortie <prompt.txt>]   écrit le prompt complet à coller dans l'IA (départ : demain par défaut)
  assembler <reponse.txt> --depart AAAA-MM-JJ --sortie <plan${EXTENSION}>
                                    tire le fichier de plan de la réponse de l'IA
  verifier <fichier> [--brouillon]  contrôle le fichier comme l'application, puis les règles de contenu
  fiche <fichier> [--sortie <fiche.md>]
                                    fiche de relecture lisible (Markdown)
  liens <fichier>                   adresses des ressources citées, une par ligne
  marquer <fichier> --tout|--ids a,b,c [--le AAAA-MM-JJ]
                                    date les ressources ouvertes par une personne

Pas de nom, pas de donnée de santé, pas d'information sur un tiers dans les entrées.
Les plans des vrais testeurs restent dans plans-testeurs/, jamais dans le dépôt.`;

function aujourdhui(): DateJour {
  const d = new Date();
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

function arreter(message: string): never {
  console.error(`Erreur : ${message}`);
  process.exit(1);
}

function exiger<T>(r: Sortie<T>): T {
  if (!r.ok) arreter(r.erreur);
  return r.valeur;
}

/** Sépare les options --nom valeur (ou --drapeau) des arguments positionnels. */
function lireArguments(args: string[]): { pos: string[]; opt: Record<string, string> } {
  const pos: string[] = [];
  const opt: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i]!;
    if (a.startsWith("--")) {
      const suivant = args[i + 1];
      if (suivant !== undefined && !suivant.startsWith("--")) {
        opt[a.slice(2)] = suivant;
        i += 1;
      } else opt[a.slice(2)] = "oui";
    } else pos.push(a);
  }
  return { pos, opt };
}

/** Chemin donné par l'animateur, relatif au dossier d'où il lance npm (INIT_CWD), sinon au dossier courant. */
function chemin(c: string): string {
  return resolve(process.env["INIT_CWD"] ?? process.cwd(), c);
}

function lireTexte(c: string): string {
  const p = chemin(c);
  if (!existsSync(p)) arreter(`fichier introuvable : ${c}`);
  return readFileSync(p, "utf8");
}

function lireFichierPlan(c: string): unknown {
  try {
    return JSON.parse(lireTexte(c)) as unknown;
  } catch {
    return arreter(`${c} n'est pas un JSON lisible : redemandez le fichier, ou refaites « assembler »`);
  }
}

/** Lit un fichier qui passe les règles d'ouverture (brouillon accepté), sinon s'arrête en listant les erreurs. */
function lireFichierOuvrable(c: string): FichierPlan {
  const v = verifier(lireFichierPlan(c), { brouillon: true });
  if (v.fichier === null || v.bloquantes.length > 0) {
    arreter(`le fichier ne passe pas la vérification :\n${v.bloquantes.map((e) => `  - ${e}`).join("\n")}\n(détail : npm run plan -- verifier ${c} --brouillon)`);
  }
  return v.fichier;
}

function ecrireJson(c: string, f: FichierPlan): void {
  writeFileSync(chemin(c), `${JSON.stringify(f, null, 2)}\n`);
}

function entier(texte: string | undefined, option: string): number {
  if (texte === undefined || !/^\d+$/.test(texte)) arreter(`--${option} : nombre entier attendu`);
  return Number(texte);
}

function principal(args: string[]): void {
  const [commande, ...reste] = args;
  const { pos, opt } = lireArguments(reste);
  switch (commande) {
    case "prompt": {
      const { objectif, date, echeance } = opt;
      if (!objectif || !date || !echeance) arreter("prompt --objectif \"…\" --date AAAA-MM-JJ --echeance souple|fixe --rythme <n> --duree <min>");
      if (echeance !== "souple" && echeance !== "fixe") arreter("--echeance : souple ou fixe");
      const depart = opt["depart"] ?? lendemain(aujourdhui());
      const texte = exiger(
        construirePrompt(readFileSync(MODELE, "utf8"), {
          objectif,
          date,
          echeance,
          depart,
          rythme: entier(opt["rythme"], "rythme"),
          duree: entier(opt["duree"], "duree"),
          ...(opt["niveau"] ? { niveau: opt["niveau"] } : {}),
          ...(opt["contraintes"] ? { contraintes: opt["contraintes"] } : {}),
          ...(opt["motivation"] ? { motivation: opt["motivation"] } : {}),
          ...(opt["niveau-vise"] ? { niveau_vise: opt["niveau-vise"] } : {}),
        }),
      );
      if (opt["sortie"]) {
        writeFileSync(chemin(opt["sortie"]), texte);
        console.log(`Prompt écrit : ${opt["sortie"]}`);
      } else process.stdout.write(texte);
      return;
    }
    case "assembler": {
      const reponse = pos[0];
      const { depart, sortie } = opt;
      if (!reponse || !depart || !sortie) arreter(`assembler <reponse.txt> --depart AAAA-MM-JJ --sortie <plan${EXTENSION}>`);
      if (!estDateValide(depart)) arreter("--depart : date AAAA-MM-JJ attendue");
      const f = exiger(assembler(lireTexte(reponse), depart));
      ecrireJson(sortie, f);
      console.log(`Fichier de plan écrit : ${sortie}`);
      console.log(`Étape suivante : npm run plan -- verifier ${sortie} --brouillon`);
      return;
    }
    case "verifier": {
      const c = pos[0] ?? arreter("verifier <fichier> [--brouillon]");
      const brouillon = opt["brouillon"] !== undefined;
      const v = verifier(lireFichierPlan(c), { brouillon });
      if (v.bloquantes.length > 0) {
        console.log(`Erreurs bloquantes (${v.bloquantes.length}) :`);
        for (const e of v.bloquantes) console.log(`  - ${e}`);
      }
      if (v.avertissements.length > 0) {
        console.log(`${v.bloquantes.length > 0 ? "\n" : ""}Avertissements (${v.avertissements.length}) :`);
        for (const e of v.avertissements) console.log(`  - ${e}`);
      }
      if (v.bloquantes.length > 0) {
        const seulementLiens = !brouillon && v.bloquantes.length === v.nonVerifiees.length;
        console.log(
          seulementLiens
            ? `\nPlan refusé tant que les liens n'ont pas été ouverts : npm run plan -- liens ${c}, puis « marquer ».`
            : "\nPlan refusé. Renvoyez ces erreurs à l'IA dans la même conversation, puis refaites « assembler ».",
        );
        process.exit(1);
      }
      console.log(
        brouillon
          ? "\nAucune erreur bloquante en brouillon. Relisez la fiche, ouvrez chaque lien, puis « marquer » et « verifier » sans --brouillon."
          : "\nPlan accepté : l'application l'ouvrira. Relisez les avertissements avant l'envoi.",
      );
      return;
    }
    case "fiche": {
      const c = pos[0] ?? arreter("fiche <fichier> [--sortie <fiche.md>]");
      const texte = fiche(lireFichierOuvrable(c));
      if (opt["sortie"]) {
        writeFileSync(chemin(opt["sortie"]), texte);
        console.log(`Fiche écrite : ${opt["sortie"]}`);
      } else process.stdout.write(texte);
      return;
    }
    case "liens": {
      const c = pos[0] ?? arreter("liens <fichier>");
      for (const u of liens(lireFichierOuvrable(c))) console.log(u);
      return;
    }
    case "marquer": {
      const c = pos[0] ?? arreter("marquer <fichier> --tout|--ids a,b,c [--le AAAA-MM-JJ]");
      const tout = opt["tout"] !== undefined;
      const ids = opt["ids"];
      if (tout === (ids !== undefined)) arreter("marquer : --tout ou --ids a,b,c (l'un des deux)");
      const quoi = tout ? "tout" : ids!.split(",").map((x) => x.trim()).filter(Boolean);
      const r = exiger(marquer(lireFichierOuvrable(c), quoi, opt["le"] ?? aujourdhui()));
      ecrireJson(c, r.fichier);
      console.log(`${r.marquees.length} ressource(s) datée(s) : ${r.marquees.join(", ")}`);
      return;
    }
    default:
      console.log(AIDE);
  }
}

principal(process.argv.slice(2));
