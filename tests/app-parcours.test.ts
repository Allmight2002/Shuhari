import { describe, expect, it } from "vitest";
import {
  REGLAGES_PAR_DEFAUT,
  actualiser,
  avancer,
  erreursReglages,
  nouveauParcours,
  repondre,
  vueDuJour,
  type Parcours,
} from "../app/src/parcours";
import { categorieDe } from "../app/src/reponses";
import { indexerEtapes, totalSeances } from "../src/index.js";
import { ok } from "./outils.js";

/**
 * Logique de l'application (lot 2, étape 1) : départ du parcours, déclaration
 * de séance depuis l'écran ou une notification, file des messages.
 */

const JOUR = "2026-12-17";
/** Messages à 8 h : ces scénarios répondent à un message parti avant la séance. */
const depart = (): Parcours => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, heureEnvoi: "08:00" }, JOUR));

/** Déclare toutes les séances de la première étape. */
function finirEtape1(p: Parcours): Parcours {
  const n = indexerEtapes(p.suivi.plan)[0]!.fin;
  let q = p;
  for (let i = 0; i < n; i += 1) q = ok(avancer(q, `2026-12-${String(17 + i).padStart(2, "0")}T19:00`));
  return q;
}

describe("AP1 · départ du parcours", () => {
  it("date le plan Python à partir d'aujourd'hui, sans changer sa durée", () => {
    const p = depart();
    expect(p.suivi.dateDebut).toBe(JOUR);
    expect(p.suivi.journal).toEqual([]);
    // Plan écrit pour un départ le 2027-01-04 : premier jalon le 2027-01-15, arrivée le 2027-04-17.
    expect(indexerEtapes(p.suivi.plan)[0]!.etape.jalon.date).toBe("2026-12-28");
    expect(p.suivi.plan.date_cible).toBe("2027-03-30");
  });

  it("refuse une plage horaire mal écrite ou vide", () => {
    expect(erreursReglages({ ...REGLAGES_PAR_DEFAUT, plage: { debut: "8h", fin: "21:00" } })).toHaveLength(1);
    expect(erreursReglages({ ...REGLAGES_PAR_DEFAUT, plage: { debut: "09:00", fin: "09:00" } })).toHaveLength(1);
    expect(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, plage: { debut: "", fin: "21:00" } }, JOUR).ok).toBe(false);
    expect(erreursReglages(REGLAGES_PAR_DEFAUT)).toEqual([]);
  });
});

describe("AP2 · file des messages", () => {
  it("programme les messages des prochains jours à l'heure d'envoi", () => {
    const p = actualiser(depart(), `${JOUR}T07:00`);
    expect(p.file.length).toBeGreaterThan(0);
    expect(p.file[0]!.quand).toBe(`${JOUR}T08:00`);
  });

  it("note dans le journal les messages partis avant une réponse, puis la séance", () => {
    const p = actualiser(depart(), `${JOUR}T07:00`);
    const { parcours } = repondre(p, "avance", `${JOUR}T08:30`);
    expect(parcours.suivi.journal.map((e) => e.type)).toEqual(["message", "seance"]);
    expect(parcours.file.every((n) => n.quand > `${JOUR}T08:30`)).toBe(true);
  });

  it("propose les boutons de séance seulement quand une séance peut se déclarer", () => {
    expect(categorieDe("ensemble")).toBe("seance");
    expect(categorieDe("retard")).toBe("seance");
    expect(categorieDe("absence")).toBe("seance");
    expect(categorieDe("epreuve_disponible")).toBeNull();
    expect(categorieDe("attend")).toBeNull();
    // Lot A3 : les révisions ont leur propre catégorie ; jamais les boutons de séance.
    expect(categorieDe("revision")).not.toBe("seance");
  });
});

describe("AP3 · déclarer une séance", () => {
  it("depuis l'écran, avec ce que l'utilisateur retient", () => {
    const p = ok(avancer(depart(), `${JOUR}T19:00`, "  les variables  "));
    expect(p.suivi.journal.at(-1)).toEqual({ type: "seance", quand: `${JOUR}T19:00`, note: "les variables" });
  });

  it("refusée avec une explication quand l'épreuve est requise, sans rien écrire", () => {
    const p = finirEtape1(depart());
    const r = avancer(p, "2026-12-30T19:00");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur).toContain("épreuve");
  });
});

describe("AP4 · réponses depuis une notification", () => {
  it("« J'ai avancé » déclare une séance", () => {
    const r = repondre(depart(), "avance", `${JOUR}T19:00`);
    expect(r.parcours.suivi.journal.filter((e) => e.type === "seance")).toHaveLength(1);
    expect(r.confirmation).toBe("Séance notée.");
  });

  it("« Je retiens » déclare une séance avec la phrase écrite", () => {
    const r = repondre(depart(), "retiens", `${JOUR}T19:00`, "print affiche du texte");
    expect(r.parcours.suivi.journal.at(-1)).toMatchObject({ type: "seance", note: "print affiche du texte" });
    expect(r.confirmation).toBe("Séance notée, avec « print affiche du texte ».");
  });

  it("« Demain » ne déclare rien", () => {
    const r = repondre(depart(), "demain", `${JOUR}T19:00`);
    expect(r.parcours.suivi.journal.some((e) => e.type === "seance")).toBe(false);
    expect(r.confirmation).toBe("À demain.");
  });

  it("une réponse refusée par le moteur le dit dans la confirmation", () => {
    const r = repondre(finirEtape1(depart()), "avance", "2026-12-30T19:00");
    expect(r.confirmation).toMatch(/^Pas noté : /);
  });
});

describe("AP5 · écran Aujourd'hui", () => {
  it("donne la prochaine séance, sans ressource ni lien (lot R)", () => {
    const v = vueDuJour(depart(), JOUR);
    expect(v.etape).toMatchObject({ numero: 1 });
    expect(v.prochaineSeance).toMatchObject({ numero: 1 });
    expect(v.prochaineSeance).not.toHaveProperty("url");
    expect(v.prochaineSeance).not.toHaveProperty("ressource");
    expect(v.peutAvancer).toBe(true);
    expect(v.etat.totalSeances).toBe(totalSeances(depart().suivi.plan));
  });

  it("à la fin des séances d'une étape, annonce l'épreuve et bloque la déclaration", () => {
    const v = vueDuJour(finirEtape1(depart()), "2026-12-30");
    expect(v.prochaineSeance).toBeNull();
    expect(v.peutAvancer).toBe(false);
    expect(v.situation).toContain("épreuve");
  });
});
