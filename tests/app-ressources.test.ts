import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import { DEPART_EXEMPLE, PLAN_EXEMPLE as PLAN_EXEMPLE_POUR_TEST } from "../app/src/moteur";
import {
  GENRES_RESSOURCE,
  LIEN_MAX,
  NOTE_MAX,
  RESSOURCES_MAX,
  TITRE_MAX,
  ajouterRessource,
  champDeLErreur,
  competenceDuParametre,
  competenceEnCours,
  erreurSaisie,
  groupesRessources,
  lienOuvrable,
  ligneRessource,
  lireRessources,
  normaliserLien,
  ressourcesDeCompetence,
  resumeRessources,
  retirerRessource,
  sectionRessources,
  type SaisieRessource,
} from "../app/src/logique/ressources";
import { fichierExport, lireFichier, lireTousLesParcours } from "../app/src/logique/sauvegarde";
import { FORMAT_PLAN, VERSION_PLAN, lireDonneesPlan, ressourcesCitees } from "../app/src/logique/plan-importe";
import { historiqueAEnvoyer, resumerParcours, TEXTES_PROFIL } from "../app/src/logique/historique";
import { DIAGNOSTIC_PAR_DEFAUT, demandeDepuisDiagnostic } from "../app/src/logique/plan-genere";
import { MENU, DETAILS_MENU } from "../app/src/menu";
import { MODELE_PROMPT } from "../ia/modele-prompt.js";
import { type DateJour, type Instant, type Plan, ajouterJours, calculerEtat, importerJournal, validerPlanAvecCatalogue } from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Lot J8 (docs/spec-mes-ressources.md) : la ressource de séance devient facultative, et la
 * personne range ses propres ressources par compétence. Stockage, sauvegarde, rien envoyé à
 * l'IA. Données fictives.
 */

const magasin = new Map<string, string>();
vi.mock("../app/node_modules/@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => magasin.get(k) ?? null,
    setItem: async (k: string, v: string) => void magasin.set(k, v),
    multiSet: async (l: [string, string][]) => l.forEach(([k, v]) => magasin.set(k, v)),
    multiRemove: async (l: string[]) => l.forEach((k) => magasin.delete(k)),
    getAllKeys: async () => [...magasin.keys()],
  },
}));
vi.mock("../app/node_modules/expo-notifications", () => ({
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  setNotificationCategoryAsync: async () => undefined,
  setNotificationChannelAsync: async () => undefined,
  getAllScheduledNotificationsAsync: async () => [],
  cancelScheduledNotificationAsync: async () => undefined,
  scheduleNotificationAsync: async () => undefined,
  dismissNotificationAsync: async () => undefined,
}));
vi.mock("../app/node_modules/expo-constants", () => ({ default: { expoConfig: { extra: {} } } }));

const JOUR = "2026-12-18";
const QUAND: Instant = `${JOUR}T20:00`;
const p0 = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const saisie = (s: Partial<SaisieRessource> = {}): SaisieRessource => ({
  competence: 0,
  genre: "video",
  titre: "Une vidéo sur les boucles",
  lien: "",
  note: "",
  ...s,
});
const ajoute = (p: Parcours, s: Partial<SaisieRessource> = {}, quand: Instant = `${JOUR}T10:00`): Parcours =>
  ok(ajouterRessource(p, saisie(s), quand));

/** Avance (séances, épreuves réussies) jusqu'à `jalons` jalons validés. */
function valider(p: Parcours, jalons: number): Parcours {
  let q = p;
  let n = 0;
  const jour = (): DateJour => ajouterJours(JOUR, Math.max(0, n - 1));
  const suivant = (): Instant => `${ajouterJours(JOUR, n++)}T19:00`;
  for (let garde = 0; garde < 500; garde++) {
    const etat = calculerEtat(q.suivi, jour());
    if (etat.jalonsValides >= jalons || etat.termine) return q;
    q = vueDuJour(q, jour()).peutAvancer ? ok(avancer(q, suivant())) : { ...q, suivi: reussir(q.suivi, suivant()) };
  }
  throw new Error("jalons non validés");
}

/** Le plan d'exemple sans aucune ressource de séance. */
function planSansRessource(): Plan {
  const plan = JSON.parse(JSON.stringify(PLAN_EXEMPLE_POUR_TEST)) as Plan;
  for (const c of plan.competences) for (const e of c.etapes) for (const s of e.seances) delete s.ressource;
  return plan;
}

describe("J8-1 · la ressource de séance est facultative", () => {
  it("un plan sans aucune ressource se valide avec un catalogue vide", () => {
    const plan = planSansRessource();
    expect(validerPlanAvecCatalogue(plan, []).ok).toBe(true);
    expect(ressourcesCitees(plan)).toEqual([]);
  });

  it("un plan mixte ne liste que les ressources citées", () => {
    const plan = JSON.parse(JSON.stringify(PLAN_EXEMPLE_POUR_TEST)) as Plan;
    const tous = ressourcesCitees(plan);
    delete plan.competences[0]!.etapes[0]!.seances[0]!.ressource;
    const premier = PLAN_EXEMPLE_POUR_TEST.competences[0]!.etapes[0]!.seances[0]!.ressource!;
    const encoreCite = plan.competences.some((c) => c.etapes.some((e) => e.seances.some((s) => s.ressource === premier)));
    expect(ressourcesCitees(plan)).toEqual(encoreCite ? tous : tous.filter((id) => id !== premier));
  });

  it("un plan écrit par l'IA sans ressource s'ouvre, démarre et se garde (catalogue vide)", async () => {
    const plan = planSansRessource();
    const l = lireDonneesPlan(
      { format: FORMAT_PLAN, version: VERSION_PLAN, depart: DEPART_EXEMPLE, plan, catalogue: [] },
      { liensVerifies: true, pied: "" },
    );
    if (!l.ok) throw new Error(l.raison);
    expect(l.source.catalogue).toEqual([]);
    const p = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR, l.source));
    expect(p.catalogue).toEqual([]);
    // La sauvegarde le relit, et le journal s'importe contre le catalogue vide.
    const f = lireFichier(fichierExport(p, QUAND).texte, QUAND);
    if (!f.ok) throw new Error(f.raison);
    expect(f.parcours.catalogue).toEqual([]);
    expect(importerJournal(JSON.stringify(JSON.parse(fichierExport(p, QUAND).texte)), []).ok).toBe(true);
  });

  it("la consigne de l'IA dit que la ressource est facultative et que le catalogue peut être vide", () => {
    expect(MODELE_PROMPT).toContain("ressource?: string; // facultatif");
    expect(MODELE_PROMPT).toContain("6. Ressources : facultatives.");
    expect(MODELE_PROMPT).toContain("une liste vide si aucune séance n'en cite");
  });
});

describe("J8-2 · adresses", () => {
  it.each([
    ["https://fr.wikipedia.org/wiki/Boucle", "https://fr.wikipedia.org/wiki/Boucle"],
    ["  fr.wikipedia.org/wiki/Boucle ", "https://fr.wikipedia.org/wiki/Boucle"],
    ["HTTP://exemple.org", "http://exemple.org"],
    ["www.youtube.com/watch?v=abc", "https://www.youtube.com/watch?v=abc"],
    ["https://exemple.org:8080/a#b", "https://exemple.org:8080/a#b"],
  ])("« %s » devient « %s »", (saisi, attendu) => {
    expect(normaliserLien(saisi)).toBe(attendu);
    expect(lienOuvrable(attendu)).toBe(true);
  });

  it.each(["javascript:alert(1)", "file:///etc/passwd", "intent://x", "https://", "https://localhost", "deux mots.com", "tel:0102"])(
    "refuse « %s »",
    (saisi) => {
      expect(normaliserLien(saisi)).toBe("invalide");
      expect(lienOuvrable(saisi)).toBe(false);
    },
  );

  it("vide : pas d'adresse ; trop longue : refusée", () => {
    expect(normaliserLien("   ")).toBeNull();
    expect(normaliserLien(`https://exemple.org/${"a".repeat(LIEN_MAX)}`)).toBe("invalide");
    expect(lienOuvrable(undefined)).toBe(false);
  });
});

describe("J8-3 · ajouter, retirer, lire", () => {
  it("ajoute une ressource propre, sans toucher au journal ni au parcours reçu", () => {
    const p = p0();
    const q = ajoute(p, { titre: "  Un   livre  ", genre: "livre", lien: "exemple.org/livre", note: "  chapitre 3 \n\n\n\n fin " });
    expect(p.ressources).toBeUndefined();
    expect(q.suivi).toBe(p.suivi);
    expect(q.ressources).toEqual([
      {
        id: `r${JOUR.replace(/-/g, "")}1000a`,
        quand: `${JOUR}T10:00`,
        competence: 0,
        genre: "livre",
        titre: "Un livre",
        lien: "https://exemple.org/livre",
        note: "chapitre 3 \n\n fin",
      },
    ]);
    expect(ligneRessource(q.ressources![0]!)).toBe("Livre · chapitre 3 \n\n fin");
  });

  it("sans adresse ni note, les champs sont absents ; deux ajouts à la même minute ont deux identifiants", () => {
    const q = ajoute(ajoute(p0()), { titre: "Autre" });
    expect(q.ressources!.map((r) => r.id)).toEqual([`r${JOUR.replace(/-/g, "")}1000a`, `r${JOUR.replace(/-/g, "")}1000b`]);
    expect("lien" in q.ressources![0]!).toBe(false);
    expect("note" in q.ressources![0]!).toBe(false);
  });

  it("refuse les saisies invalides, avec le champ où montrer l'erreur", () => {
    const n = p0().suivi.plan.competences.length;
    expect(erreurSaisie(saisie({ titre: "  " }), n)).toBe("titre_vide");
    expect(erreurSaisie(saisie({ titre: "x".repeat(TITRE_MAX + 1) }), n)).toBe("titre_long");
    expect(erreurSaisie(saisie({ lien: "javascript:alert(1)" }), n)).toBe("lien_invalide");
    expect(erreurSaisie(saisie({ note: "x".repeat(NOTE_MAX + 1) }), n)).toBe("note_longue");
    expect(erreurSaisie(saisie({ competence: n }), n)).toBe("competence_inconnue");
    expect(erreurSaisie(saisie({ genre: "podcast" as never }), n)).toBe("genre_inconnu");
    expect(erreurSaisie(saisie({ competence: null }), n)).toBeNull();
    expect([champDeLErreur("lien_invalide"), champDeLErreur("note_longue"), champDeLErreur("titre_vide")]).toEqual(["lien", "note", "titre"]);
    const r = ajouterRessource(p0(), saisie({ titre: "" }), QUAND);
    expect(r).toEqual({ ok: false, erreur: "titre_vide" });
  });

  it("retire une ressource ; un identifiant inconnu rend le même parcours", () => {
    const q = ajoute(p0());
    expect(retirerRessource(q, "inconnu")).toBe(q);
    expect(retirerRessource(q, q.ressources![0]!.id).ressources).toEqual([]);
  });

  it("lecture tolérante : entrée abîmée écartée, genre inconnu en « autre », compétence hors plan en « tout le parcours »", () => {
    const bonne = { id: "r1", quand: `${JOUR}T09:00`, competence: 1, genre: "video", titre: "Bonne" };
    const lu = lireRessources(
      [
        bonne,
        { ...bonne, id: "r1", titre: "doublon" },
        { id: "r2", quand: "hier", competence: 0, genre: "video", titre: "date abîmée" },
        { id: "r3", quand: `${JOUR}T08:00`, competence: 9, genre: "podcast", titre: "  Hors plan ", lien: "javascript:x", note: 4 },
        { id: "r4", quand: `${JOUR}T07:00`, competence: 0, genre: "livre", titre: "   " },
        "x",
        null,
      ],
      2,
    );
    expect(lu).toEqual([
      { id: "r3", quand: `${JOUR}T08:00`, competence: null, genre: "autre", titre: "Hors plan" },
      { id: "r1", quand: `${JOUR}T09:00`, competence: 1, genre: "video", titre: "Bonne" },
    ]);
    expect(lireRessources("abîmé", 2)).toEqual([]);
    expect(lireRessources(undefined, 2)).toEqual([]);
  });

  it(`garde les ${RESSOURCES_MAX} plus récentes`, () => {
    const beaucoup = Array.from({ length: RESSOURCES_MAX + 5 }, (_, i) => ({
      id: `r${i}`,
      quand: `${ajouterJours("2026-01-01", i)}T10:00`,
      competence: null,
      genre: "cours",
      titre: `R${i}`,
    }));
    const lu = lireRessources(beaucoup, 1);
    expect(lu).toHaveLength(RESSOURCES_MAX);
    expect(lu[0]!.titre).toBe("R5");
  });

  it("les genres sont ceux de l'écran", () => {
    expect(GENRES_RESSOURCE).toEqual(["cours", "video", "livre", "exercices", "autre"]);
  });
});

describe("J8-4 · groupes de l'écran et bilan", () => {
  it("la compétence en cours est montrée même vide ; les autres seulement si elles ont des ressources", () => {
    const p = p0();
    expect(competenceEnCours(p, QUAND)).toBe(0);
    expect(groupesRessources(p, 0).map((g) => [g.competence, g.enCours, g.ressources.length])).toEqual([[0, true, 0]]);
    const q = ajoute(ajoute(p, { competence: 2, titre: "Pour plus tard" }), { competence: null, titre: "Général" });
    expect(groupesRessources(q, 0).map((g) => g.competence)).toEqual([0, 2, null]);
    expect(groupesRessources(q, 0, 2).map((g) => g.ressources.map((r) => r.titre))).toEqual([["Pour plus tard"]]);
    expect(groupesRessources(q, 0, null).map((g) => g.titre)).toEqual(["Tout le parcours"]);
    expect(ressourcesDeCompetence(q, null).map((r) => r.titre)).toEqual(["Général"]);
  });

  it("résumé et section du bilan de compétence", () => {
    const p = p0();
    expect(resumeRessources(p)).toBe("Pas encore de ressource à toi.");
    expect(sectionRessources(p, 0)).toBeNull();
    const q = ajoute(ajoute(ajoute(p), { titre: "Exos", genre: "exercices" }), { competence: null, titre: "Général" });
    expect(resumeRessources(q)).toBe("3 ressources sur 1 compétence");
    expect(resumeRessources(ajoute(p, { competence: null }))).toBe("1 ressource");
    expect(sectionRessources(q, 0)).toEqual({
      titre: "Tes ressources",
      lignes: ["Une vidéo sur les boucles (vidéo)", "Exos (exercices)"],
    });
  });

  it("après le premier jalon d'une compétence entière, la compétence en cours avance", () => {
    const p = p0();
    const etapes0 = p.suivi.plan.competences[0]!.etapes.length;
    const q = valider(p, etapes0);
    const quand = `${ajouterJours(JOUR, 400)}T10:00` as Instant;
    expect(competenceEnCours(q, quand)).toBe(1);
  });

  it("paramètre « competence » de l'adresse", () => {
    expect(competenceDuParametre("1", 3)).toBe(1);
    expect(competenceDuParametre("tout", 3)).toBeNull();
    expect(competenceDuParametre("3", 3)).toBeUndefined();
    expect(competenceDuParametre("-1", 3)).toBeUndefined();
    expect(competenceDuParametre(undefined, 3)).toBeUndefined();
  });
});

describe("J8-5 · sauvegarde compatible", () => {
  it("les ressources font l'aller-retour dans une sauvegarde", () => {
    const p = ajoute(p0(), { lien: "https://exemple.org", note: "à revoir" });
    const f = fichierExport(p, QUAND);
    expect(JSON.parse(f.texte).ressources).toEqual(p.ressources);
    const l = lireFichier(f.texte, QUAND);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.ressources).toEqual(p.ressources);
  });

  it("une sauvegarde d'avant le lot J8 (sans champ « ressources ») se relit, sans ressources", () => {
    const ancien = JSON.parse(fichierExport(p0(), QUAND).texte) as Record<string, unknown>;
    delete ancien.ressources;
    const l = lireFichier(JSON.stringify(ancien), QUAND);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.ressources).toBeUndefined();
  });

  it("un champ « ressources » abîmé ne refuse pas la sauvegarde : les entrées valides restent", () => {
    const d = JSON.parse(fichierExport(ajoute(p0()), QUAND).texte) as Record<string, unknown>;
    d.ressources = [...(d.ressources as unknown[]), { id: 3 }, "x"];
    const l = lireFichier(JSON.stringify(d), QUAND);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.ressources!.map((r) => r.titre)).toEqual(["Une vidéo sur les boucles"]);
    d.ressources = "abîmé";
    const l2 = lireFichier(JSON.stringify(d), QUAND);
    expect(l2.ok && l2.parcours.ressources).toBeUndefined();
  });

  it("le format de sauvegarde ne change pas : même format et même version qu'avant", () => {
    const avant = JSON.parse(fichierExport(p0(), QUAND).texte) as Record<string, unknown>;
    const apres = JSON.parse(fichierExport(ajoute(p0()), QUAND).texte) as Record<string, unknown>;
    expect(apres.format).toBe(avant.format);
    expect(apres.version).toBe(avant.version);
  });

  it("version 2 : les ressources des autres parcours font l'aller-retour", () => {
    const a = { ...ajoute(p0(), { titre: "parcours a" }), id: "p20261218a" };
    const b = { ...ajoute(p0(), { titre: "parcours b", competence: null }), id: "p20261218b" };
    const entree = (id: string) => ({ id, etat: "en_cours" as const, objectif: a.suivi.plan.objectif, debut: JOUR, fin: null });
    const f = fichierExport(a, QUAND, {
      index: { parcours: [entree(a.id), entree(b.id)], affiche: a.id },
      autres: [{ entree: entree(b.id), parcours: b }],
      historique: [],
    });
    const l = lireFichier(f.texte, QUAND);
    if (!l.ok) throw new Error(l.raison);
    const c = lireTousLesParcours(f.texte, l.parcours, QUAND);
    if (!c) throw new Error("sauvegarde complète illisible");
    expect(c.liste.map((x) => x.parcours.ressources?.map((r) => r.titre))).toEqual([["parcours a"], ["parcours b"]]);
  });
});

describe("J8-6 · jamais envoyé à l'IA", () => {
  it("ni le résumé du parcours ni la demande de plan ne contiennent les ressources", () => {
    const secret = "SECRET-RESSOURCE-J8";
    const p = ajoute(valider(p0(), 1), { titre: secret, lien: "https://secret-j8.example.org", note: secret });
    const resume = resumerParcours(p, { id: "p20261218a", etat: "en_cours", objectif: p.suivi.plan.objectif, debut: JOUR, fin: null }, JOUR);
    const demande = demandeDepuisDiagnostic(DIAGNOSTIC_PAR_DEFAUT, JOUR, undefined, historiqueAEnvoyer([resume]));
    for (const x of [resume, demande]) {
      expect(JSON.stringify(x)).not.toContain(secret);
      expect(JSON.stringify(x)).not.toContain("secret-j8");
    }
    expect(TEXTES_PROFIL.jamais).toContain("tes ressources");
  });
});

describe("J8-7 · menu et téléphone simulé", () => {
  beforeEach(() => {
    magasin.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 9, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("« Mes ressources » est au menu, avant « Mes parcours » qui reste le dernier", () => {
    expect(MENU).toContainEqual({ libelle: "Mes ressources", route: "/ressources" });
    expect(MENU.at(-1)!.route).toBe("/mes-parcours");
    expect(DETAILS_MENU["/ressources"]).toBeTruthy();
  });

  it("une ressource est rangée sous « shuhari.p.<id>.ressources » et relue à l'ouverture", async () => {
    const actions = await import("../app/src/actions");
    const res = await import("../app/src/actionsRessources");
    const p = await actions.enregistrer(p0());
    const r = await res.ajouterUneRessource(saisie({ lien: "exemple.org" }));
    expect(r.erreur).toBeUndefined();
    expect(JSON.parse(magasin.get(`shuhari.p.${p.id}.ressources`)!)).toHaveLength(1);
    const lu = await actions.ouvrir();
    expect(lu!.ressources!.map((x) => [x.titre, x.lien])).toEqual([["Une vidéo sur les boucles", "https://exemple.org"]]);
    expect(lu!.suivi.journal).toEqual(p.suivi.journal);

    const refus = await res.ajouterUneRessource(saisie({ lien: "javascript:alert(1)" }));
    expect(refus.erreur).toMatch(/adresse web/);

    const sans = await res.retirerUneRessource(lu!.ressources![0]!.id);
    expect(sans.parcours!.ressources).toEqual([]);
    expect(JSON.parse(magasin.get(`shuhari.p.${p.id}.ressources`)!)).toEqual([]);
  });

  it("des ressources illisibles n'empêchent pas d'ouvrir le parcours ; un parcours retiré perd ses ressources", async () => {
    const actions = await import("../app/src/actions");
    const stockage = await import("../app/src/stockage");
    const p = await actions.enregistrer(p0());
    magasin.set(`shuhari.p.${p.id}.ressources`, "{pas du json");
    const l = await stockage.lire(p.id);
    expect(l.etat).toBe("ok");
    expect(l.etat === "ok" && l.parcours.ressources).toBeUndefined();
    await stockage.effacerParcours(p.id!);
    expect(magasin.has(`shuhari.p.${p.id}.ressources`)).toBe(false);
  });

  it("une restauration complète réécrit les ressources de chaque parcours", async () => {
    const actions = await import("../app/src/actions");
    const stockage = await import("../app/src/stockage");
    const p = await actions.enregistrer(p0());
    const index = await stockage.lireIndexStocke();
    await stockage.remplacerTout([{ entree: index.parcours[0]!, parcours: ajoute({ ...p }, { titre: "restaurée" }) }], p.id!, []);
    const l = await stockage.lire(p.id);
    expect(l.etat === "ok" && l.parcours.ressources!.map((r) => r.titre)).toEqual(["restaurée"]);
  });

  it("un parcours dont le plan n'a aucune ressource se garde et se relit sur le téléphone", async () => {
    const actions = await import("../app/src/actions");
    const stockage = await import("../app/src/stockage");
    const p = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR, { plan: planSansRessource(), depart: DEPART_EXEMPLE, catalogue: [] }));
    const e = await actions.enregistrer(p);
    expect(magasin.get(`shuhari.p.${e.id}.catalogue`)).toBe("[]");
    const l = await stockage.lire(e.id);
    expect(l.etat).toBe("ok");
    expect(l.etat === "ok" && l.parcours.catalogue).toEqual([]);
  });
});
