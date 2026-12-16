import { describe, expect, it } from "vitest";
import {
  type Reglages,
  type Suivi,
  calculerEtat,
  decalerDates,
  enregistrerRevision,
  exporterJournal,
  importerJournal,
  noterMessage,
} from "../src/index.js";
import { REGLAGES, avancer, catalogueTest, echouer, ok, reussir, suiviTest } from "./outils.js";

const REGLAGES_COMPLETS: Reglages = { ...REGLAGES, registre: "sobre", heureEnvoi: "18:30", motivation: "Changer de métier" };

/** Un parcours varié : séances, épreuves, révision, message, replanification. */
function parcours(): Suivi {
  let s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
  s = echouer(s, "2027-01-03T19:30");
  s = reussir(s, "2027-01-03T19:45");
  s = ok(noterMessage(s, "2027-01-05T08:00", "ensemble", 0));
  s = ok(enregistrerRevision(s, "2027-01-05T19:00", "variables", true));
  s = avancer(s, "2027-01-06T19:00");
  return ok(decalerDates(s, "2027-01-10T20:00", 5));
}

const importer = (texte: string) => importerJournal(texte, catalogueTest());

/** Exporte, modifie l'objet, puis importe : renvoie les erreurs. */
function erreurs(modifier: (d: Record<string, any>) => void): string[] {
  const d = JSON.parse(exporterJournal(parcours(), REGLAGES_COMPLETS, "2027-01-11T09:00"));
  modifier(d);
  const r = importer(JSON.stringify(d));
  return r.ok ? [] : r.erreur;
}

describe("IM1 · export puis import", () => {
  it("restitue le suivi, plan replanifié compris, et les réglages", () => {
    const s = parcours();
    const r = ok(importer(exporterJournal(s, REGLAGES_COMPLETS, "2027-01-11T09:00")));
    expect(r.suivi).toEqual(s);
    expect(r.reglages).toEqual(REGLAGES_COMPLETS);
    expect(calculerEtat(r.suivi, "2027-01-20")).toEqual(calculerEtat(s, "2027-01-20"));
  });

  it("le fichier porte son format, sa version et sa date d'export", () => {
    const d = JSON.parse(exporterJournal(suiviTest(), REGLAGES, "2027-01-01T09:00"));
    expect(d).toMatchObject({ format: "shuhari-journal", version: 1, exporte_le: "2027-01-01T09:00" });
  });

  it("accepte un journal vide", () => {
    expect(importer(exporterJournal(suiviTest(), REGLAGES, "2027-01-01T09:00")).ok).toBe(true);
  });
});

describe("IM2 · fichiers refusés", () => {
  it("refuse un texte illisible, un autre format, une autre version", () => {
    expect(importer("{pas du json")).toEqual({ ok: false, erreur: ["fichier : JSON illisible"] });
    expect(importer(JSON.stringify({ format: "autre" })).ok).toBe(false);
    expect(erreurs((d) => (d["version"] = 2))).toEqual(["fichier : version 2 non prise en charge"]);
  });

  it("refuse un plan invalide ou une ressource absente du catalogue", () => {
    expect(erreurs((d) => (d["suivi"].plan.competences[0].etapes[0].seances[0].ressource = "inconnue"))).toEqual([
      "suivi.competences[0].etapes[0].seances[0].ressource : identifiant inconnu « inconnue »",
    ]);
    expect(erreurs((d) => delete d["suivi"].plan.objectif)).toEqual(["suivi.plan.objectif : texte non vide attendu"]);
  });

  it("refuse un événement mal formé, avec son chemin", () => {
    expect(erreurs((d) => (d["suivi"].journal[0].type = "danse"))).toEqual(["suivi.journal[0] : type d'événement inconnu"]);
    expect(erreurs((d) => (d["suivi"].journal[2].etape = 9))).toEqual(["suivi.journal[2] : étape inconnue"]);
    expect(erreurs((d) => (d["suivi"].journal[5].notion = "cuisine"))).toEqual(["suivi.journal[5] : notion inconnue"]);
    expect(erreurs((d) => (d["suivi"].journal[4].cle = "bavardage"))).toEqual(["suivi.journal[4] : clé de message inconnue"]);
    expect(erreurs((d) => (d["suivi"].journal[0].quand = "hier"))).toEqual([
      "suivi.journal[0] : instant AAAA-MM-JJTHH:MM attendu",
    ]);
  });

  it("refuse un journal hors de l'ordre chronologique ou antérieur au départ", () => {
    expect(erreurs((d) => (d["suivi"].journal[1].quand = "2027-01-02T18:00"))).toEqual([
      "suivi.journal[1] : hors de l'ordre chronologique",
    ]);
    expect(erreurs((d) => (d["suivi"].journal[0].quand = "2026-12-31T19:00"))).toEqual(["suivi.journal[0] : avant le départ"]);
  });

  it("refuse des réglages invalides", () => {
    expect(erreurs((d) => (d["reglages"].ton = "doux"))).toEqual([
      "reglages.ton : « encourageant » ou « exigeant » attendu",
    ]);
    expect(erreurs((d) => (d["reglages"].plage.fin = "25:00"))).toEqual(["reglages.plage : heures HH:MM attendues"]);
    expect(erreurs((d) => (d["reglages"].heureEnvoi = "midi"))).toEqual(["reglages.heureEnvoi : heure HH:MM attendue"]);
  });
});
