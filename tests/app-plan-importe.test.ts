import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MENU } from "../app/src/menu";
import { CHOIX_PARCOURS, phrasesBienvenue } from "../app/src/logique/reglages";
import { importerJournal, exporterJournal, type EntreeCatalogue, type Plan } from "../src/index";
import {
  AVERTISSEMENT_CHANGEMENT,
  apercuPlan,
  changerDeParcours,
  confirmationChangement,
  lignesApercu,
  lireCatalogueStocke,
  lirePlanImporte,
} from "../app/src/logique/plan-importe";
import { CATALOGUE_EXEMPLE } from "../app/src/moteur";
import {
  REGLAGES_PAR_DEFAUT,
  actualiser,
  appliquer,
  avancer,
  catalogueDe,
  nouveauParcours,
  type Parcours,
} from "../app/src/parcours";
import { fichierExport, lireFichier } from "../app/src/logique/sauvegarde";
import { confirmationQuestionInconnue, habillerRevision, idCategorieQuestion, questionsDuPlan } from "../app/src/logique/revision";
import { aiguiller, categorie, registre } from "../app/src/reponses";
import { recours } from "../app/src/logique/bloque";

/**
 * Lot P1 (docs/spec-plan-importe.md, sections 3 et 8) : un plan fictif hors programmation,
 * ouvert comme un fichier « .shuhari.json » reçu d'un animateur.
 */

const DEPART = "2027-03-01";
const AUJOURDHUI = "2027-05-10";

function catalogue(verifie: string | null = "2027-02-20"): EntreeCatalogue[] {
  const entree = (id: string, titre: string, notions: string[], prerequis: string[] = []): EntreeCatalogue => ({
    id,
    source: "atelier-exemple",
    titre,
    url: `https://exemple.org/aquarelle/${id}`,
    type: "cours",
    duree_min: 20,
    notions,
    prerequis,
    licence: "CC BY",
    verifie_le: verifie,
  });
  return [
    entree("aq-materiel", "Le matériel de base", ["pinceau", "papier"]),
    entree("aq-lavis", "Poser un lavis", ["lavis", "eau"], ["aq-materiel"]),
    entree("aq-couleurs", "Mélanger deux couleurs", ["mélange"], ["aq-lavis"]),
  ];
}

function planAquarelle(): Plan {
  const quiz = (notion: string, question: string, choix: string[], reponse: number) => ({
    notion,
    niveau: "comprehension" as const,
    question,
    choix,
    reponse,
  });
  return {
    version_format: 1,
    objectif: "Peindre une première aquarelle de paysage",
    date_cible: "2027-03-26",
    rythme: { seances_par_semaine: 3 },
    echeance: "souple",
    competences: [
      {
        titre: "Préparer et poser la couleur",
        capacites: ["Choisir son papier", "Poser un lavis uniforme"],
        etapes: [
          {
            titre: "Le matériel",
            notions: ["pinceau", "papier"],
            seances: [
              { titre: "Découvrir son matériel", duree_min: 20, ressource: "aq-materiel" },
              { titre: "Essais de pinceau", duree_min: 25, ressource: "aq-materiel" },
            ],
            jalon: {
              date: "2027-03-08",
              epreuve: {
                type: "quiz",
                consigne: "Réponds aux questions sur le matériel.",
                critere_reussite: "Au moins trois bonnes réponses sur quatre.",
                seuil: 0.75,
                questions: [
                  quiz("papier", "Quel grammage pour l’aquarelle ?", ["300 g", "80 g"], 0),
                  quiz("papier", "Le papier se tend avant de peindre ?", ["Oui", "Non"], 0),
                  quiz("pinceau", "Quel poil retient le plus d’eau ?", ["Martre", "Nylon dur"], 0),
                  quiz("pinceau", "Un pinceau se range pointe en bas ?", ["Oui", "Non"], 1),
                ],
              },
            },
          },
          {
            titre: "Le lavis",
            notions: ["lavis", "eau"],
            seances: [
              { titre: "Un lavis à plat", duree_min: 30, ressource: "aq-lavis" },
              { titre: "Un lavis dégradé", duree_min: 30, ressource: "aq-lavis" },
              { titre: "Deux couleurs qui se mêlent", duree_min: 30, ressource: "aq-couleurs" },
            ],
            jalon: {
              date: "2027-03-22",
              epreuve: {
                type: "production",
                consigne: "Peins un ciel en lavis dégradé sur une carte postale.",
                critere_reussite: "Le dégradé passe du foncé au clair sans trace de pinceau.",
              },
            },
          },
        ],
      },
    ],
  } as Plan;
}

const fichier = (surcharge: Record<string, unknown> = {}) =>
  JSON.stringify({ format: "shuhari-plan", version: 1, depart: DEPART, catalogue: catalogue(), plan: planAquarelle(), ...surcharge });

function lu() {
  const l = lirePlanImporte(fichier());
  if (!l.ok) throw new Error(l.raison);
  return l.source;
}

function demarre(): Parcours {
  const r = nouveauParcours(REGLAGES_PAR_DEFAUT, AUJOURDHUI, lu());
  if (!r.ok) throw new Error(r.erreur);
  return r.valeur;
}

describe("PI1 · un fichier de plan valide démarre un parcours daté d'aujourd'hui", () => {
  it("le plan est lu avec son catalogue et son jour de départ", () => {
    const s = lu();
    expect(s.plan.objectif).toBe("Peindre une première aquarelle de paysage");
    expect(s.depart).toBe(DEPART);
    expect(s.catalogue.map((c) => c.id)).toEqual(["aq-materiel", "aq-lavis", "aq-couleurs"]);
  });

  it("toutes les dates sont décalées pour commencer aujourd'hui, le catalogue suit le parcours", () => {
    const p = demarre();
    expect(p.suivi.plan.date_cible).toBe("2027-06-04");
    expect(p.suivi.plan.competences[0]!.etapes[0]!.jalon.date).toBe("2027-05-17");
    expect(catalogueDe(p).map((c) => c.id)).toEqual(["aq-materiel", "aq-lavis", "aq-couleurs"]);
    expect(p.reglages).toEqual(REGLAGES_PAR_DEFAUT);
  });

  it("l'aperçu donne compétences, séances, rythme, durée calculée et arrivée", () => {
    const a = apercuPlan(lu(), AUJOURDHUI);
    expect(a).toEqual({
      objectif: "Peindre une première aquarelle de paysage",
      competences: 1,
      seances: 5,
      seancesParSemaine: 3,
      dureeMoyenne: 25,
      arrivee: "2027-06-04",
    });
    expect(lignesApercu(a, (j) => j)).toEqual([
      "1 compétence, 5 séances.",
      "3 par semaine, d’environ 25 minutes.",
      "Arrivée visée le 2027-06-04.",
    ]);
  });

  it("« Je bloque » propose les ressources du plan importé, pas celles de l'exemple", () => {
    const p = demarre();
    const r = recours(p.suivi, `${AUJOURDHUI}T18:00`, catalogueDe(p));
    expect(r.aRevoir.map((x) => x.titre)).toContain("Le matériel de base");
  });
});

describe("PI2 · chaque règle de refus ne change rien et s'explique en phrases", () => {
  const refuse = (texte: string) => {
    const l = lirePlanImporte(texte);
    expect(l.ok).toBe(false);
    if (l.ok) throw new Error("accepté");
    expect(l.raison).toMatch(/Rien n’a été changé\.$/);
    expect(l.raison).not.toMatch(/competences\[|\bundefined\b|JSON/);
    return l.raison;
  };

  it("fichier trop gros", () => {
    expect(refuse("x".repeat(1024 * 1024 + 1))).toMatch(/trop gros/);
  });
  it("fichier illisible", () => {
    expect(refuse("{pas du json")).toMatch(/lisible/);
  });
  it("une sauvegarde ou un autre fichier n'est pas un plan", () => {
    expect(refuse(JSON.stringify({ format: "shuhari-journal" }))).toMatch(/pas un plan Shuhari/);
    expect(refuse("[]")).toMatch(/pas un plan Shuhari/);
  });
  it("version inconnue", () => {
    expect(refuse(fichier({ version: 2 }))).toMatch(/version/);
  });
  it("jour de départ absent ou invalide", () => {
    expect(refuse(fichier({ depart: "01/03/2027" }))).toMatch(/Départ|départ|depart/);
  });
  it("catalogue abîmé : les erreurs sont nommées en clair, trois au plus", () => {
    const abime = catalogue().map((c) => ({ ...c, type: "video" }));
    const raison = refuse(fichier({ catalogue: [...abime, ...abime.map((c) => ({ ...c, id: `${c.id}-2` }))] }));
    expect(raison).toMatch(/Ressource 1, type/);
    expect(raison).toMatch(/et 3 autres/);
  });
  it("plan hors format, ou citant une ressource absente du catalogue", () => {
    const plan = planAquarelle();
    plan.competences[0]!.etapes[0]!.seances[0]!.ressource = "inconnue";
    expect(refuse(fichier({ plan }))).toMatch(/Compétence 1, étape 1/);
  });
  it("une ressource citée n'a pas encore été vérifiée par une personne", () => {
    expect(refuse(fichier({ catalogue: catalogue(null) }))).toMatch(/« Le matériel de base » : pas encore ouverte/);
  });
});

describe("PI3 · sauvegarde avec catalogue", () => {
  const quand = `${AUJOURDHUI}T20:00`;

  it("l'export ajoute le catalogue, que importerJournal (moteur) ignore", () => {
    const p = demarre();
    const f = fichierExport(p, quand);
    const donnees = JSON.parse(f.texte) as Record<string, unknown>;
    expect(donnees["catalogue"]).toEqual(catalogue());
    expect(importerJournal(f.texte, catalogue()).ok).toBe(true);
    expect(importerJournal(exporterJournal(p.suivi, p.reglages, quand), catalogue()).ok).toBe(true);
  });

  it("une sauvegarde d'un plan importé se restaure avec son catalogue", () => {
    const p = ok(appliquer(demarre(), (x, q) => avancer(x, q), `${AUJOURDHUI}T19:00`));
    const l = lireFichier(fichierExport(p, quand).texte, `${AUJOURDHUI}T21:00`);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.suivi.plan.objectif).toBe("Peindre une première aquarelle de paysage");
    expect(catalogueDe(l.parcours).map((c) => c.id)).toEqual(["aq-materiel", "aq-lavis", "aq-couleurs"]);
    expect(l.parcours.suivi.journal).toEqual(p.suivi.journal);
  });

  it("une sauvegarde du lot 2 (sans champ catalogue) se restaure avec le catalogue d'exemple", () => {
    const exemple = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, AUJOURDHUI));
    const texte = exporterJournal(exemple.suivi, exemple.reglages, quand);
    expect(JSON.parse(texte)).not.toHaveProperty("catalogue");
    const l = lireFichier(texte, `${AUJOURDHUI}T21:00`);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.catalogue).toBeUndefined();
    expect(catalogueDe(l.parcours)).toBe(CATALOGUE_EXEMPLE);
  });

  it("un plan importé ne se restaure pas avec un catalogue abîmé", () => {
    const f = JSON.parse(fichierExport(demarre(), quand).texte) as Record<string, unknown>;
    f["catalogue"] = [{ id: "x" }];
    expect(lireFichier(JSON.stringify(f), `${AUJOURDHUI}T21:00`).ok).toBe(false);
  });

  it("le catalogue stocké sur le téléphone : absent ou null pour l'exemple, vérifié sinon", () => {
    expect(lireCatalogueStocke(null)).toEqual({ ok: true, valeur: undefined });
    expect(lireCatalogueStocke("null")).toEqual({ ok: true, valeur: undefined });
    expect(lireCatalogueStocke(JSON.stringify(catalogue()))).toEqual({ ok: true, valeur: catalogue() });
    expect(lireCatalogueStocke("{abîmé").ok).toBe(false);
    expect(lireCatalogueStocke(JSON.stringify([{ id: "x" }])).ok).toBe(false);
  });
});

describe("PI4 · notifications de révision du plan importé", () => {
  it("une catégorie par question à boutons du plan, avec ses choix pour boutons", () => {
    const plan = demarre().suivi.plan;
    const qs = questionsDuPlan(plan);
    expect(qs).toHaveLength(4);
    const ids = registre(plan).filter((c) => c.id.startsWith("revision_")).map((c) => c.id);
    expect(ids).toEqual(qs.map(idCategorieQuestion));
    for (const q of qs) expect(categorie(idCategorieQuestion(q), plan)!.boutons.map((b) => b.titre)).toEqual(q.choix);
  });

  it("les catégories ne dépendent pas de l'ordre ni du jour de départ, seulement des questions", () => {
    const decale = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, "2027-09-01", lu())).suivi.plan;
    expect(questionsDuPlan(decale).map(idCategorieQuestion)).toEqual(questionsDuPlan(demarre().suivi.plan).map(idCategorieQuestion));
  });

  it("une réponse à une catégorie inconnue (ancien parcours) n'écrit rien et le dit", () => {
    const p = demarre();
    const r = aiguiller(p, { categorie: "revision_inconnue", action: "c0", quand: `${AUJOURDHUI}T09:00`, donnees: {} });
    expect(r).toBeNull();
    expect(confirmationQuestionInconnue("revision_inconnue")).toMatch(/^Pas noté : cette question n’est plus dans ton parcours/);
    expect(confirmationQuestionInconnue("seance")).toBeNull();
    expect(p.suivi.journal).toHaveLength(0);
  });

  it("la file du parcours importé est calculée sans le plan d'exemple", () => {
    const p = actualiser(demarre(), `${AUJOURDHUI}T07:00`);
    expect(p.file.length).toBeGreaterThan(0);
    for (const n of p.file.filter((x) => x.cle === "revision")) {
      const h = habillerRevision(n, p);
      expect(h).toBeDefined();
    }
  });
});

describe("PI5 · changer de parcours", () => {
  it("remplace le plan, recommence aujourd'hui et garde les réglages", () => {
    const exemple = ok(
      nouveauParcours({ ...REGLAGES_PAR_DEFAUT, ton: "exigeant", motivation: "Pour mon atelier" }, "2027-04-01"),
    );
    const apres = ok(appliquer(exemple, changerDeParcours(lu()), `${AUJOURDHUI}T10:00`));
    expect(apres.suivi.plan.objectif).toBe("Peindre une première aquarelle de paysage");
    expect(apres.suivi.plan.date_cible).toBe("2027-06-04");
    expect(apres.suivi.journal).toEqual([]);
    expect(apres.reglages).toEqual(exemple.reglages);
    expect(catalogueDe(apres).map((c) => c.id)).toEqual(["aq-materiel", "aq-lavis", "aq-couleurs"]);
  });

  it("l'écran avertit, propose une sauvegarde et demande une confirmation explicite", () => {
    expect(AVERTISSEMENT_CHANGEMENT.join(" ")).toMatch(/remplacé/);
    expect(AVERTISSEMENT_CHANGEMENT.join(" ")).toMatch(/sauvegarde/);
    const c = confirmationChangement("Peindre", "Départ le lundi 3 mai · 2 séances sur 48.");
    expect(c.titre).toBe("Remplacer le parcours en cours ?");
    expect(c.message).toMatch(/« Peindre » commence aujourd’hui/);
    expect(c.bouton).toBe("Remplacer");
  });
});

describe("PI6 · aucun texte de l'installation ne suppose Python (section 8.6)", () => {
  it("la bienvenue décrit le plan choisi, avec sa durée calculée", () => {
    const p = demarre();
    expect(phrasesBienvenue(lu().plan, p.suivi.plan.date_cible, AUJOURDHUI)[0]).toBe("5 séances d’environ 25 minutes, 3 par semaine.");
  });

  it("les écrans d'installation et de changement ne nomment ni Python ni la programmation", () => {
    for (const ecran of ["installation.tsx", "changer-parcours.tsx"]) {
      const source = readFileSync(join(__dirname, "../app/src/app", ecran), "utf8");
      expect(source).not.toMatch(/Python|programmation/i);
    }
    expect(Object.values(CHOIX_PARCOURS).map((c) => JSON.stringify(c)).join(" ")).not.toMatch(/Python|programmation/i);
  });

  it("le menu mène à « Changer de parcours », en dernier", () => {
    expect(MENU.at(-1)).toEqual({ libelle: "Changer de parcours", route: "/changer-parcours" });
  });
});

function ok<T>(r: { ok: true; valeur: T } | { ok: false; erreur: unknown }): T {
  if (!r.ok) throw new Error(String(r.erreur));
  return r.valeur;
}
