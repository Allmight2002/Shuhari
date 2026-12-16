import { describe, expect, it } from "vitest";
import {
  TAILLE_MAX,
  fichierExport,
  lireFichier,
  phraseResume,
  raisonLisible,
  remplacerPar,
  resumer,
} from "../app/src/logique/sauvegarde";
import { REGLAGES_PAR_DEFAUT, appliquer, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import { calculerEtat, exporterJournal, importerJournal } from "../src/index.js";
import { CATALOGUE } from "../app/src/moteur";
import { ok } from "./outils.js";

/**
 * Lot A8 : export et import du journal depuis l'application. Données fictives.
 */

const JOUR = "2026-12-17";
const PLUS_TARD = "2026-12-20T20:00";

function parcoursAvance(): Parcours {
  let p = ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, ton: "exigeant", heureEnvoi: "18:30" }, JOUR));
  p = ok(avancer(p, "2026-12-17T19:00", "les variables"));
  p = ok(avancer(p, "2026-12-18T19:05"));
  p = ok(avancer(p, "2026-12-19T07:40", "print et input"));
  return p;
}

function lu(texte: string, quand = PLUS_TARD): Parcours {
  const r = lireFichier(texte, quand);
  if (!r.ok) throw new Error(`refus inattendu : ${r.raison}`);
  return r.parcours;
}

/** Simule le stockage du téléphone (même format que stockage.ts) et modifier() d'actions.ts. */
function stockage(initial: Parcours) {
  let texte = exporterJournal(initial.suivi, initial.reglages, "2026-12-19T08:00");
  return {
    brut: () => texte,
    lire: (): Parcours => {
      const r = ok(importerJournal(texte, CATALOGUE));
      return { ...r, file: [] };
    },
    modifier(f: Parameters<typeof appliquer>[1], quand: string) {
      const courant = this.lire();
      const r = appliquer(courant, f, quand);
      if (r.ok) texte = exporterJournal(r.valeur.suivi, r.valeur.reglages, quand);
      return r;
    },
  };
}

describe("export", () => {
  it("nomme le fichier d'après le jour et suit le format du moteur", () => {
    const f = fichierExport(parcoursAvance(), "2026-12-20T09:15");
    expect(f.nom).toBe("shuhari-journal-2026-12-20.json");
    const brut = JSON.parse(f.texte) as Record<string, unknown>;
    expect(brut["format"]).toBe("shuhari-journal");
    expect(brut["version"]).toBe(1);
    expect(brut["exporte_le"]).toBe("2026-12-20T09:15");
  });
});

describe("aller-retour export puis import", () => {
  it("restitue exactement le suivi et les réglages ; l'état recalculé est le même", () => {
    const p = parcoursAvance();
    const q = lu(fichierExport(p, "2026-12-20T09:15").texte);
    expect(q.suivi).toEqual(p.suivi);
    expect(q.reglages).toEqual(p.reglages);
    expect(q.file).toEqual([]);
    expect(calculerEtat(q.suivi, "2026-12-20")).toEqual(calculerEtat(p.suivi, "2026-12-20"));
    expect(vueDuJour(q, "2026-12-20")).toEqual(vueDuJour(p, "2026-12-20"));
  });

  it("résume la sauvegarde avant confirmation", () => {
    const r = lireFichier(fichierExport(parcoursAvance(), "2026-12-20T09:15").texte, PLUS_TARD);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.resume).toMatchObject({
      depart: JOUR,
      seancesFaites: 3,
      derniereActivite: "2026-12-19",
      exporteLe: "2026-12-20",
    });
    expect(r.resume.seancesTotal).toBeGreaterThan(3);
    const phrase = phraseResume(r.resume, (j) => j);
    expect(phrase).toContain("3 séances sur");
    expect(phrase).toContain("exporté le 2026-12-20");
  });

  it("remplace en entier le parcours enregistré, puis recalcule la file des messages", () => {
    const autre = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, "2026-12-18"));
    const magasin = stockage(autre);
    const importe = lu(fichierExport(parcoursAvance(), "2026-12-20T09:15").texte);
    const r = magasin.modifier(remplacerPar(importe), PLUS_TARD);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeur.suivi).toEqual(importe.suivi);
    expect(r.valeur.reglages).toEqual(importe.reglages);
    // La file est recalculée pour ce téléphone, à partir de l'heure de l'import.
    expect(r.valeur.file.length).toBeGreaterThan(0);
    expect(r.valeur.file.every((n) => n.quand > PLUS_TARD)).toBe(true);
    expect(magasin.lire().suivi).toEqual(importe.suivi);
  });
});

describe("fichier refusé", () => {
  const valide = (): string => fichierExport(parcoursAvance(), "2026-12-20T09:15").texte;
  const modifie = (f: (o: Record<string, any>) => void): string => {
    const o = JSON.parse(valide()) as Record<string, any>;
    f(o);
    return JSON.stringify(o);
  };

  const cas: [string, () => string, RegExp][] = [
    ["vide", () => "", /pas une sauvegarde Shuhari/],
    ["pas du JSON", () => "bonjour", /pas une sauvegarde Shuhari/],
    ["tronqué", () => valide().slice(0, 200), /pas une sauvegarde Shuhari/],
    ["un autre format", () => modifie((o) => (o["format"] = "autre")), /pas une sauvegarde Shuhari/],
    ["une autre version", () => modifie((o) => (o["version"] = 2)), /version/],
    ["un plan inconnu du catalogue", () => modifie((o) => (o["suivi"].plan.competences[0].etapes[0].seances[0].ressource = "inconnue")), /plan/],
    ["un événement mal formé", () => modifie((o) => (o["suivi"].journal[1].quand = "hier")), /abîmée/],
    ["un journal hors d'ordre", () => modifie((o) => o["suivi"].journal.reverse()), /abîmée/],
    ["un événement avant le départ", () => modifie((o) => (o["suivi"].journal[0].quand = "2026-12-01T10:00")), /abîmée/],
    ["des réglages invalides", () => modifie((o) => (o["reglages"].ton = "neutre")), /abîmée/],
    ["une activité postérieure à l'heure du téléphone", () => modifie((o) => (o["suivi"].journal.at(-1).quand = "2026-12-25T10:00")), /heure de ce téléphone/],
    ["un départ postérieur à l'heure du téléphone", () => modifie((o) => ((o["suivi"].dateDebut = "2026-12-21"), (o["suivi"].journal = []))), /heure de ce téléphone/],
    ["trop gros", () => " ".repeat(TAILLE_MAX + 1), /trop gros/],
  ];

  it.each(cas)("%s : une raison compréhensible, jamais l'erreur brute", (_nom, texte, attendu) => {
    const r = lireFichier(texte(), PLUS_TARD);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toMatch(attendu);
    expect(r.raison).not.toMatch(/suivi\.|reglages\.|journal\[|JSON|undefined/);
  });

  it.each(cas)("%s : le parcours enregistré n'est pas touché", (_nom, texte) => {
    const courant = parcoursAvance();
    const magasin = stockage(courant);
    const avant = magasin.brut();
    const r = lireFichier(texte(), PLUS_TARD);
    // L'écran n'appelle modifier() qu'après une lecture réussie et une confirmation.
    if (r.ok) magasin.modifier(remplacerPar(r.parcours), PLUS_TARD);
    expect(magasin.brut()).toBe(avant);
  });

  it("raisonLisible ne renvoie jamais les messages du moteur", () => {
    expect(raisonLisible(["fichier : JSON illisible"])).not.toContain("JSON");
    expect(raisonLisible(["fichier : version 7 non prise en charge"])).toMatch(/version de Shuhari/);
    expect(raisonLisible(["suivi.competences[0].etapes[0].seances[0].ressource : identifiant inconnu"])).toMatch(/plan/);
    expect(raisonLisible(["suivi.dateDebut : date AAAA-MM-JJ attendue"])).toMatch(/abîmée/);
    expect(raisonLisible(["suivi.journal[3] : instant AAAA-MM-JJTHH:MM attendu"])).toMatch(/abîmée/);
    expect(raisonLisible([])).toMatch(/abîmée/);
  });
});

describe("résumé du parcours en cours", () => {
  it("sans activité", () => {
    const r = resumer(ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR)), JOUR);
    expect(r).toMatchObject({ seancesFaites: 0, derniereActivite: null, exporteLe: null });
    expect(phraseResume(r, (j) => j)).toContain("aucune activité notée");
  });
});
