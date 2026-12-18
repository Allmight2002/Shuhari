import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import {
  GENRES,
  LIBELLES_GENRE,
  NOTES_MAX,
  TEXTE_MAX,
  ajouterNote,
  capacitesEnCours,
  chronologie,
  difficultesSurmontees,
  erreurTexte,
  genreDuParametre,
  lireMemoire,
  notesDeCompetence,
  parJour,
  resumeMemoire,
  retirerNote,
  sectionNotes,
  toutesLesNotes,
  type NoteMemoire,
} from "../app/src/logique/memoire";
import { fichierExport, lireFichier, lireTousLesParcours } from "../app/src/logique/sauvegarde";
import { historiqueAEnvoyer, resumerParcours } from "../app/src/logique/historique";
import { DIAGNOSTIC_PAR_DEFAUT, demandeDepuisDiagnostic } from "../app/src/logique/plan-genere";
import { MENU, DETAILS_MENU } from "../app/src/menu";
import { type DateJour, type Instant, ajouterJours, calculerEtat, decalerDates, importerJournal } from "../src/index.js";
import { CATALOGUE_EXEMPLE } from "../app/src/moteur";
import { ok, reussir } from "./outils.js";

/**
 * Lot J4 (docs/spec-memoire.md) : Ma mémoire. Notes typées rangées à part du journal du moteur,
 * chronologie du parcours, stockage, sauvegarde, et rien envoyé à l'IA. Données fictives.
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

const JOUR = "2026-12-17";
const p0 = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const note = (p: Parcours, genre: NoteMemoire["genre"], texte: string, quand: Instant): Parcours =>
  ok(ajouterNote(p, genre, texte, quand));

/** Horloge fictive : un jour plus tard à chaque appel, à 19 h. */
function horloge(debut: DateJour = JOUR) {
  let n = 0;
  return {
    suivant: (): Instant => `${ajouterJours(debut, n++)}T19:00`,
    jour: (): DateJour => ajouterJours(debut, Math.max(0, n - 1)),
  };
}

/** Avance (séances, épreuves réussies) jusqu'à `jalons` jalons validés. */
function valider(p: Parcours, h: ReturnType<typeof horloge>, jalons: number, note?: string): Parcours {
  let q = p;
  for (let garde = 0; garde < 500; garde++) {
    const etat = calculerEtat(q.suivi, h.jour());
    if (etat.jalonsValides >= jalons || etat.termine) return q;
    q = vueDuJour(q, h.jour()).peutAvancer ? ok(avancer(q, h.suivant(), note)) : { ...q, suivi: reussir(q.suivi, h.suivant()) };
  }
  throw new Error("jalons non validés");
}

describe("J4-1 · lire les notes gardées", () => {
  it("une valeur qui n'est pas une liste donne une mémoire vide", () => {
    for (const v of [null, undefined, "x", 3, {}, { notes: [] }]) expect(lireMemoire(v)).toEqual([]);
  });

  it("écarte les notes incomplètes, garde les autres, trie et retire les doublons", () => {
    const lues = lireMemoire([
      { id: "b", quand: "2026-12-18T10:00", genre: "astuce", texte: "  relire à voix haute  ", etape: 0 },
      { id: "a", quand: "2026-12-17T10:00", genre: "difficulte", texte: "les boucles", etape: null },
      { id: "a", quand: "2026-12-19T10:00", genre: "reussite", texte: "doublon", etape: 1 },
      { id: "c", quand: "2026-12-17", genre: "astuce", texte: "instant invalide" },
      { id: "d", quand: "2026-12-17T10:00", genre: "humeur", texte: "genre inconnu" },
      { id: "e", quand: "2026-12-17T10:00", genre: "astuce", texte: "   " },
      { id: "f", quand: "2026-12-17T10:00", genre: "astuce", texte: "étape abîmée", etape: -2 },
      "pas un objet",
    ]);
    expect(lues.map((n) => n.id)).toEqual(["a", "f", "b"]);
    expect(lues[2]!.texte).toBe("relire à voix haute");
    expect(lues[1]!.etape).toBeNull();
  });

  it("un texte trop long est coupé, la mémoire garde NOTES_MAX notes au plus", () => {
    const longue = lireMemoire([{ id: "x", quand: "2026-12-17T10:00", genre: "astuce", texte: "a".repeat(TEXTE_MAX + 50) }]);
    expect(longue[0]!.texte).toHaveLength(TEXTE_MAX);
    const beaucoup = Array.from({ length: NOTES_MAX + 5 }, (_, i) => ({
      id: `n${i}`,
      quand: `2026-12-17T${String(Math.floor(i / 60) % 24).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}`,
      genre: "astuce",
      texte: `note ${i}`,
    }));
    expect(lireMemoire(beaucoup)).toHaveLength(NOTES_MAX);
  });
});

describe("J4-2 · écrire et retirer une note", () => {
  it("quatre genres, avec un libellé chacun (choix J4-a)", () => {
    expect(GENRES).toEqual(["retiens", "difficulte", "reussite", "astuce"]);
    expect(GENRES.map((g) => LIBELLES_GENRE[g])).toEqual(["Je retiens", "Difficulté", "Réussite", "Astuce"]);
  });

  it("refuse une note vide ou trop longue, sans rien changer", () => {
    const p = p0();
    expect(erreurTexte("   ")).toBe("vide");
    expect(erreurTexte("a".repeat(TEXTE_MAX + 1))).toBe("trop_longue");
    expect(ajouterNote(p, "astuce", " ", `${JOUR}T10:00`)).toEqual({ ok: false, erreur: "vide" });
    expect(p.memoire).toBeUndefined();
  });

  it("rattache la note à l'étape en cours, ne modifie pas le parcours reçu, ni le journal", () => {
    const h = horloge();
    const p = valider(p0(), h, 1);
    const q = note(p, "difficulte", "Les listes imbriquées", `${h.jour()}T21:00`);
    expect(p.memoire).toBeUndefined();
    expect(q.suivi).toBe(p.suivi);
    expect(q.memoire).toHaveLength(1);
    expect(q.memoire![0]).toMatchObject({ genre: "difficulte", texte: "Les listes imbriquées", etape: 1 });
  });

  it("deux notes à la même minute ont deux identifiants ; retirer n'enlève que la bonne", () => {
    const q = note(note(p0(), "astuce", "une", `${JOUR}T10:00`), "astuce", "deux", `${JOUR}T10:00`);
    const [a, b] = q.memoire!;
    expect(a!.id).not.toBe(b!.id);
    const r = retirerNote(q, a!.id);
    expect(r.memoire!.map((n) => n.texte)).toEqual(["deux"]);
    expect(retirerNote(r, "inconnu")).toBe(r);
  });

  it("le genre d'un paramètre d'écran n'est lu que s'il existe", () => {
    expect(genreDuParametre("difficulte")).toBe("difficulte");
    expect(genreDuParametre("humeur")).toBeNull();
    expect(genreDuParametre(["astuce"])).toBeNull();
  });
});

describe("J4-3 · toutes les notes, chronologie", () => {
  it("les notes « Ce que je retiens » des séances sont lues comme des notes, à l'étape de leur séance", () => {
    const h = horloge();
    const p = valider(p0(), h, 1, "print affiche une valeur");
    const notes = toutesLesNotes(p);
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((n) => n.genre === "retiens" && n.source === "seance" && n.etape === 0 && n.competence === 0)).toBe(true);
  });

  it("mêle notes, départ, jalons, compétence acquise et plan revu, la plus récente en premier", () => {
    const h = horloge();
    let p = p0();
    p = note(p, "difficulte", "Je confonds = et ==", `${JOUR}T08:00`);
    // Toutes les étapes de la première compétence.
    const etapesC0 = p.suivi.plan.competences[0]!.etapes.length;
    p = valider(p, h, etapesC0);
    p = note(p, "reussite", "Premier programme qui marche", h.suivant());
    p = { ...p, suivi: ok(decalerDates(p.suivi, h.suivant(), 7)) };

    const c = chronologie(p);
    expect(c[c.length - 1]!.type).toBe("depart");
    expect(c[c.length - 1]!.texte).toBe(p.suivi.plan.objectif);
    expect(c[0]).toMatchObject({ type: "plan", surtitre: "Plan revu", texte: "Dates décalées de 7 jours." });
    expect(c[1]).toMatchObject({ type: "note", genre: "reussite", surtitre: "Réussite" });
    expect(c.filter((e) => e.type === "jalon")).toHaveLength(etapesC0);
    const acquise = c.find((e) => e.type === "competence")!;
    expect(acquise).toMatchObject({ competence: 0, texte: p.suivi.plan.competences[0]!.titre });
    // À instant égal, la compétence acquise vient juste avant (plus récente que) son jalon.
    const i = c.indexOf(acquise);
    expect(c[i + 1]!.type).toBe("jalon");
    // Une note libre peut être retirée, une note de séance non.
    expect(c.filter((e) => e.type === "note").every((e) => e.idNote !== null)).toBe(true);
    // Chronologie triée du plus récent au plus ancien.
    for (let k = 1; k < c.length; k++) expect(c[k - 1]!.quand >= c[k]!.quand).toBe(true);
  });

  it("un filtre de genre ne garde que ces notes", () => {
    let p = note(p0(), "difficulte", "a", `${JOUR}T08:00`);
    p = note(p, "astuce", "b", `${JOUR}T09:00`);
    p = note(p, "difficulte", "c", `${JOUR}T10:00`);
    expect(chronologie(p, "difficulte").map((e) => e.texte)).toEqual(["c", "a"]);
    expect(chronologie(p, "reussite")).toEqual([]);
  });

  it("regroupe par jour, avec « Aujourd'hui » pour le jour même", () => {
    let p = note(p0(), "astuce", "hier", `${JOUR}T08:00`);
    p = note(p, "astuce", "aujourd'hui", `${ajouterJours(JOUR, 1)}T08:00`);
    const g = parJour(chronologie(p), ajouterJours(JOUR, 1));
    expect(g[0]!.titre).toBe("Aujourd’hui");
    expect(g[0]!.entrees.map((e) => e.texte)).toEqual(["aujourd'hui"]);
    expect(g[1]!.titre).toBe("17 décembre");
    expect(resumeMemoire(p)).toBe("2 notes · 0 jalon validé");
  });
});

describe("J4-4 · bilan de compétence et données pour J5", () => {
  it("les notes d'une compétence et la section « Tes notes » du bilan", () => {
    const h = horloge();
    let p = note(p0(), "astuce", "Lire l'erreur en entier", `${JOUR}T08:00`);
    expect(sectionNotes(p, 1)).toBeNull();
    expect(sectionNotes(p, 0)).toEqual({ titre: "Tes notes", lignes: ["Astuce · Lire l'erreur en entier"] });
    p = valider(p, h, p.suivi.plan.competences[0]!.etapes.length);
    p = note(p, "difficulte", "Les fonctions", h.suivant());
    expect(notesDeCompetence(p, 1).map((n) => n.texte)).toEqual(["Les fonctions"]);
  });

  it("les capacités de la compétence en cours, rien une fois le parcours terminé", () => {
    const p = p0();
    expect(capacitesEnCours(p, JOUR)).toEqual({
      competence: p.suivi.plan.competences[0]!.titre,
      capacites: p.suivi.plan.competences[0]!.capacites,
    });
    const h = horloge();
    const fini = valider(p, h, 999);
    expect(capacitesEnCours(fini, h.jour())).toBeNull();
  });

  it("une difficulté est surmontée quand le jalon de son étape est validé après elle", () => {
    const h = horloge();
    let p = note(p0(), "difficulte", "Les variables", `${JOUR}T08:00`);
    expect(difficultesSurmontees(p)).toEqual([]);
    p = valider(p, h, 1);
    const s = difficultesSurmontees(p);
    expect(s).toHaveLength(1);
    expect(s[0]!.note.texte).toBe("Les variables");
    expect(s[0]!.jalon > s[0]!.note.quand).toBe(true);
    // Une difficulté notée après le jalon de son étape n'est pas « surmontée ».
    const q = note(p, "difficulte", "Les boucles", h.suivant());
    expect(difficultesSurmontees(q)).toHaveLength(1);
  });
});

describe("J4-5 · sauvegarde compatible", () => {
  const QUAND = `${ajouterJours(JOUR, 1)}T12:00`;

  it("l'export porte les notes ; l'import les relit ; le moteur ignore le champ", () => {
    const p = note(p0(), "reussite", "Un premier script", `${JOUR}T10:00`);
    const f = fichierExport(p, QUAND);
    expect(JSON.parse(f.texte).memoire).toEqual(p.memoire);
    expect(importerJournal(f.texte, CATALOGUE_EXEMPLE).ok).toBe(true);
    const l = lireFichier(f.texte, QUAND);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.memoire).toEqual(p.memoire);
  });

  it("une sauvegarde d'avant le lot J4 (sans champ « memoire ») se relit, sans notes", () => {
    const f = fichierExport(p0(), QUAND);
    const ancien = JSON.parse(f.texte) as Record<string, unknown>;
    delete ancien.memoire;
    const l = lireFichier(JSON.stringify(ancien), QUAND);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.memoire).toBeUndefined();
  });

  it("un champ « memoire » abîmé ne refuse pas la sauvegarde : les notes valides restent", () => {
    const p = note(p0(), "astuce", "garder", `${JOUR}T10:00`);
    const d = JSON.parse(fichierExport(p, QUAND).texte) as Record<string, unknown>;
    d.memoire = [...(d.memoire as unknown[]), { id: 3 }, "x"];
    const l = lireFichier(JSON.stringify(d), QUAND);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.memoire!.map((n) => n.texte)).toEqual(["garder"]);
    d.memoire = "abîmé";
    const l2 = lireFichier(JSON.stringify(d), QUAND);
    expect(l2.ok && l2.parcours.memoire).toBeUndefined();
  });

  it("version 2 : les notes des autres parcours font l'aller-retour", () => {
    const a = { ...note(p0(), "astuce", "parcours a", `${JOUR}T10:00`), id: "p20261217a" };
    const b = { ...note(p0(), "difficulte", "parcours b", `${JOUR}T11:00`), id: "p20261217b" };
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
    expect(c.liste.map((x) => x.parcours.memoire?.map((n) => n.texte))).toEqual([["parcours a"], ["parcours b"]]);
  });
});

describe("J4-6 · jamais envoyé à l'IA", () => {
  it("ni le résumé du parcours ni la demande de plan ne contiennent les notes", () => {
    const h = horloge();
    const secret = "SECRET-NOTE-J4";
    let p = valider(p0(), h, 1, `${secret} séance`);
    p = note(p, "difficulte", secret, h.suivant());
    const resume = resumerParcours(p, { id: "p20261217a", etat: "en_cours", objectif: p.suivi.plan.objectif, debut: JOUR, fin: null }, h.jour());
    const historique = historiqueAEnvoyer([resume]);
    const demande = demandeDepuisDiagnostic(DIAGNOSTIC_PAR_DEFAUT, h.jour(), undefined, historique);
    expect(JSON.stringify(resume)).not.toContain(secret);
    expect(JSON.stringify(demande)).not.toContain(secret);
  });
});

describe("J4-7 · menu et téléphone simulé", () => {
  beforeEach(() => {
    magasin.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17, 9, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("« Ma mémoire » est au menu, avant « Mes parcours » qui reste le dernier", () => {
    expect(MENU).toContainEqual({ libelle: "Ma mémoire", route: "/memoire" });
    expect(MENU.at(-1)!.route).toBe("/mes-parcours");
    expect(DETAILS_MENU["/memoire"]).toBeTruthy();
  });

  it("une note est rangée sous « shuhari.p.<id>.memoire » et relue à l'ouverture", async () => {
    const actions = await import("../app/src/actions");
    const memoire = await import("../app/src/actionsMemoire");
    const p = await actions.enregistrer(p0());
    const r = await memoire.noterDansMemoire("astuce", "  Couper le problème en deux  ");
    expect(r.erreur).toBeUndefined();
    expect(JSON.parse(magasin.get(`shuhari.p.${p.id}.memoire`)!)).toHaveLength(1);
    const lu = await actions.ouvrir();
    expect(lu!.memoire!.map((n) => n.texte)).toEqual(["Couper le problème en deux"]);
    expect(lu!.suivi.journal.some((e) => e.type === "seance")).toBe(false);

    const refus = await memoire.noterDansMemoire("astuce", "   ");
    expect(refus.erreur).toBe("Écris quelques mots avant d’enregistrer.");

    const sans = await memoire.retirerDeMemoire(lu!.memoire![0]!.id);
    expect(sans.parcours!.memoire).toEqual([]);
    expect(JSON.parse(magasin.get(`shuhari.p.${p.id}.memoire`)!)).toEqual([]);
  });

  it("une mémoire illisible n'empêche pas d'ouvrir le parcours ; un parcours retiré perd sa mémoire", async () => {
    const actions = await import("../app/src/actions");
    const stockage = await import("../app/src/stockage");
    const p = await actions.enregistrer(p0());
    magasin.set(`shuhari.p.${p.id}.memoire`, "{pas du json");
    const l = await stockage.lire(p.id);
    expect(l.etat).toBe("ok");
    expect(l.etat === "ok" && l.parcours.memoire).toBeUndefined();
    await stockage.effacerParcours(p.id!);
    expect(magasin.has(`shuhari.p.${p.id}.memoire`)).toBe(false);
  });

  it("une restauration complète réécrit la mémoire de chaque parcours", async () => {
    const actions = await import("../app/src/actions");
    const stockage = await import("../app/src/stockage");
    const p = await actions.enregistrer(p0());
    const index = await stockage.lireIndexStocke();
    const avecNote = note({ ...p }, "reussite", "restaurée", "2026-12-17T08:00");
    await stockage.remplacerTout([{ entree: index.parcours[0]!, parcours: avecNote }], p.id!, []);
    const l = await stockage.lire(p.id);
    expect(l.etat === "ok" && l.parcours.memoire!.map((n) => n.texte)).toEqual(["restaurée"]);
    expect(magasin.has("shuhari.compagnon")).toBe(true);
  });
});
