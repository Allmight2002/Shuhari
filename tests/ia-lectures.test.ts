import { describe, expect, it } from "vitest";
import { fournisseurFaux } from "../ia/faux.js";
import { traiterRequete } from "../ia/http.js";
import {
  type Candidat,
  type DemandeLectures,
  LIMITES_LECTURES,
  adresseOembed,
  adresseOpenLibrary,
  auteurCorrespond,
  candidatDepuis,
  chercherLectures,
  idVideoYoutube,
  lireCandidats,
  lireLecture,
  lireLectures,
  lireReponseLectures,
  motsDuSujet,
  promptLectures,
  titreProche,
  validerDemandeLectures,
  verifierCandidats,
} from "../ia/lectures.js";

/**
 * Lectures conseillées (lot R2, docs/spec-ressources-et-profil.md, sections 5 et 7) :
 * lecture tolérante, vérification par Open Library et YouTube, fonction POST /lectures.
 * Aucun appel réseau : les sources sont simulées.
 */

const JOUR = "2026-12-17";

const livre = (o: Partial<Record<string, unknown>> = {}) => ({
  id: "ol-OL1W",
  format: "livre",
  titre: "Apprendre à programmer avec Python 3",
  auteurs: ["Gérard Swinnen"],
  annee: 2005,
  niveau: "shu",
  competence: 0,
  pourquoi: "Le manuel de référence pour débuter.",
  reference: { type: "openlibrary", oeuvre: "OL1W" },
  verifie: { par: "openlibrary", le: JOUR },
  ...o,
});

const video = (id: string, o: Partial<Record<string, unknown>> = {}) => ({
  id: `yt-${id}`,
  format: "video",
  titre: "Learn Python",
  auteurs: ["freeCodeCamp.org"],
  annee: null,
  niveau: "ha",
  competence: null,
  pourquoi: "Un cours complet.",
  reference: { type: "youtube", video: id },
  verifie: { par: "youtube", le: JOUR },
  ...o,
});

const DEMANDE: DemandeLectures = {
  objectif: "Apprendre à programmer en Python depuis zéro",
  langue: "fr",
  competences: [
    { titre: "Écrire ses premiers programmes", notions: ["variable", "print"] },
    { titre: "Faire décider et répéter", notions: ["boucle for", "liste"] },
  ],
};

/** Fausses sources : réponses Open Library par titre demandé, oEmbed par identifiant de vidéo. */
function sources(livres: Record<string, unknown[]>, videos: Record<string, { title: string; author_name?: string } | number>) {
  const appels: string[] = [];
  const f = (async (entree: string | URL | Request) => {
    const url = new URL(String(entree));
    appels.push(url.toString());
    if (url.hostname === "openlibrary.org") {
      const docs = livres[url.searchParams.get("title") ?? ""] ?? [];
      return new Response(JSON.stringify({ docs }), { status: 200 });
    }
    const id = new URL(url.searchParams.get("url") ?? "").searchParams.get("v") ?? "";
    const r = videos[id];
    if (r === undefined) return new Response("Not Found", { status: 404 });
    if (typeof r === "number") return new Response("", { status: r });
    return new Response(JSON.stringify(r), { status: 200 });
  }) as unknown as typeof fetch;
  return { f, appels };
}

const sansAttente = { attendre: async () => undefined };

describe("LR1 · une lecture n'est gardée que bien formée et vérifiée", () => {
  it("lit une lecture valide", () => {
    expect(lireLecture(livre())).toMatchObject({ id: "ol-OL1W", format: "livre", verifie: { par: "openlibrary" } });
    expect(lireLecture(video("rfscVS0vtbw"))).toMatchObject({ id: "yt-rfscVS0vtbw", annee: null });
  });

  it.each([
    ["sans vérification", livre({ verifie: undefined })],
    ["date de vérification fausse", livre({ verifie: { par: "openlibrary", le: "hier" } })],
    ["vérifiée par une autre source que sa référence", livre({ verifie: { par: "youtube", le: JOUR } })],
    ["un livre qui pointe vers YouTube", livre({ reference: { type: "youtube", video: "rfscVS0vtbw" } })],
    ["une vidéo à l'identifiant mal formé", video("court")],
    ["une œuvre à la clé mal formée", livre({ reference: { type: "openlibrary", oeuvre: "/works/OL1W" } })],
    ["un pourquoi trop long", livre({ pourquoi: "x".repeat(LIMITES_LECTURES.pourquoi + 1) })],
    ["un niveau inconnu", livre({ niveau: "expert" })],
    ["un format inconnu", livre({ format: "podcast" })],
  ])("écarte %s", (_nom, x) => {
    expect(lireLecture(x)).toBeNull();
  });

  it("une vérification par une personne vaut pour toute référence (plan importé)", () => {
    expect(lireLecture(livre({ verifie: { par: "personne", le: JOUR } }))).not.toBeNull();
    expect(lireLecture(video("rfscVS0vtbw", { verifie: { par: "personne", le: JOUR } }))).not.toBeNull();
  });

  it("écarte une compétence hors du plan", () => {
    expect(lireLecture(livre({ competence: 5 }), 3)).toBeNull();
    expect(lireLecture(livre({ competence: 2 }), 3)).not.toBeNull();
  });

  it("liste : écarte sans bruit l'invalide et les doublons, 4 par niveau, 12 en tout", () => {
    expect(lireLectures(undefined)).toEqual([]);
    expect(lireLectures("rien")).toEqual([]);
    const ids = Array.from({ length: 20 }, (_, i) => `vid${String(i).padStart(8, "0")}`);
    const liste = [
      livre(),
      livre(),
      { abime: true },
      ...ids.slice(0, 6).map((id) => video(id, { niveau: "shu" })),
      ...ids.slice(6, 20).map((id, i) => video(id, { niveau: i % 2 === 0 ? "ha" : "ri" })),
    ];
    const lues = lireLectures(liste);
    expect(lues).toHaveLength(LIMITES_LECTURES.parParcours);
    for (const n of ["shu", "ha", "ri"]) expect(lues.filter((l) => l.niveau === n)).toHaveLength(4);
    expect(new Set(lues.map((l) => l.id)).size).toBe(lues.length);
  });
});

describe("LR2 · comparer un titre et un auteur", () => {
  it("80 % des mots significatifs, sans accents ni articles", () => {
    expect(titreProche("Apprendre à programmer avec Python 3", "Apprendre a programmer avec Python 3")).toBe(true);
    expect(titreProche("Le Petit Prince", "Petit prince")).toBe(true);
    expect(titreProche("Python pour les nuls", "Python for kids")).toBe(false);
    expect(titreProche("Fluent Python", "Fluent Python: Clear, Concise, and Effective Programming")).toBe(true);
    expect(titreProche("Un livre inventé sur Python", "Python")).toBe(false);
  });

  it("le nom de famille de l'auteur demandé", () => {
    expect(auteurCorrespond("Gérard Swinnen", ["Gerard Swinnen"])).toBe(true);
    expect(auteurCorrespond("Allen B. Downey", ["Allen Downey"])).toBe(true);
    expect(auteurCorrespond("Allen B. Downey", ["Jean Dupont"])).toBe(false);
  });

  it("identifiant d'une vidéo YouTube, depuis plusieurs formes d'adresse", () => {
    expect(idVideoYoutube("https://www.youtube.com/watch?v=rfscVS0vtbw&t=10")).toBe("rfscVS0vtbw");
    expect(idVideoYoutube("https://youtu.be/rfscVS0vtbw")).toBe("rfscVS0vtbw");
    expect(idVideoYoutube("https://m.youtube.com/shorts/rfscVS0vtbw")).toBe("rfscVS0vtbw");
    expect(idVideoYoutube("rfscVS0vtbw")).toBe("rfscVS0vtbw");
    expect(idVideoYoutube("https://exemple.org/watch?v=rfscVS0vtbw")).toBeNull();
    expect(idVideoYoutube("https://www.youtube.com/watch?v=trop-court")).toBeNull();
  });

  it("les adresses des sources", () => {
    expect(adresseOpenLibrary("Think Python", "Allen B. Downey")).toBe(
      "https://openlibrary.org/search.json?title=Think+Python&author=Allen+B.+Downey&fields=key%2Ctitle%2Cauthor_name%2Cfirst_publish_year&limit=3",
    );
    expect(adresseOembed("rfscVS0vtbw")).toBe("https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DrfscVS0vtbw&format=json");
  });

  it("les mots du sujet laissent de côté les mots trop généraux", () => {
    const mots = motsDuSujet(DEMANDE);
    expect(mots).toContain("python");
    expect(mots).toContain("boucle");
    expect(mots).not.toContain("apprendre");
    expect(mots).not.toContain("premiers");
  });
});

describe("LR3 · ce que l'IA propose", () => {
  it("garde les candidats complets, 12 au plus, et coupe un pourquoi trop long", () => {
    const texte = JSON.stringify({
      lectures: [
        { format: "livre", titre: "Think Python", auteur: "Allen B. Downey", niveau: "ha", competence: 1, pourquoi: "p".repeat(200) },
        { format: "livre", titre: "Sans auteur", niveau: "ha", competence: 0, pourquoi: "x" },
        { format: "video", titre: "Une vidéo", video: "https://www.youtube.com/watch?v=rfscVS0vtbw", niveau: "shu", competence: 9, pourquoi: "y" },
        { format: "video", titre: "Sans adresse", niveau: "shu", competence: 0, pourquoi: "z" },
        ...Array.from({ length: 15 }, (_, i) => ({ format: "livre", titre: `Livre ${i}`, auteur: "A B", niveau: "ri", competence: null, pourquoi: "w" })),
      ],
    });
    const c = lireCandidats(`Voici : ${texte}`, 2);
    expect(c).toHaveLength(LIMITES_LECTURES.candidats);
    expect(c[0]).toMatchObject({ titre: "Think Python", auteur: "Allen B. Downey", competence: 1 });
    expect([...c[0]!.pourquoi].length).toBeLessThanOrEqual(LIMITES_LECTURES.pourquoi);
    expect(c[1]).toMatchObject({ format: "video", video: "rfscVS0vtbw", competence: null });
    expect(lireCandidats("pas de JSON", 2)).toEqual([]);
  });

  it("une lecture déjà écrite redevient un candidat, pour la revérifier", () => {
    expect(candidatDepuis(livre(), 3)).toMatchObject({ titre: "Apprendre à programmer avec Python 3", auteur: "Gérard Swinnen" });
    expect(candidatDepuis(video("rfscVS0vtbw"), 3)).toMatchObject({ video: "rfscVS0vtbw" });
  });

  it("le prompt donne les compétences avec leur index et demande des œuvres vérifiables", () => {
    const p = promptLectures(DEMANDE);
    expect(p).toContain("0. Écrire ses premiers programmes (notions : variable, print)");
    expect(p).toContain("1. Faire décider et répéter");
    expect(p).toContain("Open Library");
    expect(p).toContain("Au plus 12 propositions");
  });
});

describe("LR4 · vérification par les sources", () => {
  const swinnen: Candidat = { format: "livre", titre: "Apprendre à programmer avec Python 3", auteur: "Gérard Swinnen", niveau: "shu", competence: 0, pourquoi: "Bien." };
  const invente: Candidat = { format: "livre", titre: "Le Python des étoiles", auteur: "Jean Invente", niveau: "ri", competence: null, pourquoi: "Inventé." };
  const bonneVideo: Candidat = { format: "video", titre: "Learn Python", video: "rfscVS0vtbw", niveau: "ha", competence: null, pourquoi: "Cours." };
  const videoAbsente: Candidat = { format: "video", titre: "Absente", video: "aaaaaaaaaaa", niveau: "ha", competence: null, pourquoi: "?" };
  const horsSujet: Candidat = { format: "documentaire", titre: "Hors sujet", video: "bbbbbbbbbbb", niveau: "ri", competence: null, pourquoi: "?" };
  const privee: Candidat = { format: "video", titre: "Privée", video: "ccccccccccc", niveau: "ri", competence: null, pourquoi: "?" };

  const { f, appels } = sources(
    {
      "Apprendre à programmer avec Python 3": [
        { key: "/works/OL99W", title: "Autre livre", author_name: ["Gérard Swinnen"] },
        { key: "/works/OL123W", title: "Apprendre a programmer avec Python 3", author_name: ["Gérard Swinnen"], first_publish_year: 2010 },
      ],
      "Le Python des étoiles": [{ key: "/works/OL5W", title: "Le Python des étoiles", author_name: ["Quelqu'un d'autre"] }],
    },
    {
      rfscVS0vtbw: { title: "Learn Python - Full Course for Beginners", author_name: "freeCodeCamp.org" },
      bbbbbbbbbbb: { title: "Recette du gâteau au chocolat", author_name: "Cuisine" },
      ccccccccccc: 401,
    },
  );

  it("garde ce que la source confirme, avec les données de la source ; écarte le reste", async () => {
    let attentes = 0;
    const r = await verifierCandidats([swinnen, invente, bonneVideo, videoAbsente, horsSujet, privee], motsDuSujet(DEMANDE), {
      fetch: f,
      aujourdhui: JOUR,
      attendre: async () => void (attentes += 1),
    });
    expect(r.lectures.map((l) => l.id)).toEqual(["ol-OL123W", "yt-rfscVS0vtbw"]);
    expect(r.lectures[0]).toMatchObject({
      titre: "Apprendre a programmer avec Python 3",
      auteurs: ["Gérard Swinnen"],
      annee: 2010,
      verifie: { par: "openlibrary", le: JOUR },
      pourquoi: "Bien.",
    });
    expect(r.lectures[1]).toMatchObject({ titre: "Learn Python - Full Course for Beginners", auteurs: ["freeCodeCamp.org"], verifie: { par: "youtube" } });
    expect(r.ecartees).toBe(4);
    expect(r.nonConfirmes).toEqual([invente, videoAbsente, horsSujet, privee]);
    // Deux livres : une attente entre les deux appels à Open Library.
    expect(attentes).toBe(1);
    expect(appels.filter((a) => a.includes("openlibrary"))).toHaveLength(2);
  });

  it("passé le délai, plus aucun livre n'est demandé, et ce qui est confirmé est rendu", async () => {
    let t = 0;
    const r = await verifierCandidats([swinnen, invente, bonneVideo], motsDuSujet(DEMANDE), {
      fetch: f,
      aujourdhui: JOUR,
      maintenant: () => t,
      attendre: async (ms) => void (t += ms),
    }, 500);
    expect(r.lectures.map((l) => l.id)).toEqual(["ol-OL123W", "yt-rfscVS0vtbw"]);
    expect(r.ecartees).toBe(1);
  });

  it("source injoignable : candidat écarté, sans erreur", async () => {
    const panne = (async () => {
      throw new TypeError("réseau");
    }) as unknown as typeof fetch;
    const r = await verifierCandidats([swinnen, bonneVideo], ["python"], { fetch: panne, aujourdhui: JOUR, ...sansAttente });
    expect(r).toMatchObject({ lectures: [], ecartees: 2 });
  });
});

describe("LR5 · POST /lectures", () => {
  const config = { cle: "k", codes: ["abc"], reflexion: false, dureeMax: 140_000 };
  const reponseIA = JSON.stringify({
    lectures: [
      { format: "livre", titre: "Apprendre à programmer avec Python 3", auteur: "Gérard Swinnen", niveau: "shu", competence: 0, pourquoi: "Pour débuter." },
      { format: "livre", titre: "Livre inventé", auteur: "Personne", niveau: "ri", competence: null, pourquoi: "?" },
    ],
  });
  const { f } = sources(
    { "Apprendre à programmer avec Python 3": [{ key: "/works/OL123W", title: "Apprendre à programmer avec Python 3", author_name: ["Gérard Swinnen"] }] },
    {},
  );
  const requete = (corps: unknown, code = "abc") =>
    new Request("https://shuhari.example/lectures", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-shuhari-code": code },
      body: JSON.stringify(corps),
    });

  it("vérifie la demande", () => {
    expect(validerDemandeLectures(DEMANDE).ok).toBe(true);
    expect(validerDemandeLectures({ ...DEMANDE, competences: [] }).ok).toBe(false);
    expect(validerDemandeLectures({ ...DEMANDE, langue: "en" }).ok).toBe(false);
    expect(validerDemandeLectures({ ...DEMANDE, objectif: "x".repeat(201) }).ok).toBe(false);
  });

  it("une seule demande à l'IA, puis les lectures confirmées et le nombre d'écartées", async () => {
    const fournisseur = fournisseurFaux([{ ok: true, texte: reponseIA, coupee: false }]);
    const rep = await traiterRequete(requete(DEMANDE), config, { fournisseur, fetch: f, aujourdhui: () => JOUR, ...sansAttente });
    expect(rep.status).toBe(200);
    const corps = lireReponseLectures(await rep.json(), 2);
    expect(corps).toMatchObject({ ok: true, ecartees: 1 });
    if (!corps.ok) return;
    expect(corps.lectures.map((l) => l.id)).toEqual(["ol-OL123W"]);
    expect(fournisseur.recus).toHaveLength(1);
    expect(fournisseur.recus[0]![1]!.content).toContain("Écrire ses premiers programmes");
  });

  it("code d'invitation et demande invalide : refus sans appel à l'IA", async () => {
    const fournisseur = fournisseurFaux([{ ok: true, texte: reponseIA, coupee: false }]);
    expect((await traiterRequete(requete(DEMANDE, "faux"), config, { fournisseur, fetch: f })).status).toBe(401);
    expect((await traiterRequete(requete({ objectif: "x" }), config, { fournisseur, fetch: f })).status).toBe(400);
    expect(fournisseur.recus).toHaveLength(0);
  });

  it("panne du fournisseur : réponse d'erreur lisible par l'application", async () => {
    const fournisseur = fournisseurFaux([{ ok: false, raison: "quota", detail: "crédit épuisé" }]);
    const rep = await traiterRequete(requete(DEMANDE), config, { fournisseur, fetch: f });
    expect(rep.status).toBe(503);
    expect(lireReponseLectures(await rep.json())).toMatchObject({ ok: false, code: "quota" });
  });

  it("la recherche seule, sans serveur", async () => {
    const fournisseur = fournisseurFaux([{ ok: true, texte: "pas de JSON", coupee: false }]);
    expect(await chercherLectures(DEMANDE, fournisseur, { fetch: f, aujourdhui: JOUR })).toEqual({ ok: true, lectures: [], ecartees: 0 });
  });

  it("toute autre adresse génère toujours un plan", async () => {
    const fournisseur = fournisseurFaux([{ ok: false, raison: "indisponible", detail: "panne" }]);
    const rep = await traiterRequete(
      new Request("https://shuhari.example/", { method: "POST", headers: { "x-shuhari-code": "abc" }, body: "{}" }),
      config,
      { fournisseur },
    );
    expect(rep.status).toBe(400);
    expect(await rep.json()).toMatchObject({ code: "demande_invalide" });
  });
});
