import { describe, expect, it } from "vitest";
import { type Plan, validerCatalogue, validerPlan, validerPlanAvecCatalogue } from "../src/index.js";
import { catalogueDonnees, catalogueTest, copie, planDonnees, planTest } from "./outils.js";

const catalogue = catalogueTest();

/** Applique une modification à une copie du plan de test et renvoie les erreurs de validation. */
function erreurs(modifier: (p: Record<string, any>) => void): string[] {
  const p = copie(planTest()) as unknown as Record<string, any>;
  modifier(p);
  const r = validerPlanAvecCatalogue(p, catalogue);
  return r.ok ? [] : r.erreur;
}

function attendreErreur(modifier: (p: Record<string, any>) => void, chemin: string, extrait?: string) {
  const liste = erreurs(modifier);
  const trouvee = liste.find((e) => e.startsWith(`${chemin} :`) && (extrait === undefined || e.includes(extrait)));
  expect(trouvee, `erreur attendue sur ${chemin}, reçu : ${JSON.stringify(liste)}`).toBeDefined();
}

describe("V1 · données du dépôt", () => {
  it("le catalogue Python est valide", () => {
    const r = validerCatalogue(catalogueDonnees());
    expect(r.ok ? [] : r.erreur).toEqual([]);
  });

  it("le plan écrit à la main est valide contre le catalogue", () => {
    const cat = validerCatalogue(catalogueDonnees());
    if (!cat.ok) throw new Error("catalogue invalide");
    const r = validerPlanAvecCatalogue(planDonnees(), cat.valeur);
    expect(r.ok ? [] : r.erreur).toEqual([]);
  });

  it("le plan de test est valide", () => {
    expect(erreurs(() => {})).toEqual([]);
  });
});

describe("V2 · en-tête du plan", () => {
  it("refuse ce qui n'est pas un objet", () => {
    for (const v of [null, [], "plan", 3]) {
      expect(validerPlan(v, new Set())).toEqual({ ok: false, erreur: ["plan : objet attendu"] });
    }
  });

  it("exige la version de format 1", () => {
    attendreErreur((p) => (p.version_format = 2), "plan.version_format");
  });

  it("exige un objectif non vide", () => {
    attendreErreur((p) => (p.objectif = "  "), "plan.objectif");
  });

  it("exige une date visée valide", () => {
    attendreErreur((p) => (p.date_cible = "2027-02-30"), "plan.date_cible");
  });

  it("exige un rythme entier entre 1 et 14 séances par semaine", () => {
    attendreErreur((p) => (p.rythme.seances_par_semaine = 0), "plan.rythme.seances_par_semaine");
    attendreErreur((p) => (p.rythme.seances_par_semaine = 15), "plan.rythme.seances_par_semaine");
    attendreErreur((p) => (p.rythme.seances_par_semaine = 2.5), "plan.rythme.seances_par_semaine");
    expect(erreurs((p) => (p.rythme.seances_par_semaine = 14))).toEqual([]);
  });
});

describe("V3 · listes non vides", () => {
  it("refuse un plan sans compétence", () => {
    attendreErreur((p) => (p.competences = []), "plan.competences");
  });
  it("refuse une compétence sans étape ni capacité", () => {
    attendreErreur((p) => (p.competences[0].etapes = []), "competences[0].etapes");
    attendreErreur((p) => (p.competences[0].capacites = []), "competences[0].capacites");
  });
  it("refuse une étape sans notion ni séance", () => {
    attendreErreur((p) => (p.competences[0].etapes[0].notions = []), "competences[0].etapes[0].notions");
    attendreErreur((p) => (p.competences[0].etapes[0].seances = []), "competences[0].etapes[0].seances");
  });
});

describe("V4 · séances", () => {
  it("exige une durée entière entre 1 et 240 minutes", () => {
    const chemin = "competences[0].etapes[0].seances[1].duree_min";
    attendreErreur((p) => (p.competences[0].etapes[0].seances[1].duree_min = 0), chemin);
    attendreErreur((p) => (p.competences[0].etapes[0].seances[1].duree_min = 241), chemin);
  });
  it("refuse une ressource absente du catalogue : l'IA n'invente aucun lien", () => {
    attendreErreur(
      (p) => (p.competences[1].etapes[0].seances[0].ressource = "lien-invente"),
      "competences[1].etapes[0].seances[0].ressource",
      "identifiant inconnu",
    );
  });
  it("lot J8 : une séance sans ressource est acceptée, même avec un catalogue vide", () => {
    expect(erreurs((p) => delete p.competences[0].etapes[0].seances[0].ressource)).toEqual([]);
    const sans = copie(planTest()) as unknown as Record<string, any>;
    for (const c of sans.competences) for (const e of c.etapes) for (const x of e.seances) delete x.ressource;
    expect(validerPlanAvecCatalogue(sans, [])).toEqual({ ok: true, valeur: sans });
  });
  it("lot J8 : une ressource présente mais vide ou d'un autre type reste refusée", () => {
    attendreErreur((p) => (p.competences[0].etapes[0].seances[0].ressource = ""), "competences[0].etapes[0].seances[0].ressource", "identifiant du catalogue attendu");
    attendreErreur((p) => (p.competences[0].etapes[0].seances[0].ressource = 3), "competences[0].etapes[0].seances[0].ressource", "identifiant du catalogue attendu");
    attendreErreur((p) => (p.competences[0].etapes[0].seances[0].ressource = null), "competences[0].etapes[0].seances[0].ressource", "identifiant du catalogue attendu");
  });
  it("exige un titre de séance", () => {
    attendreErreur((p) => (p.competences[0].etapes[0].seances[0].titre = ""), "competences[0].etapes[0].seances[0].titre");
  });
});

describe("V5 · dates des jalons", () => {
  it("exige des jalons strictement croissants, y compris d'une compétence à l'autre", () => {
    attendreErreur(
      (p) => (p.competences[0].etapes[1].jalon.date = "2027-01-05"),
      "competences[0].etapes[1].jalon.date",
      "jalon précédent",
    );
    attendreErreur(
      (p) => (p.competences[1].etapes[0].jalon.date = "2027-01-10"),
      "competences[1].etapes[0].jalon.date",
      "jalon précédent",
    );
  });
  it("refuse un jalon après la date visée", () => {
    attendreErreur((p) => (p.date_cible = "2027-01-20"), "competences[1].etapes[1].jalon.date", "date visée");
  });
  it("refuse une date de jalon invalide", () => {
    attendreErreur((p) => (p.competences[0].etapes[0].jalon.date = "demain"), "competences[0].etapes[0].jalon.date");
  });
});

describe("V6 · épreuves", () => {
  const chemin = "competences[0].etapes[1].jalon.epreuve";
  it("exige un type connu", () => {
    attendreErreur((p) => (p.competences[0].etapes[1].jalon.epreuve.type = "oral"), `${chemin}.type`);
  });
  it("exige une consigne et un critère de réussite fixés à l'avance", () => {
    attendreErreur((p) => delete p.competences[0].etapes[1].jalon.epreuve.consigne, `${chemin}.consigne`);
    attendreErreur((p) => (p.competences[0].etapes[1].jalon.epreuve.critere_reussite = ""), `${chemin}.critere_reussite`);
  });
});

describe("V7 · quiz", () => {
  const ep = "competences[0].etapes[0].jalon.epreuve";
  it("exige des questions", () => {
    attendreErreur((p) => (p.competences[0].etapes[0].jalon.epreuve.questions = []), `${ep}.questions`);
  });
  it("chaque question vérifie une notion de son étape", () => {
    attendreErreur(
      (p) => (p.competences[0].etapes[0].jalon.epreuve.questions[2].notion = "boucles"),
      `${ep}.questions[2].notion`,
    );
  });
  it("au moins deux choix, et une réponse qui désigne l'un d'eux", () => {
    attendreErreur((p) => (p.competences[0].etapes[0].jalon.epreuve.questions[0].choix = ["seul"]), `${ep}.questions[0].choix`);
    attendreErreur((p) => (p.competences[0].etapes[0].jalon.epreuve.questions[0].reponse = 3), `${ep}.questions[0].reponse`);
    attendreErreur((p) => (p.competences[0].etapes[0].jalon.epreuve.questions[0].reponse = -1), `${ep}.questions[0].reponse`);
  });
  it("le seuil, s'il est donné, est compris entre 0 exclu et 1", () => {
    attendreErreur((p) => (p.competences[0].etapes[0].jalon.epreuve.seuil = 0), `${ep}.seuil`);
    attendreErreur((p) => (p.competences[0].etapes[0].jalon.epreuve.seuil = 1.2), `${ep}.seuil`);
    expect(erreurs((p) => (p.competences[0].etapes[0].jalon.epreuve.seuil = 1))).toEqual([]);
  });
});

describe("V8 · champs propres à un type d'épreuve", () => {
  it("seul un quiz a des questions", () => {
    attendreErreur(
      (p) => (p.competences[0].etapes[1].jalon.epreuve.questions = []),
      "competences[0].etapes[1].jalon.epreuve.questions",
    );
  });
  it("une épreuve « sortie » exige la sortie attendue, et elle seule l'a", () => {
    attendreErreur(
      (p) => delete p.competences[0].etapes[1].jalon.epreuve.sortie_attendue,
      "competences[0].etapes[1].jalon.epreuve.sortie_attendue",
    );
    attendreErreur(
      (p) => (p.competences[1].etapes[1].jalon.epreuve.sortie_attendue = "42"),
      "competences[1].etapes[1].jalon.epreuve.sortie_attendue",
    );
  });
});

describe("V9 · ordre des ressources", () => {
  it("refuse une ressource placée avant son prérequis", () => {
    attendreErreur(
      (p) => {
        p.competences[0].etapes[0].seances[0].ressource = "r2";
        p.competences[0].etapes[0].seances[1].ressource = "r1";
      },
      "competences[0].etapes[0].seances[0].ressource",
      "avant son prérequis « r1 »",
    );
  });
  it("accepte un prérequis qui n'apparaît pas dans le plan (supposé déjà connu)", () => {
    expect(
      erreurs((p) => {
        for (const s of p.competences[0].etapes[0].seances) s.ressource = "r2";
      }),
    ).toEqual([]);
  });
});

describe("V10 · catalogue", () => {
  function erreursCatalogue(modifier: (c: Record<string, any>[]) => void): string[] {
    const c = copie(catalogueTest()) as unknown as Record<string, any>[];
    modifier(c);
    const r = validerCatalogue(c);
    return r.ok ? [] : r.erreur;
  }
  it("lot J8 : accepte un catalogue vide, refuse ce qui n'est pas une liste", () => {
    expect(validerCatalogue([])).toEqual({ ok: true, valeur: [] });
    expect(validerCatalogue(null)).toEqual({ ok: false, erreur: ["catalogue : liste attendue"] });
    expect(validerCatalogue({})).toEqual({ ok: false, erreur: ["catalogue : liste attendue"] });
  });
  it("identifiants en minuscules, chiffres et tirets, sans doublon", () => {
    expect(erreursCatalogue((c) => (c[0]!.id = "R 1"))).toContainEqual(expect.stringContaining("catalogue[0].id"));
    expect(erreursCatalogue((c) => (c[1]!.id = "r1"))).toContainEqual(expect.stringContaining("identifiant en double"));
  });
  it("adresse https, type et durée valides", () => {
    expect(erreursCatalogue((c) => (c[0]!.url = "http://exemple.org"))).toContainEqual(expect.stringContaining("catalogue[0].url"));
    expect(erreursCatalogue((c) => (c[0]!.type = "video"))).toContainEqual(expect.stringContaining("catalogue[0].type"));
    expect(erreursCatalogue((c) => (c[0]!.duree_min = 0))).toContainEqual(expect.stringContaining("catalogue[0].duree_min"));
  });
  it("prérequis existants", () => {
    expect(erreursCatalogue((c) => (c[1]!.prerequis = ["inconnu"]))).toContainEqual(
      expect.stringContaining("prérequis inconnu « inconnu »"),
    );
  });
  it("date de vérification au format AAAA-MM-JJ, ou null tant que personne n'a ouvert la page", () => {
    expect(erreursCatalogue((c) => (c[0]!.verifie_le = "hier"))).toContainEqual(expect.stringContaining("verifie_le"));
    expect(erreursCatalogue((c) => (c[0]!.verifie_le = "2026-12-15"))).toEqual([]);
  });
});

describe("V11 · erreurs exploitables", () => {
  it("chaque erreur donne le chemin du champ fautif, et toutes les erreurs sont listées", () => {
    const liste = erreurs((p) => {
      p.objectif = "";
      p.competences[1].etapes[0].seances[2].duree_min = 500;
    });
    expect(liste).toEqual([
      "plan.objectif : texte non vide attendu",
      "competences[1].etapes[0].seances[2].duree_min : entier entre 1 et 240 attendu",
    ]);
  });
  it("le plan validé est renvoyé tel quel", () => {
    const p = planTest();
    const r = validerPlanAvecCatalogue(p, catalogue);
    expect(r.ok && (r.valeur as Plan)).toBe(p);
  });
});
