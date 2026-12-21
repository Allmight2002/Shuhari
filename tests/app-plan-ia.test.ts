import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENTETE_CODE, type ReponseGeneration } from "../ia/contrat.js";
import { fournisseurFaux, reponseDepuisExemple } from "../ia/faux.js";
import { traiterRequete } from "../ia/http.js";
import {
  DIAGNOSTIC_PAR_DEFAUT,
  MESSAGES_ECHEC,
  PHRASE_CONSENTEMENT,
  QUESTIONS_DIAGNOSTIC,
  creerPlan,
  demandeDepuisDiagnostic,
  detailPlan,
  erreurDiagnostic,
} from "../app/src/logique/plan-genere";
import { lirePlanImporte } from "../app/src/logique/plan-importe";
import { CHOIX_PARCOURS } from "../app/src/logique/reglages";
import { REGLAGES_PAR_DEFAUT, nouveauParcours } from "../app/src/parcours";

/**
 * Lot 3 côté application (docs/spec-plan-ia.md, section 3) : diagnostic, appel à la fonction
 * serveur avec un faux `fetch`, lecture du plan rendu. Aucun réseau.
 */

const AUJOURDHUI = "2027-01-03";
const ADRESSE = "https://exemple.test/functions/v1/generer-plan";
const EXEMPLE = JSON.parse(readFileSync(new URL("../data/exemples/vente-entretien-decouverte.shuhari.json", import.meta.url), "utf8"));
const DIAG = { ...DIAGNOSTIC_PAR_DEFAUT, objectif: "Mener un entretien de découverte client" };

/** Un faux `fetch` qui répond par `corps` (objet → JSON) avec le statut donné, et garde les appels. */
function fauxFetch(corps: unknown, statut = 200) {
  const appels: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    appels.push({ url, init });
    return new Response(typeof corps === "string" ? corps : JSON.stringify(corps), { status: statut });
  }) as unknown as typeof fetch;
  return { f, appels };
}

/** Le fichier que la fonction rendrait pour cette demande : le plan d'exemple, redaté, liens non vérifiés. */
function fichierPour(depart: string) {
  const { plan, catalogue } = JSON.parse(reponseDepuisExemple(EXEMPLE, { depart }));
  return { format: "shuhari-plan", version: 1, depart, plan, catalogue };
}

describe("AI1 · diagnostic (F2)", () => {
  it("cinq questions, le but (lot M) et une précision facultative", () => {
    expect(Object.keys(QUESTIONS_DIAGNOSTIC)).toEqual(["objectif", "pourquoi", "dateVisee", "niveauVise", "semaines", "seances", "duree", "niveau", "contraintes"]);
  });

  it("la demande part de demain et vise la date dans le nombre de semaines choisi", () => {
    const d = demandeDepuisDiagnostic({ ...DIAG, semaines: 6, dateImposee: true, contraintes: " pas d'anglais " }, AUJOURDHUI, " plus court ");
    expect(d).toEqual({
      objectif: DIAG.objectif,
      depart: "2027-01-04",
      date_cible: "2027-02-15",
      echeance: "fixe",
      seances_par_semaine: 3,
      duree_seance: 30,
      niveau: "débutant complet",
      contraintes: "pas d'anglais",
      remarque: "plus court",
      type: "auto",
    });
    expect(demandeDepuisDiagnostic(DIAG, AUJOURDHUI)).not.toHaveProperty("remarque");
  });

  it("un objectif vide ou trop long bloque l'envoi, avec une phrase", () => {
    expect(erreurDiagnostic(DIAGNOSTIC_PAR_DEFAUT)).toMatch(/objectif/);
    expect(erreurDiagnostic({ ...DIAG, objectif: "x".repeat(201) })).toMatch(/200/);
    expect(erreurDiagnostic({ ...DIAG, contraintes: "x".repeat(301) })).toMatch(/300/);
    expect(erreurDiagnostic(DIAG)).toBeNull();
  });

  it("dit avant l'envoi où partent les réponses", () => {
    expect(PHRASE_CONSENTEMENT).toContain("DeepSeek");
    expect(PHRASE_CONSENTEMENT).toMatch(/ni ton nom/);
  });
});

describe("AI2 · appel à la fonction serveur", () => {
  const demande = demandeDepuisDiagnostic(DIAG, AUJOURDHUI);

  it("sans adresse configurée : rien n'est envoyé", async () => {
    const { f, appels } = fauxFetch({});
    expect(await creerPlan(null, demande, { fetch: f })).toMatchObject({ ok: false, motif: "pas_de_service" });
    expect(appels).toHaveLength(0);
  });

  it("envoie la demande en POST JSON, avec le code d'invitation s'il y en a un", async () => {
    const { f, appels } = fauxFetch({ ok: true, fichier: fichierPour(demande.depart), avertissements: [] });
    await creerPlan(ADRESSE, demande, { fetch: f, code: " abc " });
    expect(appels[0]!.url).toBe(ADRESSE);
    expect(appels[0]!.init.method).toBe("POST");
    expect((appels[0]!.init.headers as Record<string, string>)[ENTETE_CODE]).toBe("abc");
    expect(JSON.parse(appels[0]!.init.body as string)).toEqual(demande);
  });

  it("lit le plan rendu, même si personne n'a encore ouvert ses liens, et il démarre un parcours", async () => {
    const { f } = fauxFetch({ ok: true, fichier: fichierPour(demande.depart), avertissements: ["a"] });
    const r = await creerPlan(ADRESSE, demande, { fetch: f });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.avertissements).toEqual(["a"]);
    expect(r.source.catalogue.every((c) => c.verifie_le === null)).toBe(true);
    const p = nouveauParcours(REGLAGES_PAR_DEFAUT, AUJOURDHUI, r.source);
    expect(p.ok).toBe(true);
    if (p.ok) expect(p.valeur.suivi.dateDebut).toBe(AUJOURDHUI);
  });

  it("le même plan, reçu en fichier, reste refusé tant que ses liens ne sont pas vérifiés (P-D1)", () => {
    const l = lirePlanImporte(JSON.stringify(fichierPour(demande.depart)));
    expect(l.ok).toBe(false);
  });

  it("refuse un plan rendu hors format, sans rien enregistrer", async () => {
    const { f } = fauxFetch({ ok: true, fichier: { format: "shuhari-plan", version: 1, depart: demande.depart, plan: {}, catalogue: [] }, avertissements: [] });
    const r = await creerPlan(ADRESSE, demande, { fetch: f });
    expect(r).toMatchObject({ ok: false, motif: "plan_illisible" });
  });

  it.each(["demande_invalide", "acces_refuse", "service_indisponible", "quota", "trop_long", "plan_refuse", "interne"] as const)(
    "erreur « %s » de la fonction : message en clair",
    async (code) => {
      const { f } = fauxFetch({ ok: false, code, message: "détail technique" } satisfies ReponseGeneration, 503);
      const r = await creerPlan(ADRESSE, demande, { fetch: f });
      expect(r).toEqual({ ok: false, motif: code, message: MESSAGES_ECHEC[code] });
      expect(r.ok ? "" : r.message).not.toContain("détail technique");
    },
  );

  it("hors ligne : le message le dit, et rappelle que le reste marche sans internet", async () => {
    const f = (async () => {
      throw new TypeError("Network request failed");
    }) as unknown as typeof fetch;
    const r = await creerPlan(ADRESSE, demande, { fetch: f });
    expect(r).toMatchObject({ ok: false, motif: "hors_ligne" });
    expect(MESSAGES_ECHEC.hors_ligne).toMatch(/sans internet/);
  });

  it("abandonne après le délai : trop_long", async () => {
    const f = ((_url: string, init: RequestInit) =>
      new Promise((_ok, non) => {
        init.signal?.addEventListener("abort", () => non(Object.assign(new Error("aborted"), { name: "AbortError" })));
      })) as unknown as typeof fetch;
    expect(await creerPlan(ADRESSE, demande, { fetch: f, delaiMs: 10 })).toMatchObject({ ok: false, motif: "trop_long" });
  });

  it("réponse qui n'est pas du JSON (passerelle en panne) : service indisponible ou code refusé", async () => {
    expect(await creerPlan(ADRESSE, demande, { fetch: fauxFetch("<html>", 502).f })).toMatchObject({ motif: "service_indisponible" });
    expect(await creerPlan(ADRESSE, demande, { fetch: fauxFetch("non", 401).f })).toMatchObject({ motif: "acces_refuse" });
  });

  it("une demande hors limites n'est pas envoyée", async () => {
    const { f, appels } = fauxFetch({});
    expect(await creerPlan(ADRESSE, { ...demande, duree_seance: 3 }, { fetch: f })).toMatchObject({ motif: "demande_invalide" });
    expect(appels).toHaveLength(0);
  });

  it("de bout en bout avec la vraie fonction serveur et un faux fournisseur", async () => {
    const fournisseur = fournisseurFaux([{ ok: true, texte: reponseDepuisExemple(EXEMPLE, demande), coupee: false }]);
    const f = ((url: string, init: RequestInit) =>
      traiterRequete(new Request(url, init), { cle: "k", codes: ["abc"], reflexion: false, dureeMax: 140_000 }, { fournisseur })) as unknown as typeof fetch;
    const r = await creerPlan(ADRESSE, demande, { fetch: f, code: "abc" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.source.plan.objectif).toBe(EXEMPLE.plan.objectif);
  });
});

describe("AI3 · relecture (F4) et entrées", () => {
  it("le plan entier, compétence, étape et séance, avec le type d'épreuve", () => {
    const lignes = detailPlan({ plan: EXEMPLE.plan, depart: EXEMPLE.depart, catalogue: EXEMPLE.catalogue });
    const seances = EXEMPLE.plan.competences.flatMap((c: { etapes: { seances: unknown[] }[] }) => c.etapes.flatMap((e) => e.seances));
    expect(lignes.filter((l) => l.niveau === 2)).toHaveLength(seances.length);
    expect(lignes[0]!.texte).toMatch(/^1\. /);
    expect(lignes.find((l) => l.niveau === 1)!.texte).toMatch(/épreuve : /);
  });

  it("l'installation et « Commencer un parcours » proposent « Créer mon plan avec l'IA »", () => {
    expect(CHOIX_PARCOURS.creer.titre).toBe("Créer mon plan avec l’IA");
    for (const f of ["installation", "commencer-parcours"]) {
      const s = readFileSync(new URL(`../app/src/app/${f}.tsx`, import.meta.url), "utf8");
      expect(s).toContain("creationDisponible()");
      expect(s).toContain("reprendrePlanCree()");
      expect(s).toContain("'/creer-plan'");
    }
  });

  it("aucune clé ni adresse DeepSeek dans l'application", () => {
    for (const f of ["src/planIA.ts", "src/logique/plan-genere.ts", "src/app/creer-plan.tsx", "app.json"]) {
      const s = readFileSync(new URL(`../app/${f}`, import.meta.url), "utf8");
      expect(s).not.toMatch(/api\.deepseek\.com|sk-[A-Za-z0-9]{8,}|DEEPSEEK_API_KEY/);
    }
  });
});
