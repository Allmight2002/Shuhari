import { afterEach, describe, expect, it, vi } from "vitest";
import { fournisseurFaux } from "../ia/faux.js";
import { type ConfigServeur, type Dependances, traiterRequete } from "../ia/http.js";
import { type Compte, LIMITES_PAR_DEFAUT, compter, limitesDepuis, reseauDe } from "../ia/limite.js";
import { LIMITES_SAVOIRS } from "../ia/savoirs.js";
import worker, { type Environnement } from "../serveur/cloudflare.js";
import { Compteur, type EspaceCompteur } from "../serveur/compteur.js";

/** Limite des demandes envoyées à l'IA par jour. Aucun appel réseau : l'IA est simulée. */

const PLAN = {
  objectif: "Apprendre les bases de Python",
  depart: "2027-01-02",
  date_cible: "2027-02-27",
  echeance: "souple",
  seances_par_semaine: 3,
  duree_seance: 30,
};
const LECTURES = { objectif: "Apprendre Python", langue: "fr", competences: [{ titre: "Les variables", notions: ["variables"] }] };
const SAVOIRS = {
  objectif: "Apprendre les bases",
  langue: "fr",
  etapes: [{ titre: "Les variables", notions: ["variables"], faits: [], mots: [] }],
  autres: [],
};
const DEMANDES: [string, unknown][] = [
  ["/", PLAN],
  ["/lectures", LECTURES],
  ["/savoirs", SAVOIRS],
];

const requete = (chemin: string, corps: unknown, entetes: Record<string, string> = {}) =>
  new Request(`https://service.example${chemin}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...entetes },
    body: JSON.stringify(corps),
  });
const config: ConfigServeur = { cle: "cle", codes: [], reflexion: false, dureeMax: 140_000 };
const panne = { ok: false, raison: "indisponible", detail: "x" } as const;

/** Un Durable Object en mémoire, comme Cloudflare en crée un par nom. */
function espaceEnMemoire(): EspaceCompteur {
  const objets = new Map<unknown, Compteur>();
  return {
    idFromName: (nom) => nom,
    get(id) {
      let objet = objets.get(id);
      if (!objet) {
        const valeurs = new Map<string, unknown>();
        objet = new Compteur({
          storage: {
            get: async <T>(cle: string) => valeurs.get(cle) as T | undefined,
            put: async (cle, valeur) => void valeurs.set(cle, valeur),
          },
        });
        objets.set(id, objet);
      }
      return { fetch: (url, init) => objet.fetch(new Request(url, init)) };
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("compter", () => {
  const limites = { parJour: 3, parAdresse: 2 };
  const passer = (adresses: string[], jour = "2027-01-01", depart?: Compte) =>
    adresses.reduce<{ compte: Compte | undefined; reponses: boolean[] }>(
      (etat, a) => {
        const suite = compter(etat.compte, jour, a, limites);
        return { compte: suite ?? etat.compte, reponses: [...etat.reponses, suite !== null] };
      },
      { compte: depart, reponses: [] },
    );

  it("arrête une adresse à sa part, puis tout le monde au plafond du jour", () => {
    expect(passer(["a", "a", "a", "b", "c"]).reponses).toEqual([true, true, false, true, false]);
  });

  it("repart de zéro le lendemain", () => {
    const hier = passer(["a", "a", "b"]).compte;
    expect(passer(["a"], "2027-01-02", hier).compte).toEqual({ jour: "2027-01-02", total: 1, adresses: { a: 1 } });
  });

  it("0 ferme le service", () => {
    expect(compter(undefined, "2027-01-01", "a", { parJour: 0, parAdresse: 5 })).toBeNull();
  });

  it("une création complète tient plusieurs fois dans la part d'une adresse", () => {
    // Le plan, les lectures, puis les faits et les mots d'un plan de 20 étapes.
    const creation = 2 + Math.ceil(20 / LIMITES_SAVOIRS.etapes);
    expect(LIMITES_PAR_DEFAUT.parAdresse).toBeGreaterThanOrEqual(4 * creation);
    expect(LIMITES_PAR_DEFAUT.parJour).toBeGreaterThan(LIMITES_PAR_DEFAUT.parAdresse);
  });
});

describe("réglages et adresses", () => {
  const depuis = (env: Record<string, string>) => limitesDepuis((n) => env[n]);

  it("lit les limites, et garde les valeurs par défaut si elles sont absentes ou illisibles", () => {
    expect(depuis({ SHUHARI_LIMITE_JOUR: " 250 ", SHUHARI_LIMITE_ADRESSE: "0" })).toEqual({ parJour: 250, parAdresse: 0 });
    expect(depuis({})).toEqual(LIMITES_PAR_DEFAUT);
    expect(depuis({ SHUHARI_LIMITE_JOUR: "", SHUHARI_LIMITE_ADRESSE: "beaucoup" })).toEqual(LIMITES_PAR_DEFAUT);
  });

  it("garde une adresse IPv4 entière et le début d'une adresse IPv6", () => {
    expect(reseauDe("203.0.113.7")).toBe("203.0.113.7");
    expect(reseauDe("2001:DB8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2");
    expect(reseauDe("2001:0db8:0001:0002::9")).toBe("2001:db8:1:2");
    expect(reseauDe("2001:db8::1")).toBe("2001:db8:0:0");
  });
});

describe("le serveur et la limite", () => {
  it.each(DEMANDES)("POST %s au-delà de la limite : 429, sans appel à l'IA", async (chemin, corps) => {
    const fournisseur = fournisseurFaux([panne]);
    const rep = await traiterRequete(requete(chemin, corps), config, { fournisseur, limite: async () => false });
    expect(rep.status).toBe(429);
    expect(await rep.json()).toMatchObject({ ok: false, code: "quota" });
    expect(fournisseur.recus).toHaveLength(0);
  });

  it.each(DEMANDES)("POST %s avec un compteur en panne : refus, sans appel à l'IA", async (chemin, corps) => {
    const fournisseur = fournisseurFaux([panne]);
    const limite = async () => {
      throw new Error("compteur");
    };
    const rep = await traiterRequete(requete(chemin, corps), config, { fournisseur, limite });
    expect(rep.status).toBe(503);
    expect(await rep.json()).toMatchObject({ ok: false, code: "service_indisponible" });
    expect(fournisseur.recus).toHaveLength(0);
  });

  it("une demande refusée plus tôt n'entame pas la limite", async () => {
    let comptees = 0;
    const deps: Dependances = {
      fournisseur: fournisseurFaux([panne]),
      limite: async () => {
        comptees += 1;
        return true;
      },
    };
    await traiterRequete(requete("/", PLAN), { ...config, codes: ["bon"] }, deps);
    await traiterRequete(requete("/", { objectif: "x" }), config, deps);
    await traiterRequete(new Request("https://service.example/"), config, deps);
    expect(comptees).toBe(0);
  });
});

describe("Cloudflare : le Worker et son compteur", () => {
  const environnement = (): Environnement => ({
    DEEPSEEK_API_KEY: "cle",
    SHUHARI_LIMITE_JOUR: "3",
    SHUHARI_LIMITE_ADRESSE: "2",
    COMPTEUR: espaceEnMemoire(),
  });
  const depuis = (env: Environnement, ip: string) => worker.fetch(requete("/savoirs", SAVOIRS, { "cf-connecting-ip": ip }), env);
  const faux = () => {
    const appels = vi.fn(async () => new Response("non", { status: 500 }));
    vi.stubGlobal("fetch", appels);
    return appels;
  };

  it("compte par adresse puis au total, et n'appelle plus l'IA ensuite", async () => {
    const appels = faux();
    const env = environnement();
    const statuts: number[] = [];
    for (const ip of ["198.51.100.1", "198.51.100.1", "198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
      statuts.push((await depuis(env, ip)).status);
    }
    expect(statuts.map((s) => s === 429)).toEqual([false, false, true, false, true]);
    expect(appels).toHaveBeenCalledTimes(3);
  });

  it("accepte de nouveau le lendemain (UTC)", async () => {
    faux();
    const env = environnement();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-01T23:59:00Z"));
    await depuis(env, "198.51.100.1");
    await depuis(env, "198.51.100.1");
    expect((await depuis(env, "198.51.100.1")).status).toBe(429);
    vi.setSystemTime(new Date("2027-01-02T00:01:00Z"));
    expect((await depuis(env, "198.51.100.1")).status).not.toBe(429);
  });
});
