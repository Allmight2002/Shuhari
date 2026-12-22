import { describe, expect, it } from "vitest";
import { motDuJour } from "../app/src/logique/rappels";
import { ajouterSavoirs, chercherSavoirs, completerSavoirs, demandeSavoirsDe, etapesACompleter, garderSavoirs } from "../app/src/logique/savoirs";
import { type Parcours, REGLAGES_PAR_DEFAUT, nouveauParcours } from "../app/src/parcours";
import { fournisseurFaux } from "../ia/faux.js";
import { traiterRequete } from "../ia/http.js";
import { type DemandeSavoirs, type SavoirsEtape, lireReponseSavoirs, lireSavoirs, promptSavoirs, validerDemandeSavoirs } from "../ia/savoirs.js";
import catalogueJson from "../data/catalogue-python-fr.json";
import planJson from "../data/plan-python-debutant.json";
import { type Plan, ajouterJours, faitsDeLEtape, indexerEtapes, motsAPlacer, validerPlanAvecCatalogue } from "../src/index.js";
import { ok } from "./outils.js";

/**
 * Dix faits et cinq mots par étape (docs/spec-notifications.md, section 15) : fonction
 * POST /savoirs, demande par lots, ajout au plan. Aucun appel réseau : l'IA est simulée.
 */

const JOUR = "2027-01-01";
const plan = planJson as unknown as Plan;
const nbEtapes = indexerEtapes(plan).length;

const DEMANDE: DemandeSavoirs = {
  objectif: "Apprendre les bases",
  langue: "fr",
  etapes: [{ titre: "Les variables", notions: ["variables"], faits: ["Un fait déjà écrit."], mots: ["boucle"] }],
  autres: ["Les listes"],
};

const mot = (m: string) => ({ mot: m, idee: `Glisse « ${m} » dans une phrase.` });

/** Ce qu'une IA pourrait rendre : des redites, un emoji, un texte trop long, et de bons éléments. */
const reponseIA = JSON.stringify({
  etapes: [
    {
      etape: 0,
      faits: ["un fait DEJA écrit !", "Fait neuf 1.", "Fait neuf 1", "Avec un emoji 🎉", "x".repeat(201), ...Array.from({ length: 12 }, (_, i) => `Autre fait ${i}.`)],
      mots: [mot("Boucle"), mot("liste"), mot("liste"), mot("indice"), mot("type"), mot("valeur"), mot("clé")],
    },
  ],
});

const requete = (corps: unknown, code?: string) =>
  new Request("https://service.example/savoirs", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(code ? { "x-shuhari-code": code } : {}) },
    body: JSON.stringify(corps),
  });
const config = { cle: "cle", codes: ["bon"], reflexion: false, dureeMax: 140_000 };

describe("POST /savoirs", () => {
  it("rend ce qui manque, sans redite, sans emoji ni texte trop long", async () => {
    const fournisseur = fournisseurFaux([{ ok: true, texte: reponseIA, coupee: false }]);
    const rep = await traiterRequete(requete(DEMANDE, "bon"), config, { fournisseur });
    expect(rep.status).toBe(200);
    const r = lireReponseSavoirs(await rep.json(), 1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [e] = r.etapes;
    expect(e!.faits).toHaveLength(9);
    expect(e!.faits[0]).toBe("Fait neuf 1.");
    expect(e!.faits.join(" ")).not.toMatch(/emoji|DEJA|xxx/);
    expect(e!.mots.map((m) => m.mot)).toEqual(["liste", "indice", "type", "valeur"]);
    expect(fournisseur.recus[0]![1]!.content).toContain("9 faits, 4 mots");
  });

  it("code d'invitation et demande invalide : refus sans appel à l'IA", async () => {
    const fournisseur = fournisseurFaux([{ ok: true, texte: reponseIA, coupee: false }]);
    expect((await traiterRequete(requete(DEMANDE, "faux"), config, { fournisseur })).status).toBe(401);
    const trop = { ...DEMANDE, etapes: Array.from({ length: 4 }, () => DEMANDE.etapes[0]) };
    expect((await traiterRequete(requete(trop, "bon"), config, { fournisseur })).status).toBe(400);
    expect(fournisseur.recus).toHaveLength(0);
  });

  it("réponse illisible ou panne : une erreur que l'application sait lire", async () => {
    for (const sortie of [{ ok: true as const, texte: "pas de JSON", coupee: false }, { ok: false as const, raison: "quota" as const, detail: "crédit" }]) {
      const rep = await traiterRequete(requete(DEMANDE, "bon"), config, { fournisseur: fournisseurFaux([sortie]) });
      expect(rep.status).toBe(503);
      expect(lireReponseSavoirs(await rep.json(), 1)).toMatchObject({ ok: false });
    }
    expect(lireSavoirs("{}", DEMANDE)).toEqual([{ faits: [], mots: [] }]);
    expect(promptSavoirs(DEMANDE)).toContain("Les listes");
  });
});

/** Des savoirs neufs pour chaque étape d'une demande. */
const savoirsDe = (d: DemandeSavoirs): SavoirsEtape[] =>
  d.etapes.map((e) => ({
    faits: Array.from({ length: 12 }, (_, i) => `${e.titre} : fait ${i}.`),
    mots: Array.from({ length: 6 }, (_, i) => mot(`${e.titre.slice(0, 20)} ${i}`)),
  }));

describe("compléter un plan", () => {
  it("demande au plus 3 étapes, avec ce qu'elles ont déjà", () => {
    expect(etapesACompleter(plan)).toHaveLength(nbEtapes);
    const d = demandeSavoirsDe(plan, [0, 1, 2], "débutant")!;
    expect(validerDemandeSavoirs(d).ok).toBe(true);
    expect(d.etapes[0]!.faits).toEqual(faitsDeLEtape(indexerEtapes(plan)[0]!.etape));
    expect(d.autres.length).toBeGreaterThan(0);
    expect(demandeSavoirsDe(plan, [0, 1, 2, 3])).toBeNull();
  });

  it("vise 10 faits et 5 mots, sans dépasser, et garde un plan valide", () => {
    const d = demandeSavoirsDe(plan, [0, 1, 2])!;
    const suite = ajouterSavoirs(plan, [0, 1, 2], d, savoirsDe(d));
    for (const x of indexerEtapes(suite).slice(0, 3)) {
      expect(faitsDeLEtape(x.etape)).toHaveLength(10);
      expect(motsAPlacer(x.etape)).toHaveLength(5);
    }
    expect(validerPlanAvecCatalogue(suite, catalogueJson as never).ok).toBe(true);
    expect(etapesACompleter(suite)[0]).toBe(3);
    // Un titre qui a changé entre-temps : l'étape n'est pas touchée.
    const autre = { ...d, etapes: d.etapes.map((e) => ({ ...e, titre: "Autre sujet" })) };
    expect(ajouterSavoirs(plan, [0, 1, 2], autre, savoirsDe(autre))).toEqual(plan);
  });

  it("enregistrer un plan lu avant l'ajout ne perd pas les faits arrivés depuis", () => {
    const d = demandeSavoirsDe(plan, [0, 1, 2])!;
    const range = ajouterSavoirs(plan, [0, 1, 2], d, savoirsDe(d));
    expect(garderSavoirs(range, plan)).toEqual(range);
    expect(garderSavoirs(plan, range)).toBe(range);
  });

  it("lot par lot : complet, puis partiel ou échec si le service lâche", async () => {
    const lancer = async (reussis: number) => {
      let courant = plan;
      let appels = 0;
      const bilan = await completerSavoirs(plan, {
        chercher: async (d) => ((appels += 1) > reussis ? { ok: false } : { ok: true, etapes: savoirsDe(d) }),
        ranger: async (rangs, d, savoirs) => (courant = ajouterSavoirs(courant, rangs, d, savoirs)),
      });
      return { bilan, reste: etapesACompleter(courant).length, courant };
    };
    const tout = await lancer(Infinity);
    expect(tout).toMatchObject({ bilan: "complet", reste: 0 });
    expect((await lancer(1)).bilan).toBe("partiel");
    expect((await lancer(0))).toMatchObject({ bilan: "echec", reste: nbEtapes });
    expect(await completerSavoirs(tout.courant, { chercher: async () => ({ ok: false }), ranger: async () => null })).toBe("rien");
  });

  it("appelle <adresse>/savoirs avec le code, et ne lève jamais", async () => {
    const d = demandeSavoirsDe(plan, [0])!;
    let recu: { url: string; code: string | null } | null = null;
    const f = (async (url: string, init: RequestInit) => {
      recu = { url, code: new Headers(init.headers).get("x-shuhari-code") };
      return new Response(JSON.stringify({ ok: true, etapes: savoirsDe(d) }));
    }) as unknown as typeof fetch;
    expect((await chercherSavoirs("https://service.example/", d, { fetch: f, code: "bon" })).ok).toBe(true);
    expect(recu).toEqual({ url: "https://service.example/savoirs", code: "bon" });
    const panne = (async () => Promise.reject(new Error("hors ligne"))) as unknown as typeof fetch;
    expect(await chercherSavoirs("https://service.example", d, { fetch: panne })).toEqual({ ok: false });
  });

  it("avec 5 mots, le mot du jour ne revient pas avant 5 jours", () => {
    const d = demandeSavoirsDe(plan, [0, 1, 2])!;
    const depart: Parcours = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
    const p = { ...depart, suivi: { ...depart.suivi, plan: ajouterSavoirs(depart.suivi.plan, [0, 1, 2], d, savoirsDe(d)) } };
    const mots = Array.from({ length: 30 }, (_, i) => motDuJour(p, ajouterJours(JOUR, i), JOUR)!.mot);
    mots.forEach((m, i) => expect(mots.slice(Math.max(0, i - 4), i)).not.toContain(m));
    expect(new Set(mots).size).toBe(5);
  });
});
