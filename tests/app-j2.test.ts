import { describe, expect, it } from "vitest";
import { SEUILS, calculerEtat, declarerSeance, declarerSeances, seancesDeclarables } from "../src/index.js";
import { feuilleDuJour, libelleDeclaration } from "../app/src/logique/accueil";
import { REGLAGES_PAR_DEFAUT, avancer as avancerParcours, nouveauParcours, vueDuJour } from "../app/src/parcours";
import messages from "../data/messages-fr.json";
import { avancer, ok, reussir, suiviTest } from "./outils.js";

/**
 * Lot J2 : déclaration plus légère. Plusieurs séances d'un coup (jusqu'à 3, sans dépasser
 * l'épreuve de l'étape) et messages d'absence sans reproche. Plan de test de tests/outils.ts :
 * étape 1 à 2 séances, étape 2 à 4 séances.
 */

const Q = "2027-01-02T19:00";

describe("J2-1 · déclarer plusieurs séances d'un coup", () => {
  it("le plafond est de 3 séances", () => {
    expect(SEUILS.seancesParDeclarationMax).toBe(3);
  });

  it("déclare 2 séances au même instant, la note sur la dernière seulement", () => {
    const s = ok(declarerSeances(suiviTest(), Q, 2, "les boucles"));
    expect(s.journal).toEqual([
      { type: "seance", quand: Q },
      { type: "seance", quand: Q, note: "les boucles" },
    ]);
    expect(calculerEtat(s, "2027-01-02").seancesUtilisateur).toBe(2);
  });

  it("une séance d'un coup donne le même journal que declarerSeance", () => {
    expect(ok(declarerSeances(suiviTest(), Q, 1))).toEqual(ok(declarerSeance(suiviTest(), Q)));
  });

  it("refuse 0, 4, un nombre non entier, sans rien écrire", () => {
    for (const n of [0, 4, 1.5, -1]) {
      expect(declarerSeances(suiviTest(), Q, n)).toEqual({ ok: false, erreur: "valeur_invalide" });
    }
  });

  it("refuse tout si le nombre dépasse les séances avant l'épreuve (tout ou rien)", () => {
    // Étape 1 : 2 séances. 3 d'un coup franchiraient l'épreuve.
    expect(declarerSeances(suiviTest(), Q, 3)).toEqual({ ok: false, erreur: "epreuve_requise" });
  });

  it("respecte l'ordre du journal", () => {
    const s = avancer(suiviTest(), "2027-01-02T20:00");
    expect(declarerSeances(s, Q, 1)).toEqual({ ok: false, erreur: "ordre_chronologique" });
  });
});

describe("J2-2 · séances déclarables", () => {
  it("au départ, le nombre de séances de l'étape, plafonné à 3", () => {
    expect(seancesDeclarables(suiviTest(), "2027-01-02")).toBe(2);
  });

  it("baisse à mesure que l'étape avance, et vaut 0 quand l'épreuve est due", () => {
    const une = avancer(suiviTest(), Q);
    expect(seancesDeclarables(une, "2027-01-02")).toBe(1);
    const deux = avancer(une, Q);
    expect(seancesDeclarables(deux, "2027-01-02")).toBe(0);
  });

  it("dans une étape de 4 séances, le plafond de 3 s'applique", () => {
    const s = reussir(avancer(suiviTest(), Q, Q), "2027-01-03T19:00");
    expect(seancesDeclarables(s, "2027-01-03")).toBe(3);
  });
});

describe("J2-3 · application", () => {
  const JOUR = "2026-12-17";
  const depart = () => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT }, JOUR));

  it("libellé du bouton selon le nombre", () => {
    expect(libelleDeclaration(1)).toBe("C’est fait");
    expect(libelleDeclaration(3)).toBe("C’est fait · 3 séances");
  });

  it("la feuille du jour donne les séances déclarables", () => {
    const p = depart();
    const f = feuilleDuJour(p, vueDuJour(p, JOUR), JOUR);
    expect(f.type).toBe("seance");
    if (f.type === "seance") expect(f.declarables).toBe(seancesDeclarables(p.suivi, JOUR));
  });

  it("avancer avec un nombre note toutes les séances, la note sur la dernière", () => {
    const p = depart();
    const n = seancesDeclarables(p.suivi, JOUR);
    expect(n).toBeGreaterThanOrEqual(2);
    const q = ok(avancerParcours(p, `${JOUR}T19:00`, "  une note  ", 2));
    const seances = q.suivi.journal.filter((e) => e.type === "seance");
    expect(seances).toHaveLength(2);
    expect(seances[1]).toMatchObject({ note: "une note" });
    expect(seances[0]).not.toHaveProperty("note");
  });

  it("un nombre refusé renvoie une phrase claire et ne change rien", () => {
    const r = avancerParcours(depart(), `${JOUR}T19:00`, undefined, 5);
    expect(r).toEqual({ ok: false, erreur: "Ce nombre de séances ne peut pas être noté." });
  });
});

describe("J2-4 · messages d'absence sans reproche", () => {
  const absence = messages.absence as Record<string, string[]>;
  const tous = Object.values(absence).flat();

  it("aucune formulation de reproche", () => {
    for (const m of tous) {
      expect(m).not.toMatch(/sans rien|n'a pas bougé|d'arrêt/);
    }
  });

  it("chaque registre dit au moins une fois que des séances ont pu se faire sans être notées", () => {
    for (const registre of Object.values(absence)) {
      expect(registre.some((m) => /sans (le|les) noter/.test(m))).toBe(true);
    }
  });
});
