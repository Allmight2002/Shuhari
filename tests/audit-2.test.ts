import { describe, expect, it } from "vitest";
import { type Suivi, calculerEtat, exporterJournal, importerJournal, lireFileProgrammee } from "../src/index.js";
import { REGLAGES, avancer, catalogueTest, echouer, ok, reussir, suiviTest } from "./outils.js";

/**
 * Second audit externe (17/12/2026), côté moteur : l'import rejoue les règles du moteur pour
 * qu'un fichier modifié à la main ne valide pas plusieurs fois la même étape, et la file de
 * notifications gardée sur le téléphone est relue champ par champ. Données fictives.
 */

/** Exporte `s`, remplace son journal par `journal`, puis importe. */
function importerAvec(s: Suivi, journal: unknown[]) {
  const d = JSON.parse(exporterJournal(s, REGLAGES, "2027-01-20T09:00"));
  d.suivi.journal = journal;
  return importerJournal(JSON.stringify(d), catalogueTest());
}

const epreuve = (jour: string, etape: number, reussie = true) => ({ type: "epreuve", quand: `2027-01-${jour}T19:00`, etape, reussie });
const seance = (jour: string) => ({ type: "seance", quand: `2027-01-${jour}T18:00` });

describe("audit 2 · B : l'import rejoue les règles du moteur", () => {
  it("refuse la même étape réussie plusieurs fois, sans séance", () => {
    const r = importerAvec(suiviTest(), [epreuve("02", 0), epreuve("03", 0), epreuve("04", 0)]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur.join(" ")).toMatch(/avant la fin des séances/);
  });

  it("refuse une épreuve qui saute une étape ou une étape revalidée", () => {
    const s = reussir(avancer(suiviTest(), "2027-01-02T18:00", "2027-01-03T18:00"), "2027-01-03T19:00");
    const journal = JSON.parse(JSON.stringify(s.journal));
    const r = importerAvec(s, [...journal, epreuve("04", 0)]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur.join(" ")).toMatch(/épreuve de l'étape 1 pendant l'étape 2/);
  });

  it("refuse une séance déclarée alors que l'épreuve de l'étape attend", () => {
    const s = avancer(suiviTest(), "2027-01-02T18:00", "2027-01-03T18:00");
    const r = importerAvec(s, [...JSON.parse(JSON.stringify(s.journal)), seance("04")]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur.join(" ")).toMatch(/séance avant l'épreuve/);
  });

  it("accepte un journal écrit par le moteur, échec puis réussite compris", () => {
    let s = avancer(suiviTest(), "2027-01-02T18:00", "2027-01-03T18:00");
    s = echouer(s, "2027-01-03T19:00");
    s = reussir(s, "2027-01-03T19:30");
    s = avancer(s, "2027-01-04T18:00");
    expect(ok(importerJournal(exporterJournal(s, REGLAGES, "2027-01-05T09:00"), catalogueTest())).suivi).toEqual(s);
  });

  it("calculerEtat ne compte une étape réussie deux fois qu'une seule fois", () => {
    const s = suiviTest();
    const doublon: Suivi = { ...s, journal: [epreuve("02", 0), epreuve("03", 0), epreuve("04", 0)] as Suivi["journal"] };
    expect(calculerEtat(doublon, "2027-01-05").jalonsValides).toBe(1);
  });
});

describe("audit 2 · D : file de notifications relue champ par champ", () => {
  const bonne = { cle: "ensemble", ton: "exigeant", registre: "sobre", variante: 0, texte: "Bonjour.", quand: "2027-01-02T08:00" };

  it("un objet à la place d'une liste donne une file vide", () => {
    expect(lireFileProgrammee({ notification: "invalide" })).toEqual([]);
    expect(lireFileProgrammee(null)).toEqual([]);
  });

  it("garde les entrées complètes et écarte les autres, clé de message inconnue comprise", () => {
    const l = lireFileProgrammee([bonne, { ...bonne, cle: "inconnue" }, { ...bonne, quand: "demain" }, 3, { ...bonne, variante: -1 }]);
    expect(l).toEqual([bonne]);
  });
});
