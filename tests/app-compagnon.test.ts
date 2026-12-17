import { describe, expect, it } from "vitest";
import {
  apparenceCompagnon,
  etapeDuCompagnon,
  etatCompagnon,
  messageCompagnon,
  positionDe,
  vueCompagnon,
  type VueCompagnon,
} from "../app/src/logique/compagnon";
import { REGLAGES_PAR_DEFAUT, actualiser, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import {
  type DateJour,
  type Palier,
  type Reglages,
  ajouterJours,
  calculerEtat,
  indexerEtapes,
} from "../src/index.js";
import { TEXTES, ok, reussir } from "./outils.js";

/**
 * Compagnon (lot A6) : le soi idéal suit la courbe prévue ; palier, position,
 * message selon le ton, et registre sobre sans personnage. Logique pure.
 */

const JOUR = "2026-12-17";
const parcours = (r: Partial<Reglages> = {}): Parcours => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, heureEnvoi: "08:00", ...r }, JOUR));
const vue = (p: Parcours, jour: DateJour): VueCompagnon => vueCompagnon(p, vueDuJour(p, jour));
const jour = (n: number) => ajouterJours(JOUR, n);

/** Tout le texte visible de la carte. */
const textes = (c: VueCompagnon) => [c.nom, c.situation, c.message?.texte ?? "", ...c.chiffres, c.apparence.description];

/** Une séance tous les `pas` jours pendant `jours` jours, en s'arrêtant à l'épreuve. */
function rythme(p: Parcours, pas: number, jours: number): Parcours {
  let q = p;
  for (let d = 0; d < jours; d += pas) {
    const r = avancer(q, `${jour(d)}T19:00`);
    if (r.ok) q = r.valeur;
  }
  return q;
}

/** Valide le jalon de l'étape en cours (épreuve réussie). */
const validerJalon = (p: Parcours, quand: string): Parcours => ({ ...p, suivi: reussir(p.suivi, quand) });

describe("CP1 · registre personnage, deux tons", () => {
  it("le soi idéal parle avec la série du ton choisi", () => {
    for (const ton of ["encourageant", "exigeant"] as const) {
      const c = vue(parcours({ ton }), JOUR);
      expect(c.registre).toBe("personnage");
      // Lot U2 (section 6.6) : le nom du compagnon choisi, Mira par défaut.
      expect(c.nom).toBe("Mira");
      expect(c.message?.cle).toBe("ensemble");
      expect(c.message?.ton).toBe(ton);
      expect(c.apparence.forme).toBe("personnage");
      expect(c.chiffres.join(" ")).toContain("Mira : 0");
      expect(c.chiffres.join(" ")).toContain("Palier 1 sur 5");
    }
  });

  it("le message vient bien de la banque du moteur, variables remplies", () => {
    const p = parcours({ ton: "exigeant" });
    for (let d = 0; d < 3; d += 1) {
      const m = messageCompagnon(p.suivi, p.reglages, calculerEtat(p.suivi, jour(d)))!;
      const modele = TEXTES.ensemble.exigeant[m.variante]!;
      expect(m.texte).toBe(modele.replace("{etape}", indexerEtapes(p.suivi.plan)[0]!.etape.titre));
      expect(m.texte).not.toMatch(/\{\w+\}/);
    }
  });

  it("après 14 jours d'absence, le ton exigeant cède la place à l'encourageant", () => {
    const p = parcours({ ton: "exigeant" });
    const c = vue(p, jour(14));
    expect(c.message?.cle).toBe("absence");
    expect(c.message?.ton).toBe("encourageant");
    expect(TEXTES.absence.encourageant.map((m) => m.replace("{jours}", "14 jours"))).toContain(c.message?.texte);
    expect(vue(p, jour(5)).message?.ton).toBe("exigeant");
  });

  it("une formulation dont une variable manque est sautée (motivation absente)", () => {
    const p = parcours({ ton: "exigeant" });
    for (let d = 4; d < 14; d += 1) {
      const c = vue(p, jour(d));
      expect(c.message).not.toBeNull();
      expect(c.message!.texte).not.toMatch(/\{\w+\}|pour \./);
    }
  });
});

describe("CP2 · registre sobre, sans personnage", () => {
  it("même situation, série sobre, aucune première personne ni soi idéal", () => {
    const sobres = [parcours({ registre: "sobre" }), parcours({ registre: "sobre", ton: "exigeant" })];
    for (const p of sobres) {
      for (const d of [0, 2, 5, 15]) {
        const c = vue(p, jour(d));
        const perso = vue({ ...p, reglages: { ...p.reglages, registre: "personnage" } }, jour(d));
        expect(c.registre).toBe("sobre");
        expect(c.message?.cle).toBe(perso.message?.cle);
        expect(c.message?.registre).toBe("sobre");
        expect(c.apparence.forme).toBe("repere");
        for (const t of textes(c)) {
          expect(t).not.toMatch(/soi idéal|\bje\b|\bj'|\bmoi\b|\bnous\b|\bon\b/i);
        }
      }
    }
  });

  it("donne la même information en chiffres", () => {
    const p = rythme(parcours({ registre: "sobre" }), 2, 6);
    const c = vue(p, jour(6));
    const e = calculerEtat(p.suivi, jour(6));
    expect(c.chiffres[0]).toBe(
      `Séances : ${e.seancesUtilisateur} faites · ${e.seancesCompagnon} prévues à ce jour · ${e.totalSeances} au total`,
    );
    expect(c.chiffres[1]).toContain(`Jalons validés : ${e.jalonsValides} sur 12`);
    expect(c.chiffres[2]).toContain("Compétences : 0 compétence acquise sur");
    expect(c.chiffres.join(" ")).not.toContain("Palier");
  });

  it("le ton ne change pas le registre sobre", () => {
    const a = vue(parcours({ registre: "sobre", ton: "encourageant" }), jour(1));
    const b = vue(parcours({ registre: "sobre", ton: "exigeant" }), jour(1));
    expect(a.message?.texte).toBe(b.message?.texte);
    expect(TEXTES.ensemble.sobre.map((m) => m.replace("{etape}", indexerEtapes(parcours().suivi.plan)[0]!.etape.titre))).toContain(
      a.message?.texte,
    );
  });
});

describe("CP3 · position par rapport à la courbe prévue", () => {
  it("ensemble à une séance près, devant, derrière", () => {
    expect([-2, -1, 0, 1, 2, 5].map(positionDe)).toEqual(["devant", "devant", "ensemble", "ensemble", "derriere", "derriere"]);
  });

  it("en avance : le compagnon reste sur la courbe prévue", () => {
    let p = parcours();
    for (let i = 0; i < 3; i += 1) p = ok(avancer(p, `${JOUR}T1${i}:00`));
    const c = vue(p, JOUR);
    expect([c.position, c.seancesUtilisateur, c.seancesCompagnon, c.ecart]).toEqual(["devant", 3, 0, -3]);
    expect(c.message?.cle).toBe("en_avance");
    expect(c.partUtilisateur).toBeGreaterThan(c.partCompagnon);
  });

  it("en retard : l'écart du moteur, message de retard", () => {
    // Une séance tous les 3 jours : on cherche le premier jour où le moteur constate un retard.
    let p = parcours({ registre: "sobre" });
    let trouve: DateJour | null = null;
    for (let d = 0; d < 40 && !trouve; d += 1) {
      const situation = calculerEtat(p.suivi, jour(d)).situation;
      if (situation === "retard") trouve = jour(d);
      else if (situation === "epreuve_disponible") p = validerJalon(p, `${jour(d)}T19:00`);
      else if (d % 3 === 0) p = ok(avancer(p, `${jour(d)}T19:00`));
    }
    expect(trouve).not.toBeNull();
    const c = vue(p, trouve!);
    expect(c.position).toBe("derriere");
    expect(c.situation).toBe(`${c.ecart} séances de retard sur le plan.`);
    expect(c.message?.cle).toBe("retard");
  });

  it("les parts restent entre 0 et 1", () => {
    const p = rythme(parcours(), 1, 60);
    for (let d = 0; d < 120; d += 7) {
      const c = vue(p, jour(d));
      for (const x of [c.partUtilisateur, c.partCompagnon]) expect(x >= 0 && x <= 1).toBe(true);
    }
  });
});

describe("CP4 · message stable et cohérent avec la notification", () => {
  it("reprend la formulation de la notification partie aujourd'hui", () => {
    const p = actualiser(actualiser(parcours(), `${jour(1)}T07:00`), `${jour(1)}T09:00`);
    const envoye = p.suivi.journal.find((e) => e.type === "message");
    expect(envoye?.type).toBe("message");
    const c = vue(p, jour(1));
    if (envoye?.type === "message") {
      expect(c.message?.cle).toBe(envoye.cle);
      expect(c.message?.variante).toBe(envoye.variante);
    }
  });

  it("stable dans la journée, change d'un jour à l'autre, sans écrire dans le journal", () => {
    const p = parcours();
    const avant = structuredClone(p);
    expect(vue(p, JOUR).message).toEqual(vue(p, JOUR).message);
    expect(vue(p, jour(1)).message?.variante).not.toBe(vue(p, JOUR).message?.variante);
    expect(p).toEqual(avant);
  });

  it("pas de message une fois le parcours terminé", () => {
    let p = parcours();
    const etapes = indexerEtapes(p.suivi.plan);
    let n = 0;
    for (const x of etapes) {
      for (let i = x.debut; i < x.fin; i += 1) p = ok(avancer(p, `${jour(n++)}T19:00`));
      p = validerJalon(p, `${jour(n - 1)}T20:00`);
    }
    const c = vue(p, jour(n));
    expect(c.situation).toBe("Parcours terminé : tous les jalons sont validés.");
    expect(c.message).toBeNull();
    expect(c.palier).toBe(5);
    expect(c.etapeCompagnon).toBeNull();
    expect(c.apparence.halo).toBe(true);
  });
});

describe("CP5 · paliers et apparence", () => {
  it("une forme par palier, qui grandit sans reculer", () => {
    const paliers: Palier[] = [1, 2, 3, 4, 5];
    const formes = paliers.map((x) => apparenceCompagnon(x, "personnage"));
    expect(formes.map((a) => a.satellites)).toEqual([0, 1, 2, 3, 4]);
    expect(formes.map((a) => a.halo)).toEqual([false, false, false, false, true]);
    for (let i = 1; i < formes.length; i += 1) expect(formes[i]!.rayon).toBeGreaterThan(formes[i - 1]!.rayon);
    expect(new Set(formes.map((a) => JSON.stringify(a))).size).toBe(5);
  });

  it("en registre sobre, un repère identique à tous les paliers", () => {
    const formes = ([1, 2, 3, 4, 5] as Palier[]).map((x) => apparenceCompagnon(x, "sobre"));
    expect(new Set(formes.map((a) => `${a.forme}${a.rayon}${a.satellites}${a.halo}${a.description}`)).size).toBe(1);
  });

  it("le palier suit le moteur au premier soleil", () => {
    let p = parcours();
    const etapes = indexerEtapes(p.suivi.plan);
    const premiere = etapes.filter((x) => x.competence === 0);
    let n = 0;
    for (const x of premiere) {
      for (let i = x.debut; i < x.fin; i += 1) p = ok(avancer(p, `${jour(n++)}T19:00`));
      p = validerJalon(p, `${jour(n - 1)}T20:00`);
    }
    const c = vue(p, jour(n - 1));
    expect(c.palier).toBe(calculerEtat(p.suivi, jour(n - 1)).palier);
    expect(c.palier).toBe(2);
    expect(c.chiffres[2]).toContain("Palier 2 sur 5 · 1 compétence acquise sur");
  });
});

describe("CP6 · ce que réutilise la galaxie (lot A5)", () => {
  it("etatCompagnon donne palier, registre, position et étape du compagnon", () => {
    const p = parcours({ registre: "sobre" });
    const e = etatCompagnon(p, jour(2));
    const c = vue(p, jour(2));
    expect(e).toEqual({
      registre: c.registre,
      palier: c.palier,
      seancesCompagnon: c.seancesCompagnon,
      seancesUtilisateur: c.seancesUtilisateur,
      totalSeances: c.totalSeances,
      ecart: c.ecart,
      position: c.position,
      etapeCompagnon: c.etapeCompagnon,
      auJalon: c.auJalon,
      compagnon: c.compagnon,
    });
    expect(e.compagnon).toEqual({ personnage: "mira", nom: "Mira" });
    expect(e.etapeCompagnon).toBe(0);
  });

  it("le compagnon ne dépasse jamais l'étape en cours, et peut être derrière l'utilisateur", () => {
    let p = parcours();
    const premiere = indexerEtapes(p.suivi.plan)[0]!;
    for (let i = premiere.debut; i < premiere.fin; i += 1) p = ok(avancer(p, `${JOUR}T${String(8 + i).padStart(2, "0")}:00`));
    p = validerJalon(p, `${JOUR}T20:00`);
    const etat = calculerEtat(p.suivi, JOUR);
    expect(etat.etapeCourante?.index).toBe(1);
    expect(etapeDuCompagnon(p.suivi.plan, etat)).toBe(0);
    // Longtemps après, sans rien faire : le compagnon attend au jalon de l'étape en cours.
    const tard = calculerEtat(p.suivi, jour(200));
    expect(etapeDuCompagnon(p.suivi.plan, tard)).toBe(1);
    expect(etatCompagnon(p, jour(200)).auJalon).toBe(true);
  });
});
