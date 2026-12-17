import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENTETE_CODE, validerDemande, type ParcoursPasse } from "../ia/contrat.js";
import { avecHistorique, sectionHistorique } from "../ia/generation.js";
import { type Lecture, lireLectures } from "../ia/lectures.js";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, type Parcours } from "../app/src/parcours";
import {
  LECTURES_EXEMPLE,
  chercherLectures,
  demandeLecturesDe,
  groupes,
  lectureSurCompetence,
  lecturesDe,
  lienVideo,
  ligneLecture,
  niveauActuel,
  texteACopier,
} from "../app/src/logique/lectures";
import {
  type ResumeParcours,
  dejaValidees,
  historiqueAEnvoyer,
  parcoursProposes,
  phraseConsentement,
  phraseDejaValidees,
  rythmePropose,
} from "../app/src/logique/historique";
import { DIAGNOSTIC_PAR_DEFAUT, demandeDepuisDiagnostic } from "../app/src/logique/plan-genere";
import { fichierExport, lireFichier, lireTousLesParcours, confirmationRestaurationComplete } from "../app/src/logique/sauvegarde";
import { ok } from "./outils.js";

/**
 * Lot R (docs/spec-ressources-et-profil.md) : lectures dans l'application (R2), historique
 * envoyé avec la demande de plan (R4), sauvegarde de tous les parcours. Données fictives.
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

const JOUR = "2026-12-17";
const p0 = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));

const LECTURES: Lecture[] = lireLectures([
  {
    id: "ol-OL1W",
    format: "livre",
    titre: "Apprendre à programmer avec Python 3",
    auteurs: ["Une Autrice"],
    annee: 2012,
    niveau: "shu",
    competence: 0,
    pourquoi: "Pour débuter.",
    reference: { type: "openlibrary", oeuvre: "OL1W" },
    verifie: { par: "openlibrary", le: JOUR },
  },
  {
    id: "yt-abcdefghijk",
    format: "video",
    titre: "Les boucles en Python",
    auteurs: ["Une chaîne"],
    annee: null,
    niveau: "ha",
    competence: 1,
    pourquoi: "Pour voir les boucles.",
    reference: { type: "youtube", video: "abcdefghijk" },
    verifie: { par: "youtube", le: JOUR },
  },
]);

const resume = (o: Partial<ResumeParcours> = {}): ResumeParcours => ({
  id: "p20261001a",
  objectif: "Bases de Python",
  issue: "termine",
  debut: "2026-10-01",
  fin: "2026-11-26",
  niveauDeclare: "Débutant complet",
  competences: [
    { titre: "Variables et affichage", notions: ["variable", "print"], validee: true },
    { titre: "Boucles", notions: ["boucle for"], validee: false },
  ],
  seancesFaites: 19,
  rythmeDemande: 3,
  rythmeTenu: 2.4,
  dureeSeance: 25,
  evaluationFinale: null,
  ...o,
});

describe("R2 · lectures dans l'application", () => {
  it("les lectures d'un parcours : les siennes, sinon celles de l'exemple, rien pour un autre plan", () => {
    expect(LECTURES).toHaveLength(2);
    expect(lecturesDe({ lectures: LECTURES })).toBe(LECTURES);
    expect(lecturesDe({})).toBe(LECTURES_EXEMPLE);
    expect(LECTURES_EXEMPLE.length).toBeGreaterThan(0);
    expect(lecturesDe({ catalogue: [] })).toEqual([]);
  });

  it("groupées par niveau, avec le niveau de la personne, filtrées par compétence", () => {
    const p = p0();
    expect(niveauActuel(p, JOUR)).toBe("shu");
    const g = groupes(LECTURES, "shu");
    expect(g.map((x) => [x.niveau, x.actuel])).toEqual([
      ["shu", true],
      ["ha", false],
    ]);
    expect(groupes(LECTURES, "shu", 1).map((x) => x.niveau)).toEqual(["ha"]);
    expect(lectureSurCompetence(LECTURES, 1)).toBe(true);
    expect(lectureSurCompetence(LECTURES, 4)).toBe(false);
    expect(lectureSurCompetence(LECTURES, null)).toBe(false);
  });

  it("une ligne, le texte copié, le lien d'une vidéo", () => {
    expect(ligneLecture(LECTURES[0]!)).toBe("Livre · Une Autrice · 2012");
    expect(ligneLecture(LECTURES[1]!)).toBe("Vidéo · Une chaîne");
    expect(texteACopier(LECTURES[0]!)).toBe("Apprendre à programmer avec Python 3, Une Autrice");
    expect(lienVideo(LECTURES[0]!)).toBeNull();
    expect(lienVideo(LECTURES[1]!)).toBe("https://www.youtube.com/watch?v=abcdefghijk");
  });

  it("la demande envoyée au service ne contient que le plan", () => {
    const d = demandeLecturesDe(p0().suivi.plan, "Débutant")!;
    expect(d.objectif).toBe(p0().suivi.plan.objectif);
    expect(d.niveau).toBe("Débutant");
    expect(d.competences).toHaveLength(p0().suivi.plan.competences.length);
    expect(JSON.stringify(d)).not.toMatch(/journal|humeur|prenom/);
  });

  it("appelle /lectures avec le code, et ne lève jamais d'erreur", async () => {
    const demande = demandeLecturesDe(p0().suivi.plan)!;
    const vus: { url: string; entetes: Record<string, string> }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      vus.push({ url, entetes: init.headers as Record<string, string> });
      return new Response(JSON.stringify({ ok: true, lectures: LECTURES, ecartees: 3 }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await chercherLectures("https://service.test/", demande, 5, { fetch: f, code: " abc " });
    expect(r).toEqual({ ok: true, lectures: LECTURES });
    expect(vus[0]!.url).toBe("https://service.test/lectures");
    expect(vus[0]!.entetes[ENTETE_CODE]).toBe("abc");
    const panne = (async () => {
      throw new Error("hors ligne");
    }) as unknown as typeof fetch;
    expect(await chercherLectures("https://service.test", demande, 5, { fetch: panne })).toEqual({ ok: false });
    expect(await chercherLectures(null, demande, 5, { fetch: f })).toEqual({ ok: false });
  });
});

describe("R4 · ce que Shuhari sait de toi part avec la demande", () => {
  it("historique envoyé : sans note ni humeur, notions limitées à 40 au total", () => {
    const beaucoup = resume({
      competences: [{ titre: "Tout", notions: Array.from({ length: 50 }, (_, i) => `notion ${i}`), validee: true }],
    });
    const h = historiqueAEnvoyer([beaucoup, resume({ id: "p20260901a" })]);
    expect(h).toHaveLength(2);
    expect(h[0]!.notions_validees).toHaveLength(40);
    expect(h[1]!.notions_validees).toEqual([]);
    expect(h[1]!.competences_non_validees).toEqual(["Boucles"]);
    expect(h[1]!.niveau_declare).toBe("Débutant complet");
    expect(Object.keys(h[1]!).sort()).toEqual(
      ["competences_non_validees", "competences_validees", "issue", "niveau_declare", "notions_validees", "objectif", "rythme_demande", "rythme_tenu"].sort(),
    );
  });

  it("trois parcours proposés au plus, les plus récents d'abord", () => {
    const l = ["2026-01-10", "2026-03-10", "2026-02-10", "2026-04-10"].map((fin, i) => resume({ id: `p2026010${i}a`, fin }));
    expect(parcoursProposes(l).map((r) => r.fin)).toEqual(["2026-04-10", "2026-03-10", "2026-02-10"]);
  });

  it("le contrat accepte l'historique et refuse un historique abîmé", () => {
    const base = demandeDepuisDiagnostic({ ...DIAGNOSTIC_PAR_DEFAUT, objectif: "Apprendre les boucles en Python" }, JOUR);
    const h = historiqueAEnvoyer([resume()]);
    const d = demandeDepuisDiagnostic({ ...DIAGNOSTIC_PAR_DEFAUT, objectif: "Apprendre les boucles en Python" }, JOUR, undefined, h);
    expect(base.historique).toBeUndefined();
    const v = validerDemande(d);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.valeur.historique).toEqual(h);
    expect(validerDemande({ ...d, historique: [{ objectif: 3 }] }).ok).toBe(false);
    expect(validerDemande({ ...d, historique: [h[0], h[0], h[0], h[0]] }).ok).toBe(false);
  });

  it("le prompt reçoit une section avec les trois règles, avant « Ta réponse »", () => {
    const h: ParcoursPasse[] = historiqueAEnvoyer([resume()]);
    const s = sectionHistorique(h);
    expect(s).toContain("# Ce que la personne a déjà fait");
    expect(s).toContain("Compétences validées : Variables et affichage");
    expect(s).toContain("2,4 séances par semaine tenues sur 3 prévues");
    expect(s).toContain("Ne refais pas une compétence validée");
    expect(sectionHistorique(undefined)).toBe("");
    const prompt = "# Règles\n\nfaire un plan\n\n# Ta réponse\n\nDu JSON.";
    const avec = avecHistorique(prompt, h);
    expect(avec.indexOf("# Ce que la personne a déjà fait")).toBeLessThan(avec.indexOf("# Ta réponse"));
    expect(avecHistorique(prompt, [])).toBe(prompt);
  });

  it("consentement, rythme prérempli, recoupement pour un plan importé", () => {
    const base = "Tes réponses partent chez DeepSeek.";
    expect(phraseConsentement(base, 0)).toBe(base);
    expect(phraseConsentement(base, 2)).toBe("Tes réponses partent chez DeepSeek, et le résumé des parcours cochés.");
    expect(rythmePropose([resume()])).toEqual({ valeur: 2, phrase: "Sur ton dernier parcours, tu as tenu 2,4 séances par semaine." });
    expect(rythmePropose([resume({ issue: "en_cours" })])).toBeNull();
    const titres = dejaValidees(p0().suivi.plan, [resume()]);
    expect(titres).toEqual(["Variables et affichage"]);
    expect(phraseDejaValidees(titres)).toBe("Tu as déjà validé : Variables et affichage");
    expect(phraseDejaValidees([])).toBeNull();
  });
});

describe("R · sauvegarde de tous les parcours (version 2)", () => {
  beforeEach(() => {
    magasin.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${JOUR}T09:00:00`));
  });
  afterEach(() => vi.useRealTimers());

  it("une ancienne sauvegarde reste lisible et ne remplace que le parcours affiché", () => {
    const p = ok(avancer(p0(), `${JOUR}T08:00`, "variables"));
    const f = fichierExport(p, `${JOUR}T08:30`);
    const l = lireFichier(f.texte, `${JOUR}T09:00`);
    expect(l.ok).toBe(true);
    if (!l.ok) return;
    expect(lireTousLesParcours(f.texte, l.parcours, `${JOUR}T09:00`)).toBeNull();
  });

  it("exporte, relit et restaure tous les parcours, les lectures et l'historique", async () => {
    const actions = await import("../app/src/actions");
    const a = await actions.enregistrer(p0());
    await actions.rangerLectures(a.id!, LECTURES);
    await actions.commencerParcours({ plan: p0().suivi.plan, depart: JOUR });
    await actions.arreterParcours("p20261217b");
    const affiche = (await actions.ouvrir())!;
    expect(affiche.id).toBe("p20261217a");

    const f = fichierExport(affiche, `${JOUR}T09:00`, await actions.lireTousLesParcours(affiche));
    const brut = JSON.parse(f.texte) as Record<string, unknown>;
    expect(brut.version_shuhari).toBe(2);
    expect((brut.autres as unknown[]).length).toBe(1);

    const l = lireFichier(f.texte, `${JOUR}T09:00`);
    expect(l.ok).toBe(true);
    if (!l.ok) return;
    expect(l.parcours.lectures).toEqual(LECTURES);
    const c = lireTousLesParcours(f.texte, l.parcours, `${JOUR}T09:00`);
    expect(c).toBeTruthy();
    if (!c) return;
    expect(c.liste.map((x) => [x.entree.id, x.entree.etat])).toEqual([
      ["p20261217a", "en_cours"],
      ["p20261217b", "arrete"],
    ]);
    expect(c.historique.map((h) => h.id)).toEqual(["p20261217b"]);
    expect(confirmationRestaurationComplete(c, 2).titre).toBe("Remplacer tous tes parcours ?");

    // Un autre téléphone : tout est repris.
    magasin.clear();
    const p = await actions.restaurerTout(c);
    expect(p?.id).toBe("p20261217a");
    expect(p?.lectures).toEqual(LECTURES);
    const m = await actions.lireMesParcours();
    expect(m.enCours.map((x) => x.entree.id)).toEqual(["p20261217a"]);
    expect(m.passes.map((x) => x.entree.id)).toEqual(["p20261217b"]);
    expect(m.historique.map((h) => h.id)).toEqual(["p20261217b"]);

    // Une partie abîmée : rien n'est restauré.
    const abime = JSON.stringify({ ...brut, autres: [{ id: "p20261217b", journal: { format: "autre" }, catalogue: null, lectures: [] }] });
    expect(lireTousLesParcours(abime, l.parcours, `${JOUR}T09:00`)).toBe(false);
  });
});
