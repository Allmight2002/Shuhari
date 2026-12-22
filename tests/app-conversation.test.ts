import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auteurDe, enMessage, expediteur } from "../app/src/logique/messagerie";
import { habillerMessage } from "../app/src/logique/rappels";
import { humeurVide } from "../app/src/logique/humeur";
import { type Parcours, REGLAGES_PAR_DEFAUT, nouveauParcours } from "../app/src/parcours";
import { UNIVERS } from "../app/src/univers";
import { ok } from "./outils.js";

/**
 * Les rappels affichés comme les messages d'une personne (docs/spec-notifications.md, section
 * 14) : le compagnon en titre, son portrait dans les données, aucun emoji. Données fictives.
 */

// Le téléphone : AsyncStorage en mémoire, notifications enregistrées.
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
type Programmee = { identifier: string; content: { title: string; body?: string; data?: Record<string, unknown> }; trigger: unknown };
const programmees: Programmee[] = [];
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
  scheduleNotificationAsync: async (n: Programmee) => void programmees.push(n),
  dismissNotificationAsync: async () => undefined,
}));
vi.mock("../app/node_modules/expo-constants", () => ({
  default: { expoConfig: { extra: { generationPlan: { url: "https://service.exemple" } } } },
}));

const JOUR = "2026-12-17";
const p0 = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const EMOJI = /\p{Extended_Pictographic}/u;
const MODULE = "app/modules/rappels-conversation/android/src/main";

describe("conversation · qui écrit", () => {
  it("le compagnon sous son nom choisi ; en registre sobre, Shuhari et le repère", () => {
    const p = p0();
    expect(expediteur(p)).toEqual({ nom: "Mira", portrait: "mira" });
    expect(expediteur({ ...p, compagnon: { personnage: "rigel", nom: "Sam" } })).toEqual({ nom: "Sam", portrait: "rigel" });
    expect(expediteur({ ...p, reglages: { ...p.reglages, registre: "sobre" } })).toEqual({ nom: "Shuhari", portrait: "cercle" });
  });

  it("la réponse vient de la même personne ; une ancienne notification garde « Noté »", () => {
    expect(auteurDe("Mira", { portrait: "mira" })).toEqual({ nom: "Mira", portrait: "mira" });
    expect(auteurDe("Ta séance de 18 h · 30 min", {})).toBeNull();
    expect(auteurDe("Mira", { portrait: "autre" })).toBeNull();
  });

  it("chaque portrait existe dans le module Android, qui le connaît", () => {
    const kotlin = readFileSync(`${MODULE}/java/app/shuhari/conversation/PresentationConversation.kt`, "utf8");
    for (const id of [...UNIVERS.personnages.map((x) => x.id), "cercle"]) {
      expect(existsSync(`${MODULE}/res/drawable-nodpi/shuhari_avatar_${id}.png`)).toBe(true);
      expect(kotlin).toContain(`"${id}" -> R.drawable.shuhari_avatar_${id}`);
    }
  });
});

describe("conversation · le message", () => {
  const contexte = { parcours: p0(), humeur: humeurVide(), reporte: null };

  it("les lignes vides disparaissent", () => {
    expect(enMessage("a", "", null, undefined, "b ")).toBe("a\nb");
  });

  it("le rappel de séance dit l'heure et la durée sous le message", () => {
    const n = { quand: `${JOUR}T18:00`, cle: "ensemble" as const, ton: "encourageant" as const, texte: "on s’y met ?" };
    expect(habillerMessage(n as never, n.texte, contexte, JOUR)).toMatch(/^on s’y met \?\nTa séance de 18 h, \d+ min\.$/);
  });

  it("l'épreuve nomme son jalon, sauf si le texte le fait déjà", () => {
    const n = { quand: `${JOUR}T18:00`, cle: "epreuve_disponible" as const } as never;
    expect(habillerMessage(n, "on y est.", contexte, JOUR)).toBe("on y est.\nÉpreuve du jalon 1.");
    expect(habillerMessage(n, "épreuve du jalon 1 disponible.", contexte, JOUR)).toBe("épreuve du jalon 1 disponible.");
  });
});

describe("conversation · tout ce qui est programmé", () => {
  beforeEach(() => {
    magasin.clear();
    programmees.length = 0;
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17, 7, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("vient du compagnon, avec son portrait, sans emoji ; les faits programmés sont retenus", async () => {
    const actions = await import("../app/src/actions");
    await actions.enregistrer(p0());
    expect(programmees.length).toBeGreaterThan(0);
    for (const n of programmees) {
      expect(n.content.title).toBe("Mira");
      expect(n.content.data?.portrait).toBe("mira");
      expect(n.content.body).toBeTruthy();
      expect(`${n.content.title} ${n.content.body}`).not.toMatch(EMOJI);
    }
    const savoirs = programmees.filter((n) => n.identifier.startsWith("sav-"));
    expect(savoirs.length).toBeGreaterThan(0);
    expect(savoirs.every((n) => n.content.body!.startsWith("Le saviez-vous ?\n"))).toBe(true);
    const retenus = JSON.parse(magasin.get("shuhari.faits")!).programmes as { fait: string }[];
    expect(retenus.map((x) => `Le saviez-vous ?\n${x.fait}`)).toEqual(savoirs.map((n) => n.content.body));
  });
});
