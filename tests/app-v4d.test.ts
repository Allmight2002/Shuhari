import { describe, expect, it } from "vitest";
import { bilanCompetence, bilanFinal } from "../app/src/logique/bilan";
import {
  TITRE_CARTE,
  carteAstre,
  habillageCarte,
  jourCourt,
  legendeCarte,
  lignesCompetences,
  resumeCarte,
  resumeFinal,
  sectionsBilanCompetence,
  sectionsBilanFinal,
  vueBilans,
} from "../app/src/logique/carteEtBilans";
import { type EtatAstre, type Galaxie, galaxie, selectionParDefaut } from "../app/src/logique/galaxie";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import { JETONS, NOMS_THEMES, THEMES } from "../app/src/theme/themes";
import { type DateJour, type Instant, type Reglages, type Suivi, ajouterJours, calculerEtat } from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Lot V4d (docs/spec-visuel.md, sections 10.2 et 10.3) : onglet Carte (vue « galaxie ») et
 * onglet Bilans. Logique de présentation pure (app/src/logique/carteEtBilans.ts), plan Python
 * fictif du dépôt. La logique de la carte (A5) et des bilans (A7) a ses propres tests.
 */

const JOUR = "2026-12-17";
const depart = (r: Partial<Reglages> = {}): Parcours => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, ...r }, JOUR));
const avecSuivi = (p: Parcours, suivi: Suivi): Parcours => ({ ...p, suivi });

/** Horloge fictive : un instant par appel, un jour plus tard à chaque fois, à 19 h. */
function horloge(debut = JOUR) {
  let n = 0;
  return {
    suivant: (): Instant => `${ajouterJours(debut, n++)}T19:00`,
    jour: (): DateJour => ajouterJours(debut, Math.max(0, n - 1)),
  };
}

/** Avance (une action par jour, épreuves réussies) jusqu'à `competences` compétences acquises. */
function acquerir(p: Parcours, h: ReturnType<typeof horloge>, competences: number): Parcours {
  let q = p;
  for (let garde = 0; garde < 500; garde++) {
    const etat = calculerEtat(q.suivi, h.jour());
    if (etat.competencesAcquises >= competences || etat.termine) return q;
    q = vueDuJour(q, h.jour()).peutAvancer ? ok(avancer(q, h.suivant())) : avecSuivi(q, reussir(q.suivi, h.suivant()));
  }
  throw new Error("compétences non acquises");
}

/** Une carte dont les `n` premiers soleils sont allumés et la planète `enCours` est en cours. */
function carteAvec(g: Galaxie, n: number, enCours: number | null): Galaxie {
  return {
    ...g,
    soleils: g.soleils.map((s, i) => ({ ...s, etat: (i < n ? "acquise" : "a_venir") as EtatAstre })),
    enCours,
  };
}

describe("V4d-1 · nom de la carte", () => {
  it("la carte s'appelle « Carte »", () => {
    expect(TITRE_CARTE).toBe("Carte");
  });
});

describe("V4d-2 · habillage de la carte par jetons (section 10.2)", () => {
  it.each(NOMS_THEMES)("thème %s : les couleurs de la section 10.2", (nom) => {
    const c = THEMES[nom].couleurs;
    const h = habillageCarte(c);
    expect(h.planete.remplissage).toEqual({ acquise: c.accent, en_cours: c.surfaceAlt, a_venir: c.surface });
    expect(h.planete.contour).toEqual({ acquise: c.accent, en_cours: c.accent, a_venir: c.bord });
    expect(h.utilisateur.couleur).toBe(c.texte);
    expect(h.soleil.remplissage.acquise).toBe(c.lueur);
    expect(h.soleil.halo).toMatchObject({ couleur: c.lueur, opacite: 0.22 });
    expect(h.soleil.remplissage.a_venir).toBe(c.surface);
    // Contour et rayons chauds sur tous les soleils : on les distingue des planètes d'un coup d'œil.
    expect(h.soleil.contour).toEqual({ acquise: c.lueur, en_cours: c.lueur, a_venir: c.lueur });
    expect(h.soleil.rayons.couleur).toBe(c.lueur);
    expect(h.soleil.rayon).toBeGreaterThanOrEqual(2 * h.planete.rayon);
    expect(h.soleil.objectif.contour).toBe(c.lueur);
    expect(h.soleil.objectif.pointilles).toBeTruthy();
    expect(h.route).toMatchObject({ parcourue: c.accent, aVenir: c.bord });
    expect(h.route.pointilles).toBeTruthy();
    expect(h.etoile).toEqual({ couleur: c.texteDoux, rayon: 1.6 });
  });

  it.each(NOMS_THEMES)("thème %s : aucune couleur hors des jetons du thème", (nom) => {
    const c = THEMES[nom].couleurs;
    const jetons = new Set(JETONS.map((j) => c[j]));
    const couleurs: string[] = [];
    const parcourir = (x: unknown): void => {
      if (typeof x === "string" && x.startsWith("#")) couleurs.push(x);
      else if (x && typeof x === "object") Object.values(x).forEach(parcourir);
    };
    parcourir(habillageCarte(c));
    expect(couleurs.length).toBeGreaterThan(10);
    for (const x of couleurs) expect(jetons.has(x)).toBe(true);
  });

  it("zone à toucher d'au moins 44 points (section 12)", () => {
    expect(habillageCarte(THEMES.aube.couleurs).cible).toBeGreaterThanOrEqual(44);
  });
});

describe("V4d-3 · résumé et carte de l'astre (section 10.2)", () => {
  const g = galaxie(depart(), JOUR);

  it("« 1 soleil allumé sur 3 · étape 5 sur 9 » : accords et parcours terminé", () => {
    expect(resumeCarte(carteAvec(g, 0, 0))).toBe("0 soleil allumé sur 5 · étape 1 sur 12");
    expect(resumeCarte(carteAvec(g, 1, 4))).toBe("1 soleil allumé sur 5 · étape 5 sur 12");
    expect(resumeCarte(carteAvec(g, 2, 7))).toBe("2 soleils allumés sur 5 · étape 8 sur 12");
    expect(resumeCarte(carteAvec(g, 5, null))).toBe("5 soleils allumés sur 5 · parcours terminé");
  });

  it("au départ : la planète en cours, sa compétence, ses séances et son jalon", () => {
    const p = depart();
    const a = carteAstre(g, selectionParDefaut(g), p.suivi.plan.objectif, JOUR);
    expect(a).not.toBeNull();
    expect(a!.surtitre).toBe("Étape 1 · en cours");
    expect(a!.titre).toBe(g.planetes[0]!.titre);
    expect(a!.sousTitre).toBe(`Compétence : ${g.planetes[0]!.competenceTitre}`);
    expect(a!.lignes).toHaveLength(2);
    expect(a!.lignes[0]).toBe(`0 séance faite sur ${g.planetes[0]!.seancesTotal}.`);
    expect(a!.lignes[1]).toMatch(/^Jalon prévu le \d{1,2} [a-zéû]+( \d{4})?\.$/);
  });

  it("planète à venir, soleil, dernier soleil, astre inconnu", () => {
    const objectif = depart().suivi.plan.objectif;
    const aVenir = carteAstre(g, { type: "planete", index: 3 }, objectif, JOUR)!;
    expect(aVenir.surtitre).toBe("Étape 4 · à venir");
    expect(aVenir.lignes[0]).toMatch(/^\d+ séances? à faire\.$/);

    const soleil = carteAstre(g, { type: "soleil", index: 0 }, objectif, JOUR)!;
    expect(soleil.surtitre).toBe("Soleil 1 · en cours");
    expect(soleil.sousTitre).toBeNull();
    expect(soleil.lignes).toEqual([`0 étape validée sur ${g.soleils[0]!.etapesTotal}.`]);

    const dernier = carteAstre(g, { type: "soleil", index: 4 }, objectif, JOUR)!;
    expect(dernier.surtitre).toBe("Dernier soleil · à venir");
    expect(dernier.sousTitre).toBe(`Ton objectif : ${objectif}`);

    expect(carteAstre(g, { type: "planete", index: 99 }, objectif, JOUR)).toBeNull();
    expect(carteAstre(g, { type: "soleil", index: 99 }, objectif, JOUR)).toBeNull();
  });

  it("une idée par ligne : deux lignes au plus, quinze mots au plus", () => {
    const objectif = depart().suivi.plan.objectif;
    const astres = [
      ...g.planetes.map((p) => ({ type: "planete" as const, index: p.index })),
      ...g.soleils.map((s) => ({ type: "soleil" as const, index: s.index })),
    ];
    for (const sel of astres) {
      const a = carteAstre(g, sel, objectif, JOUR)!;
      expect(a.lignes.length).toBeLessThanOrEqual(2);
      for (const l of a.lignes) expect(l.split(" ").length).toBeLessThanOrEqual(15);
    }
  });

  it("la légende suit le registre", () => {
    // Lot U2 (section 6.6) : le nom du compagnon, « soi idéal » reste dans l'explication.
    expect(legendeCarte(false).at(-1)).toBe("Mira est ton soi idéal.");
    expect(legendeCarte(false, "Rigel").at(-1)).toBe("Rigel est ton soi idéal.");
    expect(legendeCarte(true).at(-1)).toBe("Le cercle marque la position prévue par le plan.");
    expect(legendeCarte(true).slice(0, -1)).toEqual(legendeCarte(false).slice(0, -1));
  });
});

describe("V4d-4 · dates en clair (section 9)", () => {
  it("« 13 avril », l'année seulement si elle diffère", () => {
    expect(jourCourt("2026-04-13", JOUR)).toBe("13 avril");
    expect(jourCourt("2027-04-13", JOUR)).toBe("13 avril 2027");
    expect(jourCourt("2026-12-01", JOUR)).toBe("1 décembre");
  });
});

describe("V4d-5 · onglet Bilans (section 10.3)", () => {
  it("au départ : « Où tu en es » en tête, pas de bilan final, aucune compétence ouvrable", () => {
    const p = depart();
    const v = vueBilans(p, JOUR);
    expect(v.final).toBeNull();
    expect(v.evaluationFinale).toBe(false);
    expect(v.ouEnEs).not.toBeNull();
    expect(v.ouEnEs!.lignes.length).toBeGreaterThan(0);
    expect(v.ouEnEs!.lignes.length).toBeLessThanOrEqual(3);
    expect(v.ouEnEs!.palier).toMatch(/^Palier \d sur 5$/);
    expect(v.raisonFinal).toMatch(/^Le bilan final sera disponible/);
    expect(v.competences.map((c) => c.etat)).toEqual(["en_cours", "a_venir", "a_venir", "a_venir", "a_venir"]);
    expect(v.competences.some((c) => c.ouvrable)).toBe(false);
    expect(v.competences.map((c) => c.titre)).toEqual(p.suivi.plan.competences.map((c) => c.titre));
  });

  it("registre sobre : pas de palier", () => {
    expect(vueBilans(depart({ registre: "sobre" }), JOUR).ouEnEs!.palier).toBeNull();
  });

  it("une compétence acquise ouvre son bilan ; l'état se lit aussi en mots", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    const lignes = lignesCompetences(p, h.jour());
    expect(lignes[0]).toMatchObject({ etat: "acquise", ouvrable: true, etiquette: "Acquise · voir le bilan" });
    expect(lignes[0]!.libelle).toMatch(/, acquise, ouvrir son bilan$/);
    expect(lignes[1]).toMatchObject({ etat: "en_cours", ouvrable: false, etiquette: "En cours" });
    expect(lignes[2]).toMatchObject({ etat: "a_venir", ouvrable: false, etiquette: "À venir" });
    // Chaque compétence ouvrable a bien un bilan.
    for (const l of lignes.filter((x) => x.ouvrable)) expect(bilanCompetence(p, l.index, h.jour())).not.toBeNull();
  });

  it("bilan d'une compétence en sections courtes", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    const b = bilanCompetence(p, 0, h.jour())!;
    const sections = sectionsBilanCompetence(b, h.jour());
    expect(sections.map((s) => s.titre)).toEqual(["Ce que tu sais faire", "En chiffres", "Épreuves"]);
    expect(sections[0]!.lignes).toEqual(b.capacites);
    expect(sections[1]!.lignes[0]).toMatch(/^\d+ séances? en .+, du \d{1,2} [a-zéû]+( \d{4})? au \d{1,2} [a-zéû]+( \d{4})?\.$/);
    expect(sections[2]!.lignes).toHaveLength(b.epreuves.length);
    expect(sections[2]!.lignes.every((l) => l.endsWith("réussie du premier coup"))).toBe(true);
  });

  it("parcours terminé : le bilan final en tête, à la place de « Où tu en es »", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 99);
    const jour = h.jour();
    expect(calculerEtat(p.suivi, jour).termine).toBe(true);
    const v = vueBilans(p, jour);
    expect(v.ouEnEs).toBeNull();
    expect(v.raisonFinal).toBeNull();
    expect(v.final).not.toBeNull();
    expect(v.final!.surtitre).toBe("Parcours terminé");
    expect(v.final!.titre).toBe(p.suivi.plan.objectif);
    expect(v.final!.lignes.length).toBeLessThanOrEqual(3);
    expect(v.final!.lignes[0]).toMatch(/^Terminé en .+, .+la date visée\.$/);
    expect(v.competences.every((c) => c.ouvrable)).toBe(true);
    // L'évaluation finale reste à passer : elle complète le bilan.
    expect(v.evaluationFinale).toBe(true);
  });

  it("bilan final complet : cinq sections, nombres accordés", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 99);
    const b = bilanFinal(p, h.jour())!;
    const sections = sectionsBilanFinal(b, h.jour());
    expect(sections.map((s) => s.titre)).toEqual([
      "Parcours",
      "Régularité",
      "Épreuves et révisions",
      "Évaluations",
      "Compétences acquises",
    ]);
    expect(sections[3]!.lignes.slice(0, 2)).toEqual(["Départ : non passée.", "Fin : non passée."]);
    expect(sections[4]!.lignes).toEqual(p.suivi.plan.competences.map((c) => c.titre));
    const tout = sections.flatMap((s) => s.lignes).join("\n");
    expect(tout).not.toMatch(/\b[01] [a-zé]+s\b/);
    expect(tout).not.toMatch(/\d\.\d/);
  });

  it("résumé final : comparaison des évaluations quand les deux sont passées", () => {
    const h = horloge();
    const b = bilanFinal(acquerir(depart(), h, 99), h.jour())!;
    const avec = resumeFinal({
      ...b,
      evaluations: { ...b.evaluations, depart: { bonnes: 4, total: 10 }, finale: { bonnes: 9, total: 10 } },
    } as typeof b);
    expect(avec.lignes[1]).toBe("Évaluations : 4 sur 10 au départ, 9 sur 10 à la fin.");
    expect(resumeFinal(b).lignes).toHaveLength(2);
  });

  it("ces vues ne modifient pas le parcours", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    const avant = JSON.stringify(p);
    vueBilans(p, h.jour());
    lignesCompetences(p, h.jour());
    expect(JSON.stringify(p)).toBe(avant);
  });
});
