import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Candidat, candidatDepuis, motsDuSujet, verifierCandidats } from "../../ia/lectures.js";
import { jourDe } from "../../src/index.js";

/**
 * `npm run lectures:verifier -- <fichier> [--plan <fichier de plan>] [--sortie <fichier>]`
 * (lot R2, docs/spec-ressources-et-profil.md, section 7.4) : vérifie la liste `lectures` d'un
 * fichier avec les mêmes contrôles que le serveur (Open Library pour un livre, YouTube oEmbed
 * pour une vidéo) et réécrit la liste avec les lectures confirmées, titre, auteur et année
 * de la source compris. Un candidat non confirmé est retiré et signalé, jamais corrigé.
 *
 * Le fichier est un plan (« shuhari-plan », avec `plan` et `lectures`), ou une simple liste
 * `{ "lectures": [...] }` accompagnée de `--plan`. Chaque entrée est une proposition
 * (`titre`, `auteur` ou `video`, `niveau`, `competence`, `pourquoi`) ou une lecture déjà écrite.
 */

const args = process.argv.slice(2);
const option = (nom: string): string | undefined => {
  const i = args.indexOf(nom);
  return i >= 0 ? args[i + 1] : undefined;
};
const fichier = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!fichier) {
  console.error("Usage : npm run lectures:verifier -- <fichier> [--plan <fichier de plan>] [--sortie <fichier>]");
  process.exit(2);
}

const lireJson = (chemin: string): Record<string, unknown> => JSON.parse(readFileSync(resolve(chemin), "utf8")) as Record<string, unknown>;
const donnees = lireJson(fichier);
const cheminPlan = option("--plan");
const planBrut = cheminPlan ? lireJson(cheminPlan) : donnees;
const brut = "plan" in planBrut && typeof planBrut.plan === "object" ? planBrut.plan : planBrut;
type PlanLu = { objectif: string; competences: { titre: string; etapes: { notions: string[] }[] }[] };
const p = brut as PlanLu;
if (typeof p?.objectif !== "string" || !Array.isArray(p.competences)) {
  console.error("Plan illisible : objectif et compétences attendus (fichier de plan, ou --plan).");
  process.exit(1);
}
const entrees = Array.isArray(donnees.lectures) ? donnees.lectures : [];
const candidats: Candidat[] = [];
entrees.forEach((e, i) => {
  const c = candidatDepuis(e, p.competences.length);
  if (c) candidats.push(c);
  else console.log(`✗ entrée ${i + 1} : incomplète (format, titre, auteur ou vidéo, niveau, pourquoi)`);
});

const sujet = motsDuSujet({
  objectif: p.objectif,
  competences: p.competences.map((c) => ({ titre: c.titre, notions: c.etapes.flatMap((e) => e.notions) })),
});
const r = await verifierCandidats(candidats, sujet, { fetch, aujourdhui: jourDe(new Date().toISOString().slice(0, 16)) }, 10 * 60_000);

for (const l of r.lectures) {
  const ref = l.reference.type === "openlibrary" ? l.reference.oeuvre : l.reference.video;
  console.log(`✓ ${l.niveau} · ${l.format} · ${l.titre} — ${l.auteurs.join(", ")}${l.annee ? ` (${l.annee})` : ""} [${l.verifie.par} ${ref}]`);
}
for (const c of r.nonConfirmes) console.log(`✗ non confirmé : ${c.format} « ${c.titre} »${c.auteur ? `, ${c.auteur}` : ""}${c.video ? `, ${c.video}` : ""}`);
const enTrop = r.ecartees - r.nonConfirmes.length;
if (enTrop > 0) console.log(`✗ ${enTrop} confirmée(s) mais en trop (4 par niveau, 12 en tout)`);
console.log(`${r.lectures.length} lecture(s) confirmée(s), ${r.ecartees} écartée(s).`);

if (r.lectures.length === 0 && candidats.length > 0) {
  // Réseau coupé ou sources injoignables : on ne réécrit pas le fichier avec une liste vide.
  console.error("Aucune lecture confirmée : le fichier n'est pas réécrit.");
  process.exit(1);
}
const sortie = option("--sortie") ?? fichier;
writeFileSync(resolve(sortie), `${JSON.stringify({ ...donnees, lectures: r.lectures }, null, 2)}\n`);
console.log(`Écrit : ${sortie}`);
