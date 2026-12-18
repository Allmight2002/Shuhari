import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEUILS, type Instant, type Suivi, calculerEtat } from "../src/index.js";
import { ajouterNote } from "../app/src/logique/memoire";
import { appliquerChoix } from "../app/src/logique/replanification";
import {
  JOURS_REPRISE,
  NOTE_MAX_REPRISE,
  PAUSES_GARDEES,
  clePause,
  jourDerniereActivite,
  lirePauses,
  noterPause,
  repriseAMontrer,
  repriseDuJour,
} from "../app/src/logique/reprise";
import { REGLAGES_PAR_DEFAUT, type Parcours } from "../app/src/parcours";
import { avancer, ok, planTest, reussir, suiviTest, suivreLePlan } from "./outils.js";

/**
 * Lot J3 (docs/spec-reprise.md) : l'écran « On reprend » après une pause. Plan de test de
 * tests/outils.ts : départ le 1er janvier 2027, étape 1 à 2 séances, étape 2 à 4 séances.
 * Données fictives.
 */

const magasin = new Map<string, string>();
vi.mock("../app/node_modules/@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => magasin.get(k) ?? null,
    setItem: async (k: string, v: string) => void magasin.set(k, v),
  },
}));

const parcours = (suivi: Suivi = suiviTest(), extra: Partial<Parcours> = {}): Parcours => ({
  id: "p20270101a",
  suivi,
  reglages: REGLAGES_PAR_DEFAUT,
  file: [],
  ...extra,
});

/** Une séance le 2 janvier à 19 h, avec une note de séance. */
const apresUneSeance = (): Parcours => parcours(avancer(suiviTest(), "2027-01-02T19:00"));
const avecNote = (p: Parcours, quand: Instant, texte = "Les variables", genre: "difficulte" | "astuce" = "difficulte") =>
  ok(ajouterNote(p, genre, texte, quand));

describe("J3-1 · quand montrer l'écran", () => {
  it("le seuil est celui de l'absence du moteur : 4 jours (choix J3-a)", () => {
    expect(JOURS_REPRISE).toBe(SEUILS.joursAbsence);
    expect(JOURS_REPRISE).toBe(4);
  });

  it("pas avant 4 jours sans activité, oui à partir du 4e", () => {
    const p = apresUneSeance();
    expect(repriseAMontrer(p, "2027-01-05", [])).toBe(false);
    expect(repriseAMontrer(p, "2027-01-06", [])).toBe(true);
    expect(repriseAMontrer(p, "2027-01-20", [])).toBe(true);
  });

  it("sans aucune activité, la pause se compte depuis le départ", () => {
    const p = parcours();
    expect(jourDerniereActivite(p)).toBe("2027-01-01");
    expect(repriseAMontrer(p, "2027-01-04", [])).toBe(false);
    expect(repriseAMontrer(p, "2027-01-05", [])).toBe(true);
  });

  it("une seule fois par pause", () => {
    const p = apresUneSeance();
    const vues = noterPause([], clePause(p));
    expect(repriseAMontrer(p, "2027-01-06", vues)).toBe(false);
    expect(repriseAMontrer(p, "2027-01-30", vues)).toBe(false);
  });

  it("une nouvelle activité ouvre une nouvelle pause, qui a son propre écran", () => {
    const p = apresUneSeance();
    const vues = noterPause([], clePause(p));
    const q = parcours(avancer(p.suivi, "2027-01-07T19:00"));
    expect(clePause(q)).not.toBe(clePause(p));
    expect(repriseAMontrer(q, "2027-01-10", vues)).toBe(false);
    expect(repriseAMontrer(q, "2027-01-11", vues)).toBe(true);
  });

  it("une épreuve réussie compte comme activité", () => {
    const s = reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-04T19:00");
    expect(jourDerniereActivite(parcours(s))).toBe("2027-01-04");
  });

  it("alléger le plan n'ouvre pas de nouvelle pause : l'écran ne revient pas", () => {
    const p = apresUneSeance();
    const vues = noterPause([], clePause(p));
    const s = ok(appliquerChoix(p.suivi, "alleger", 2, "2027-01-08T10:00"));
    const q = parcours(s);
    expect(clePause(q)).toBe(clePause(p));
    expect(repriseAMontrer(q, "2027-01-09", vues)).toBe(false);
  });

  it("devant une épreuve disponible, l'écran est montré aussi", () => {
    const p = parcours(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"));
    expect(repriseAMontrer(p, "2027-01-08", [])).toBe(true);
    expect(repriseDuJour(p, "2027-01-08T09:00")!.prochaine!.titre).toBe("L’épreuve du jalon");
  });

  it("jamais quand le parcours est terminé", () => {
    const s = suivreLePlan(suiviTest(), "2027-01-01", "2027-01-21");
    expect(calculerEtat(s, "2027-03-01").termine).toBe(true);
    const p = parcours(s);
    expect(repriseAMontrer(p, "2027-03-01", [])).toBe(false);
    expect(repriseDuJour(p, "2027-03-01T09:00")).toBeNull();
  });

  it("le parcours fait partie de la clé : deux parcours ont chacun leur écran", () => {
    const a = apresUneSeance();
    const b = { ...a, id: "p20270101b" };
    expect(repriseAMontrer(b, "2027-01-06", noterPause([], clePause(a)))).toBe(true);
  });
});

describe("J3-2 · ce que montre l'écran", () => {
  it("accueil sans reproche, avec le prénom quand il est connu", () => {
    const p = apresUneSeance();
    const r = repriseDuJour(p, "2027-01-08T09:00")!;
    expect(r.accueil).toBe("Content de te revoir.");
    expect(r.depuis).toBe("Ta dernière activité date du sam. 2 janv., il y a 6 jours. Voici où tu en étais.");
    expect(r.jours).toBe(6);
    const prenom = { ...p, profil: { prenom: "Awa" } } as Parcours;
    expect(repriseDuJour(prenom, "2027-01-08T09:00")!.accueil).toBe("Content de te revoir, Awa.");
    for (const t of [r.accueil, r.depuis]) expect(t).not.toMatch(/rien|sans|retard|manqu/i);
  });

  it("sans activité, rappelle le départ", () => {
    const r = repriseDuJour(parcours(), "2027-01-06T09:00")!;
    expect(r.derniereSeance).toBeNull();
    expect(r.depuis).toBe("Ton parcours a démarré le ven. 1 janv. : la première séance t’attend.");
  });

  it("dernière séance : son titre, sa place dans l'étape et son jour", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    const p = parcours(reussir(s, "2027-01-04T19:00"));
    const q = parcours(avancer(p.suivi, "2027-01-05T19:00"));
    expect(repriseDuJour(q, "2027-01-10T09:00")!.derniereSeance).toEqual({
      titre: "Séance 1",
      detail: "Séance 1 sur 4 de « Étape 2 », mar. 5 janv., il y a 5 jours",
    });
  });

  it("prochaine étape : la séance suivante, avec sa durée", () => {
    const r = repriseDuJour(apresUneSeance(), "2027-01-08T09:00")!;
    expect(r.prochaine).toEqual({ titre: "Séance 2", detail: "Séance 2 sur 2 de « Étape 1 », 30 minutes" });
  });

  it("dernière note : la plus récente, note libre ou note de séance", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    const avecSeance = parcours({ ...s, journal: [{ type: "seance", quand: "2027-01-02T19:00", note: "print affiche" }] });
    expect(repriseDuJour(avecSeance, "2027-01-08T09:00")!.derniereNote).toEqual({
      genre: "Je retiens",
      texte: "print affiche",
      jour: "sam. 2 janv., il y a 6 jours",
    });
    const libre = avecNote(avecSeance, "2027-01-04T21:00", "Les noms de variables");
    expect(repriseDuJour(libre, "2027-01-08T09:00")!.derniereNote).toEqual({
      genre: "Difficulté",
      texte: "Les noms de variables",
      jour: "lun. 4 janv., il y a 4 jours",
    });
  });

  it("sans note, pas de bloc note", () => {
    expect(repriseDuJour(apresUneSeance(), "2027-01-08T09:00")!.derniereNote).toBeNull();
  });

  it("une note longue est coupée à 200 caractères, avec des points de suspension", () => {
    const p = avecNote(apresUneSeance(), "2027-01-03T10:00", "a".repeat(300), "astuce");
    const t = repriseDuJour(p, "2027-01-08T09:00")!.derniereNote!.texte;
    expect(t).toHaveLength(NOTE_MAX_REPRISE);
    expect(t.endsWith("…")).toBe(true);
  });

  it("propose d'alléger le rythme, vers Revoir le plan avec l'option choisie", () => {
    const r = repriseDuJour(apresUneSeance(), "2027-01-08T09:00")!;
    expect(r.alleger).toMatchObject({ titre: "Alléger le rythme", route: "/replanifier?option=alleger" });
    expect(r.alleger!.effet.length).toBeGreaterThan(0);
    expect(r.revoirLePlan).toBeNull();
  });

  it("date fixe : pas d'allègement possible, Revoir le plan reste proposé", () => {
    const plan = { ...planTest(), echeance: "fixe" as const };
    const p = parcours(avancer(suiviTest(plan), "2027-01-02T19:00"));
    const r = repriseDuJour(p, "2027-01-08T09:00")!;
    expect(r.alleger).toBeNull();
    expect(r.revoirLePlan).toBe("/replanifier");
  });

  it("au rythme d'une séance par semaine, rien de plus léger à proposer", () => {
    const plan = { ...planTest(), rythme: { seances_par_semaine: 1 } };
    const p = parcours(avancer(suiviTest(plan), "2027-01-02T19:00"));
    expect(repriseDuJour(p, "2027-01-20T09:00")!.alleger).toBeNull();
  });

  it("l'écran n'écrit rien dans le parcours", () => {
    const p = avecNote(apresUneSeance(), "2027-01-03T10:00", "une note");
    const avant = structuredClone(p);
    repriseDuJour(p, "2027-01-08T09:00");
    repriseAMontrer(p, "2027-01-08", []);
    expect(p).toEqual(avant);
  });
});

describe("J3-3 · pauses déjà vues", () => {
  it("ajoute sans doublon et garde les 20 dernières", () => {
    expect(noterPause(["a", "b"], "a")).toEqual(["b", "a"]);
    let v: string[] = [];
    for (let i = 0; i < 25; i++) v = noterPause(v, `k${i}`);
    expect(v).toHaveLength(PAUSES_GARDEES);
    expect(v[0]).toBe("k5");
    expect(v[v.length - 1]).toBe("k24");
  });

  it("relit une valeur abîmée comme une liste vide, et écarte ce qui n'est pas un texte", () => {
    expect(lirePauses(null)).toEqual([]);
    expect(lirePauses({ a: 1 })).toEqual([]);
    expect(lirePauses(["a", 3, "b"])).toEqual(["a", "b"]);
  });
});

describe("J3-4 · stockage", () => {
  beforeEach(() => magasin.clear());

  it("note une pause vue et la relit", async () => {
    const { lireReprisesVues, noterRepriseVue } = await import("../app/src/reprise");
    expect(await lireReprisesVues()).toEqual([]);
    await noterRepriseVue("p1:2027-01-02");
    await noterRepriseVue("p1:2027-01-02");
    expect(await lireReprisesVues()).toEqual(["p1:2027-01-02"]);
    expect(JSON.parse(magasin.get("shuhari.reprise")!)).toEqual(["p1:2027-01-02"]);
  });

  it("une valeur illisible donne une liste vide", async () => {
    const { lireReprisesVues } = await import("../app/src/reprise");
    magasin.set("shuhari.reprise", "{pas du json");
    expect(await lireReprisesVues()).toEqual([]);
  });
});
