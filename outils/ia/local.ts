import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { validerDemande } from "../../ia/contrat.js";
import { fournisseurFaux, reponseDepuisExemple } from "../../ia/faux.js";
import { configDepuis, traiterRequete } from "../../ia/http.js";

/**
 * `npm run ia:local [-- --faux] [--port 8787]` : la fonction serveur sur l'ordinateur, pour
 * essayer l'application (Expo) sans rien mettre en ligne. Avec `--faux`, aucune clé ni réseau :
 * la réponse est le plan d'exemple « vente », redaté. Sans `--faux`, DEEPSEEK_API_KEY doit
 * être dans l'environnement.
 */

const racine = fileURLToPath(new URL("../../../", import.meta.url));
const args = process.argv.slice(2);
const faux = args.includes("--faux");
const iPort = args.indexOf("--port");
const port = iPort >= 0 ? Number(args[iPort + 1]) : 8787;

const exemple = JSON.parse(readFileSync(`${racine}data/exemples/vente-entretien-decouverte.shuhari.json`, "utf8"));
const config = configDepuis((n) => process.env[n]);

createServer(async (req, res) => {
  const morceaux: Buffer[] = [];
  for await (const m of req) morceaux.push(m as Buffer);
  const corps = Buffer.concat(morceaux).toString("utf8");
  const entetes = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") entetes.set(k, v);
  const requete = new Request(`http://localhost${req.url ?? "/"}`, {
    method: req.method ?? "GET",
    headers: entetes,
    ...(req.method === "POST" ? { body: corps } : {}),
  });
  let fournisseur;
  if (faux) {
    let depart = "2027-01-04";
    try {
      const d = validerDemande(JSON.parse(corps));
      if (d.ok) depart = d.valeur.depart;
    } catch {
      // la fonction refusera la demande elle-même
    }
    fournisseur = fournisseurFaux([{ ok: true, texte: reponseDepuisExemple(exemple, { depart }), coupee: false }]);
  }
  const reponse = await traiterRequete(requete, config, fournisseur ? { fournisseur } : {});
  res.writeHead(reponse.status, Object.fromEntries(reponse.headers.entries()));
  res.end(await reponse.text());
}).listen(port, () => {
  console.log(`Fonction de génération du plan sur http://localhost:${port} (${faux ? "faux fournisseur" : "DeepSeek"}).`);
});
