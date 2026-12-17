import { describe, expect, it } from "vitest";
import { jourEnLong } from "../app/src/logique/aujourdhui";
import {
  ACTIONS_SAUVEGARDE,
  ETAPES_INSTALLATION,
  OPTIONS_REGISTRE,
  OPTIONS_THEME,
  OPTIONS_TON,
  SECTIONS_REGLAGES,
  avecHeureSeance,
  avecPlage,
  dureeMoyenne,
  etapePrecedente,
  etapeSuivante,
  legendeEtape,
  libelleBoutonEtape,
  libelleMessagesAVenir,
  nombreSeances,
  phrasesBienvenue,
  reglagesModifies,
  registreDe,
} from "../app/src/logique/reglages";
import { PLAN } from "../app/src/moteur";
import { REGLAGES_PAR_DEFAUT, erreursReglages, nouveauParcours } from "../app/src/parcours";
import { NOMS_THEMES, THEMES } from "../app/src/theme/themes";
import type { Reglages } from "../src/index.js";
import { ok } from "./outils.js";

/**
 * Installation, Réglages et Sauvegarde (lot V4c, docs/spec-visuel.md, sections 10.8 et
 * 10.9) : logique de présentation pure. Plan Python fictif du dépôt.
 */

const JOUR = "2026-12-17";

/** Nombre de mots d'une phrase (section 2, règle 3 : 15 au plus). */
const mots = (phrase: string) => phrase.split(/\s+/).filter((m) => /[\p{L}\d]/u.test(m)).length;

describe("installation en cinq étapes (lot P1 : « Ton parcours » ; lot U2 : « Ton compagnon »)", () => {
  it("Ton parcours, Bienvenue, Ton compagnon, Ton, Moments, dans cet ordre", () => {
    expect(ETAPES_INSTALLATION).toEqual(["parcours", "bienvenue", "compagnon", "ton", "moments"]);
  });

  it("légende textuelle de chaque étape", () => {
    expect(ETAPES_INSTALLATION.map((_, i) => legendeEtape(i))).toEqual([
      "Étape 1 sur 5",
      "Étape 2 sur 5",
      "Étape 3 sur 5",
      "Étape 4 sur 5",
      "Étape 5 sur 5",
    ]);
  });

  it("« Continuer » puis « Commencer » à la dernière étape ; « Commencer ce parcours » après un plan importé", () => {
    expect([0, 1, 2, 3, 4].map((i) => libelleBoutonEtape(i))).toEqual(["Continuer", "Continuer", "Continuer", "Continuer", "Commencer"]);
    expect(libelleBoutonEtape(0, true)).toBe("Commencer ce parcours");
    expect(libelleBoutonEtape(1, true)).toBe("Continuer");
  });

  it("avancer s'arrête à la dernière étape, reculer à la première", () => {
    expect(etapeSuivante(0)).toBe(1);
    expect(etapeSuivante(4)).toBe(4);
    expect(etapePrecedente(4)).toBe(3);
    expect(etapePrecedente(0)).toBeNull();
  });

  it("Bienvenue : une phrase de durée, accordée, puis la date d'arrivée en clair", () => {
    const cible = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR)).suivi.plan.date_cible;
    const phrases = phrasesBienvenue(PLAN, cible, JOUR);
    const n = nombreSeances(PLAN);
    expect(n).toBeGreaterThan(1);
    expect(phrases[0]).toBe(
      `${n} séances d’environ ${dureeMoyenne(PLAN)} minutes, ${PLAN.rythme.seances_par_semaine} par semaine.`,
    );
    expect(phrases[1]).toBe(`Arrivée visée le ${jourEnLong(cible, JOUR)}.`);
    for (const p of phrases) expect(mots(p)).toBeLessThanOrEqual(15);
  });

  it("sans date datable, pas de phrase d'arrivée", () => {
    expect(phrasesBienvenue(PLAN, null, JOUR)).toHaveLength(1);
  });

  it("une séance au singulier", () => {
    const seance = PLAN.competences[0]!.etapes[0]!.seances[0]!;
    const unique = {
      ...PLAN,
      competences: [{ ...PLAN.competences[0]!, etapes: [{ ...PLAN.competences[0]!.etapes[0]!, seances: [seance] }] }],
    };
    expect(phrasesBienvenue(unique, null, JOUR)[0]).toMatch(/^1 séance d’environ/);
  });

  it("durée moyenne arrondie à 5 minutes, jamais nulle", () => {
    const d = dureeMoyenne(PLAN);
    expect(d % 5).toBe(0);
    expect(d).toBeGreaterThanOrEqual(5);
  });
});

describe("ton et registre", () => {
  it("deux tons, chacun avec un exemple de message entre guillemets", () => {
    expect(OPTIONS_TON.map((o) => o.valeur)).toEqual(["encourageant", "exigeant"]);
    for (const o of OPTIONS_TON) {
      expect(o.effet).toMatch(/^« .+ »$/);
      expect(mots(o.effet)).toBeLessThanOrEqual(15);
    }
  });

  it("deux registres, personnage d'abord", () => {
    expect(OPTIONS_REGISTRE.map((o) => o.valeur)).toEqual(["personnage", "sobre"]);
  });

  it("registre absent : personnage (règle du moteur)", () => {
    const { registre: _absent, ...sans } = REGLAGES_PAR_DEFAUT;
    expect(registreDe(sans)).toBe("personnage");
    expect(registreDe({ ...REGLAGES_PAR_DEFAUT, registre: "sobre" })).toBe("sobre");
  });

  it("changer la plage garde l'heure de séance, que erreursReglages vérifie", () => {
    const r: Reglages = { ...REGLAGES_PAR_DEFAUT, heureEnvoi: "09:30" };
    const suite = avecPlage(r, "07:00", "20:00");
    expect(suite.plage).toEqual({ debut: "07:00", fin: "20:00" });
    expect(suite.heureEnvoi).toBe("09:30");
    expect(r.plage).toEqual(REGLAGES_PAR_DEFAUT.plage);
    expect(erreursReglages(avecPlage(r, "10:00", "20:00"))).toHaveLength(1);
  });

  it("une plage invalide reste signalée par erreursReglages", () => {
    expect(erreursReglages(avecPlage(REGLAGES_PAR_DEFAUT, "8h", "21:00"))).toHaveLength(1);
    expect(erreursReglages(avecPlage(REGLAGES_PAR_DEFAUT, "08:00", "21:00"))).toEqual([]);
  });
});

describe("réglages", () => {
  it("sept sections dans l'ordre de la spécification", () => {
    expect(SECTIONS_REGLAGES).toEqual(["Toi", "Apparence", "Compagnon", "Messages", "Autorisations", "Plus", "Parcours"]);
  });

  it("trois thèmes, Aube d'abord, aperçu fond et accent tirés du thème", () => {
    expect(OPTIONS_THEME.map((o) => o.nom)).toEqual([...NOMS_THEMES]);
    expect(OPTIONS_THEME[0]!.nom).toBe("aube");
    for (const o of OPTIONS_THEME) {
      expect(o.titre).toBe(THEMES[o.nom].libelle);
      expect(o.apercu).toEqual([THEMES[o.nom].couleurs.fond, THEMES[o.nom].couleurs.accent]);
    }
  });

  it("« Enregistrer » n'apparaît que si un réglage a changé", () => {
    const base = REGLAGES_PAR_DEFAUT;
    expect(reglagesModifies(base, { ...base })).toBe(false);
    expect(reglagesModifies(base, { ...base, ton: "exigeant" })).toBe(true);
    expect(reglagesModifies(base, { ...base, registre: "sobre" })).toBe(true);
    expect(reglagesModifies(base, avecPlage(base, "09:00", "21:00"))).toBe(true);
    expect(reglagesModifies(base, { ...base, motivation: "Changer de métier" })).toBe(true);
  });

  it("équivalences : registre absent vaut personnage, motivation vide vaut absente", () => {
    const { registre: _absent, ...sans } = REGLAGES_PAR_DEFAUT;
    expect(reglagesModifies(REGLAGES_PAR_DEFAUT, sans)).toBe(false);
    expect(reglagesModifies(REGLAGES_PAR_DEFAUT, { ...REGLAGES_PAR_DEFAUT, motivation: "  " })).toBe(false);
  });

  it("une heure de séance changée compte comme un changement", () => {
    const avec: Reglages = { ...REGLAGES_PAR_DEFAUT, heureEnvoi: "09:30" };
    expect(reglagesModifies(avec, avecHeureSeance(avec, "18:00"))).toBe(true);
    expect(reglagesModifies(avec, avecHeureSeance(avec, "09:30"))).toBe(false);
  });

  it("messages à venir : repliés par défaut, le lien dit combien", () => {
    expect(libelleMessagesAVenir(7, false)).toBe("Voir les messages à venir (7)");
    expect(libelleMessagesAVenir(7, true)).toBe("Masquer les messages à venir");
    expect(libelleMessagesAVenir(0, false)).toBe("Aucun message prévu");
  });
});

describe("sauvegarde", () => {
  it("deux actions avec un parcours (plus la restauration sans parcours, lot C), chacune avec une ligne d'explication courte", () => {
    expect(Object.values(ACTIONS_SAUVEGARDE).map((a) => a.titre)).toEqual(["Exporter", "Importer", "Restaurer une sauvegarde"]);
    for (const a of Object.values(ACTIONS_SAUVEGARDE)) expect(mots(a.effet)).toBeLessThanOrEqual(15);
  });
});
