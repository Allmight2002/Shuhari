import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type Instant,
  type MomentEvaluation,
  type Reglages,
  type TextesMessages,
  estDateValide,
  estHeureValide,
  estInstantValide,
  jourDe,
  validerCatalogue,
  validerPlanAvecCatalogue,
} from "../../src/index.js";
import {
  type Sortie,
  type Testeur,
  bilanEnTexte,
  creerTesteur,
  epreuve,
  evaluation,
  planEnTexte,
  questionsEnTexte,
  questionsEpreuve,
  rapportDuJour,
  refuser,
  replanifier,
  revision,
  seance,
} from "./commandes.js";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DONNEES = join(RACINE, "oz-donnees");
const TESTEURS = join(DONNEES, "testeurs");

const AIDE = `Outil du test Magicien d'Oz. Usage : npm run oz -- <commande> ...

  nouveau <id> <prénom> <AAAA-MM-JJ> [--ton encourageant|exigeant] [--registre personnage|sobre]
          [--echeance souple|fixe] [--motivation "texte"] [--plage 08:00-21:00]
          [--plan data/plan-python-debutant.json] [--depart-du-plan 2027-01-04]
  liste
  plan <id>                          écrit le plan daté à envoyer au testeur
  seance <id> [quand] [--note "texte"]
  epreuve <id>                       affiche les questions de la tentative en cours
  epreuve <id> <réponses> [quand]    réponses : 1,3,2 (quiz), ok|ko (auto-évaluée), --fichier sortie.txt (sortie)
  revision <id> <notion> ok|ko [quand]
  evaluation <id> depart|finale [réponses] [quand]
  replanifier <id> decaler|alleger|intensifier <valeur> [quand]
  refuser <id> [quand]
  jour [quand] [--noter]             que faut-il envoyer à chaque testeur ? --noter : messages envoyés
  bilan <id> [AAAA-MM-JJ]

quand : AAAA-MM-JJTHH:MM, par défaut maintenant. Les données restent dans oz-donnees/, jamais dans le dépôt.`;

function maintenant(): Instant {
  const d = new Date();
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
}

function lireJson(chemin: string): unknown {
  return JSON.parse(readFileSync(join(RACINE, chemin), "utf8"));
}

function charger(id: string): Testeur {
  const chemin = join(TESTEURS, `${id}.json`);
  if (!existsSync(chemin)) arreter(`testeur inconnu : ${id} (voir « liste »)`);
  return JSON.parse(readFileSync(chemin, "utf8")) as Testeur;
}

function enregistrer(t: Testeur): void {
  mkdirSync(TESTEURS, { recursive: true });
  writeFileSync(join(TESTEURS, `${t.id}.json`), `${JSON.stringify(t, null, 2)}\n`);
}

function tous(): Testeur[] {
  if (!existsSync(TESTEURS)) return [];
  return readdirSync(TESTEURS)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => charger(f.slice(0, -5)));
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

function instant(texte: string | undefined): Instant {
  if (texte === undefined) return maintenant();
  if (!estInstantValide(texte)) arreter(`instant invalide « ${texte} » : AAAA-MM-JJTHH:MM attendu`);
  return texte;
}

function textes(): TextesMessages {
  return lireJson("data/messages-fr.json") as TextesMessages;
}

function principal(args: string[]): void {
  const [commande, ...reste] = args;
  const { pos, opt } = lireArguments(reste);
  switch (commande) {
    case "nouveau": {
      const [id, prenom, dateDebut] = pos;
      if (!id || !prenom || !dateDebut || !estDateValide(dateDebut)) arreter("nouveau <id> <prénom> <AAAA-MM-JJ>");
      if (existsSync(join(TESTEURS, `${id}.json`))) arreter(`le testeur ${id} existe déjà`);
      const catalogue = exiger(
        (() => {
          const r = validerCatalogue(lireJson("data/catalogue-python-fr.json"));
          return r.ok ? r : { ok: false as const, erreur: r.erreur.join("\n") };
        })(),
      );
      const brut = validerPlanAvecCatalogue(lireJson(opt["plan"] ?? "data/plan-python-debutant.json"), catalogue);
      if (!brut.ok) arreter(`plan invalide :\n${brut.erreur.join("\n")}`);
      const [debut, fin] = (opt["plage"] ?? "08:00-21:00").split("-");
      if (!debut || !fin || !estHeureValide(debut) || !estHeureValide(fin)) arreter("plage attendue : HH:MM-HH:MM");
      const ton = opt["ton"] ?? "encourageant";
      const registre = opt["registre"] ?? "personnage";
      if (ton !== "encourageant" && ton !== "exigeant") arreter("ton : encourageant ou exigeant");
      if (registre !== "personnage" && registre !== "sobre") arreter("registre : personnage ou sobre");
      const echeance = opt["echeance"];
      if (echeance !== undefined && echeance !== "fixe" && echeance !== "souple") arreter("échéance : fixe ou souple");
      const reglages: Reglages = { ton, registre, plage: { debut, fin } };
      if (opt["motivation"]) reglages.motivation = opt["motivation"];
      const departDuPlan = opt["depart-du-plan"] ?? "2027-01-04";
      if (!estDateValide(departDuPlan)) arreter("--depart-du-plan : AAAA-MM-JJ attendu");
      const t = exiger(
        creerTesteur(id, prenom, brut.valeur, dateDebut, {
          departDuPlan,
          reglages,
          ...(echeance ? { echeance } : {}),
        }),
      );
      enregistrer(t);
      console.log(`Testeur ${prenom} (${id}) créé : départ ${dateDebut}, date visée ${t.suivi.plan.date_cible}.`);
      console.log(`Plan à lui envoyer : npm run oz -- plan ${id}`);
      return;
    }
    case "liste": {
      const liste = tous();
      if (liste.length === 0) console.log("Aucun testeur. Commencez par « nouveau ».");
      for (const t of liste) console.log(`${t.id} · ${t.prenom} · départ ${t.suivi.dateDebut} · ${t.reglages.ton}, ${t.reglages.registre ?? "personnage"}`);
      return;
    }
    case "plan": {
      const t = charger(pos[0] ?? arreter("plan <id>"));
      mkdirSync(join(DONNEES, "plans"), { recursive: true });
      const chemin = join(DONNEES, "plans", `${t.id}.md`);
      writeFileSync(chemin, `${planEnTexte(t)}\n`);
      console.log(`Plan écrit dans ${chemin}`);
      return;
    }
    case "seance": {
      const t = charger(pos[0] ?? arreter("seance <id> [quand]"));
      const quand = instant(pos[1]);
      enregistrer(exiger(seance(t, quand, opt["note"])));
      console.log(`Séance notée pour ${t.prenom} (${quand}).`);
      return;
    }
    case "epreuve": {
      const t = charger(pos[0] ?? arreter("epreuve <id> [réponses] [quand]"));
      const fichier = opt["fichier"];
      if (pos[1] === undefined && fichier === undefined) {
        const quand = instant(undefined);
        console.log(questionsEpreuve(t, jourDe(quand)) ?? "Aucune épreuve disponible pour l'instant.");
        return;
      }
      const reponse = fichier !== undefined ? readFileSync(fichier, "utf8") : pos[1]!;
      const quand = instant(fichier !== undefined ? pos[1] : pos[2]);
      const r = exiger(epreuve(t, quand, reponse, textes()));
      enregistrer(r.testeur);
      console.log(r.compteRendu);
      return;
    }
    case "revision": {
      const [id, notion, resultat, quand] = pos;
      if (!id || !notion || (resultat !== "ok" && resultat !== "ko")) arreter("revision <id> <notion> ok|ko [quand]");
      enregistrer(exiger(revision(charger(id), instant(quand), notion, resultat === "ok")));
      console.log("Révision notée.");
      return;
    }
    case "evaluation": {
      const [id, moment, reponses, quand] = pos;
      if (!id || (moment !== "depart" && moment !== "finale")) arreter("evaluation <id> depart|finale [réponses] [quand]");
      const t = charger(id);
      if (reponses === undefined) {
        console.log(questionsEnTexte(t, moment as MomentEvaluation));
        return;
      }
      enregistrer(exiger(evaluation(t, instant(quand), moment as MomentEvaluation, reponses)));
      console.log("Évaluation notée.");
      return;
    }
    case "replanifier": {
      const [id, option, valeur, quand] = pos;
      if (!id || !option || valeur === undefined) arreter("replanifier <id> decaler|alleger|intensifier <valeur> [quand]");
      const t = exiger(replanifier(charger(id), instant(quand), option, Number(valeur)));
      enregistrer(t);
      console.log(`Plan modifié : date visée ${t.suivi.plan.date_cible}, ${t.suivi.plan.rythme.seances_par_semaine} séances par semaine.`);
      console.log(`Pensez à renvoyer le plan daté : npm run oz -- plan ${id}`);
      return;
    }
    case "refuser": {
      const id = pos[0] ?? arreter("refuser <id> [quand]");
      enregistrer(exiger(refuser(charger(id), instant(pos[1]))));
      console.log("Refus noté : rien ne change, pas de nouvelle proposition avant 7 jours.");
      return;
    }
    case "jour": {
      const quand = instant(pos[0]);
      const noter = opt["noter"] !== undefined;
      const liste = tous();
      if (liste.length === 0) console.log("Aucun testeur.");
      console.log(`# Envois du ${quand}${noter ? "" : " (aperçu : relancez avec --noter une fois les messages envoyés)"}\n`);
      for (const t of liste) {
        const r = rapportDuJour(t, quand, textes(), noter);
        if (noter) enregistrer(r.testeur);
        console.log(`${r.texte}\n`);
      }
      return;
    }
    case "bilan": {
      const t = charger(pos[0] ?? arreter("bilan <id> [AAAA-MM-JJ]"));
      const jour = pos[1] ?? jourDe(maintenant());
      if (!estDateValide(jour)) arreter("date AAAA-MM-JJ attendue");
      console.log(bilanEnTexte(t, jour));
      return;
    }
    default:
      console.log(AIDE);
  }
}

principal(process.argv.slice(2));
