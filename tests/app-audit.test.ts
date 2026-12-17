import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterJours } from "../src/index.js";
import { JOURS_MESSAGES, REGLAGES_PAR_DEFAUT, actualiser, nouveauParcours, type Parcours } from "../app/src/parcours";
import { fileCommune } from "../app/src/logique/deuxParcours";
import { messagesAVenir } from "../app/src/logique/aujourdhui";
import { ok } from "./outils.js";

/**
 * Correctifs après l'audit externe du 17/12/2026 : file des messages sur 30 jours, autres
 * parcours actualisés, dates passées jamais programmées, une notification refusée n'arrête
 * rien, code d'invitation gardé sur le téléphone. Données fictives.
 */

// Le téléphone : AsyncStorage en mémoire, notifications enregistrées avec leur date.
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
type Programmee = { identifier: string; content: { title: string; data: Record<string, unknown> }; trigger: { date?: Date } };
const programmees: Programmee[] = [];
let refuserMessages = false;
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
  scheduleNotificationAsync: async (n: Programmee) => {
    if (refuserMessages && n.identifier.startsWith("msg-")) throw new Error("refusé par le système");
    programmees.push(n);
  },
  dismissNotificationAsync: async () => undefined,
}));
vi.mock("../app/node_modules/expo-constants", () => ({
  default: { expoConfig: { extra: { generationPlan: { url: "https://service.exemple" } } } },
}));

const JOUR = "2026-12-17";
const p0 = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));

describe("audit · bug 1 : la file des messages couvre 30 jours", () => {
  it("sans ouverture, le compagnon écrit encore après le 7e jour, au ton encourageant après 14 jours", () => {
    const p = actualiser({ ...p0(), reglages: { ...REGLAGES_PAR_DEFAUT, ton: "exigeant" } }, `${JOUR}T07:00`);
    const apres8 = p.file.filter((n) => n.quand.slice(0, 10) >= ajouterJours(JOUR, 8));
    expect(apres8.length).toBeGreaterThan(0);
    const apres14 = p.file.filter((n) => n.quand.slice(0, 10) >= ajouterJours(JOUR, 14));
    expect(apres14.length).toBeGreaterThan(0);
    expect(apres14.every((n) => n.ton === "encourageant")).toBe(true);
    expect(p.file.every((n) => n.quand.slice(0, 10) < ajouterJours(JOUR, JOURS_MESSAGES))).toBe(true);
    // Ralenti après 3 messages sans réaction : loin du plafond de 64 notifications d'iOS.
    expect(p.file.length).toBeLessThanOrEqual(15);
  });

  it("les Réglages ne montrent que les messages de la semaine qui vient", () => {
    const p = actualiser(p0(), `${JOUR}T07:00`);
    const m = messagesAVenir(p, JOUR);
    expect(m.length).toBeGreaterThan(0);
    expect(m.length).toBe(p.file.filter((n) => n.quand.slice(0, 10) < ajouterJours(JOUR, 7)).length);
  });
});

describe("audit · bug 2 : dates passées et second parcours", () => {
  it("fileCommune ignore les dates passées, et la notification commune ne prend pas une heure passée", () => {
    const a = actualiser({ ...p0(), id: "a" }, `${JOUR}T07:00`);
    // b a été calculé il y a 3 jours et n'a pas été actualisé depuis.
    const b = actualiser({ ...p0(), id: "b" }, `${ajouterJours(JOUR, -3)}T07:00`);
    const vieux = { ...b, file: [{ ...b.file[0]!, quand: `${JOUR}T08:00` }, ...b.file] };
    const maintenant = `${JOUR}T12:00`;
    const r = fileCommune([a, vieux], maintenant);
    expect(r.every((m) => (m.type === "deux" ? m.quand : m.n.quand) > maintenant)).toBe(true);
    // Sans instant, le comportement d'avant reste (utilisé par les tests existants).
    expect(fileCommune([a, vieux]).some((m) => (m.type === "deux" ? m.quand : m.n.quand) <= maintenant)).toBe(true);
  });
});

describe("audit · téléphone simulé", () => {
  beforeEach(() => {
    magasin.clear();
    programmees.length = 0;
    refuserMessages = false;
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17, 9, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("bug 2 : à l'ouverture, l'autre parcours en cours est actualisé et rien n'est programmé dans le passé", async () => {
    const actions = await import("../app/src/actions");
    await actions.enregistrer(p0());
    await actions.commencerParcours({ plan: p0().suivi.plan, depart: JOUR });
    await actions.afficherParcours("p20261217a");
    const journalB = () => JSON.parse(magasin.get("shuhari.p.p20261217b.journal")!).suivi.journal as { type: string }[];
    const avant = journalB().filter((e) => e.type === "message").length;

    // Dix jours sans ouvrir l'application, puis ouverture sur le parcours a.
    vi.setSystemTime(new Date(2026, 11, 27, 9, 0));
    await actions.ouvrir();
    const maintenant = new Date(2026, 11, 27, 9, 0).getTime();
    expect(programmees.length).toBeGreaterThan(0);
    expect(programmees.every((n) => (n.trigger.date?.getTime() ?? Infinity) > maintenant)).toBe(true);

    // La file de b est recalculée depuis aujourd'hui, et les messages partis sont notés dans son journal.
    const fileB = JSON.parse(magasin.get("shuhari.p.p20261217b.file")!) as { quand: string }[];
    expect(fileB.length).toBeGreaterThan(0);
    expect(fileB.every((n) => n.quand > "2026-12-27T09:00")).toBe(true);
    expect(journalB().filter((e) => e.type === "message").length).toBeGreaterThan(avant);
  });

  it("une notification refusée par le système n'empêche ni l'enregistrement ni les suivantes", async () => {
    const actions = await import("../app/src/actions");
    refuserMessages = true;
    const p = await actions.enregistrer(p0());
    expect(p.id).toBe("p20261217a");
    expect(magasin.has("shuhari.p.p20261217a.journal")).toBe(true);
    expect(programmees.some((n) => !n.identifier.startsWith("msg-"))).toBe(true);
  });
});

describe("audit · bug 4 : le code d'invitation est gardé sur le téléphone", () => {
  beforeEach(() => {
    magasin.clear();
    vi.resetModules();
  });

  it("retenu une fois, il est relu après un redémarrage et envoyé à « Chercher des lectures »", async () => {
    const avant = await import("../app/src/planIA");
    avant.retenirCode("  code-test ");
    await vi.waitFor(() => expect(magasin.get("shuhari.code-invitation")).toBe("code-test"));

    // Redémarrage : la mémoire vive est perdue, le stockage reste.
    vi.resetModules();
    const apres = await import("../app/src/planIA");
    expect(apres.codeInvitation()).toBeUndefined();
    expect(await apres.lireCodeInvitation()).toBe("code-test");

    const entetes: Record<string, string>[] = [];
    const fetch = vi.fn(async (_url: string, init: { headers: Record<string, string> }) => {
      entetes.push(init.headers);
      return new Response(JSON.stringify({ ok: true, lectures: [] }));
    });
    vi.stubGlobal("fetch", fetch);
    try {
      await apres.chercherLecturesEnLigne(p0().suivi.plan);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(entetes[0]?.["x-shuhari-code"]).toBe("code-test");
  });

  it("un code vide n'efface pas celui qui est gardé", async () => {
    magasin.set("shuhari.code-invitation", "code-test");
    const m = await import("../app/src/planIA");
    m.retenirCode("   ");
    expect(await m.lireCodeInvitation()).toBe("code-test");
  });
});
