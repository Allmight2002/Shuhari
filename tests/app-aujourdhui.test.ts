import { describe, expect, it } from "vitest";
import {
  ONGLETS,
  PASTILLES_MAX,
  REGLES_CARTES,
  capitale,
  choisirCartes,
  compagnonDuJour,
  contenuBilan,
  contenuEpreuve,
  contenuEvaluationDepart,
  contenuEvaluationFinale,
  contenuReplanification,
  contenuSeance,
  contenuTermine,
  disposition,
  entreesPlus,
  jourEnLong,
  messagesAVenir,
  ouEnEs,
  phrasePlanQuiGlisse,
  textePastilleRevisions,
  type IdCarte,
  type Place,
  type RegleCarte,
} from "../app/src/logique/aujourdhui";
import { passer } from "../app/src/logique/evaluation";
import { MENU } from "../app/src/menu";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import {
  ajouterJours,
  calculerEtat,
  indexerEtapes,
  questionsEvaluation,
  rythmeNecessaire,
  type DateJour,
  type Instant,
  type MomentEvaluation,
  type Reglages,
} from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Écran Aujourd'hui (lot V3, docs/spec-visuel.md, section 10.1) : choix d'une carte
 * principale, d'au plus une carte de contexte et d'au plus deux pastilles, par priorité ;
 * contenus des cartes ; chiffres qui partent vers Bilans. Plan Python fictif du dépôt.
 */

const JOUR = "2026-12-17";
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

/** Les identifiants choisis, place par place. */
function choix(p: Parcours, jour: DateJour) {
  const s = choisirCartes(Object.values(REGLES_CARTES), p, jour);
  return { principale: s.principale?.id ?? null, contexte: s.contexte?.id ?? null, pastilles: s.pastilles.map((c) => c.id) };
}

describe("AJ1 · registre des cartes", () => {
  it("chaque carte a sa place et un rang unique dans sa place", () => {
    const attendu: Record<IdCarte, [Place, number]> = {
      evaluation_finale: ["principale", 1],
      termine: ["principale", 2],
      epreuve: ["principale", 3],
      seance: ["principale", 4],
      replanification: ["contexte", 1],
      bilan: ["contexte", 2],
      evaluation_depart: ["contexte", 3],
      revisions: ["pastille", 1],
    };
    for (const [id, [place, rang]] of Object.entries(attendu)) {
      const r = REGLES_CARTES[id as IdCarte];
      expect(r.id).toBe(id);
      expect([r.place, r.rang]).toEqual([place, rang]);
    }
    for (const place of ["principale", "contexte", "pastille"] as const) {
      const rangs = Object.values(REGLES_CARTES)
        .filter((r) => r.place === place)
        .map((r) => r.rang);
      expect(new Set(rangs).size).toBe(rangs.length);
    }
  });

  it("la carte de séance est toujours visible : il y a toujours une carte principale", () => {
    expect(REGLES_CARTES.seance.visible(depart(), JOUR)).toBe(true);
    expect(REGLES_CARTES.seance.visible(depart(), RETARD)).toBe(true);
  });
});

describe("AJ2 · priorité, prédicats fictifs (toutes les combinaisons)", () => {
  /** Une règle dont la visibilité est fixée d'avance. */
  const regle = (id: string, place: Place, rang: number, visible: boolean) => ({ id, place, rang, visible: () => visible });
  const parcours = depart();

  /** Toutes les combinaisons de visibilité de `n` règles. */
  const combinaisons = (n: number) => Array.from({ length: 2 ** n }, (_, m) => Array.from({ length: n }, (_, i) => Boolean(m & (1 << i))));

  it("principale : la première visible par rang l'emporte, quel que soit l'ordre du registre", () => {
    for (const vis of combinaisons(4)) {
      const regles = ["a", "b", "c", "d"].map((id, i) => regle(id, "principale", i + 1, vis[i]!)).reverse();
      const attendu = ["a", "b", "c", "d"].find((_, i) => vis[i]) ?? null;
      expect(choisirCartes(regles, parcours, JOUR).principale?.id ?? null).toBe(attendu);
    }
  });

  it("contexte : une seule au plus, la première visible par rang", () => {
    for (const vis of combinaisons(3)) {
      const regles = ["a", "b", "c"].map((id, i) => regle(id, "contexte", i + 1, vis[i]!));
      const s = choisirCartes(regles, parcours, JOUR);
      expect(s.contexte?.id ?? null).toBe(["a", "b", "c"].find((_, i) => vis[i]) ?? null);
      expect(s.principale).toBeNull();
    }
  });

  it(`pastilles : ${PASTILLES_MAX} au plus, par rang`, () => {
    const regles = ["a", "b", "c"].map((id, i) => regle(id, "pastille", 3 - i, true));
    expect(choisirCartes(regles, parcours, JOUR).pastilles.map((r) => r.id)).toEqual(["c", "b"]);
  });

  it("les places ne se mélangent pas", () => {
    const regles: Pick<RegleCarte, "place" | "rang" | "visible">[] = [
      regle("p", "principale", 9, true),
      regle("c", "contexte", 1, true),
      regle("x", "pastille", 1, true),
    ];
    const s = choisirCartes(regles as ReturnType<typeof regle>[], parcours, JOUR);
    expect([s.principale?.id, s.contexte?.id, s.pastilles.map((r) => r.id)]).toEqual(["p", "c", ["x"]]);
  });
});

describe("AJ3 · carte principale, ligne par ligne (tableau de la section 10.1)", () => {
  it("« Sinon » : prochaine séance, au premier jour", () => {
    const p = depart();
    expect(choix(p, JOUR).principale).toBe("seance");
    const c = contenuSeance(vueDuJour(p, JOUR));
    expect(c.surtitre).toBe("Prochaine séance");
    expect(c.titre.length).toBeGreaterThan(0);
    expect(c.details).toMatch(/^\d+ min · étape \d+ sur \d+$/);
  });

  it("« Épreuve due » : épreuve du jalon, avant la séance", () => {
    const h = horloge();
    const p = finirSeances(depart(), h);
    expect(choix(p, h.jour()).principale).toBe("epreuve");
    const c = contenuEpreuve(p, h.jour())!;
    expect(c.surtitre).toBe("Épreuve · jalon 1");
    expect(c.ligne).toContain(" · ");
    expect(c.bouton).toBe("Passer l’épreuve");
  });

  it("« Parcours terminé, évaluation finale disponible » : avant tout le reste", () => {
    const h = horloge();
    const p = acquerir(depart(), h);
    const jour = h.jour();
    expect(calculerEtat(p.suivi, jour).termine).toBe(true);
    // « termine » est aussi visible : le rang décide.
    expect(REGLES_CARTES.termine.visible(p, jour)).toBe(true);
    expect(choix(p, jour).principale).toBe("evaluation_finale");
    const c = contenuEvaluationFinale(p, jour)!;
    expect(c.bouton).toBe("Commencer");
    expect(c.titre).toBe("Évaluation finale");
  });

  it("« Parcours terminé, évaluation passée » : voir le bilan", () => {
    const h = horloge();
    let p = acquerir(depart(), h);
    p = ok(passer(p, h.suivant(), "finale", justes(p, "finale"))).parcours;
    expect(choix(p, h.jour()).principale).toBe("termine");
    expect(contenuEvaluationFinale(p, h.jour())).toBeNull();
    const c = contenuTermine();
    expect([c.titre, c.bouton]).toEqual(["Parcours terminé", "Voir le bilan"]);
  });
});

describe("AJ4 · carte de contexte, ligne par ligne (tableau de la section 10.1)", () => {
  it("« Évaluation de départ disponible » : facultative, au premier jour", () => {
    const p = depart();
    expect(choix(p, JOUR).contexte).toBe("evaluation_depart");
    const c = contenuEvaluationDepart(p, JOUR)!;
    expect([c.surtitre, c.puce, c.lien]).toEqual(["Facultatif", "lueur", "Faire l’évaluation"]);
    expect(c.phrase).toBe(`Un point de départ en ${questionsEvaluation(p.suivi, "depart").length} questions.`);
  });

  it("aucune carte de contexte une fois la première séance faite (et rien d'autre à montrer)", () => {
    const h = horloge();
    const p = ok(avancer(depart(), h.suivant()));
    expect(choix(p, h.jour()).contexte).toBeNull();
  });

  it("« Replanification proposée » : passe devant l'évaluation de départ", () => {
    const p = depart();
    expect(REGLES_CARTES.evaluation_depart.visible(p, RETARD)).toBe(true);
    expect(choix(p, RETARD).contexte).toBe("replanification");
    const c = contenuReplanification(p, RETARD)!;
    expect([c.surtitre, c.puce, c.lien]).toEqual(["Le plan glisse", "alerte", "Revoir le plan"]);
  });

  it("« Nouveau bilan de compétence » : soleil atteint, la compétence nommée", () => {
    const h = horloge();
    const p = acquerir(depart(), h, 1);
    const jour = h.jour();
    expect(choix(p, jour).contexte).toBe("bilan");
    const c = contenuBilan(p, jour)!;
    expect([c.surtitre, c.puce, c.lien]).toEqual(["Soleil atteint", "lueur", "Voir le bilan"]);
    expect(c.phrase).toBe(`Tu maîtrises : ${p.suivi.plan.competences[0]!.titre}.`);
  });

  it("disposition du compagnon : large sans contexte, compacte avec", () => {
    const p = depart();
    expect(disposition(choisirCartes(Object.values(REGLES_CARTES), p, JOUR))).toBe("compacte");
    const h = horloge();
    const q = ok(avancer(p, h.suivant()));
    expect(disposition(choisirCartes(Object.values(REGLES_CARTES), q, h.jour()))).toBe("large");
  });
});

describe("AJ5 · phrase du plan qui glisse (écart A10 n° 3)", () => {
  it("échéance souple : un rythme et un mois, pas une date lointaine", () => {
    const p = depart();
    const phrase = phrasePlanQuiGlisse(p.suivi, RETARD);
    const n = rythmeNecessaire(p.suivi, RETARD);
    if (n?.tenable) {
      expect(phrase).toMatch(/^\d+ séances? par semaine (suffit|suffisent) pour arriver en [a-zéû]+( \d{4})?\.$/);
      expect(phrase).not.toMatch(/\d{1,2} [a-zéû]+ \d{4}/);
    } else expect(phrase).toBe("Décaler les dates te permet de garder ton rythme.");
  });

  it("date fixe intenable : la phrase le dit", () => {
    const p = depart();
    const serre = { ...p.suivi, plan: { ...p.suivi.plan, echeance: "fixe" as const, date_cible: ajouterJours(RETARD, 3) } };
    expect(phrasePlanQuiGlisse(serre, RETARD)).toBe("La date fixée ne peut plus être tenue.");
  });
});

describe("AJ6 · pastilles", () => {
  it("révisions dues : « n notions à réviser », sinon rien", () => {
    expect(textePastilleRevisions(depart(), JOUR)).toBeNull();
    expect(choix(depart(), JOUR).pastilles).toEqual([]);
    // Étapes 1 et 2 validées : leurs notions sont dues le lendemain.
    let p = depart();
    let jour = JOUR;
    for (const e of indexerEtapes(p.suivi.plan).slice(0, 2)) {
      for (let i = e.debut; i < e.fin; i += 1) {
        p = ok(avancer(p, `${jour}T19:00`));
        jour = ajouterJours(jour, 1);
      }
      p = { ...p, suivi: reussir(p.suivi, `${ajouterJours(jour, -1)}T20:00`) };
    }
    const texte = textePastilleRevisions(p, jour);
    expect(texte).toMatch(/^\d+ notions? à réviser$/);
    expect(choix(p, jour).pastilles).toEqual(["revisions"]);
  });
});

describe("AJ7 · en-tête et compagnon", () => {
  it("la date en clair, avec l'année seulement si elle change", () => {
    expect(capitale(jourEnLong("2026-12-17"))).toBe("Jeudi 17 décembre");
    expect(jourEnLong("2027-01-05", "2026-12-17")).toBe("mardi 5 janvier 2027");
  });

  it("progression « Séance x sur y » et registre sobre sans palier", () => {
    const p = depart();
    const c = compagnonDuJour(p, vueDuJour(p, JOUR));
    expect(c.progression.legende).toMatch(/^Séance \d+ sur \d+$/);
    expect(c.progression.valeur).toBeLessThanOrEqual(c.progression.max);
    const sobre = depart({ registre: "sobre" });
    expect(ouEnEs(sobre, JOUR).palier).toBeNull();
    expect(ouEnEs(p, JOUR).palier ?? "").toMatch(/^Palier [1-5] sur 5$|^$/);
  });
});

describe("AJ8 · ce qui quitte Aujourd'hui", () => {
  it("« Où tu en es » : trois lignes au plus, séances et jalons", () => {
    const h = horloge();
    const p = ok(avancer(depart(), h.suivant()));
    const o = ouEnEs(p, h.jour());
    expect(o.lignes.length).toBeGreaterThanOrEqual(2);
    expect(o.lignes.length).toBeLessThanOrEqual(3);
    expect(o.lignes[0]).toMatch(/^1 séance faite sur \d+/);
    expect(o.lignes[1]).toMatch(/^0 jalon validé sur \d+\.$/);
  });

  it("messages à venir : jour en clair et heure", () => {
    const p = depart();
    const m = messagesAVenir(p, JOUR);
    expect(m.length).toBe(p.file.length);
    for (const x of m) expect(x.quand).toMatch(/^[a-z]+ \d{1,2} [a-zéû]+( \d{4})? à \d{2}:\d{2}$/);
  });
});

describe("AJ9 · navigation", () => {
  it("trois onglets, routes publiques inchangées", () => {
    expect(ONGLETS.map((o) => [o.cle, o.route])).toEqual([
      ["index", "/"],
      ["galaxie", "/galaxie"],
      ["bilan", "/bilan"],
    ]);
  });

  it("section « Plus » : les entrées du menu hors onglets", () => {
    expect(entreesPlus(MENU).map((e) => e.route)).toEqual(["/sauvegarde", "/bloque", "/changer-parcours"]);
  });
});
