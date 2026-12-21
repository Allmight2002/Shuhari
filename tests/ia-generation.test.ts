import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type DemandePlan, ENTETE_CODE, lireReponse, validerDemande } from "../ia/contrat.js";
import { BASE_DEEPSEEK, MODELE_DEEPSEEK, corpsRequete, fournisseurDeepSeek, lireCompletion, raisonHttp } from "../ia/deepseek.js";
import { fournisseurFaux, reponseDepuisExemple } from "../ia/faux.js";
import { A_CORRIGER, ERREURS_POUR_CORRECTION, RACCOURCIR, SYSTEME, diagnosticJson, entreesDuPrompt, genererPlan, messageCorrection } from "../ia/generation.js";
import { type ConfigServeur, DUREE_MAX_DEFAUT, configDepuis, traiterRequete } from "../ia/http.js";
import { MODELE_PROMPT } from "../ia/modele-prompt.js";
import { moduleModelePrompt } from "../outils/ia/construire.js";
import { verifier } from "../outils/plan/commandes.js";

/**
 * Lot 3 (docs/spec-plan-ia.md) : la fonction serveur qui écrit un plan avec DeepSeek. Tout
 * passe par un faux fournisseur ou un faux `fetch` : aucun appel réseau, aucune clé.
 */

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");
const EXEMPLE = JSON.parse(lire("data/exemples/vente-entretien-decouverte.shuhari.json"));

const DEMANDE: DemandePlan = {
  objectif: "Mener un entretien de découverte client structuré",
  date_cible: "2027-02-15",
  echeance: "souple",
  seances_par_semaine: 3,
  duree_seance: 30,
  depart: "2027-01-04",
  niveau: "débutant complet",
};

const bonne = (d: Pick<DemandePlan, "depart"> = DEMANDE) => ({ ok: true as const, texte: reponseDepuisExemple(EXEMPLE, d), coupee: false });
const texte = (t: string) => ({ ok: true as const, texte: t, coupee: false });

describe("IA1 · contrat : la demande", () => {
  it("accepte une demande complète et la nettoie", () => {
    const r = validerDemande({ ...DEMANDE, objectif: "  Mener un entretien  ", contraintes: "  ", inconnu: 1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeur.objectif).toBe("Mener un entretien");
    expect(r.valeur).not.toHaveProperty("contraintes");
    expect(r.valeur).not.toHaveProperty("inconnu");
  });

  it.each([
    ["objectif trop court", { objectif: "abc" }],
    ["objectif trop long", { objectif: "x".repeat(201) }],
    ["date avant 2 semaines", { date_cible: "2027-01-10" }],
    ["date après 52 semaines", { date_cible: "2028-03-01" }],
    ["échéance inconnue", { echeance: "bientot" }],
    ["rythme hors bornes", { seances_par_semaine: 8 }],
    ["rythme non entier", { seances_par_semaine: 2.5 }],
    ["durée hors bornes", { duree_seance: 5 }],
    ["précision trop longue", { contraintes: "x".repeat(301) }],
    ["remarque non texte", { remarque: 3 }],
    ["départ illisible", { depart: "04/01/2027" }],
  ])("refuse : %s", (_nom, change) => {
    expect(validerDemande({ ...DEMANDE, ...change }).ok).toBe(false);
  });

  it("refuse ce qui n'est pas un objet", () => {
    expect(validerDemande(null).ok).toBe(false);
    expect(validerDemande([DEMANDE]).ok).toBe(false);
  });

  it("lit la réponse de la fonction, et range toute forme inattendue en erreur interne", () => {
    expect(lireReponse({ ok: true, fichier: { a: 1 }, avertissements: ["x", 2] })).toEqual({ ok: true, fichier: { a: 1 }, avertissements: ["x"] });
    expect(lireReponse({ ok: false, code: "quota", message: "m" })).toEqual({ ok: false, code: "quota", message: "m" });
    expect(lireReponse({ ok: false, code: "inconnu" })).toMatchObject({ ok: false, code: "interne" });
    expect(lireReponse("bonjour")).toMatchObject({ ok: false, code: "interne" });
  });
});

describe("IA2 · le prompt", () => {
  it("ia/modele-prompt.ts est la copie exacte de outils/plan/prompt.md (npm run ia:construire)", () => {
    expect(MODELE_PROMPT).toBe(lire("outils/plan/prompt.md"));
    expect(lire("ia/modele-prompt.ts")).toBe(moduleModelePrompt(lire("outils/plan/prompt.md")));
  });

  it("passe les réponses du diagnostic au prompt du lot P, la remarque avec les contraintes", () => {
    const e = entreesDuPrompt({ ...DEMANDE, contraintes: "pas d'anglais", remarque: "plus de pratique" });
    expect(e).toMatchObject({ objectif: DEMANDE.objectif, date: "2027-02-15", echeance: "souple", rythme: 3, duree: 30, depart: "2027-01-04" });
    expect(e.contraintes).toContain("pas d'anglais");
    expect(e.contraintes).toContain("plus de pratique");
    expect(entreesDuPrompt(DEMANDE)).not.toHaveProperty("contraintes");
  });

  it("envoie la consigne système et le prompt rempli, qui demande du JSON (mode JSON de DeepSeek)", async () => {
    const f = fournisseurFaux([bonne()]);
    await genererPlan(DEMANDE, f);
    const [systeme, prompt] = f.recus[0]!;
    expect(systeme).toEqual({ role: "system", content: SYSTEME });
    expect(prompt!.role).toBe("user");
    expect(prompt!.content).toContain(DEMANDE.objectif);
    expect(prompt!.content).not.toMatch(/\{\{\w+\}\}/);
    expect(prompt!.content).not.toContain("<!--");
    expect(`${systeme!.content}${prompt!.content}`.toLowerCase()).toContain("json");
  });
});

describe("IA3 · génération avec un faux fournisseur", () => {
  it("rend un fichier de plan qui passe la vérification de l'outil, sans répéter les liens non vérifiés", async () => {
    const r = await genererPlan(DEMANDE, fournisseurFaux([bonne()]));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const v = verifier(r.fichier, { brouillon: true });
    expect(v.bloquantes).toEqual([]);
    expect((r.fichier as { depart: string }).depart).toBe(DEMANDE.depart);
    expect(r.avertissements.some((a) => a.includes("verifie_le"))).toBe(false);
  });

  it("accepte une réponse dans un bloc de code Markdown", async () => {
    const r = await genererPlan(DEMANDE, fournisseurFaux([texte(`Voici :\n\`\`\`json\n${bonne().texte}\n\`\`\``)]));
    expect(r.ok).toBe(true);
  });

  it("renvoie les erreurs à l'IA et prend la version corrigée", async () => {
    const f = fournisseurFaux([texte('{"plan": {"version_format": 1}, "catalogue": []}'), bonne()]);
    const r = await genererPlan(DEMANDE, f);
    expect(r.ok).toBe(true);
    expect(f.recus).toHaveLength(2);
    const second = f.recus[1]!;
    expect(second).toHaveLength(4);
    expect(second[2]!.role).toBe("assistant");
    expect(second[3]!.content).toContain("Le programme de vérification de Shuhari a refusé ce plan");
  });

  it("abandonne après deux essais refusés, avec trois erreurs au plus", async () => {
    const f = fournisseurFaux([texte("pas de JSON ici")]);
    const r = await genererPlan(DEMANDE, f);
    expect(r).toMatchObject({ ok: false, code: "plan_refuse" });
    expect(f.recus).toHaveLength(2);
  });

  it("un seul essai quand on le demande", async () => {
    const f = fournisseurFaux([texte("{}")]);
    await genererPlan(DEMANDE, f, { essais: 1 });
    expect(f.recus).toHaveLength(1);
  });

  it("refuse un plan dont les dates précèdent le départ demandé", async () => {
    const f = fournisseurFaux([bonne({ depart: "2026-12-01" })]);
    const r = await genererPlan(DEMANDE, f);
    expect(r).toMatchObject({ ok: false, code: "plan_refuse" });
  });

  it("après une réponse coupée, repart du prompt et demande un plan plus court", async () => {
    const f = fournisseurFaux([{ ok: true, texte: '{"plan": {', coupee: true }, bonne()]);
    const r = await genererPlan(DEMANDE, f);
    expect(r.ok).toBe(true);
    const second = f.recus[1]!;
    expect(second).toHaveLength(3);
    expect(second[2]).toEqual({ role: "user", content: RACCOURCIR });
  });

  it("réessaie après une réponse vide (mode JSON de DeepSeek)", async () => {
    const f = fournisseurFaux([texte("   "), bonne()]);
    expect((await genererPlan(DEMANDE, f)).ok).toBe(true);
    expect(f.recus[1]).toHaveLength(2);
  });

  it.each([
    ["quota", "quota"],
    ["acces", "service_indisponible"],
    ["indisponible", "service_indisponible"],
    ["trop_long", "trop_long"],
    ["reponse", "service_indisponible"],
  ] as const)("une panne « %s » du fournisseur devient « %s », sans second essai", async (raison, code) => {
    const f = fournisseurFaux([{ ok: false, raison, detail: "d" }, bonne()]);
    expect(await genererPlan(DEMANDE, f)).toMatchObject({ ok: false, code });
    expect(f.recus).toHaveLength(1);
  });

  it("ne tente pas de correction quand plus de la moitié du temps est passée", async () => {
    let t = 0;
    const f = fournisseurFaux([
      () => {
        t += 80_000;
        return texte("{}");
      },
      bonne(),
    ]);
    const r = await genererPlan(DEMANDE, f, { dureeMax: 140_000, maintenant: () => t });
    expect(r).toMatchObject({ ok: false, code: "plan_refuse" });
    expect(f.recus).toHaveLength(1);
  });

  it("le message de correction garde au plus 25 erreurs", () => {
    const m = messageCorrection(Array.from({ length: 40 }, (_, i) => `erreur ${i}`));
    expect(m.split("\n").filter((l) => l.startsWith("- erreur"))).toHaveLength(ERREURS_POUR_CORRECTION);
    expect(m).toContain("et 15 autres");
  });
});

describe("IA4 · DeepSeek (faux fetch)", () => {
  it("requête au format OpenAI : modèle deepseek-flash, sortie JSON, sans réflexion par défaut", () => {
    const c = corpsRequete([{ role: "user", content: "x" }], { cle: "k" });
    expect(c).toMatchObject({ model: "deepseek-flash", response_format: { type: "json_object" }, thinking: { type: "disabled" }, stream: false });
    expect(corpsRequete([], { cle: "k", reflexion: true }).thinking).toEqual({ type: "enabled" });
    expect(MODELE_DEEPSEEK).toBe("deepseek-flash");
  });

  it("appelle /chat/completions avec la clé en en-tête et lit le contenu", async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const faux = (async (url: string, init: RequestInit) => {
      appels.push({ url, init });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"a":1}' }, finish_reason: "stop" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await fournisseurDeepSeek({ cle: "cle-secrete", fetch: faux }).completer([{ role: "user", content: "x" }]);
    expect(r).toEqual({ ok: true, texte: '{"a":1}', coupee: false });
    expect(appels[0]!.url).toBe(`${BASE_DEEPSEEK}/chat/completions`);
    expect((appels[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer cle-secrete");
  });

  it("signale une réponse coupée par la limite de longueur", () => {
    expect(lireCompletion({ choices: [{ message: { content: "{" }, finish_reason: "length" }] })).toMatchObject({ ok: true, coupee: true });
    expect(lireCompletion({ choices: [] })).toMatchObject({ ok: false, raison: "reponse" });
  });

  it.each([
    [401, "acces"],
    [403, "acces"],
    [402, "quota"],
    [429, "indisponible"],
    [500, "indisponible"],
    [503, "indisponible"],
  ] as const)("statut %i → %s, sans la clé dans le détail", async (statut, raison) => {
    expect(raisonHttp(statut)).toBe(raison);
    const faux = (async () => new Response("non", { status: statut })) as unknown as typeof fetch;
    const r = await fournisseurDeepSeek({ cle: "cle-secrete", fetch: faux }).completer([]);
    expect(r).toMatchObject({ ok: false, raison });
    expect(JSON.stringify(r)).not.toContain("cle-secrete");
  });

  it("délai dépassé → trop_long ; réseau coupé → indisponible", async () => {
    const abandon = (async () => {
      throw Object.assign(new Error("x"), { name: "AbortError" });
    }) as unknown as typeof fetch;
    const reseau = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await fournisseurDeepSeek({ cle: "k", fetch: abandon }).completer([])).toMatchObject({ ok: false, raison: "trop_long" });
    expect(await fournisseurDeepSeek({ cle: "k", fetch: reseau }).completer([])).toMatchObject({ ok: false, raison: "indisponible" });
  });
});

describe("IA5 · la fonction serveur (Request → Response)", () => {
  const config = (c: Partial<ConfigServeur> = {}): ConfigServeur => ({ cle: "cle-secrete", codes: [], reflexion: false, dureeMax: 140_000, ...c });
  const post = (corps: unknown, entetes: Record<string, string> = {}) =>
    new Request("https://exemple.test/generer-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...entetes },
      body: typeof corps === "string" ? corps : JSON.stringify(corps),
    });

  it("rend le plan, en JSON, sans la clé", async () => {
    const r = await traiterRequete(post(DEMANDE), config(), { fournisseur: fournisseurFaux([bonne()]) });
    expect(r.status).toBe(200);
    const t = await r.text();
    expect(t).not.toContain("cle-secrete");
    const corps = lireReponse(JSON.parse(t));
    expect(corps.ok).toBe(true);
  });

  it("refuse autre chose que POST", async () => {
    const r = await traiterRequete(new Request("https://exemple.test/", { method: "GET" }), config());
    expect(r.status).toBe(405);
  });

  it("exige un code d'invitation s'il y en a de configurés", async () => {
    const f = () => ({ fournisseur: fournisseurFaux([bonne()]) });
    const sans = await traiterRequete(post(DEMANDE), config({ codes: ["abc"] }), f());
    expect(sans.status).toBe(401);
    expect(await sans.json()).toMatchObject({ code: "acces_refuse" });
    expect((await traiterRequete(post(DEMANDE, { [ENTETE_CODE]: "faux" }), config({ codes: ["abc"] }), f())).status).toBe(401);
    expect((await traiterRequete(post(DEMANDE, { [ENTETE_CODE]: " abc " }), config({ codes: ["abc", "def"] }), f())).status).toBe(200);
  });

  it.each([
    ["JSON illisible", "{"],
    ["demande hors limites", { ...DEMANDE, duree_seance: 500 }],
    ["corps trop gros", JSON.stringify({ ...DEMANDE, contraintes: "x".repeat(9000) })],
  ])("400 pour %s, sans appeler l'IA", async (_nom, corps) => {
    const f = fournisseurFaux([bonne()]);
    const r = await traiterRequete(post(corps), config(), { fournisseur: f });
    expect(r.status).toBe(400);
    expect(f.recus).toHaveLength(0);
  });

  it("sans clé configurée : 503 service_indisponible", async () => {
    const r = await traiterRequete(post(DEMANDE), config({ cle: undefined as unknown as string }));
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ code: "service_indisponible" });
  });

  it("plan refusé deux fois : 502 plan_refuse", async () => {
    const r = await traiterRequete(post(DEMANDE), config(), { fournisseur: fournisseurFaux([texte("{}")]) });
    expect(r.status).toBe(502);
  });

  it("lit la configuration dans l'environnement", () => {
    const env: Record<string, string> = { DEEPSEEK_API_KEY: " k ", SHUHARI_CODES: "a, b,,", SHUHARI_REFLEXION: "1", SHUHARI_DUREE_MAX_S: "300" };
    expect(configDepuis((n) => env[n])).toEqual({ cle: "k", codes: ["a", "b"], reflexion: true, dureeMax: 300_000 });
    expect(configDepuis(() => undefined)).toEqual({ codes: [], reflexion: false, dureeMax: DUREE_MAX_DEFAUT });
  });
});

describe("IA6 · diagnostic d'une réponse illisible", () => {
  it("situe la faute de syntaxe, avec la longueur, le début et la fin", () => {
    const d = diagnosticJson('Voici : {"plan": {"a": 1,}, "catalogue": []}');
    expect(d).toMatch(/caractères/);
    expect(d).toMatch(/position 17.*près de « .*"a": 1,\}/);
    expect(d).toMatch(/début « \{"plan"/);
    expect(d).toMatch(/fin « .*\[\]\} »/);
  });
  it("ne dit rien quand la syntaxe est bonne", () => {
    expect(diagnosticJson('{"plan": {}, "catalogue": []}')).toBe("");
  });
  it("garde la syntaxe dans le refus renvoyé par la fonction", async () => {
    const r = await genererPlan(DEMANDE, fournisseurFaux([{ ok: true, texte: '{"plan": {,}', coupee: false }, { ok: true, texte: '{"plan": {,}', coupee: false }]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/caractères/);
  });
});

describe("IA7 · un plan qui ne suit pas le rythme demandé", () => {
  /** Même plan, mais qui annonce 7 séances par semaine : le nombre de séances prévues ne suit plus. */
  const horsRythme = () => {
    const o = JSON.parse(bonne().texte) as { plan: { rythme: { seances_par_semaine: number } } };
    o.plan.rythme.seances_par_semaine = 7;
    return texte(JSON.stringify(o));
  };
  it("le plan de départ est bien hors rythme", async () => {
    const r = await genererPlan(DEMANDE, fournisseurFaux([horsRythme()]), { essais: 1 });
    expect(r.ok && r.avertissements.some((x) => x.startsWith(A_CORRIGER[0]))).toBe(true);
  });
  it("est renvoyé à l'IA pour correction, et la version corrigée est rendue", async () => {
    const f = fournisseurFaux([horsRythme(), bonne()]);
    const r = await genererPlan(DEMANDE, f);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.avertissements.some((x) => x.startsWith(A_CORRIGER[0]))).toBe(false);
    expect(f.recus).toHaveLength(2);
    expect(f.recus[1]!.at(-1)!.content).toMatch(/plan\.rythme\.seances_par_semaine/);
  });
  it("passe avec son avertissement si la correction ne suit toujours pas", async () => {
    const r = await genererPlan(DEMANDE, fournisseurFaux([horsRythme(), horsRythme()]));
    expect(r.ok && r.avertissements.some((x) => x.startsWith(A_CORRIGER[0]))).toBe(true);
  });
  it("garde le premier plan si la correction échoue", async () => {
    const illisible = await genererPlan(DEMANDE, fournisseurFaux([horsRythme(), texte("pas de JSON")]));
    expect(illisible.ok).toBe(true);
    const panne = await genererPlan(DEMANDE, fournisseurFaux([horsRythme(), { ok: false, raison: "indisponible", detail: "panne" }]));
    expect(panne.ok).toBe(true);
  });
});
