import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exporterJournal } from "../src/index.js";
import { REGLAGES_PAR_DEFAUT, actualiser, avancer, nouveauParcours, type Parcours } from "../app/src/parcours";
import {
  EN_COURS_MAX,
  INDEX_VIDE,
  type IndexParcours,
  afficher,
  ajouter,
  arreter,
  avertissementCharge,
  confirmationArret,
  competencesValidees,
  ligneEnCours,
  lireIndex,
  nouvelId,
  pastilles,
  peutCommencer,
  raccourcir,
  retirer,
  rythmeParDefaut,
  terminer,
} from "../app/src/logique/mesParcours";
import { lireHistorique, noterResume, phraseRythme, resumerParcours, rythmeTenu } from "../app/src/logique/historique";
import { fileCommune } from "../app/src/logique/deuxParcours";
import { ok } from "./outils.js";

/**
 * Lot R3 : plusieurs parcours (docs/spec-ressources-et-profil.md, section 6). Données fictives.
 */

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
const programmees: { identifier: string; content: { title: string; data: Record<string, unknown> } }[] = [];
vi.mock("../app/node_modules/expo-notifications", () => ({
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  setNotificationCategoryAsync: async () => undefined,
  setNotificationChannelAsync: async () => undefined,
  getAllScheduledNotificationsAsync: async () => programmees.map((p) => ({ identifier: p.identifier })),
  cancelScheduledNotificationAsync: async (id: string) => {
    const i = programmees.findIndex((p) => p.identifier === id);
    if (i >= 0) programmees.splice(i, 1);
  },
  scheduleNotificationAsync: async (n: (typeof programmees)[number]) => void programmees.push(n),
  dismissNotificationAsync: async () => undefined,
}));

const JOUR = "2026-12-17";
const p0 = (jour = JOUR): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, jour));
const entreeDe = (id: string, objectif = "Python") => ({ id, etat: "en_cours" as const, objectif, debut: JOUR, fin: null });

describe("R3 · index des parcours", () => {
  it("lit un index valide et écarte les entrées abîmées", () => {
    const brut = JSON.stringify({
      parcours: [entreeDe("p20261217a"), { id: "x", etat: "en_cours", objectif: "a", debut: JOUR, fin: null }, entreeDe("p20261217a")],
      affiche: "p20261217a",
    });
    const i = lireIndex(brut)!;
    expect(i.parcours).toHaveLength(1);
    expect(i.affiche).toBe("p20261217a");
    expect(lireIndex(null)).toBeNull();
    expect(lireIndex("{")).toBeNull();
  });

  it("refuse un troisième parcours en cours", () => {
    let i: IndexParcours = INDEX_VIDE;
    i = ajouter(i, entreeDe(nouvelId(i, JOUR)))!;
    i = ajouter(i, entreeDe(nouvelId(i, JOUR)))!;
    expect(i.parcours.map((p) => p.id)).toEqual(["p20261217a", "p20261217b"]);
    expect(peutCommencer(i)).toBe(false);
    expect(ajouter(i, entreeDe(nouvelId(i, JOUR)))).toBeNull();
    expect(EN_COURS_MAX).toBe(2);
    // Un arrêt libère une place ; l'affiché passe à l'autre parcours en cours.
    const suite = arreter(i, "p20261217b", "2026-12-20");
    expect(peutCommencer(suite)).toBe(true);
    expect(suite.affiche).toBe("p20261217a");
    expect(suite.parcours[1]).toMatchObject({ etat: "arrete", fin: "2026-12-20" });
  });

  it("sans parcours en cours, la carte garde le dernier terminé, jamais un arrêté", () => {
    let i = ajouter(INDEX_VIDE, entreeDe("p20261217a"))!;
    i = terminer(i, "p20261217a", "2027-02-01");
    expect(i.affiche).toBe("p20261217a");
    const j = arreter(ajouter(INDEX_VIDE, entreeDe("p20261217a"))!, "p20261217a", "2027-01-01");
    expect(j.affiche).toBeNull();
    // Retirer du profil : jamais un parcours en cours.
    expect(retirer(ajouter(INDEX_VIDE, entreeDe("p20261217a"))!, "p20261217a").parcours).toHaveLength(1);
    expect(retirer(j, "p20261217a").parcours).toHaveLength(0);
    expect(afficher(i, "inconnu").affiche).toBe("p20261217a");
  });

  it("textes de Mes parcours", () => {
    const p = p0();
    expect(ligneEnCours(p, JOUR)).toBe(`Séance 1 sur ${p.suivi.plan.competences.reduce((n, c) => n + c.etapes.reduce((m, e) => m + e.seances.length, 0), 0)} · 0 compétence validée sur ${p.suivi.plan.competences.length}`);
    expect(confirmationArret("Algèbre", 2).message).toContain("Tes 2 compétences validées restent dans ton profil.");
    expect(confirmationArret("Algèbre", 0).message).toContain("Les séances à venir sont retirées.");
    expect(raccourcir("Python pour débutant complet")).toBe("Python pour début…");
    expect([...raccourcir("Python pour débutant complet")]).toHaveLength(18);
  });

  it("pastilles : aucune avec un parcours, deux avec deux, point lumineux tant que la séance du jour attend", () => {
    const a = p0();
    expect(pastilles([{ id: "a", parcours: a }], "a", JOUR)).toEqual([]);
    const b = ok(avancer(p0(), `${JOUR}T19:00`));
    const ps = pastilles([{ id: "a", parcours: a }, { id: "b", parcours: b }], "b", JOUR);
    expect(ps.map((x) => [x.id, x.attend, x.affichee])).toEqual([
      ["a", true, false],
      ["b", false, true],
    ]);
    expect(ps[1]!.progression).toMatch(/^Séance 2\/\d+$/);
  });

  it("charge : le rythme proposé garde le total à 5 au plus", () => {
    expect(rythmeParDefaut(null, 4)).toBe(4);
    expect(rythmeParDefaut(3, 4)).toBe(2);
    expect(rythmeParDefaut(5, 3)).toBe(1);
    expect(avertissementCharge({ objectif: "Algèbre", seancesParSemaine: 3 }, 3)).toBe("Avec Algèbre (3 par semaine), cela fera 6 séances par semaine.");
    expect(avertissementCharge(null, 3)).toBeNull();
  });
});

describe("R3 · historique (profil mesuré)", () => {
  it("résume un parcours sans note, sans humeur, sans prénom", () => {
    let p = p0();
    p = ok(avancer(p, `${JOUR}T19:00`, "une note très personnelle"));
    p = ok(avancer(p, "2026-12-19T19:00"));
    p = { ...p, profil: { prenom: "Bonheur", motDuJour: true, questions: true, saviezVous: true } };
    const r = resumerParcours(p, { ...entreeDe("p20261217a"), etat: "arrete", fin: "2026-12-31", niveau: "Débutant" }, "2027-01-02");
    expect(r).toMatchObject({ issue: "arrete", fin: "2026-12-31", niveauDeclare: "Débutant", seancesFaites: 2, evaluationFinale: null });
    expect(r.rythmeTenu).toBe(1);
    expect(r.competences.every((c) => !c.validee)).toBe(true);
    const texte = JSON.stringify(r);
    expect(texte).not.toContain("personnelle");
    expect(texte).not.toContain("Bonheur");
    expect(competencesValidees(p, JOUR)).toHaveLength(p.suivi.plan.competences.length);
  });

  it("rythme tenu au dixième, une semaine au moins", () => {
    expect(rythmeTenu(5, "2026-12-01", "2026-12-15")).toBe(2.5);
    expect(rythmeTenu(3, "2026-12-01", "2026-12-02")).toBe(3);
    expect(rythmeTenu(7, "2026-12-01", "2026-12-22")).toBe(2.3);
  });

  it("lecture tolérante et phrase du rythme", () => {
    const r = resumerParcours(p0(), entreeDe("p20261217a"), JOUR);
    expect(lireHistorique(JSON.stringify([r, { id: 3 }, r]))).toHaveLength(1);
    expect(lireHistorique("{")).toEqual([]);
    expect(noterResume([r], { ...r, seancesFaites: 4 })).toEqual([{ ...r, seancesFaites: 4 }]);
    expect(phraseRythme({ ...r, rythmeTenu: 2.4, rythmeDemande: 3, objectif: "Algèbre", issue: "termine" })).toBe(
      "Tu as tenu 2,4 séances par semaine sur 3 prévues (Algèbre, terminé).",
    );
  });
});

describe("R3 · notifications à deux parcours", () => {
  it("un jour où les deux ont un message, une seule notification, à l'heure du premier", () => {
    const a = actualiser({ ...p0(), id: "a" }, `${JOUR}T07:00`);
    const b = actualiser({ ...p0(), id: "b", suivi: { ...p0().suivi, plan: { ...p0().suivi.plan, objectif: "Algèbre" } } }, `${JOUR}T07:00`);
    expect(a.file.length).toBeGreaterThan(0);
    const seul = fileCommune([a]);
    expect(seul.every((m) => m.type === "un")).toBe(true);
    const deux = fileCommune([a, b]);
    const jours = new Set(a.file.map((n) => n.quand.slice(0, 10)));
    expect(deux.filter((m) => m.type === "deux")).toHaveLength(jours.size);
    const m = deux.find((x) => x.type === "deux")!;
    expect(m.type === "deux" && m.objectifs).toEqual([raccourcir(a.suivi.plan.objectif, 30), "Algèbre"]);
  });
});

describe("R3 · stockage et actions (téléphone simulé)", () => {
  beforeEach(() => {
    magasin.clear();
    programmees.length = 0;
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17, 9, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("migre l'ancien parcours unique, relit, puis efface les anciennes clés", async () => {
    const ancien = ok(avancer(p0(), `${JOUR}T08:00`, "variables"));
    magasin.set("shuhari.journal", exporterJournal(ancien.suivi, ancien.reglages, `${JOUR}T08:30`));
    magasin.set("shuhari.file", "[]");
    magasin.set("shuhari.compagnon", JSON.stringify({ personnage: "mira", nom: "Mira" }));
    const { lire } = await import("../app/src/stockage");
    const l = await lire();
    expect(l.etat).toBe("ok");
    if (l.etat !== "ok") return;
    expect(l.parcours.id).toBe("p20261217a");
    expect(l.parcours.suivi.journal).toHaveLength(ancien.suivi.journal.length);
    expect(magasin.has("shuhari.journal")).toBe(false);
    expect(magasin.has("shuhari.file")).toBe(false);
    expect(magasin.has("shuhari.p.p20261217a.journal")).toBe(true);
    expect(JSON.parse(magasin.get("shuhari.parcours")!).affiche).toBe("p20261217a");
    // Le compagnon reste commun.
    expect(magasin.has("shuhari.compagnon")).toBe(true);
  });

  it("deux parcours au plus, arrêt dans l'historique, retrait du profil", async () => {
    const actions = await import("../app/src/actions");
    const premier = await actions.enregistrer(p0());
    expect(premier.id).toBe("p20261217a");
    const r = await actions.commencerParcours({ plan: p0().suivi.plan, depart: JOUR });
    expect(r.erreur).toBeUndefined();
    expect(r.parcours?.id).toBe("p20261217b");
    expect(JSON.parse(magasin.get("shuhari.parcours")!).affiche).toBe("p20261217b");
    const refus = await actions.commencerParcours({ plan: p0().suivi.plan, depart: JOUR });
    expect(refus.erreur).toContain("Tu suis déjà deux parcours");

    // Les deux ont un message les mêmes jours : une seule notification par jour, sans boutons qui notent.
    expect(programmees.some((n) => n.identifier.startsWith("msg-deux-"))).toBe(true);
    expect(programmees.filter((n) => n.identifier.startsWith("msg-p")).length).toBe(0);

    await actions.afficherParcours("p20261217a");
    expect((await actions.ouvrir())?.id).toBe("p20261217a");

    await actions.arreterParcours("p20261217b");
    const mes = await actions.lireMesParcours();
    expect(mes.enCours.map((x) => x.entree.id)).toEqual(["p20261217a"]);
    expect(mes.passes.map((x) => x.entree.etat)).toEqual(["arrete"]);
    expect(mes.historique.map((h) => h.id)).toEqual(["p20261217b"]);
    // Après l'arrêt, plus de notification commune : celles du parcours restant, avec son identifiant.
    expect(programmees.some((n) => n.identifier.startsWith("msg-deux-"))).toBe(false);
    expect(programmees.filter((n) => n.identifier.startsWith("msg-p20261217a-")).length).toBeGreaterThan(0);
    expect(programmees.every((n) => !n.identifier.startsWith("msg-") || n.content.data.parcours === "p20261217a" || !n.identifier.startsWith("msg-p"))).toBe(true);

    await actions.retirerDuProfil("p20261217b");
    const apres = await actions.lireMesParcours();
    expect(apres.passes).toEqual([]);
    expect(apres.historique).toEqual([]);
    expect(magasin.has("shuhari.p.p20261217b.journal")).toBe(false);
    // Un parcours en cours ne se retire pas du profil.
    await actions.retirerDuProfil("p20261217a");
    expect((await actions.lireMesParcours()).enCours).toHaveLength(1);
  });
});
