import { describe, expect, it } from "vitest";
import { REGLAGES_PAR_DEFAUT, appliquer, nouveauParcours, type Parcours } from "../app/src/parcours";
import {
  DROITS_AVANT_ADOPTION,
  confirmationModification,
  droitsDuParcours,
  libelleInsertion,
  lignesEditeur,
  lireNotions,
  modifierApercu,
  phraseErreur,
  recalerNotes,
  resumeAjout,
  seancesParDefaut,
  texteModification,
  transformationModification,
} from "../app/src/logique/modifierPlan";
import { chronologie, type NoteMemoire } from "../app/src/logique/memoire";
import { DETAILS_MENU, MENU } from "../app/src/menu";
import { type ModificationPlan, indexerEtapes, validerPlanAvecCatalogue } from "../src/index.js";
import { avancer, catalogueTest, ok, planTest, reussir, suiviTest } from "./outils.js";

/**
 * Lot J9 (docs/spec-modifier-plan.md) : l'écran « Modifier mon plan » et l'éditeur de l'aperçu.
 * Plan de test de tests/outils.ts : compétence A (étapes 1 et 2), compétence B (étapes 3 et 4).
 */

const DEPART = "2027-01-01";

/** Étape 1 validée le 01-03, une séance de l'étape 2 le 01-08. */
function parcoursEnCours(): Parcours {
  const s = avancer(reussir(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30"), "2027-01-08T19:00");
  return { ...ok(nouveauParcours(REGLAGES_PAR_DEFAUT, DEPART)), suivi: s };
}

const ajout: ModificationPlan = { action: "ajouter_etape", competence: 1, position: 0, titre: "Révisions", notions: ["listes"], seances: 2 };

describe("J9-6 · lignes de l'éditeur", () => {
  it("avant l'adoption, tout se retire et une étape s'insère partout", () => {
    const lignes = lignesEditeur(planTest(), DROITS_AVANT_ADOPTION);
    expect(lignes.map((l) => l.titre)).toEqual(["Compétence A", "Compétence B"]);
    expect(lignes[0]!.etapes.map((e) => [e.titre, e.etat, e.retirable, e.mention])).toEqual([
      ["Étape 1", "libre", true, null],
      ["Étape 2", "libre", true, null],
    ]);
    expect(lignes[0]!.insertions).toEqual([0, 1, 2]);
    expect(lignes[0]!.capacites).toEqual([{ index: 0, texte: "capacité A", retirable: false }]);
  });

  it("en cours : étape validée, étape commencée, étapes libres", () => {
    const p = parcoursEnCours();
    const lignes = lignesEditeur(p.suivi.plan, droitsDuParcours(p, "2027-01-09"));
    expect(lignes[0]!.etapes.map((e) => [e.etat, e.retirable])).toEqual([
      ["validee", false],
      ["commencee", false],
    ]);
    expect(lignes[0]!.etapes[0]!.mention).toBe("Validée : elle se renomme, mais reste dans le plan.");
    expect(lignes[0]!.etapes[1]!.mention).toBe("Commencée : elle se renomme, mais reste dans le plan.");
    expect(lignes[0]!.insertions).toEqual([2]);
    expect(lignes[1]!.etapes.every((e) => e.etat === "libre" && e.retirable)).toBe(true);
    expect(lignes[1]!.insertions).toEqual([0, 1, 2]);
  });

  it("une seule étape dans la compétence : elle n'a pas de bouton Retirer", () => {
    const plan = ok(modifierApercu(planTest(), DEPART, { action: "retirer_etape", competence: 1, etape: 1 }));
    expect(lignesEditeur(plan, DROITS_AVANT_ADOPTION)[1]!.etapes[0]!.retirable).toBe(false);
  });

  it("libellés d'insertion", () => {
    expect(libelleInsertion(planTest(), 0, 0)).toBe("Au début de la compétence");
    expect(libelleInsertion(planTest(), 0, 2)).toBe("Après « Étape 2 »");
  });
});

describe("J9-7 · formulaire et refus en clair", () => {
  it("lit les notions tapées, sans doublons ni vides", () => {
    expect(lireNotions(" listes, boucles ;\n listes,, dictionnaires  imbriqués ")).toEqual(["listes", "boucles", "dictionnaires imbriqués"]);
    expect(lireNotions(" , ; ")).toEqual([]);
  });

  it("séances par défaut et résumé de l'ajout", () => {
    expect(seancesParDefaut(planTest())).toBe(3);
    expect(resumeAjout(planTest(), 2)).toBe(
      "2 séances de 30 min, environ 4 jours au rythme du plan. L’épreuve de fin d’étape sera une auto-évaluation.",
    );
  });

  it("chaque refus a sa phrase", () => {
    expect(phraseErreur("etape_figee")).toContain("tu peux la renommer");
    expect(phraseErreur("date_fixe_depassee")).toContain("fixe");
    expect(phraseErreur("competence_vide")).toContain("seule étape");
    expect(phraseErreur("plan_invalide")).toBe("Cette modification n’a pas pu être faite. Rien n’a changé.");
  });

  it("l'aperçu renvoie le plan modifié, ou la phrase du refus", () => {
    const plan = ok(modifierApercu(planTest(), DEPART, ajout));
    expect(validerPlanAvecCatalogue(plan, catalogueTest()).ok).toBe(true);
    expect(modifierApercu(planTest(), DEPART, { action: "renommer_etape", competence: 0, etape: 0, titre: "" })).toEqual({
      ok: false,
      erreur: "Écris un texte, sans dépasser la longueur permise.",
    });
  });
});

describe("J9-8 · après l'adoption", () => {
  it("la transformation note la modification et garde le reste du parcours", () => {
    const p = parcoursEnCours();
    const r = ok(appliquer(p, transformationModification(ajout), "2027-01-09T10:00"));
    expect(r.suivi.journal.at(-1)).toEqual({
      type: "modification",
      quand: "2027-01-09T10:00",
      action: "ajouter_etape",
      competence: 1,
      etape: 0,
      texte: "Révisions",
    });
    expect(indexerEtapes(r.suivi.plan).map((x) => x.etape.titre)).toEqual(["Étape 1", "Étape 2", "Révisions", "Étape 3", "Étape 4"]);
    expect(r.reglages).toEqual(p.reglages);
  });

  it("un refus ne change rien et dit pourquoi", () => {
    const p = parcoursEnCours();
    const r = appliquer(p, transformationModification({ action: "retirer_etape", competence: 0, etape: 0 }), "2027-01-09T10:00");
    expect(r).toEqual({ ok: false, erreur: phraseErreur("etape_figee") });
  });

  it("les notes de Ma mémoire suivent l'étape quand une étape est insérée ou retirée avant", () => {
    const n = (id: string, etape: number | null): NoteMemoire => ({ id, quand: "2027-01-08T20:00", genre: "astuce", texte: id, etape });
    const notes = [n("a", 0), n("b", 1), n("c", 3), n("d", null)];
    expect(recalerNotes(notes, ajout, planTest()).map((x) => x.etape)).toEqual([0, 1, 4, null]);
    expect(recalerNotes(notes, { ...ajout, competence: 0, position: 1 }, planTest()).map((x) => x.etape)).toEqual([0, 2, 4, null]);
    expect(recalerNotes(notes, { action: "retirer_etape", competence: 1, etape: 0 }, planTest()).map((x) => x.etape)).toEqual([0, 1, 2, null]);
    expect(recalerNotes(notes, { action: "renommer_etape", competence: 0, etape: 0, titre: "x" }, planTest())).toEqual(notes);
  });

  it("la transformation recale les notes enregistrées", () => {
    const p: Parcours = { ...parcoursEnCours(), memoire: [{ id: "a", quand: "2027-01-08T20:00", genre: "retiens", texte: "a", etape: 3 }] };
    const r = ok(appliquer(p, transformationModification(ajout), "2027-01-09T10:00"));
    expect(r.memoire?.[0]?.etape).toBe(4);
  });

  it("Ma mémoire montre « Plan modifié »", () => {
    const p = ok(appliquer(parcoursEnCours(), transformationModification(ajout), "2027-01-09T10:00"));
    const q = ok(appliquer(p, transformationModification({ action: "renommer_etape", competence: 0, etape: 0, titre: "Premiers pas" }), "2027-01-09T10:05"));
    const plans = chronologie(q).filter((e) => e.type === "plan");
    expect(plans.map((e) => [e.surtitre, e.texte])).toEqual([
      ["Plan modifié", "Étape renommée : « Premiers pas »."],
      ["Plan modifié", "Étape ajoutée : « Révisions »."],
    ]);
  });

  it("phrases de confirmation et du journal", () => {
    expect(confirmationModification(ajout)).toBe("Étape ajoutée. Les dates suivantes reculent d’autant.");
    expect(confirmationModification({ action: "retirer_capacite", competence: 0, capacite: 0 })).toBe("Capacité retirée.");
    expect(texteModification({ type: "modification", quand: "2027-01-09T10:00", action: "retirer_etape", competence: 1, etape: 0, texte: "Étape 3" })).toBe(
      "Étape retirée : « Étape 3 ».",
    );
  });
});

describe("J9-9 · menu", () => {
  it("« Modifier mon plan » est au menu, avant « Mes parcours » qui reste le dernier", () => {
    expect(MENU).toContainEqual({ libelle: "Modifier mon plan", route: "/modifier-plan" });
    expect(MENU.at(-1)!.route).toBe("/mes-parcours");
    expect(DETAILS_MENU["/modifier-plan"]).toBeTruthy();
  });
});
