import { describe, expect, it } from "vitest";
import {
  LIGNES_A_SAVOIR_MAX,
  actifCeJour,
  bulleCompagnon,
  compteur,
  enTeteParcours,
  etatDuJour,
  feuilleAstre,
  feuilleDuJour,
  indices,
  lignesASavoir,
  memeZone,
  zoneDuJour,
} from "../app/src/logique/accueil";
import { contenuEpreuve, jourEnLong } from "../app/src/logique/aujourdhui";
import { evaluationAPasser, passer, routeEvaluation } from "../app/src/logique/evaluation";
import { galaxie } from "../app/src/logique/galaxie";
import { dues } from "../app/src/logique/revision";
import { compagnonDe } from "../app/src/compagnon-choisi";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import {
  ajouterJours,
  calculerEtat,
  indexerEtapes,
  questionsEvaluation,
  type DateJour,
  type Instant,
  type MomentEvaluation,
  type Reglages,
} from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Écran principal (lot S, docs/spec-simplification.md, sections 2 à 8) : compteur unique,
 * zone du jour, feuille du jour, lignes « à savoir », feuille d'un autre astre et en-tête de
 * Mon parcours. Plan Python fictif du dépôt.
 */

const JOUR = "2026-12-17";
const HIER = ajouterJours(JOUR, -1);
// Premier jalon le 2026-12-28 : sans aucune séance, le plan glisse le 2027-01-05 (voir app-replanification).
const RETARD = "2027-01-05";

const depart = (r: Partial<Reglages> = {}): Parcours => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, ...r }, JOUR));

/** Horloge fictive : un instant par appel, un jour plus tard à chaque fois, à 19 h. */
function horloge(debut = JOUR) {
  let n = 0;
  return {
    suivant: (): Instant => `${ajouterJours(debut, n++)}T19:00`,
    jour: (): DateJour => ajouterJours(debut, Math.max(0, n - 1)),
  };
}

/** Déclare les séances restantes de l'étape en cours. */
function finirSeances(p: Parcours, h: ReturnType<typeof horloge>): Parcours {
  let q = p;
  while (vueDuJour(q, h.jour()).peutAvancer) q = ok(avancer(q, h.suivant()));
  return q;
}

/** Avance (une action par jour) jusqu'à `competences` compétences acquises, ou jusqu'au bout. */
function acquerir(p: Parcours, h: ReturnType<typeof horloge>, competences = Infinity): Parcours {
  let q = p;
  for (let garde = 0; garde < 500; garde++) {
    const etat = calculerEtat(q.suivi, h.jour());
    if (etat.competencesAcquises >= competences || etat.termine) return q;
    if (vueDuJour(q, h.jour()).peutAvancer) q = ok(avancer(q, h.suivant()));
    else q = { ...q, suivi: reussir(q.suivi, h.suivant()) };
  }
  throw new Error("parcours non terminé");
}

const justes = (p: Parcours, m: MomentEvaluation) => questionsEvaluation(p.suivi, m).map((q) => q.reponse);

/** Étapes 1 et 2 validées, une séance par jour : leurs notions sont dues le lendemain (comme AJ6). */
function revisionsDues(): { p: Parcours; jour: DateJour } {
  let p = depart();
  let jour = JOUR;
  for (const e of indexerEtapes(p.suivi.plan).slice(0, 2)) {
    for (let i = e.debut; i < e.fin; i += 1) {
      p = ok(avancer(p, `${jour}T19:00`));
      jour = ajouterJours(jour, 1);
    }
    p = { ...p, suivi: reussir(p.suivi, `${ajouterJours(jour, -1)}T20:00`) };
  }
  return { p, jour };
}

/** Parcours terminé, évaluation finale passée. */
function termineEtEvalue(): { p: Parcours; jour: DateJour } {
  const h = horloge();
  let p = acquerir(depart(), h);
  p = ok(passer(p, h.suivant(), "finale", justes(p, "finale"))).parcours;
  return { p, jour: h.jour() };
}

describe("S1 – compteur", () => {
  it("« Séance 0 sur N » au départ", () => {
    const vue = vueDuJour(depart(), JOUR);
    const c = compteur(vue);
    expect(c.valeur).toBe(0);
    expect(c.max).toBe(vue.etat.totalSeances);
    expect(c.max).toBeGreaterThan(0);
    expect(c.legende).toBe(`Séance 0 sur ${c.max}`);
  });

  it("monte d'un après chaque séance déclarée", () => {
    const h = horloge();
    let p = depart();
    for (let n = 1; n <= 2; n += 1) {
      p = ok(avancer(p, h.suivant()));
      const c = compteur(vueDuJour(p, h.jour()));
      expect(c.valeur).toBe(n);
      expect(c.legende).toBe(`Séance ${n} sur ${c.max}`);
    }
  });

  it("plafonné au total : en fin de parcours, « Séance N sur N »", () => {
    const h = horloge();
    const p = acquerir(depart(), h);
    const c = compteur(vueDuJour(p, h.jour()));
    expect(c.valeur).toBe(c.max);
    expect(c.legende).toBe(`Séance ${c.max} sur ${c.max}`);
  });

  it("plafonné même si l'état annonçait plus de séances que le total", () => {
    const vue = vueDuJour(depart(), JOUR);
    const trop = { ...vue, etat: { ...vue.etat, seancesUtilisateur: vue.etat.totalSeances + 3 } };
    expect(compteur(trop).valeur).toBe(vue.etat.totalSeances);
  });
});

describe("S1 – zoneDuJour", () => {
  it("au départ : la planète en cours (la première)", () => {
    const p = depart();
    const g = galaxie(p, JOUR);
    expect(g.enCours).toBe(0);
    expect(zoneDuJour(g, p, JOUR)).toEqual({ type: "planete", index: 0 });
  });

  it("épreuve due : toujours la planète en cours", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    expect(contenuEpreuve(p, h.jour())).not.toBeNull();
    const g = galaxie(p, h.jour());
    expect(zoneDuJour(g, p, h.jour())).toEqual({ type: "planete", index: g.enCours });
    expect(g.enCours).toBe(0);
  });

  it("après un jalon : la planète suivante", () => {
    const h = horloge();
    let p = finirSeances(depart(), h);
    p = { ...p, suivi: reussir(p.suivi, h.suivant()) };
    expect(zoneDuJour(galaxie(p, h.jour()), p, h.jour())).toEqual({ type: "planete", index: 1 });
  });

  it("évaluation finale disponible : le dernier soleil (l'objectif)", () => {
    const h = horloge();
    const p = acquerir(depart(), h);
    const g = galaxie(p, h.jour());
    expect(evaluationAPasser(p, "finale", h.jour())).not.toBeNull();
    expect(zoneDuJour(g, p, h.jour())).toEqual({ type: "soleil", index: g.soleils.length - 1 });
    expect(g.soleils[g.soleils.length - 1]!.objectif).toBe(true);
  });

  it("parcours terminé, évaluation passée : toujours l'objectif", () => {
    const { p, jour } = termineEtEvalue();
    expect(evaluationAPasser(p, "finale", jour)).toBeNull();
    const g = galaxie(p, jour);
    expect(g.enCours).toBeNull();
    expect(zoneDuJour(g, p, jour)).toEqual({ type: "soleil", index: g.soleils.length - 1 });
  });
});

describe("S1 – memeZone", () => {
  it("vrai pour le même astre, faux sinon, faux avec null", () => {
    expect(memeZone({ type: "planete", index: 2 }, { type: "planete", index: 2 })).toBe(true);
    expect(memeZone({ type: "planete", index: 2 }, { type: "planete", index: 3 })).toBe(false);
    expect(memeZone({ type: "planete", index: 2 }, { type: "soleil", index: 2 })).toBe(false);
    expect(memeZone(null, { type: "soleil", index: 0 })).toBe(false);
    expect(memeZone({ type: "soleil", index: 0 }, null)).toBe(false);
    expect(memeZone(null, null)).toBe(false);
  });
});

describe("S1 – actifCeJour et etatDuJour", () => {
  it("au départ : la séance attend", () => {
    const p = depart();
    expect(actifCeJour(p, JOUR)).toBe(false);
    expect(etatDuJour(p, JOUR, null)).toBe("attend");
  });

  it("séance déclarée le jour même : faite", () => {
    const p = ok(avancer(depart(), `${JOUR}T08:30`));
    expect(actifCeJour(p, JOUR)).toBe(true);
    expect(etatDuJour(p, JOUR, null)).toBe("faite");
    // Faite l'emporte sur un report du même jour.
    expect(etatDuJour(p, JOUR, JOUR)).toBe("faite");
  });

  it("séance déclarée la veille : la séance du jour attend de nouveau", () => {
    const p = ok(avancer(depart(), `${JOUR}T21:30`));
    const demain = ajouterJours(JOUR, 1);
    expect(actifCeJour(p, demain)).toBe(false);
    expect(etatDuJour(p, demain, null)).toBe("attend");
  });

  it("épreuve passée le jour même : faite aussi", () => {
    const h = horloge();
    let p = finirSeances(depart(), h);
    const quand = `${ajouterJours(h.jour(), 1)}T10:00`;
    p = { ...p, suivi: reussir(p.suivi, quand) };
    expect(actifCeJour(p, ajouterJours(h.jour(), 1))).toBe(true);
  });

  it("évaluation de départ passée le jour même : la séance attend toujours", () => {
    let p = depart();
    p = ok(passer(p, `${JOUR}T10:00`, "depart", justes(p, "depart"))).parcours;
    expect(actifCeJour(p, JOUR)).toBe(false);
    expect(etatDuJour(p, JOUR, null)).toBe("attend");
  });

  it("« Pas aujourd'hui » répondu aujourd'hui : reportée", () => {
    expect(etatDuJour(depart(), JOUR, JOUR)).toBe("reportee");
  });

  it("report de la veille : la séance attend", () => {
    expect(etatDuJour(depart(), JOUR, HIER)).toBe("attend");
  });
});

describe("S1 – indices", () => {
  it("la séance attend : le halo pulse, l'étiquette invite à toucher la planète", () => {
    expect(indices("attend", false)).toEqual({ pulse: true, etiquette: "Touche ta planète" });
  });

  it("registre sobre : « Touche ta place »", () => {
    expect(indices("attend", true)).toEqual({ pulse: true, etiquette: "Touche ta place" });
  });

  it("faite ou reportée : halo immobile, plus d'étiquette", () => {
    for (const e of ["faite", "reportee"] as const) {
      for (const sobre of [false, true]) expect(indices(e, sobre)).toEqual({ pulse: false, etiquette: null });
    }
  });
});

describe("S1 – bulleCompagnon", () => {
  it("après « C'est fait » : « Séance notée. »", () => {
    expect(bulleCompagnon("peu importe", "fait")).toBe("Séance notée.");
  });

  it("après « Pas aujourd'hui » : « À demain. »", () => {
    expect(bulleCompagnon("peu importe", "reporte")).toBe("À demain.");
  });

  it("sinon la phrase de situation, avec une majuscule", () => {
    expect(bulleCompagnon("tu es dans le rythme prévu.", null)).toBe("Tu es dans le rythme prévu.");
    expect(bulleCompagnon("Déjà en capitale.", null)).toBe("Déjà en capitale.");
  });

  it("situation « ensemble » : « <nom> et toi avancez ensemble. », jamais « Vous avancez »", () => {
    const p = depart();
    const vue = vueDuJour(p, JOUR);
    expect(vue.etat.situation).toBe("ensemble");
    const nom = compagnonDe(p).nom;
    expect(vue.situation).toBe(`${nom} et toi avancez ensemble.`);
    expect(bulleCompagnon(vue.situation, null)).toBe(`${nom} et toi avancez ensemble.`);
    expect(vue.situation).not.toMatch(/Vous avancez/i);
  });
});

describe("S1 – feuilleDuJour", () => {
  it("au départ : la séance du jour, sa durée, son titre ; on peut la déclarer", () => {
    const p = depart();
    const vue = vueDuJour(p, JOUR);
    const f = feuilleDuJour(p, vue, JOUR);
    expect(f.type).toBe("seance");
    if (f.type !== "seance") return;
    expect(f.surtitre).toBe(`Séance du jour · ${vue.prochaineSeance!.duree} min`);
    expect(f.surtitre).toMatch(/^Séance du jour · \d+ min$/);
    expect(f.titre).toBe(vue.prochaineSeance!.titre);
    expect(f.url).toBe(vue.prochaineSeance!.url);
    expect(f.peutDeclarer).toBe(true);
  });

  it("épreuve due : une action vers /epreuve, avec le surtitre du jalon", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    const f = feuilleDuJour(p, vueDuJour(p, h.jour()), h.jour());
    const e = contenuEpreuve(p, h.jour())!;
    expect(f).toEqual({ type: "action", surtitre: "Épreuve · jalon 1", titre: e.titre, ligne: e.ligne, bouton: "Passer l’épreuve", route: "/epreuve" });
  });

  it("parcours terminé, évaluation finale à passer : l'évaluation finale d'abord", () => {
    const h = horloge();
    const p = acquerir(depart(), h);
    const jour = h.jour();
    const f = feuilleDuJour(p, vueDuJour(p, jour), jour);
    const n = questionsEvaluation(p.suivi, "finale").length;
    expect(f).toEqual({
      type: "action",
      surtitre: "Évaluation finale",
      titre: `${n} questions`,
      ligne: null,
      bouton: "Commencer",
      route: routeEvaluation("finale"),
    });
  });

  it("parcours terminé, évaluation passée : « Voir mon bilan », l'objectif en titre", () => {
    const { p, jour } = termineEtEvalue();
    const vue = vueDuJour(p, jour);
    const f = feuilleDuJour(p, vue, jour);
    expect(f.type).toBe("action");
    if (f.type !== "action") return;
    expect(f.surtitre).toBe("Parcours terminé");
    expect(f.titre).toBe(vue.objectif);
    expect(f.titre).toBe(p.suivi.plan.objectif);
    expect(f.bouton).toBe("Voir mon bilan");
    expect(f.route.startsWith("/bilan")).toBe(true);
  });
});

describe("S1 – lignesASavoir", () => {
  it("au départ : l'évaluation de départ, facultative", () => {
    const l = lignesASavoir(depart(), JOUR);
    expect(l.map((x) => x.id)).toEqual(["evaluation_depart"]);
    expect(l[0]!.phrase.startsWith("Facultatif : ")).toBe(true);
    expect(l[0]!.phrase).toMatch(/^Facultatif : un point de départ en \d+ questions\.$/);
    expect([l[0]!.lien, l[0]!.route, l[0]!.puce]).toEqual(["Faire l’évaluation", routeEvaluation("depart"), "lueur"]);
  });

  it("plan qui glisse : la replanification passe devant l'évaluation de départ", () => {
    const p = depart();
    expect(evaluationAPasser(p, "depart", RETARD)).not.toBeNull();
    const l = lignesASavoir(p, RETARD);
    expect(l.map((x) => x.id)).toEqual(["replanification"]);
    expect([l[0]!.lien, l[0]!.puce]).toEqual(["Revoir le plan", "alerte"]);
  });

  it("révisions dues : en première ligne, « n notions à réviser. »", () => {
    const { p, jour } = revisionsDues();
    const n = dues(p, jour).length;
    expect(n).toBeGreaterThan(0);
    const l = lignesASavoir(p, jour);
    expect(l[0]!.id).toBe("revisions");
    expect(l[0]!.phrase).toBe(`${n} notion${n > 1 ? "s" : ""} à réviser.`);
    expect([l[0]!.lien, l[0]!.route, l[0]!.puce]).toEqual(["Réviser", "/revision", "lueur"]);
  });

  it("révisions dues et plan qui glisse : deux lignes, les révisions d'abord", () => {
    const { p, jour } = revisionsDues();
    // Beaucoup plus tard sans aucune séance : le plan glisse forcément, les révisions restent dues.
    const tard = ajouterJours(jour, 30);
    expect(dues(p, tard).length).toBeGreaterThan(0);
    expect(lignesASavoir(p, tard).map((x) => x.id)).toEqual(["revisions", "replanification"]);
  });

  it("nouveau bilan de compétence : une ligne « Voir le bilan »", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    const l = lignesASavoir(p, h.jour());
    const b = l.find((x) => x.id === "bilan")!;
    expect(b).toBeDefined();
    expect([b.lien, b.puce]).toEqual(["Voir le bilan", "lueur"]);
    expect(b.route).toContain("/bilan");
  });

  it("jamais plus de deux lignes, et une seule parmi plan qui glisse, bilan et évaluation de départ", () => {
    const h = horloge();
    let p = depart();
    const verifier = (q: Parcours, jour: DateJour) => {
      for (const j of [jour, ajouterJours(jour, 1), ajouterJours(jour, 10), ajouterJours(jour, 40)]) {
        const l = lignesASavoir(q, j);
        expect(l.length).toBeLessThanOrEqual(LIGNES_A_SAVOIR_MAX);
        expect(l.filter((x) => x.id !== "revisions").length).toBeLessThanOrEqual(1);
        const rev = l.findIndex((x) => x.id === "revisions");
        expect(rev === -1 || rev === 0).toBe(true);
      }
    };
    verifier(p, JOUR);
    for (let garde = 0; garde < 500 && !calculerEtat(p.suivi, h.jour()).termine; garde++) {
      if (vueDuJour(p, h.jour()).peutAvancer) p = ok(avancer(p, h.suivant()));
      else p = { ...p, suivi: reussir(p.suivi, h.suivant()) };
      verifier(p, h.jour());
    }
    expect(calculerEtat(p.suivi, h.jour()).termine).toBe(true);
  });
});

describe("S1 – feuilleAstre", () => {
  it("planète faite : « Étape n · faite », « Jalon validé. »", () => {
    const h = horloge();
    let p = finirSeances(depart(), h);
    p = { ...p, suivi: reussir(p.suivi, h.suivant()) };
    const g = galaxie(p, h.jour());
    expect(g.planetes[0]!.etat).toBe("acquise");
    expect(feuilleAstre(g, { type: "planete", index: 0 }, p.suivi.plan.objectif)).toEqual({
      surtitre: "Étape 1 · faite",
      titre: g.planetes[0]!.titre,
      lignes: ["Jalon validé."],
      bilan: null,
    });
  });

  it("planète à venir : le nombre de séances", () => {
    const p = depart();
    const g = galaxie(p, JOUR);
    const pl = g.planetes[1]!;
    expect(pl.etat).toBe("a_venir");
    const f = feuilleAstre(g, { type: "planete", index: 1 }, p.suivi.plan.objectif)!;
    expect(f.surtitre).toBe("Étape 2 · à venir");
    expect(f.titre).toBe(pl.titre);
    expect(f.lignes).toEqual([`${pl.seancesTotal} séance${pl.seancesTotal > 1 ? "s" : ""}.`]);
    expect(f.bilan).toBeNull();
  });

  it("planète en cours : séances faites sur le total", () => {
    const h = horloge();
    const p = ok(avancer(depart(), h.suivant()));
    const g = galaxie(p, h.jour());
    const f = feuilleAstre(g, { type: "planete", index: 0 }, p.suivi.plan.objectif)!;
    expect(f.surtitre).toBe("Étape 1 · en cours");
    expect(f.lignes).toEqual([`1 séance faite sur ${g.planetes[0]!.seancesTotal}.`]);
  });

  it("compétence à venir : « Compétence · à venir », « n étapes à parcourir. »", () => {
    const p = depart();
    const g = galaxie(p, JOUR);
    const s = g.soleils[1]!;
    expect([s.etat, s.objectif]).toEqual(["a_venir", false]);
    const f = feuilleAstre(g, { type: "soleil", index: 1 }, p.suivi.plan.objectif)!;
    expect(f.surtitre).toBe("Compétence · à venir");
    expect(f.titre).toBe(s.titre);
    expect(f.lignes).toEqual([`${s.etapesTotal} étape${s.etapesTotal > 1 ? "s" : ""} à parcourir.`]);
    expect(f.bilan).toBeNull();
  });

  it("compétence acquise : son bilan", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    const g = galaxie(p, h.jour());
    expect(g.soleils[0]!.etat).toBe("acquise");
    const f = feuilleAstre(g, { type: "soleil", index: 0 }, p.suivi.plan.objectif)!;
    expect(f.surtitre).toBe("Compétence acquise");
    expect(f.titre).toBe(g.soleils[0]!.titre);
    expect(f.bilan).toBe("/bilan?competence=0");
  });

  it("objectif : « Ton objectif », l'objectif du plan en titre, une ligne d'état", () => {
    const p = depart();
    const g = galaxie(p, JOUR);
    const i = g.soleils.length - 1;
    const f = feuilleAstre(g, { type: "soleil", index: i }, p.suivi.plan.objectif)!;
    expect(f.surtitre).toBe("Ton objectif");
    expect(f.titre).toBe(p.suivi.plan.objectif);
    expect(f.lignes).toHaveLength(1);
    expect(f.bilan).toBeNull();
  });

  it("objectif atteint : « Atteint. » et son bilan", () => {
    const { p, jour } = termineEtEvalue();
    const g = galaxie(p, jour);
    const i = g.soleils.length - 1;
    const f = feuilleAstre(g, { type: "soleil", index: i }, p.suivi.plan.objectif)!;
    expect(f.lignes).toEqual(["Atteint."]);
    expect(f.bilan).toBe(`/bilan?competence=${i}`);
  });

  it("index hors de la carte : null", () => {
    const p = depart();
    const g = galaxie(p, JOUR);
    const objectif = p.suivi.plan.objectif;
    expect(feuilleAstre(g, { type: "planete", index: g.planetes.length }, objectif)).toBeNull();
    expect(feuilleAstre(g, { type: "soleil", index: g.soleils.length }, objectif)).toBeNull();
    expect(feuilleAstre(g, { type: "planete", index: -1 }, objectif)).toBeNull();
  });
});

describe("S1 – enTeteParcours", () => {
  it("au départ : « 0 séance sur N. », sans date projetée (pas encore de rythme)", () => {
    const vue = vueDuJour(depart(), JOUR);
    expect(vue.etat.dateProjetee).toBeNull();
    expect(enTeteParcours(vue, JOUR).lignes).toEqual([`0 séance sur ${vue.etat.totalSeances}.`]);
  });

  it("avec un rythme : deuxième ligne « Arrivée prévue le … », sans le jour de la semaine", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 2);
    const jour = h.jour();
    const vue = vueDuJour(p, jour);
    expect(vue.etat.dateProjetee).not.toBeNull();
    const { lignes } = enTeteParcours(vue, jour);
    expect(lignes).toHaveLength(2);
    expect(lignes[0]).toBe(`${vue.etat.seancesUtilisateur} séances sur ${vue.etat.totalSeances}.`);
    expect(lignes[1]!.startsWith("Arrivée prévue le ")).toBe(true);
    // « 13 avril » (avec l'année si elle change), jamais « mardi 13 avril ».
    expect(lignes[1]).toMatch(/^Arrivée prévue le \d{1,2} [a-zéû]+( \d{4})?\.$/);
    expect(lignes[1]).toBe(`Arrivée prévue le ${jourEnLong(vue.etat.dateProjetee!, jour).split(" ").slice(1).join(" ")}.`);
  });

  it("au pluriel après deux séances", () => {
    const h = horloge();
    let p = ok(avancer(depart(), h.suivant()));
    p = ok(avancer(p, h.suivant()));
    const vue = vueDuJour(p, h.jour());
    expect(enTeteParcours(vue, h.jour()).lignes[0]).toBe(`2 séances sur ${vue.etat.totalSeances}.`);
  });

  it("sans date projetée : une seule ligne", () => {
    const vue = vueDuJour(depart(), JOUR);
    const sans = { ...vue, etat: { ...vue.etat, dateProjetee: null } };
    expect(enTeteParcours(sans, JOUR).lignes).toEqual([`0 séance sur ${vue.etat.totalSeances}.`]);
  });
});
