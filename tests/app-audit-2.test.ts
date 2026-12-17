import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REGLAGES_PAR_DEFAUT, nouveauParcours, type Parcours } from "../app/src/parcours";
import { ok } from "./outils.js";

/**
 * Second audit externe (17/12/2026), côté téléphone : restauration qui n'efface rien avant
 * d'avoir tout écrit, file de notifications abîmée, index des parcours abîmé. Données fictives.
 */

const magasin = new Map<string, string>();
let ecrituresRefusees = false;
vi.mock("../app/node_modules/@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => magasin.get(k) ?? null,
    setItem: async (k: string, v: string) => void magasin.set(k, v),
    multiSet: async (l: [string, string][]) => {
      if (ecrituresRefusees) throw new Error("stockage plein");
      l.forEach(([k, v]) => magasin.set(k, v));
    },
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
vi.mock("../app/node_modules/expo-constants", () => ({ default: { expoConfig: { extra: {} } } }));

const JOUR = "2026-12-17";
const p0 = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const A = "p20261217a";
const B = "p20261217b";

/** Deux parcours en cours, a et b, sur le téléphone simulé. */
async function deuxParcours() {
  const actions = await import("../app/src/actions");
  await actions.enregistrer(p0());
  await actions.commencerParcours({ plan: p0().suivi.plan, depart: JOUR });
  return actions;
}

describe("audit 2 · téléphone simulé", () => {
  beforeEach(() => {
    magasin.clear();
    ecrituresRefusees = false;
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17, 9, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("A : une restauration dont l'écriture échoue laisse les parcours et l'index intacts", async () => {
    await deuxParcours();
    const stockage = await import("../app/src/stockage");
    const avant = new Map(magasin);
    const l = await stockage.lire(A);
    if (l.etat !== "ok") throw new Error("parcours a illisible");
    const index = await stockage.lireIndexStocke();
    const entreeA = index.parcours.find((e) => e.id === A)!;

    ecrituresRefusees = true;
    await expect(stockage.remplacerTout([{ entree: entreeA, parcours: l.parcours }], A, [])).rejects.toThrow();
    expect(new Map(magasin)).toEqual(avant);

    // Réussie, elle réécrit a et retire seulement b, qui n'est plus dans la sauvegarde.
    ecrituresRefusees = false;
    await stockage.remplacerTout([{ entree: entreeA, parcours: l.parcours }], A, []);
    expect(magasin.has(`shuhari.p.${A}.journal`)).toBe(true);
    expect(magasin.has(`shuhari.p.${B}.journal`)).toBe(false);
    expect((await stockage.lireIndexStocke()).parcours.map((e) => e.id)).toEqual([A]);
  });

  it("D : une file de notifications abîmée n'empêche pas d'ouvrir le parcours", async () => {
    const actions = await deuxParcours();
    magasin.set(`shuhari.p.${B}.file`, JSON.stringify({ notification: "invalide" }));
    const stockage = await import("../app/src/stockage");
    const l = await stockage.lire(B);
    expect(l.etat).toBe("ok");
    if (l.etat === "ok") expect(l.parcours.file).toEqual([]);
    await expect(actions.ouvrir()).resolves.not.toThrow();
  });

  it("E : un index abîmé est reconstruit à partir des parcours présents, au lieu d'un téléphone vide", async () => {
    await deuxParcours();
    magasin.set("shuhari.parcours", "{abîmé");
    const stockage = await import("../app/src/stockage");
    const index = await stockage.lireIndexStocke();
    expect(index.parcours.map((e) => [e.id, e.etat])).toEqual([
      [A, "en_cours"],
      [B, "en_cours"],
    ]);
    expect(index.affiche).not.toBeNull();
    // L'index réparé est réécrit, et les deux parcours se relisent.
    expect(JSON.parse(magasin.get("shuhari.parcours")!).parcours).toHaveLength(2);
    expect((await stockage.lire(A)).etat).toBe("ok");
    expect((await stockage.lire(B)).etat).toBe("ok");
  });

  it("E : sans parcours ni ancien format, le téléphone reste vierge", async () => {
    const stockage = await import("../app/src/stockage");
    expect((await stockage.lireIndexStocke()).parcours).toEqual([]);
    expect(magasin.has("shuhari.parcours")).toBe(false);
  });
});
