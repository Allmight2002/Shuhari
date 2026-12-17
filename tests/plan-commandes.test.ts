import { describe, expect, it } from "vitest";
import type { EntreeCatalogue, Plan } from "../src/index.js";
import {
  type FichierPlan,
  assembler,
  extraireJson,
  fiche,
  liens,
  marquer,
  ressourcesCitees,
  verifier,
} from "../outils/plan/commandes.js";
import { catalogueDonnees, copie, planDonnees } from "./outils.js";

/** Le plan Python a été écrit pour un départ le 4 janvier 2027 (DEPART_DU_PLAN de l'application). */
const DEPART_PYTHON = "2027-01-04";

/** Fichier construit à partir du plan Python, toutes ses ressources datées. */
function fichierPython(verifie: string | null = "2026-12-20"): FichierPlan {
  return {
    format: "shuhari-plan",
    version: 1,
    depart: DEPART_PYTHON,
    plan: planDonnees() as Plan,
    catalogue: (catalogueDonnees() as EntreeCatalogue[]).map((c) => ({ ...c, verifie_le: verifie })),
  };
}

const ressource = (id: string, verifie_le: string | null = null): EntreeCatalogue => ({
  id,
  source: "Éditeur fictif",
  titre: `Ressource ${id}`,
  url: `https://exemple.org/${id}`,
  type: "cours",
  duree_min: 30,
  notions: ["écoute"],
  prerequis: [],
  licence: "CC BY",
  verifie_le,
});

/** Petit plan fictif hors programmation : 2 compétences, 4 semaines, 3 séances par semaine, finale « production ». */
function fichierVente(): FichierPlan {
  const seances = (ids: string[]) => ids.map((r, i) => ({ titre: `Séance ${i + 1}`, duree_min: 30, ressource: r }));
  const q = (notion: string, question: string, reponse: number) => ({
    notion,
    niveau: "comprehension" as const,
    question,
    choix: ["Oui", "Non"],
    reponse,
  });
  return {
    format: "shuhari-plan",
    version: 1,
    depart: "2027-01-04",
    plan: {
      version_format: 1,
      objectif: "Mener un entretien de découverte client (exemple fictif)",
      date_cible: "2027-02-01",
      rythme: { seances_par_semaine: 3 },
      echeance: "souple",
      competences: [
        {
          titre: "Préparer l'entretien",
          capacites: ["Préparer une trame de questions ouvertes."],
          etapes: [
            {
              titre: "Questions ouvertes",
              notions: ["question ouverte", "écoute"],
              seances: seances(["v-1", "v-2", "v-1"]),
              jalon: {
                date: "2027-01-10",
                epreuve: {
                  type: "quiz",
                  consigne: "Réponds aux 2 questions.",
                  critere_reussite: "2 bonnes réponses sur 2",
                  questions: [
                    q("question ouverte", "« Pourquoi ce projet ? » est-elle ouverte ?", 0),
                    q("question ouverte", "« Avez-vous un budget ? » est-elle ouverte ?", 1),
                    q("écoute", "Reformuler aide-t-il à vérifier sa compréhension ?", 0),
                    q("écoute", "Couper la parole montre-t-il de l'écoute ?", 1),
                  ],
                },
              },
            },
            {
              titre: "La trame",
              notions: ["trame"],
              seances: seances(["v-2", "v-3", "v-3"]),
              jalon: {
                date: "2027-01-17",
                epreuve: {
                  type: "production",
                  consigne: "Rédige une trame d'entretien de dix questions.",
                  critere_reussite: "La trame tient sur une page et compte au moins sept questions ouvertes.",
                },
              },
            },
          ],
        },
        {
          titre: "Mener l'entretien",
          capacites: ["Mener un entretien de découverte avec une personne de son entourage."],
          etapes: [
            {
              titre: "Entretiens d'entraînement",
              notions: ["entretien"],
              seances: seances(["v-3", "v-1", "v-2", "v-3", "v-1", "v-2"]),
              jalon: {
                date: "2027-02-01",
                epreuve: {
                  type: "mesure",
                  consigne: "Mène trois entretiens d'entraînement avec ta trame.",
                  critere_reussite: "Avoir mené 3 entretiens et rempli la grille après chacun.",
                },
              },
            },
          ],
        },
      ],
    },
    catalogue: [ressource("v-1", "2026-12-20"), ressource("v-2", "2026-12-20"), ressource("v-3", "2026-12-20"), ressource("v-4")],
  };
}

describe("PL1 · assembler", () => {
  it("accepte une réponse entourée d'un bloc de code et de texte", () => {
    const f = fichierVente();
    const reponse = `Voici le plan demandé :\n\n\`\`\`json\n${JSON.stringify({ plan: f.plan, catalogue: f.catalogue }, null, 2)}\n\`\`\`\n\nBonne préparation !`;
    const r = assembler(reponse, "2027-01-04");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeur).toEqual(f);
    expect(verifier(r.valeur).bloquantes).toEqual([]);
  });
  it("accepte un objet JSON nu, et un fichier complet renvoyé par l'IA", () => {
    const f = fichierVente();
    expect(assembler(JSON.stringify({ plan: f.plan, catalogue: f.catalogue }), "2027-01-04").ok).toBe(true);
    const r = assembler(JSON.stringify({ ...f, depart: "2030-01-01" }), "2027-01-04");
    expect(r.ok && r.valeur.depart).toBe("2027-01-04");
  });
  it("refuse une réponse sans plan ou sans catalogue", () => {
    const f = fichierVente();
    const sansPlan = assembler(JSON.stringify({ catalogue: f.catalogue }), "2027-01-04");
    expect(sansPlan).toEqual({ ok: false, erreur: "la réponse n'a pas de champ « plan »" });
    const sansCatalogue = assembler("```json\n" + JSON.stringify({ plan: f.plan }) + "\n```", "2027-01-04");
    expect(sansCatalogue).toEqual({ ok: false, erreur: "la réponse n'a pas de champ « catalogue »" });
    expect(assembler("{}", "2027-01-04")).toEqual({ ok: false, erreur: "la réponse n'a pas de champ « plan » ni de champ « catalogue »" });
    expect(assembler(JSON.stringify({ plan: [], catalogue: [] }), "2027-01-04").ok).toBe(false);
  });
  it("explique sans trace technique une réponse illisible ou un départ invalide", () => {
    const r = extraireJson("Je n'ai pas compris la demande.");
    expect(r).toEqual({ ok: false, erreur: "la réponse ne contient aucun objet JSON" });
    const coupee = assembler('```json\n{ "plan": { "objectif": "x" }, "catalogue": [\n```', "2027-01-04");
    expect(coupee.ok).toBe(false);
    if (!coupee.ok) expect(coupee.erreur).not.toMatch(/SyntaxError|position|Unexpected/);
    expect(assembler('{"plan": {', "2027-01-04")).toEqual({
      ok: false,
      erreur: "la réponse semble coupée avant la fin du JSON : demandez à l'IA de la renvoyer en entier",
    });
    expect(assembler("{}", "04/01/2027")).toEqual({ ok: false, erreur: "--depart : date AAAA-MM-JJ attendue" });
  });
});

describe("PL2 · verifier : règles d'ouverture de l'application", () => {
  it("accepte un fichier construit à partir du plan Python, ses ressources datées", () => {
    const v = verifier(fichierPython());
    expect(v.bloquantes).toEqual([]);
    expect(v.fichier).not.toBeNull();
    // Le plan Python dure 15 semaines : avertissement de taille, pas de refus.
    expect(v.avertissements.some((a) => a.startsWith("plan.date_cible : le plan dure"))).toBe(true);
  });
  it("refuse une ressource citée jamais ouverte, sauf en brouillon", () => {
    const f = fichierVente();
    f.catalogue[1]!.verifie_le = null;
    const v = verifier(f);
    expect(v.bloquantes).toEqual([
      "catalogue[1].verifie_le : « v-2 » n'a pas encore été ouverte par une personne (npm run plan -- marquer)",
    ]);
    expect(v.nonVerifiees).toEqual(["v-2"]);
    const b = verifier(f, { brouillon: true });
    expect(b.bloquantes).toEqual([]);
    expect(b.avertissements).toContain(v.bloquantes[0]);
  });
  it("ne demande pas de date pour une ressource de dépannage que le plan ne cite pas", () => {
    const v = verifier(fichierVente());
    expect(v.bloquantes).toEqual([]);
    expect(v.nonVerifiees).toEqual([]);
  });
  it("refuse un fichier hors format, en s'arrêtant à l'enveloppe", () => {
    expect(verifier([]).bloquantes).toEqual(["fichier : objet JSON attendu"]);
    const f = { ...fichierVente(), format: "autre", version: 2, depart: "demain" } as unknown;
    expect(verifier(f).bloquantes).toEqual([
      "format : « shuhari-plan » attendu",
      "version : 1 attendu",
      "depart : date AAAA-MM-JJ attendue",
    ]);
    const { catalogue: _c, ...sansCatalogue } = fichierVente();
    expect(verifier(sansCatalogue).bloquantes).toEqual(["catalogue : champ manquant"]);
  });
  it("refuse un plan que le moteur refuse, avec le chemin dans le fichier", () => {
    const f = fichierVente() as unknown as { plan: Record<string, unknown> & { competences: { etapes: { seances: { duree_min: unknown }[] }[] }[] } };
    f.plan["version_format"] = 2;
    f.plan.competences[1]!.etapes[0]!.seances[2]!.duree_min = "trente";
    const v = verifier(f);
    expect(v.fichier).toBeNull();
    expect(v.bloquantes).toContain("plan.version_format : 1 attendu");
    expect(v.bloquantes).toContain("plan.competences[1].etapes[0].seances[2].duree_min : entier entre 1 et 240 attendu");
  });
  it("refuse une ressource absente du catalogue", () => {
    const f = fichierVente();
    f.plan.competences[0]!.etapes[1]!.seances[0]!.ressource = "v-inventee";
    expect(verifier(f).bloquantes).toEqual(["plan.competences[0].etapes[1].seances[0].ressource : identifiant inconnu « v-inventee »"]);
  });
  it("refuse un catalogue hors format", () => {
    const f = fichierVente();
    f.catalogue[0]!.url = "http://exemple.org/v-1";
    expect(verifier(f).bloquantes).toEqual(["catalogue[0].url : adresse https attendue"]);
  });
  it("refuse un jalon ou une date visée qui ne suit pas le départ du fichier", () => {
    const f = fichierVente();
    f.depart = "2027-01-10";
    expect(verifier(f).bloquantes).toEqual([
      "plan.competences[0].etapes[0].jalon.date : doit suivre le départ du fichier (2027-01-10)",
    ]);
    f.depart = "2027-03-01";
    expect(verifier(f).bloquantes[0]).toBe("plan.date_cible : doit suivre le départ du fichier");
  });
});

describe("PL3 · verifier : règles de contenu (avertissements)", () => {
  it("un plan qui suit les règles ne reçoit aucun avertissement", () => {
    expect(verifier(fichierVente()).avertissements).toEqual([]);
  });
  it("signale la taille, la durée des séances, le rythme, l'épreuve finale et les questions hors boutons", () => {
    const f = fichierVente();
    f.plan.competences.pop();
    f.plan.date_cible = "2027-01-17";
    f.plan.competences[0]!.etapes[0]!.seances[0]!.duree_min = 120;
    f.plan.competences[0]!.etapes[0]!.jalon.epreuve.questions![0]!.choix = ["Oui, tout à fait", "Non"];
    const v = verifier(f);
    expect(v.bloquantes).toEqual([]);
    expect(v.avertissements).toEqual([
      "plan.date_cible : le plan dure 1,9 semaines ; 4 à 12 semaines attendues pour la bêta",
      "plan.competences : 1 compétence ; 2 à 5 attendues",
      "plan.competences[0].etapes[0].seances[0].duree_min : 120 minutes ; 10 à 90 attendues",
      "questions : 3 sur 4 se répondent depuis une notification (choix de 10 caractères au plus) ; les autres ne servent aux révisions qu'en ouvrant l'application",
    ]);
    const quiz = fichierVente();
    quiz.plan.competences[1]!.etapes[0]!.jalon.epreuve = copie(quiz.plan.competences[0]!.etapes[0]!.jalon.epreuve);
    quiz.plan.competences[1]!.etapes[0]!.notions = ["question ouverte", "écoute"];
    expect(verifier(quiz).avertissements).toEqual([
      "plan.competences[1].etapes[0].jalon.epreuve.type : l'épreuve finale est un « quiz » ; une « production » ou une « mesure » est attendue",
    ]);
  });
  it("signale un rythme annoncé que les séances ne suivent pas", () => {
    const f = fichierVente();
    f.plan.rythme.seances_par_semaine = 1;
    const v = verifier(f);
    expect(v.avertissements[0]).toBe(
      "plan.rythme.seances_par_semaine : 1 par semaine annoncées, mais le plan prévoit 3 séances par semaine en moyenne (12 séances en 4 semaines)",
    );
    expect(v.avertissements.some((a) => a.startsWith("plan.competences[0].etapes[0].jalon.date : 3 séances en 6 jours"))).toBe(true);
  });
});

describe("PL4 · liens et marquer", () => {
  it("liens donne les adresses des ressources citées, une seule fois, dans l'ordre des séances", () => {
    expect(liens(fichierVente())).toEqual(["https://exemple.org/v-1", "https://exemple.org/v-2", "https://exemple.org/v-3"]);
  });
  it("marquer ne date que les ressources désignées, sans changer le fichier reçu", () => {
    const f = fichierPython(null);
    const avant = copie(f);
    const r = marquer(f, ["zds-2-1", "ioi-644"], "2026-12-21");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(f).toEqual(avant);
    const dates = new Map(r.valeur.fichier.catalogue.map((c) => [c.id, c.verifie_le]));
    expect(dates.get("zds-2-1")).toBe("2026-12-21");
    expect(dates.get("ioi-644")).toBe("2026-12-21");
    expect([...dates.values()].filter((d) => d !== null)).toHaveLength(2);
    expect(r.valeur.fichier.plan).toEqual(f.plan);
  });
  it("--tout date les ressources citées par le plan, pas les ressources de dépannage", () => {
    const f = fichierVente();
    for (const c of f.catalogue) c.verifie_le = null;
    const r = marquer(f, "tout", "2026-12-21");
    expect(r.ok && r.valeur.marquees).toEqual(["v-1", "v-2", "v-3"]);
    if (!r.ok) return;
    expect(r.valeur.fichier.catalogue.map((c) => c.verifie_le)).toEqual(["2026-12-21", "2026-12-21", "2026-12-21", null]);
    expect(verifier(r.valeur.fichier).bloquantes).toEqual([]);
  });
  it("refuse un identifiant inconnu ou une date invalide, sans rien marquer", () => {
    const f = fichierVente();
    expect(marquer(f, ["v-1", "v-9"], "2026-12-21")).toEqual({ ok: false, erreur: "ressource inconnue du catalogue : v-9" });
    expect(marquer(f, ["v-1"], "21/12/2026").ok).toBe(false);
    expect(marquer(f, [], "2026-12-21").ok).toBe(false);
  });
  it("le parcours d'exemple Python peut être vérifié avec liens puis marquer", () => {
    const f = fichierPython(null);
    expect(liens(f).length).toBe(ressourcesCitees(f.plan).length);
    const r = marquer(f, "tout", "2026-12-21");
    expect(r.ok && verifier(r.valeur.fichier).bloquantes).toEqual([]);
  });
});

describe("PL5 · fiche", () => {
  it("commence par la liste de relecture et donne chaque séance avec son lien", () => {
    const texte = fiche(fichierVente());
    const lignes = texte.split("\n");
    expect(lignes[0]).toBe("# Fiche de relecture : Mener un entretien de découverte client (exemple fictif)");
    expect(lignes.filter((l) => l.startsWith("- [ ] "))).toHaveLength(8);
    expect(texte).toContain("[Ressource v-1](https://exemple.org/v-1)");
    expect(texte).toContain("Date visée : 2027-02-01, échéance souple, soit 4 semaines");
    expect(texte).toContain("**Épreuve, mesure (jugée par le testeur)** : Mène trois entretiens");
    expect(texte).toContain("## Ressources de dépannage");
  });
  it("marque la bonne réponse de chaque question, et montre les évaluations", () => {
    const texte = fiche(fichierPython());
    expect(texte).toContain("   - **14** ✓ bonne réponse");
    expect(texte).toContain("## Évaluation de départ (facultative)");
    expect(texte).toContain("## Évaluation finale");
    const f = fichierVente();
    expect(fiche(f)).toContain("   - **Oui** ✓ bonne réponse");
  });
});
