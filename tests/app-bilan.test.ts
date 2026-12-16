import { describe, expect, it } from "vitest";
import {
  JOURS_CARTE_BILAN,
  TEXTES_BILAN,
  bilanCompetence,
  bilanFinal,
  competencesAcquises,
  lireCible,
  nouveauBilan,
  raisonBilanFinalIndisponible,
  regularite,
  routeBilan,
  texteAvancePrevue,
  texteBilanCompetence,
  texteTentatives,
} from "../app/src/logique/bilan";
import { passer } from "../app/src/logique/evaluation";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import {
  type DateJour,
  type Instant,
  type MomentEvaluation,
  type Reglages,
  type Suivi,
  ajouterJours,
  calculerEtat,
  jourDe,
  questionsEvaluation,
} from "../src/index.js";
import { echouer, ok, reussir } from "./outils.js";

/**
 * Bilans (lot A7) : bilan de compétence à chaque soleil atteint, carte
 * « nouveau bilan » calculée sans rien stocker, et bilan final (durée,
 * régularité, comparaison des évaluations). Plan Python fictif du dépôt.
 */

const JOUR = "2026-12-17";
const depart = (r: Partial<Reglages> = {}): Parcours => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, ...r }, JOUR));

/** Horloge fictive : un instant par appel, un jour plus tard à chaque fois, à 19 h. */
function horloge(debut = JOUR) {
  let n = 0;
  return {
    suivant: (): Instant => `${ajouterJours(debut, n++)}T19:00`,
    jour: (): DateJour => ajouterJours(debut, Math.max(0, n - 1)),
  };
}

const avecSuivi = (p: Parcours, suivi: Suivi): Parcours => ({ ...p, suivi });

/**
 * Avance jusqu'à ce que `competences` compétences soient acquises : une
 * action par jour. `echecs` : index globaux d'étapes dont la première
 * tentative d'épreuve échoue.
 */
function acquerir(p: Parcours, h: ReturnType<typeof horloge>, competences: number, echecs: number[] = []): Parcours {
  let q = p;
  const echouees = new Set<number>();
  for (let garde = 0; garde < 500; garde++) {
    const etat = calculerEtat(q.suivi, h.jour());
    if (etat.competencesAcquises >= competences || etat.termine) return q;
    if (vueDuJour(q, h.jour()).peutAvancer) {
      q = ok(avancer(q, h.suivant()));
      continue;
    }
    const index = etat.etapeCourante?.index ?? -1;
    if (echecs.includes(index) && !echouees.has(index)) {
      echouees.add(index);
      q = avecSuivi(q, echouer(q.suivi, h.suivant()));
    } else q = avecSuivi(q, reussir(q.suivi, h.suivant()));
  }
  throw new Error("compétences non acquises");
}

const justes = (p: Parcours, m: MomentEvaluation) => questionsEvaluation(p.suivi, m).map((q) => q.reponse);
const fausses = (p: Parcours, m: MomentEvaluation) =>
  questionsEvaluation(p.suivi, m).map((q) => (q.reponse + 1) % q.choix.length);

describe("BI1 · bilan de compétence", () => {
  it("aucun bilan avant le premier soleil", () => {
    const h = horloge();
    const p = ok(avancer(depart(), h.suivant()));
    expect(competencesAcquises(p, h.jour())).toEqual([]);
    expect(bilanCompetence(p, 0, h.jour())).toBeNull();
    expect(bilanCompetence(p, 99, h.jour())).toBeNull();
    expect(nouveauBilan(p, h.jour())).toBeNull();
  });

  it("séances, durée, épreuves et tentatives de la compétence, et ses capacités", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1, [1]);
    const jour = h.jour();
    expect(competencesAcquises(p, jour)).toEqual([0]);
    const b = bilanCompetence(p, 0, jour);
    expect(b).not.toBeNull();
    const plan = p.suivi.plan.competences[0]!;
    expect(b!.competence).toBe(plan.titre);
    expect(b!.capacites).toEqual(plan.capacites);
    // 5 + 3 + 3 séances dans le plan Python.
    expect(b!.seances).toBe(plan.etapes.reduce((n, e) => n + e.seances.length, 0));
    expect(b!.epreuves.map((e) => e.etape)).toEqual(plan.etapes.map((e) => e.titre));
    expect(b!.epreuves.map((e) => e.tentatives)).toEqual([1, 2, 1]);
    expect(b!.tentatives).toBe(4);
    expect(b!.commencee).toBe(JOUR);
    expect(b!.acquise).toBe(jour);
    expect(b!.jours).toBe(b!.seances + b!.tentatives);
    expect(b!.prevue).toBe(plan.etapes[plan.etapes.length - 1]!.jalon.date);
    expect(b!.derniere).toBe(false);
  });

  it("chaque compétence a son propre bilan, ses séances seulement", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 2);
    const [b0, b1] = [bilanCompetence(p, 0, h.jour()), bilanCompetence(p, 1, h.jour())];
    expect(b1!.seances).toBe(12);
    expect(b1!.commencee).toBe(ajouterJours(b0!.acquise, 1));
    expect(b1!.epreuves.every((e) => e.tentatives === 1)).toBe(true);
  });

  it("le bilan ne modifie pas le parcours", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    const avant = JSON.stringify(p);
    bilanCompetence(p, 0, h.jour());
    nouveauBilan(p, h.jour());
    competencesAcquises(p, h.jour());
    expect(JSON.stringify(p)).toBe(avant);
  });
});

describe("BI2 · texte du bilan selon le ton et le registre", () => {
  const tous = [true, false].flatMap((dernier) =>
    (["encourageant", "exigeant", "sobre"] as const).map((cle) => TEXTES_BILAN[cle]({ competence: "X", dernier })),
  );

  it("chaque formulation nomme la compétence, sans point d'exclamation", () => {
    for (const t of tous) {
      expect(t).toContain("« X »");
      expect(t).not.toContain("!");
    }
  });

  it("registre sobre : pas de première personne, quel que soit le ton", () => {
    for (const ton of ["encourageant", "exigeant"] as const) {
      for (const dernier of [true, false]) {
        const t = texteBilanCompetence("X", dernier, "sobre", ton);
        expect(t).toBe(TEXTES_BILAN.sobre({ competence: "X", dernier }));
        expect(t).not.toMatch(/\b(on|nous|je|j’|moi)\b/i);
      }
    }
  });

  it("registre personnage : le ton choisi, et la dernière compétence a sa propre phrase", () => {
    expect(texteBilanCompetence("X", false, "personnage", "exigeant")).toBe(TEXTES_BILAN.exigeant({ competence: "X", dernier: false }));
    expect(texteBilanCompetence("X", true, "personnage", "encourageant")).not.toBe(
      texteBilanCompetence("X", false, "personnage", "encourageant"),
    );
  });

  it("le bilan suit les réglages du parcours", () => {
    const h = horloge();
    const p = acquerir(depart({ registre: "sobre", ton: "exigeant" }), h, 1);
    expect(bilanCompetence(p, 0, h.jour())!.texte).toBe(TEXTES_BILAN.sobre({ competence: p.suivi.plan.competences[0]!.titre, dernier: false }));
  });

  it("textes d'appoint", () => {
    expect(texteTentatives(1)).toBe("réussie du premier coup");
    expect(texteTentatives(3)).toBe("réussie à la 3e tentative");
    expect(texteAvancePrevue("2027-01-10", "2027-01-10")).toBe("à la date prévue");
    expect(texteAvancePrevue("2027-01-08", "2027-01-10")).toBe("2 jours avant la date prévue");
    expect(texteAvancePrevue("2027-01-11", "2027-01-10", "la date visée")).toBe("1 jour après la date visée");
  });
});

describe("BI3 · carte « nouveau bilan », sans rien stocker", () => {
  it(`affichée pendant ${JOURS_CARTE_BILAN} jours après le soleil, puis plus`, () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    const acquise = h.jour();
    for (let d = 0; d < JOURS_CARTE_BILAN; d++) expect(nouveauBilan(p, ajouterJours(acquise, d))?.index).toBe(0);
    expect(nouveauBilan(p, ajouterJours(acquise, JOURS_CARTE_BILAN))).toBeNull();
  });

  it("signale la dernière compétence acquise", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 2);
    expect(nouveauBilan(p, h.jour())?.index).toBe(1);
  });
});

describe("BI4 · bilan final", () => {
  it("indisponible tant que tous les jalons ne sont pas validés", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    expect(bilanFinal(p, h.jour())).toBeNull();
    expect(raisonBilanFinalIndisponible(p, h.jour())).toContain("Il en reste 9");
  });

  it("durée, jalons, tentatives, régularité et comparaison des évaluations", () => {
    const h = horloge();
    let p = depart();
    p = ok(passer(p, h.suivant(), "depart", fausses(p, "depart"))).parcours;
    p = acquerir(p, h, 5, [4]);
    const fin = h.jour();
    expect(bilanFinal(p, fin)!.evaluations.finale).toBeNull();
    expect(bilanFinal(p, fin)!.evolution).toBeNull();
    p = ok(passer(p, h.suivant(), "finale", justes(p, "finale"))).parcours;

    const b = bilanFinal(p, h.jour())!;
    expect(b.objectif).toBe(p.suivi.plan.objectif);
    expect(b.debut).toBe(JOUR);
    expect(b.fin).toBe(fin);
    expect(b.seances).toBe(43);
    expect(b.jalons).toBe(12);
    expect(b.tentatives).toBe(13);
    expect(b.premierCoup).toBe(11);
    expect(b.replanifications).toBe(0);
    expect(b.competences).toHaveLength(5);
    // Une action par jour à partir du 2e jour : évaluation le 1er, puis 43 séances et 13 épreuves.
    expect(b.jours).toBe(1 + 43 + 13);
    // L'évaluation du 1er jour ne compte pas comme activité : un jour sans activité au départ.
    expect(b.regularite.plusLonguePause).toBe(1);
    // 57 jours, soit 9 semaines ; la 9e n'a que la dernière épreuve, sans séance.
    expect(b.regularite.semaines).toBe(9);
    expect(b.regularite.semainesActives).toBe(8);
    expect(b.evaluations.depart).toEqual({ bonnes: 0, total: 10 });
    expect(b.evaluations.finale).toEqual({ bonnes: 10, total: 10 });
    expect(b.evolution).toContain("Tu as progressé");
    // La dernière compétence ouvre aussi son bilan, marqué comme le dernier.
    expect(bilanCompetence(p, 4, h.jour())!.derniere).toBe(true);
  });

  it("régularité : moyenne par semaine, semaines actives et plus longue pause", () => {
    const p = depart();
    const jour = (n: number) => `${ajouterJours(JOUR, n)}T19:00`;
    // Séances les jours 0, 1 et 2, révision le jour 10, séance le jour 20 : semaines 0 et 2 actives sur 3.
    const suivi: Suivi = {
      ...p.suivi,
      journal: [
        { type: "seance", quand: jour(0) },
        { type: "seance", quand: jour(1) },
        { type: "seance", quand: jour(2) },
        { type: "revision", quand: jour(10), notion: "n", reussie: true },
        { type: "seance", quand: jour(20) },
      ],
    };
    const r = regularite(suivi, JOUR, jourDe(jour(20)));
    expect(r.semaines).toBe(3);
    expect(r.semainesActives).toBe(2);
    expect(r.plusLonguePause).toBe(9);
    expect(r.seancesParSemaine).toBe(1.3);
  });
});

describe("BI5 · navigation", () => {
  it("lit la cible de l'écran et la route qui y mène", () => {
    expect(lireCible({})).toEqual({ type: "liste" });
    expect(lireCible({ competence: "2" })).toEqual({ type: "competence", index: 2 });
    expect(lireCible({ competence: ["3"] })).toEqual({ type: "competence", index: 3 });
    expect(lireCible({ competence: "x" })).toEqual({ type: "liste" });
    expect(lireCible({ final: "1" })).toEqual({ type: "final" });
    for (const c of [{ type: "liste" }, { type: "competence", index: 1 }, { type: "final" }] as const) {
      const params = Object.fromEntries(new URLSearchParams(routeBilan(c).split("?")[1] ?? ""));
      expect(lireCible(params)).toEqual(c);
    }
  });
});
