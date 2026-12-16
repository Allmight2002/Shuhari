import { describe, expect, it } from "vitest";
import {
  ERREUR_TENTATIVE_PERIMEE,
  epreuveDuJour,
  libelleForme,
  tenterEpreuve,
  transformationEpreuve,
  type BilanEpreuve,
} from "../app/src/logique/epreuve";
import {
  REGLAGES_PAR_DEFAUT,
  appliquer,
  avancer,
  nouveauParcours,
  vueDuJour,
  type Parcours,
} from "../app/src/parcours";
import { ajouterJours, indexerEtapes, questionsDeTentative, type Instant, type ReponseEpreuve } from "../src/index.js";
import { bonneReponse, mauvaiseReponse, ok } from "./outils.js";

/**
 * Épreuve d'un jalon depuis l'application (lot A1) : ce que montrent la carte
 * et l'écran, l'enregistrement d'une tentative, l'échec puis la nouvelle
 * tentative, la réussite et l'étape suivante. Logique pure, plan Python fictif.
 */

const JOUR = "2026-12-17";
const depart = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));

/** Horloge fictive : un instant par appel, un jour plus tard à chaque fois, à 19 h. */
function horloge(debut = JOUR) {
  let n = 0;
  return {
    suivant: (): Instant => `${ajouterJours(debut, n++)}T19:00`,
    jour: () => ajouterJours(debut, Math.max(0, n - 1)),
  };
}

/** Déclare les séances restantes de l'étape en cours. */
function finirSeances(p: Parcours, h: ReturnType<typeof horloge>): Parcours {
  let q = p;
  while (vueDuJour(q, h.jour()).peutAvancer) q = ok(avancer(q, h.suivant()));
  return q;
}

const etapes = (p: Parcours) => indexerEtapes(p.suivi.plan);

describe("EP1 · épreuve disponible", () => {
  it("aucune épreuve tant que des séances de l'étape restent à faire", () => {
    expect(epreuveDuJour(depart(), JOUR)).toBeNull();
  });

  it("épreuve « sortie » de l'étape 1 quand ses séances sont faites", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    const e = epreuveDuJour(p, h.jour());
    expect(e).toMatchObject({ etape: 0, numero: 1, total: 12, forme: "sortie", tentative: 0, questions: [] });
    expect(e?.titre).toBe(etapes(p)[0]!.etape.titre);
    expect(e?.critere).toBe(etapes(p)[0]!.etape.jalon.epreuve.critere_reussite);
    expect(libelleForme(e!)).toContain("sortie");
    // L'écran Aujourd'hui ne propose plus « J'ai avancé ».
    expect(vueDuJour(p, h.jour()).peutAvancer).toBe(false);
  });
});

describe("EP2 · épreuve « sortie »", () => {
  it("un échec ne valide rien, donne les notions à revoir et la tentative suivante", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    const r = ok(tenterEpreuve(p, h.suivant(), { type: "sortie", sortie: "Bonjour" }, 0));
    expect(r.bilan).toMatchObject({ reussie: false, etapeSuivante: null, prochaineTentative: 1 });
    expect(r.bilan.notionsARevoir).toEqual(etapes(p)[0]!.etape.notions);
    expect(r.bilan.total).toBeUndefined();
    expect(epreuveDuJour(r.parcours, h.jour())?.tentative).toBe(1);
    expect(r.parcours.suivi.journal.filter((e) => e.type === "epreuve")).toHaveLength(1);
  });

  it("la sortie est comparée après normalisation (fins de ligne, espaces finaux)", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    const r = ok(tenterEpreuve(p, h.suivant(), { type: "sortie", sortie: "Bonjour  \r\nPython\n\n" }, 0));
    expect(r.bilan.reussie).toBe(true);
  });

  it("une réussite valide le jalon : Aujourd'hui montre l'étape suivante et sa première séance", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    const quand = h.suivant();
    const r = ok(tenterEpreuve(p, quand, bonneReponse(etapes(p)[0]!.etape), 0));
    const suivante = etapes(p)[1]!.etape;
    expect(r.bilan).toMatchObject({ reussie: true, notionsARevoir: [], etapeSuivante: suivante.titre, prochaineTentative: null });
    const v = vueDuJour(r.parcours, h.jour());
    expect(v.etape).toMatchObject({ titre: suivante.titre, numero: 2 });
    expect(v.prochaineSeance).toMatchObject({ numero: 1, titre: suivante.seances[0]!.titre });
    expect(v.peutAvancer).toBe(true);
    expect(epreuveDuJour(r.parcours, h.jour())).toBeNull();
  });
});

describe("EP3 · épreuve « quiz »", () => {
  /** Parcours arrivé à l'épreuve (quiz) de l'étape 2. */
  function aEtape2() {
    const h = horloge();
    let p = finirSeances(depart(), h);
    p = ok(tenterEpreuve(p, h.suivant(), bonneReponse(etapes(p)[0]!.etape), 0)).parcours;
    return { h, p: finirSeances(p, h) };
  }

  it("pose une question par notion, celles de questionsDeTentative", () => {
    const { h, p } = aEtape2();
    const etape = etapes(p)[1]!.etape;
    const e = epreuveDuJour(p, h.jour())!;
    expect(e.forme).toBe("quiz");
    expect(e.questions).toEqual(questionsDeTentative(etape, 0));
    expect(e.questions).toHaveLength(etape.notions.length);
    expect(libelleForme(e)).toBe(`Quiz de ${etape.notions.length} questions`);
  });

  it("après un échec, la tentative suivante pose les questions prévues, toutes différentes", () => {
    const { h, p } = aEtape2();
    const etape = etapes(p)[1]!.etape;
    const r = ok(tenterEpreuve(p, h.suivant(), mauvaiseReponse(etape, 0), 0));
    expect(r.bilan).toMatchObject({ reussie: false, bonnes: 0, total: etape.notions.length, prochaineTentative: 1 });
    expect(r.bilan.notionsARevoir).toEqual(etape.notions);
    const e = epreuveDuJour(r.parcours, h.jour())!;
    expect(e.tentative).toBe(1);
    expect(e.questions).toEqual(questionsDeTentative(etape, 1));
    const avant = new Set(questionsDeTentative(etape, 0).map((q) => q.question));
    expect(e.questions.some((q) => avant.has(q.question))).toBe(false);
    // Les bonnes réponses de la tentative 2 réussissent l'épreuve.
    const r2 = ok(tenterEpreuve(r.parcours, h.suivant(), bonneReponse(etape, 1), 1));
    expect(r2.bilan).toMatchObject({ reussie: true, bonnes: etape.notions.length, etapeSuivante: etapes(p)[2]!.etape.titre });
  });

  it("une seule notion fausse ne donne qu'elle à revoir", () => {
    const { h, p } = aEtape2();
    const questions = questionsDeTentative(etapes(p)[1]!.etape, 0);
    const reponses = questions.map((q, i) => (i === 0 ? (q.reponse + 1) % q.choix.length : q.reponse));
    const r = ok(tenterEpreuve(p, h.suivant(), { type: "quiz", reponses }, 0));
    expect(r.bilan.reussie).toBe(false);
    expect(r.bilan.notionsARevoir).toEqual([questions[0]!.notion]);
  });
});

describe("EP4 · refus sans rien écrire", () => {
  it("réponses incomplètes ou du mauvais type : refus expliqué, journal inchangé", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    const quand = h.suivant();
    const reponses: ReponseEpreuve[] = [{ type: "quiz", reponses: [0] }, { type: "auto", reussie: true }];
    for (const reponse of reponses) {
      const r = appliquer(p, transformationEpreuve(reponse, 0, () => {}), quand);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erreur).toMatch(/réponse/);
    }
  });

  it("aucune épreuve disponible : refus", () => {
    const r = tenterEpreuve(depart(), `${JOUR}T19:00`, { type: "sortie", sortie: "x" }, 0);
    expect(r).toEqual({ ok: false, erreur: "Aucune épreuve n’est à passer pour l’instant." });
  });

  it("questions affichées d'une tentative déjà passée : refus, rien n'est noté", () => {
    const h = horloge();
    let p = finirSeances(depart(), h);
    p = ok(tenterEpreuve(p, h.suivant(), { type: "sortie", sortie: "non" }, 0)).parcours;
    const avant = p.suivi.journal.length;
    const r = tenterEpreuve(p, h.suivant(), bonneReponse(etapes(p)[0]!.etape), 0);
    expect(r).toEqual({ ok: false, erreur: ERREUR_TENTATIVE_PERIMEE });
    expect(p.suivi.journal).toHaveLength(avant);
  });

  it("la transformation ne transmet un bilan que si la tentative est acceptée", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    const recus: BilanEpreuve[] = [];
    const refus = appliquer(p, transformationEpreuve({ type: "auto", reussie: true }, 0, (b) => recus.push(b)), h.suivant());
    expect(refus.ok).toBe(false);
    expect(recus).toHaveLength(0);
    const accepte = appliquer(
      p,
      transformationEpreuve(bonneReponse(etapes(p)[0]!.etape), 0, (b) => recus.push(b)),
      h.suivant(),
    );
    expect(accepte.ok).toBe(true);
    expect(recus).toHaveLength(1);
    expect(recus[0]!.reussie).toBe(true);
  });
});

describe("EP5 · réaction du compagnon", () => {
  it("le message après l'épreuve est affiché et noté dans le journal", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    const quand = h.suivant();
    const r = ok(tenterEpreuve(p, quand, { type: "sortie", sortie: "non" }, 0));
    expect(r.bilan.message).toBeTruthy();
    const dernier = r.parcours.suivi.journal.at(-1);
    expect(dernier).toMatchObject({ type: "message", cle: "epreuve_echouee", quand });
  });
});

describe("EP6 · dernière épreuve, auto-évaluée", () => {
  it("l'épreuve « production » se passe en auto-évaluation et termine le parcours", () => {
    const h = horloge();
    let p = depart();
    const total = etapes(p).length;
    for (let i = 0; i < total - 1; i += 1) {
      p = finirSeances(p, h);
      const e = epreuveDuJour(p, h.jour())!;
      p = ok(tenterEpreuve(p, h.suivant(), bonneReponse(etapes(p)[i]!.etape, e.tentative), e.tentative)).parcours;
    }
    p = finirSeances(p, h);
    const e = epreuveDuJour(p, h.jour())!;
    expect(e).toMatchObject({ numero: total, forme: "auto", questions: [] });
    const echec = ok(tenterEpreuve(p, h.suivant(), { type: "auto", reussie: false }, 0));
    expect(echec.bilan).toMatchObject({ reussie: false, prochaineTentative: 1 });
    const fin = ok(tenterEpreuve(echec.parcours, h.suivant(), { type: "auto", reussie: true }, 1));
    expect(fin.bilan).toMatchObject({ reussie: true, etapeSuivante: null });
    expect(vueDuJour(fin.parcours, h.jour()).etat.termine).toBe(true);
    expect(epreuveDuJour(fin.parcours, h.jour())).toBeNull();
  });
});
