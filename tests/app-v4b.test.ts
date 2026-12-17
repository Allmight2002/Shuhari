import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { recours } from "../app/src/logique/bloque";
import { optionsProposees, reglageDe } from "../app/src/logique/replanification";
import { reviser } from "../app/src/logique/revision";
import {
  avancementRevision,
  boutonApresReponse,
  consigneSansQuestion,
  phraseSouvenir,
  prochainesRevisions,
} from "../app/src/logique/revisionEcran";
import {
  SECTIONS_BLOQUE,
  dateCourte,
  effetCourt,
  effetRenvoi,
  ligneOption,
  ligneRessource,
  questionReplanifier,
  raisonReplanifier,
  reglageCompteur,
  titreOption,
} from "../app/src/logique/revoirLePlan";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, type Parcours } from "../app/src/parcours";
import { ajouterJours, fileDeRevision, indexerEtapes } from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Lot V4b (docs/spec-visuel.md, sections 10.5 à 10.7) : présentation des écrans Révision,
 * Revoir le plan et « Je bloque ». Logique pure, sans React Native ; plan Python réel,
 * parcours fictif.
 */

const JOUR = "2026-12-17";
// Mêmes repères que tests/app-replanification.test.ts : le plan glisse le 2027-01-05.
const RETARD = "2027-01-05";
const QUAND = `${RETARD}T19:00`;

const depart = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const fixe = (p: Parcours): Parcours => ({ ...p, suivi: { ...p.suivi, plan: { ...p.suivi.plan, echeance: "fixe" } } });

describe("V4b-1 · dates en clair", () => {
  it("jour et mois, l'année seulement si elle change", () => {
    expect(dateCourte("2027-04-13", "2027-01-05")).toBe("13 avril");
    expect(dateCourte("2027-05-01", "2027-01-05")).toBe("1er mai");
    expect(dateCourte("2027-03-30", "2026-12-17")).toBe("30 mars 2027");
  });
});

describe("V4b-2 · Revoir le plan", () => {
  it("question et raison : celles de la maquette quand le plan glisse", () => {
    const p = depart();
    expect(questionReplanifier(p.suivi, RETARD)).toBe("Le plan glisse un peu. Que veux-tu faire ?");
    expect(raisonReplanifier(p.suivi, RETARD)).toContain("t’attend au jalon depuis");
    expect(questionReplanifier(p.suivi, JOUR)).toBe("Que veux-tu changer ?");
    expect(raisonReplanifier(p.suivi, JOUR)).toContain("Rien ne change");
  });

  it("« Garder le plan » est la dernière option", () => {
    const o = optionsProposees(depart().suivi, RETARD);
    expect(o.map(titreOption)).toEqual(["Décaler les dates", "Alléger le rythme", "Garder le plan"]);
  });

  it("ligne d'effet en une ligne, comme sur la maquette", () => {
    const p = depart();
    const avant = structuredClone(p.suivi);
    expect(ok(effetCourt(p.suivi, "decaler", 14, QUAND))).toBe("Arrivée le 13 avril · rythme inchangé");
    expect(ok(effetCourt(p.suivi, "alleger", 2, QUAND))).toMatch(/^2 séances par semaine · arrivée le \d+(er)? \S+$/);
    expect(ok(effetCourt(p.suivi, "refuser", 0, QUAND))).toBe("Rien ne change, la carte se tait 7 jours");
    expect(ok(effetCourt(p.suivi, "refuser", 0, `${JOUR}T19:00`))).toBe("Rien ne change");
    expect(ok(effetCourt(fixe(p).suivi, "intensifier", 10, QUAND))).toBe("10 séances par semaine · arrivée le 30 mars");
    expect(p.suivi).toEqual(avant);
  });

  it("une option indisponible ou refusée par le moteur garde sa raison", () => {
    const p = fixe(depart());
    const serre = { ...p.suivi, plan: { ...p.suivi.plan, date_cible: ajouterJours(RETARD, 3) } };
    const intensifier = optionsProposees(serre, RETARD).find((o) => o.choix === "intensifier")!;
    expect(intensifier.disponible).toBe(false);
    expect(ligneOption(serre, intensifier, 0, QUAND)).toEqual({ texte: intensifier.raison, erreur: true });
    const decaler = optionsProposees(depart().suivi, RETARD).find((o) => o.choix === "decaler")!;
    expect(ligneOption(p.suivi, decaler, 7, QUAND).erreur).toBe(true);
  });

  it("compteur : libellé, valeur en mots, boutons lus par TalkBack", () => {
    const p = depart();
    const jours = reglageCompteur(reglageDe(p.suivi, "decaler", RETARD)!);
    expect(jours.libelle).toBe("Décaler de");
    expect(jours.format(14)).toBe("14 jours");
    expect(jours.format(1)).toBe("1 jour");
    expect([jours.libelleMoins, jours.libellePlus]).toEqual(["Moins 7 jours", "Plus 7 jours"]);
    const rythme = reglageCompteur(reglageDe(p.suivi, "alleger", RETARD)!);
    expect(rythme.libelle).toBe("Par semaine");
    expect(rythme.format(2)).toBe("2 séances");
    expect(rythme.libelleMoins).toBe("Moins 1 séance");
  });
});

describe("V4b-3 · Je bloque", () => {
  it("trois sections, ressources en une ligne", () => {
    expect(Object.values(SECTIONS_BLOQUE)).toEqual(["Revoir", "Essayer autre chose", "Adapter le plan"]);
    const r = recours(depart().suivi, `${JOUR}T19:00`);
    expect(ligneRessource(r.aRevoir[0]!)).toBe(`${r.aRevoir[0]!.source} · ${r.aRevoir[0]!.duree} min`);
  });

  it("l'effet d'un renvoi est celui que Revoir le plan affichera, valeur par défaut comprise", () => {
    const p = depart();
    const r = recours(p.suivi, QUAND);
    expect(r.replanifier.map((o) => o.option)).toEqual(["alleger", "decaler"]);
    for (const o of r.replanifier) {
      const parDefaut = reglageDe(p.suivi, o.option, RETARD)!.parDefaut;
      expect(effetRenvoi(p.suivi, o, QUAND)).toBe(ok(effetCourt(p.suivi, o.option, parDefaut, QUAND)));
      // La route ne change pas : Revoir le plan présélectionne l'option (A9).
      expect(o.route).toBe(`/replanifier?option=${o.option}`);
    }
  });
});

describe("V4b-4 · Révision", () => {
  it("« Notion n sur N » seulement quand plusieurs notions sont en jeu", () => {
    expect(avancementRevision(0, 1, false)).toBeNull();
    expect(avancementRevision(1, 0, true)).toBeNull();
    expect(avancementRevision(0, 3, false)).toEqual({ courante: 1, total: 3, legende: "Notion 1 sur 3" });
    // La notion notée reste affichée avec son rang jusqu'à « Notion suivante ».
    expect(avancementRevision(1, 2, true)).toEqual({ courante: 1, total: 3, legende: "Notion 1 sur 3" });
    expect(avancementRevision(1, 2, false)?.legende).toBe("Notion 2 sur 3");
    expect(avancementRevision(3, 0, true)?.legende).toBe("Notion 3 sur 3");
  });

  it("textes courts : consigne, résultat, bouton", () => {
    expect(consigneSansQuestion("Variables")).toEqual([
      "Pas de question dans le plan pour cette notion.",
      "Repense à l’étape « Variables », puis dis si tu t’en souviens.",
    ]);
    expect(consigneSansQuestion(null)[1]).toBe("Repense à ce que tu as fait, puis dis si tu t’en souviens.");
    expect(phraseSouvenir(true)).toBe("Révision notée.");
    expect(phraseSouvenir(false)).toBe("Révision notée, la notion revient bientôt.");
    expect(boutonApresReponse(2)).toBe("Notion suivante");
    expect(boutonApresReponse(0)).toBe("Terminer");
  });

  it("prochaines révisions : au plus cinq, dans l'ordre, dates en clair", () => {
    let p = depart();
    let jour = JOUR;
    const e = indexerEtapes(p.suivi.plan)[0]!;
    for (let i = e.debut; i < e.fin; i += 1) {
      p = ok(avancer(p, `${jour}T19:00`));
      jour = ajouterJours(jour, 1);
    }
    const veille = ajouterJours(jour, -1);
    p = { ...p, suivi: reussir(p.suivi, `${veille}T20:00`) };
    for (const notion of e.etape.notions) p = ok(reviser(p, `${veille}T21:00`, notion, true));
    const lignes = prochainesRevisions(p.suivi, veille);
    const attendues = fileDeRevision(p.suivi).filter((c) => c.echeance > veille);
    expect(lignes.length).toBe(Math.min(5, attendues.length));
    expect(lignes.length).toBeGreaterThan(0);
    for (const l of lignes) expect(l).toMatch(/^[A-Z][a-z]+ \d+ \S+( \d{4})? · « .+ »$/u);
  });
});

describe("V4b-5 · écrans thémés", () => {
  const ecrans = ["revision", "replanifier", "bloque"].map((n) => readFileSync(`app/src/app/${n}.tsx`, "utf8"));

  it("aucune couleur en dur ni ancien thème", () => {
    for (const source of [...ecrans, readFileSync("app/src/composants/EtatVide.tsx", "utf8")]) {
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/\bCOULEURS\b/);
      expect(source).not.toMatch(/composants\/Bouton'/);
    }
  });

  it("un en-tête par écran, avec retour", () => {
    expect(ecrans[0]).toContain('<Entete titre="Révision" onRetour={retour} />');
    expect(ecrans[1]).toContain('<Entete titre="Revoir le plan" onRetour={retour} />');
    expect(ecrans[2]).toContain('<Entete titre="Je bloque" onRetour={retour} />');
  });

  it("Je bloque n'a pas de bouton principal", () => {
    expect(ecrans[2]).not.toContain("BoutonPrincipal");
  });
});
