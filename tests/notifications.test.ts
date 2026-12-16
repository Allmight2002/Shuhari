import { describe, expect, it } from "vitest";
import {
  type Instant,
  type Reglages,
  type Suivi,
  ajouterJours,
  choisirMessageDuJour,
  fileDeNotifications,
  heureEnvoi,
  jourDe,
  noterMessage,
  noterNotificationsPassees,
} from "../src/index.js";
import { REGLAGES, TEXTES, avancer, copie, ok, suiviTest } from "./outils.js";

const file = (s: Suivi, maintenant: Instant, reglages: Reglages = REGLAGES, jours?: number) =>
  fileDeNotifications(s, reglages, maintenant, TEXTES, jours);

describe("NT1 · file des prochains jours", () => {
  it("au plus un message par jour, à l'heure d'envoi, dans l'ordre, sur 7 jours par défaut", () => {
    const f = file(suiviTest(), "2027-01-01T07:00");
    expect(f.length).toBeGreaterThan(0);
    const jours = f.map((n) => jourDe(n.quand));
    expect(new Set(jours).size).toBe(jours.length);
    expect([...jours].sort()).toEqual(jours);
    expect(f.every((n) => n.quand.endsWith("T08:00"))).toBe(true);
    expect(jours.every((j) => j >= "2027-01-01" && j <= "2027-01-07")).toBe(true);
  });

  it("donne les mêmes messages qu'un envoi jour par jour sans action de l'utilisateur", () => {
    const f = file(suiviTest(), "2027-01-01T07:00", REGLAGES, 14);
    let s = suiviTest();
    const attendus: string[] = [];
    for (let i = 0; i < 14; i += 1) {
      const quand = `${ajouterJours("2027-01-01", i)}T08:00`;
      const m = choisirMessageDuJour(s, REGLAGES, quand, TEXTES);
      if (!m) continue;
      attendus.push(`${quand} ${m.cle} ${m.variante} ${m.texte}`);
      s = ok(noterMessage(s, quand, m.cle, m.variante));
    }
    expect(f.map((n) => `${n.quand} ${n.cle} ${n.variante} ${n.texte}`)).toEqual(attendus);
  });

  it("applique le ralentissement après 3 messages sans réaction", () => {
    const jours = file(suiviTest(), "2027-01-01T07:00", REGLAGES, 14).map((n) => jourDe(n.quand));
    expect(jours.slice(0, 3)).toEqual(["2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(jours.slice(3)).toEqual(["2027-01-06", "2027-01-09", "2027-01-12"]);
  });

  it("ne modifie pas le suivi reçu", () => {
    const s = suiviTest();
    const avant = copie(s);
    file(s, "2027-01-01T07:00");
    expect(s).toEqual(avant);
  });
});

describe("NT2 · aujourd'hui et heure d'envoi", () => {
  it("aujourd'hui seulement si l'heure d'envoi n'est pas passée", () => {
    expect(jourDe(file(suiviTest(), "2027-01-01T07:59")[0]?.quand ?? "")).toBe("2027-01-01");
    expect(jourDe(file(suiviTest(), "2027-01-01T08:00")[0]?.quand ?? "")).toBe("2027-01-02");
  });

  it("utilise l'heure d'envoi des réglages si elle est dans la plage, sinon le début de la plage", () => {
    expect(heureEnvoi({ ...REGLAGES, heureEnvoi: "18:30" })).toBe("18:30");
    expect(heureEnvoi({ ...REGLAGES, heureEnvoi: "23:00" })).toBe("08:00");
    expect(heureEnvoi({ ...REGLAGES, heureEnvoi: "8h" })).toBe("08:00");
    expect(heureEnvoi({ ton: "exigeant", plage: { debut: "22:00", fin: "07:00" }, heureEnvoi: "06:00" })).toBe("06:00");
    const f = file(suiviTest(), "2027-01-01T07:00", { ...REGLAGES, heureEnvoi: "18:30" });
    expect(f.every((n) => n.quand.endsWith("T18:30"))).toBe(true);
  });

  it("un message déjà envoyé aujourd'hui exclut aujourd'hui", () => {
    const s = ok(noterMessage(suiviTest(), "2027-01-01T06:00", "ensemble", 0));
    expect(jourDe(file(s, "2027-01-01T07:00")[0]?.quand ?? "")).toBe("2027-01-02");
  });

  it("la file est recalculée après une action : elle part de la nouvelle situation", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00");
    const f = file(s, "2027-01-02T19:05");
    expect(f[0]?.quand).toBe("2027-01-03T08:00");
    expect(f[0]?.cle).toBe(choisirMessageDuJour(s, REGLAGES, "2027-01-03T08:00", TEXTES)?.cle);
  });
});

describe("NT3 · noter les notifications parties", () => {
  const s0 = suiviTest();
  const f = file(s0, "2027-01-01T07:00", REGLAGES, 14);

  it("note les notifications passées, pas les suivantes", () => {
    const s = noterNotificationsPassees(s0, f, "2027-01-06T12:00");
    expect(s.journal.map((e) => e.quand)).toEqual([
      "2027-01-01T08:00",
      "2027-01-02T08:00",
      "2027-01-03T08:00",
      "2027-01-06T08:00",
    ]);
    expect(s.journal.every((e) => e.type === "message")).toBe(true);
    expect(s0.journal).toEqual([]);
  });

  it("ne note rien deux fois", () => {
    const une = noterNotificationsPassees(s0, f, "2027-01-06T12:00");
    expect(noterNotificationsPassees(une, f, "2027-01-06T12:00")).toEqual(une);
  });

  it("ignore une notification antérieure au dernier événement du journal (elle avait été annulée)", () => {
    const s = avancer(s0, "2027-01-02T19:00");
    const notees = noterNotificationsPassees(s, f, "2027-01-03T12:00").journal.filter((e) => e.type === "message");
    expect(notees.map((e) => e.quand)).toEqual(["2027-01-03T08:00"]);
  });

  it("le journal noté reste dans l'ordre chronologique", () => {
    const s = noterNotificationsPassees(s0, [...f].reverse(), "2027-01-20T12:00");
    const quands = s.journal.map((e) => e.quand);
    expect([...quands].sort()).toEqual(quands);
  });
});
