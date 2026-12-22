import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type DemandePlan, validerDemande } from "../ia/contrat.js";
import { fournisseurFaux, reponseDepuisExemple } from "../ia/faux.js";
import { entreesDuPrompt, genererPlan } from "../ia/generation.js";
import { MODELE_PROMPT } from "../ia/modele-prompt.js";
import { construirePrompt, verifier } from "../outils/plan/commandes.js";
import { ADAPTATION_MAX, type Plan, adaptationDe, nettoyerAdaptation } from "../src/index.js";
import {
  DIAGNOSTIC_PAR_DEFAUT,
  avecExemple,
  contexteDuDiagnostic,
  dateEnSaisie,
  demandeDepuisDiagnostic,
  diagnosticPourRecalcul,
  erreurDiagnostic,
  erreurMotif,
  exempleChoisi,
  lireDateSaisie,
} from "../app/src/logique/plan-genere";
import { ligneBut, lireIndex, noterBut } from "../app/src/logique/mesParcours";
import { REGLAGES_PAR_DEFAUT, nouveauParcours, type Parcours } from "../app/src/parcours";
import { ok } from "./outils.js";

/**
 * Lot M (docs/spec-motif.md) : le but d'un parcours (pourquoi, date précise, niveau visé),
 * envoyé à l'IA, expliqué dans le plan, gardé avec le parcours et modifiable. Données fictives.
 */

const EXEMPLE = JSON.parse(readFileSync(new URL("../data/exemples/vente-entretien-decouverte.shuhari.json", import.meta.url), "utf8"));
const AUJOURDHUI = "2027-01-03";
const DIAG = { ...DIAGNOSTIC_PAR_DEFAUT, objectif: "Préparer le DELF B2 de français" };
const DEMANDE: DemandePlan = {
  objectif: "Préparer le DELF B2 de français",
  date_cible: "2027-03-01",
  echeance: "fixe",
  seances_par_semaine: 3,
  duree_seance: 30,
  depart: "2027-01-04",
  motivation: "réussir un examen : le DELF B2 en mars",
  niveau_vise: "B2",
};

describe("M1 · contrat et prompt", () => {
  it("la demande garde le pourquoi et le niveau visé, nettoyés, et refuse un texte trop long", () => {
    const v = validerDemande({ ...DEMANDE, motivation: "  le plaisir  ", niveau_vise: " " });
    expect(v.ok && v.valeur.motivation).toBe("le plaisir");
    expect(v.ok && "niveau_vise" in v.valeur).toBe(false);
    const long = validerDemande({ ...DEMANDE, motivation: "x".repeat(301) });
    expect(!long.ok && long.erreur.join()).toContain("motivation");
    expect(validerDemande({ ...DEMANDE, niveau_vise: 3 }).ok).toBe(false);
  });

  it("le prompt reçoit la motivation, le niveau visé et la règle 17 avec le champ adaptation", () => {
    const p = ok(construirePrompt(MODELE_PROMPT, entreesDuPrompt(DEMANDE)));
    expect(p).toContain("- Motivation (pourquoi la personne apprend) : réussir un examen : le DELF B2 en mars");
    expect(p).toContain("- Niveau visé à l'arrivée : B2");
    expect(p).toContain("17. Motivation et niveau visé");
    expect(p).toContain("adaptation?: string;");
    const sans = ok(construirePrompt(MODELE_PROMPT, entreesDuPrompt({ ...DEMANDE, motivation: undefined, niveau_vise: undefined } as unknown as DemandePlan)));
    expect(sans).toContain("- Motivation (pourquoi la personne apprend) : non précisée");
    expect(sans).toContain("- Niveau visé à l'arrivée : non précisé");
    expect(sans).not.toContain("{{");
  });

  it("le modèle du prompt de l'application est à jour avec outils/plan/prompt.md", () => {
    const source = readFileSync(new URL("../outils/plan/prompt.md", import.meta.url), "utf8");
    expect(MODELE_PROMPT).toBe(source);
  });

  it("la génération envoie la motivation et rend la phrase d'adaptation du plan", async () => {
    const reponse = JSON.parse(reponseDepuisExemple(EXEMPLE, DEMANDE));
    reponse.plan.adaptation = "  Pour ton examen, je garde les sujets types et je saute l'histoire de la langue. ";
    const f = fournisseurFaux([{ ok: true, texte: JSON.stringify(reponse), coupee: false }]);
    const r = await genererPlan(DEMANDE, f);
    expect(f.recus[0]![1]!.content).toContain("réussir un examen : le DELF B2 en mars");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((r.fichier as { plan: Plan }).plan.adaptation).toBe("Pour ton examen, je garde les sujets types et je saute l'histoire de la langue.");
  });
});

describe("M2 · phrase d'adaptation", () => {
  const plan = EXEMPLE.plan as Plan;

  it("est lue nettoyée, jamais exigée, et retirée si elle est mal formée", () => {
    expect(adaptationDe(plan)).toBeNull();
    expect(adaptationDe({ ...plan, adaptation: "  Je  garde l'oral. " })).toBe("Je garde l'oral.");
    expect(adaptationDe({ ...plan, adaptation: "x".repeat(ADAPTATION_MAX + 1) })).toBeNull();
    const n = nettoyerAdaptation({ ...plan, adaptation: 12 } as unknown as Plan);
    expect("adaptation" in n.plan).toBe(false);
    expect(n.avertissements[0]).toContain("plan.adaptation");
    expect(nettoyerAdaptation(plan)).toEqual({ plan, avertissements: [] });
  });

  it("passe la vérification du fichier sans bloquer", () => {
    const v = verifier({ ...EXEMPLE, plan: { ...EXEMPLE.plan, adaptation: "Je garde l'oral." } }, { brouillon: true });
    expect(v.bloquantes).toEqual([]);
    expect(v.fichier?.plan.adaptation).toBe("Je garde l'oral.");
  });
});

describe("M3 · diagnostic : pourquoi, date précise, niveau visé", () => {
  it("toucher un exemple remplit, garde le texte écrit, ou retire l'exemple", () => {
    expect(avecExemple("", "réussir un examen")).toBe("réussir un examen");
    expect(avecExemple("réussir un examen", "un voyage")).toBe("un voyage");
    expect(avecExemple("le DELF en mars", "réussir un examen")).toBe("réussir un examen : le DELF en mars");
    expect(avecExemple("réussir un examen : le DELF en mars", "mon travail")).toBe("mon travail : le DELF en mars");
    expect(avecExemple("réussir un examen : le DELF en mars", "réussir un examen")).toBe("le DELF en mars");
    expect(exempleChoisi("le plaisir")).toBe("le plaisir");
    expect(exempleChoisi("un voyage : Tokyo")).toBe("un voyage");
    expect(exempleChoisi("ma passion")).toBeNull();
  });

  it("lit une date tapée dans les formes courantes", () => {
    expect(lireDateSaisie("1/3/2027")).toBe("2027-03-01");
    expect(lireDateSaisie(" 01.03.2027 ")).toBe("2027-03-01");
    expect(lireDateSaisie("2027-03-01")).toBe("2027-03-01");
    expect(lireDateSaisie("31/02/2027")).toBeNull();
    expect(lireDateSaisie("mars")).toBeNull();
    expect(dateEnSaisie("2027-03-01")).toBe("01/03/2027");
  });

  it("la date précise doit tomber entre 2 et 52 semaines après demain", () => {
    const m = (dateVisee: string) => erreurMotif({ pourquoi: "", niveauVise: "", dateVisee }, AUJOURDHUI);
    expect(m("")).toBeNull();
    expect(m("01/03/2027")).toBeNull();
    expect(m("10/01/2027")).toContain("au moins 2 semaines");
    expect(m("01/03/2028")).toContain("52 semaines");
    expect(m("le 1er mars")).toContain("JJ/MM/AAAA");
    expect(erreurDiagnostic({ ...DIAG, pourquoi: "x".repeat(301) }, AUJOURDHUI)).toContain("pourquoi");
  });

  it("le but part avec la demande ; une date précise remplace la durée et fixe l'échéance", () => {
    const sans = demandeDepuisDiagnostic(DIAG, AUJOURDHUI);
    expect(sans.motivation).toBeUndefined();
    expect(sans.echeance).toBe("souple");
    const d = demandeDepuisDiagnostic({ ...DIAG, pourquoi: " le plaisir ", niveauVise: " B2 ", dateVisee: "01/03/2027" }, AUJOURDHUI);
    expect(d).toMatchObject({ motivation: "le plaisir", niveau_vise: "B2", date_cible: "2027-03-01", echeance: "fixe", depart: "2027-01-04" });
    expect(validerDemande(d).ok).toBe(true);
    expect(contexteDuDiagnostic({ ...DIAG, pourquoi: " le plaisir ", niveauVise: "", dateVisee: "01/03/2027" })).toEqual({
      niveau: "débutant complet",
      motivation: "le plaisir",
      echeance: "2027-03-01",
    });
  });

  it("le recalcul préremplit le diagnostic à partir du parcours et de son but", () => {
    const d = diagnosticPourRecalcul(
      { objectif: "Préparer le DELF", seancesParSemaine: 3, dureesSeances: [40, 50], dateCible: "2027-02-14", echeanceFixe: true },
      { niveau: "quelques bases", motivation: "réussir un examen", niveauVise: "B2", echeance: "2027-03-01" },
      AUJOURDHUI,
    );
    expect(d).toMatchObject({ objectif: "Préparer le DELF", seances: 3, duree: 45, semaines: 6, dateImposee: true, niveau: "quelques bases" });
    expect(d).toMatchObject({ pourquoi: "réussir un examen", niveauVise: "B2", dateVisee: "01/03/2027" });
    // Une date trop proche n'est pas reprise.
    const proche = diagnosticPourRecalcul(
      { objectif: "Préparer le DELF", seancesParSemaine: 3, dureesSeances: [], dateCible: "2027-01-10", echeanceFixe: false },
      { echeance: "2027-01-08", niveau: "inconnu" },
      AUJOURDHUI,
    );
    expect(proche.dateVisee).toBe("");
    expect(proche.niveau).toBe(DIAGNOSTIC_PAR_DEFAUT.niveau);
  });
});

describe("M4 · le but gardé avec le parcours", () => {
  const index = { parcours: [{ id: "p20270103a", etat: "en_cours", objectif: "DELF", debut: AUJOURDHUI, fin: null, niveauVise: " B2 ", echeance: "2027-03-01" }], affiche: "p20270103a" };

  it("l'index relit le niveau visé et la date, et « Mon but » les change", () => {
    const i = lireIndex(JSON.stringify(index))!;
    expect(i.parcours[0]).toMatchObject({ niveauVise: "B2", echeance: "2027-03-01" });
    expect(lireIndex(JSON.stringify({ ...index, parcours: [{ ...index.parcours[0], echeance: "bientôt" }] }))!.parcours[0]!.echeance).toBeUndefined();
    const sans = noterBut(i, "p20270103a", { niveauVise: "C1" });
    expect(sans.parcours[0]).toMatchObject({ niveauVise: "C1" });
    expect("echeance" in sans.parcours[0]!).toBe(false);
  });

  it("la ligne du but dans Mes parcours", () => {
    const clair = (j: string) => (j === "2027-03-01" ? "lundi 1 mars" : j);
    expect(ligneBut("réussir le DELF.", { niveauVise: "B2", echeance: "2027-03-01" }, clair)).toBe("Pour réussir le DELF · niveau visé : B2 · date : lundi 1 mars");
    expect(ligneBut(undefined, { niveauVise: "B2" }, clair)).toBe("Niveau visé : B2");
    expect(ligneBut("  ", {}, clair)).toBeNull();
  });
});

// Le téléphone : AsyncStorage en mémoire, notifications sans effet.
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

describe("M5 · actions (téléphone simulé)", () => {
  const JOUR = "2026-12-17";
  const p0 = (): Parcours => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, motivation: "la guitare du dimanche" }, JOUR));
  beforeEach(() => {
    magasin.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17, 9, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("un nouveau parcours prend son propre pourquoi, jamais celui de l'autre parcours", async () => {
    const actions = await import("../app/src/actions");
    await actions.enregistrer(p0());
    const sans = await actions.commencerParcours({ plan: p0().suivi.plan, depart: JOUR });
    expect(sans.parcours?.reglages.motivation).toBeUndefined();
    await actions.arreterParcours(sans.parcours!.id!);
    const avec = await actions.commencerParcours(
      { plan: p0().suivi.plan, depart: JOUR },
      { niveau: "quelques bases", motivation: "réussir un examen", niveauVise: "B2", echeance: "2027-03-01" },
    );
    expect(avec.parcours?.reglages.motivation).toBe("réussir un examen");
    const mes = await actions.lireMesParcours();
    expect(mes.enCours.find((x) => x.entree.id === avec.parcours!.id)?.entree).toMatchObject({
      niveau: "quelques bases",
      niveauVise: "B2",
      echeance: "2027-03-01",
    });
  });

  it("« Mon but » change le pourquoi et le niveau visé sans toucher au plan", async () => {
    const actions = await import("../app/src/actions");
    const p = await actions.enregistrer(p0(), { niveau: "quelques bases", echeance: "2027-03-01" });
    const q = await actions.changerBut(p.id!, { motivation: " mon travail ", niveauVise: "B1" });
    expect(q?.reglages.motivation).toBe("mon travail");
    expect(q?.suivi.plan).toEqual(p.suivi.plan);
    const e = (await actions.lireMesParcours()).enCours[0]!.entree;
    expect(e).toMatchObject({ niveau: "quelques bases", niveauVise: "B1" });
    expect(e.echeance).toBeUndefined();
    const vide = await actions.changerBut(p.id!, { motivation: "" });
    expect(vide?.reglages.motivation).toBeUndefined();
  });

  it("recalculer remplace le parcours : l'ancien est arrêté et gardé dans le profil, le nouveau garde la place", async () => {
    const actions = await import("../app/src/actions");
    const a = await actions.enregistrer(p0(), { niveau: "quelques bases" });
    const b = await actions.commencerParcours({ plan: { ...p0().suivi.plan, objectif: "Algèbre" }, depart: JOUR });
    expect(b.parcours?.id).toBeDefined();
    // Deux parcours en cours : le recalcul passe quand même, puisqu'il remplace l'un d'eux.
    const plan = { ...p0().suivi.plan, adaptation: "Pour ton examen, je garde l'oral." };
    const r = await actions.remplacerParcours(a.id!, { plan, depart: JOUR }, { motivation: "réussir un examen", niveauVise: "B2" });
    expect(r.erreur).toBeUndefined();
    expect(r.parcours?.id).not.toBe(a.id);
    expect(r.parcours?.reglages.motivation).toBe("réussir un examen");
    expect(r.parcours?.suivi.plan.adaptation).toBe("Pour ton examen, je garde l'oral.");
    const mes = await actions.lireMesParcours();
    expect(mes.enCours.map((x) => x.entree.id).sort()).toEqual([b.parcours!.id!, r.parcours!.id!].sort());
    expect(mes.passes.map((x) => [x.entree.id, x.entree.etat])).toEqual([[a.id, "arrete"]]);
    expect(mes.historique.map((h) => h.id)).toEqual([a.id]);
    // Le niveau de départ du parcours remplacé est repris.
    expect(mes.enCours.find((x) => x.entree.id === r.parcours!.id)?.entree).toMatchObject({ niveau: "quelques bases", niveauVise: "B2" });
    expect(mes.index.affiche).toBe(r.parcours!.id);
    // Un parcours qui n'est plus en cours ne se recalcule pas.
    const refus = await actions.remplacerParcours(a.id!, { plan, depart: JOUR });
    expect(refus.erreur).toContain("plus en cours");
  });
});
