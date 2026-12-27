import { describe, expect, it } from "vitest";
import { type DemandePlan, validerDemande } from "../ia/contrat.js";
import { CONSIGNE_TEST, decouperEnBlocs, developper, lireProgramme, semainesDuProgramme } from "../ia/entrainement.js";
import { fournisseurFaux } from "../ia/faux.js";
import { bornerApprentissage, genererPlan } from "../ia/generation.js";
import { compteur, enTeteParcours, feuilleDuJour } from "../app/src/logique/accueil";
import { ajouterSavoirs, demandeSavoirsDe, etapesACompleter } from "../app/src/logique/savoirs";
import { epreuveDuJour, lireSaisies, tenterEpreuve } from "../app/src/logique/epreuve";
import { DIAGNOSTIC_PAR_DEFAUT, demandeDepuisDiagnostic, detailPlan } from "../app/src/logique/plan-genere";
import { ligneEnCours } from "../app/src/logique/mesParcours";
import { phrasesBienvenue } from "../app/src/logique/reglages";
import { apercu } from "../app/src/logique/replanification";
import { apercuPlan, lignesApercu, lireDonneesPlan } from "../app/src/logique/plan-importe";
import { type Parcours, REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, vueDuJour } from "../app/src/parcours";
import {
  type Exercice,
  type Plan,
  ajouterJours,
  calculerEtat,
  declarerSeance,
  demarrerSuivi,
  dernieresMesures,
  modifierSuivi,
  passerEpreuve,
  type Suivi,
  exporterJournal,
  importerJournal,
  indexerEtapes,
  libelleQuantite,
  quantitePrevue,
  totalSeances,
  validerPlanAvecCatalogue,
} from "../src/index.js";

/**
 * Entraînement (docs/spec-entrainement.md) : l'IA écrit un programme compact, le serveur le
 * déroule, l'application affiche les exercices et les tests. Aucun réseau : faux fournisseur.
 */

const DEPART = "2027-01-04";
const DEMANDE: DemandePlan = {
  objectif: "Me renforcer avec des pompes et la corde à sauter",
  depart: DEPART,
  date_cible: ajouterJours(DEPART, 52 * 7),
  echeance: "souple",
  seances_par_semaine: 3,
  duree_seance: 30,
  type: "auto",
};

const pompes: Exercice = {
  nom: "Pompes",
  series: 4,
  quantite: 8,
  unite: "repetitions",
  repos_s: 90,
  ajout_par_semaine: 1,
  mesure: "Pompes d'affilée",
  part_du_max: 0.55,
};
const corde: Exercice = { nom: "Corde à sauter", series: 6, quantite: 1, unite: "minutes", ajout_par_bloc: 1 };

const seance = (titre: string, exercices: Exercice[]) => ({ titre, duree_min: 30, exercices });
const phase = (titre: string, semaines: number) => ({
  titre,
  capacite: `Tenir la phase ${titre}`,
  semaines,
  seances: [seance("Haut du corps", [pompes, corde]), seance("Jambes", [corde])],
});

const PROGRAMME = {
  semaines_par_bloc: 4,
  allegement: 0.7,
  mesures: [{ nom: "Pompes d'affilée", unite: "repetitions" }],
  phases: [phase("Les bases", 13), phase("Volume", 13), phase("Plus dur", 13), phase("Intensité", 13)],
};
const REPONSE = JSON.stringify({ programme: PROGRAMME });

function planDe(d: DemandePlan = DEMANDE): Plan {
  const lu = lireProgramme(REPONSE, "entrainement");
  if (!lu.ok) throw new Error(lu.erreur.join(" ; "));
  const p = developper(lu.valeur, d, "entrainement");
  if (!p.ok) throw new Error(p.erreur.join(" ; "));
  return p.valeur;
}

const ok = <T, E>(r: { ok: true; valeur: T } | { ok: false; erreur: E }): T => {
  if (!r.ok) throw new Error(JSON.stringify(r.erreur));
  return r.valeur;
};

describe("EN1 · dérouler le programme", () => {
  it("un an à 3 séances : 156 séances, des blocs d'environ un mois, un test à la fin de chacun", () => {
    const plan = planDe();
    expect(semainesDuProgramme(DEMANDE)).toBe(52);
    expect(totalSeances(plan)).toBe(156);
    expect(plan.type).toBe("entrainement");
    expect(plan.competences).toHaveLength(4);
    const etapes = indexerEtapes(plan);
    expect(etapes).toHaveLength(12);
    expect(etapes.at(-1)!.etape.jalon.date).toBe(DEMANDE.date_cible);
    for (const x of etapes) {
      expect(x.etape.jalon.epreuve).toMatchObject({ type: "mesure", consigne: CONSIGNE_TEST, mesures: ["Pompes d'affilée"] });
    }
    expect(validerPlanAvecCatalogue(plan, []).ok).toBe(true);
  });

  it("la première séance est le test de départ, puis les séances types tournent, la dernière semaine du bloc allégée", () => {
    const etape = indexerEtapes(planDe())[0]!.etape;
    expect(etape.seances.slice(0, 4).map((s) => s.titre)).toEqual(["Test de départ", "Jambes", "Haut du corps", "Jambes"]);
    expect(etape.seances.map((s) => s.semaine)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
    expect(etape.seances.map((s) => s.allegee ?? false)).toEqual([false, false, false, false, false, false, false, false, false, true, true, true]);
  });

  it("découpe les semaines en blocs sans bloc d'une seule semaine", () => {
    expect(decouperEnBlocs(13, 4)).toEqual([4, 4, 5]);
    expect(decouperEnBlocs(14, 4)).toEqual([4, 4, 4, 2]);
    expect(decouperEnBlocs(5, 4)).toEqual([5]);
    expect(decouperEnBlocs(2, 4)).toEqual([2]);
  });

  it("une phase trop longue ou trop courte ne change pas la durée demandée", () => {
    const d = { ...DEMANDE, date_cible: ajouterJours(DEPART, 8 * 7) };
    expect(totalSeances(planDe(d))).toBe(24);
    expect(indexerEtapes(planDe(d)).at(-1)!.etape.jalon.date).toBe(d.date_cible);
  });

  it("renvoie à l'IA ce qui ne va pas", () => {
    const casse = (change: (p: typeof PROGRAMME) => void, type: "entrainement" | "mixte" = "entrainement") => {
      const copie = structuredClone(PROGRAMME);
      change(copie);
      const r = lireProgramme(JSON.stringify({ programme: copie }), type);
      return r.ok ? "" : r.erreur.join(" ; ");
    };
    expect(casse((p) => (p.phases[0]!.seances[0]!.exercices[0]!.mesure = "Tractions"))).toContain("Tractions");
    expect(casse((p) => (p.phases[0]!.seances[0]!.exercices[0]!.unite = "secondes"))).toContain("même unité");
    expect(casse((p) => (p.mesures = []))).toContain("programme.mesures");
    expect(casse((p) => (p.phases[0]!.seances[1]!.exercices = []))).toContain("liste non vide");
    // Mixte : une séance d'étude n'a pas d'exercice.
    expect(casse((p) => (p.phases[0]!.seances[1]!.exercices = []), "mixte")).toBe("");
    expect(lireProgramme("pas du JSON", "entrainement").ok).toBe(false);
  });

  it("le moteur refuse un plan dont une séance cite une séance type inconnue", () => {
    const plan = planDe();
    plan.competences[0]!.etapes[0]!.seances[1]!.modele = 99;
    expect(validerPlanAvecCatalogue(plan, []).ok).toBe(false);
  });
});

describe("EN2 · séries et répétitions", () => {
  it("monte chaque semaine, allège avant le test, puis repart du résultat du test", () => {
    const q = (semaine: number, allegee = false, mesures = {}) => quantitePrevue(pompes, { semaine, bloc: 0, allegee }, 0.7, mesures);
    expect([q(1), q(2), q(3)]).toEqual([8, 9, 10]);
    expect(q(4, true)).toBe(6);
    expect(q(1, false, { "Pompes d'affilée": 19 })).toBe(10);
  });

  it("un exercice sans mesure monte d'un bloc à l'autre", () => {
    expect(quantitePrevue(corde, { semaine: 1, bloc: 2 }, 0.7, {})).toBe(3);
  });

  it("écrit les quantités", () => {
    expect(libelleQuantite(4, 9, "repetitions")).toBe("4 × 9");
    expect(libelleQuantite(3, 35, "secondes")).toBe("3 × 35 s");
    expect(libelleQuantite(1, 5, "minutes")).toBe("5 min");
  });
});

describe("EN3 · génération : l'IA devine le type", () => {
  const devine = (type: string) => ({ ok: true as const, texte: JSON.stringify({ type }), coupee: false });
  const programme = { ok: true as const, texte: REPONSE, coupee: false };

  it("devine « entraînement », puis demande un programme et le déroule", async () => {
    const f = fournisseurFaux([devine("entrainement"), programme]);
    const r = await genererPlan(DEMANDE, f);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(f.recus).toHaveLength(2);
    expect(f.recus[0]![1]!.content).toContain(DEMANDE.objectif);
    expect(f.recus[1]![1]!.content).toContain("52 semaines");
    const lu = lireDonneesPlan(r.fichier, { liensVerifies: false, pied: "" });
    expect(lu.ok && lu.source.plan.type).toBe("entrainement");
  });

  it("un type imposé ne redemande pas à l'IA de deviner", async () => {
    const f = fournisseurFaux([programme]);
    const r = await genererPlan({ ...DEMANDE, type: "entrainement" }, f);
    expect(r.ok).toBe(true);
    expect(f.recus).toHaveLength(1);
  });

  it("redemande une fois un programme refusé, avec la raison", async () => {
    const f = fournisseurFaux([{ ok: true, texte: '{"programme":{}}', coupee: false }, programme]);
    const r = await genererPlan({ ...DEMANDE, type: "entrainement" }, f);
    expect(r.ok).toBe(true);
    expect(f.recus[1]!.at(-1)!.content).toContain('{ "programme": … }');
  });

  it("un apprentissage sur un an est ramené à 26 semaines", () => {
    expect(bornerApprentissage(DEMANDE).date_cible).toBe(ajouterJours(DEPART, 26 * 7));
    const court = { ...DEMANDE, date_cible: ajouterJours(DEPART, 56) };
    expect(bornerApprentissage(court)).toBe(court);
  });
});

describe("EN4 · dans l'application", () => {
  it("les faits et les mots écrits après le plan gardent le programme", () => {
    const plan = planDe();
    expect(etapesACompleter(plan)).toHaveLength(12);
    const demande = demandeSavoirsDe(plan, [0, 1, 2])!;
    expect(demande.etapes.map((e) => e.titre)).toEqual(["Les bases, bloc 1", "Les bases, bloc 2", "Les bases, bloc 3"]);
    const savoirs = demande.etapes.map((_, i) => ({ faits: [`Un fait numéro ${i + 1}.`], mots: [] }));
    const complet = ajouterSavoirs(plan, [0, 1, 2], demande, savoirs);
    expect(complet.programme).toEqual(plan.programme);
    expect(complet.competences[0]!.etapes[0]!.seances).toEqual(plan.competences[0]!.etapes[0]!.seances);
    expect(validerPlanAvecCatalogue(complet, []).ok).toBe(true);
  });

  const demarrer = (): Parcours =>
    ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, heureEnvoi: "08:00" }, DEPART, { plan: planDe(), depart: DEPART, catalogue: [] }));
  const heure = (jour: number) => `${ajouterJours(DEPART, jour)}T19:00`;
  const feuille = (p: Parcours, jour: number) => feuilleDuJour(p, vueDuJour(p, ajouterJours(DEPART, jour)), ajouterJours(DEPART, jour));

  it("aperçu : des phases, et chaque séance type avec ses exercices", () => {
    const source = { plan: planDe(), depart: DEPART, catalogue: [] };
    expect(lignesApercu(apercuPlan(source, DEPART), (j) => j)[0]).toBe("4 phases, 156 séances.");
    const lignes = detailPlan(source).map((l) => l.texte);
    expect(lignes[0]).toBe("1. Les bases : 13 semaines, 3 tests");
    expect(lignes).toContain("Pompes : 4 × 8");
    expect(lignes.at(-1)).toBe("Au test : Pompes d'affilée.");
    expect(lignes.length).toBeLessThan(40);
  });

  it("le test de départ règle les séries de la séance suivante, puis le test du bloc valide l'étape", () => {
    let p = demarrer();
    const depart = feuille(p, 0);
    expect(depart).toMatchObject({ type: "seance", titre: "Test de départ" });
    expect(depart.type === "seance" && depart.mesuresDepart?.map((m) => m.nom)).toEqual(["Pompes d'affilée"]);

    p = ok(avancer(p, heure(0), undefined, 1, lireSaisies({ "Pompes d'affilée": "20" })));
    expect(dernieresMesures(p.suivi.journal)).toEqual({ "Pompes d'affilée": 20 });

    // Séance 2 : « Jambes » ; séance 3 : « Haut du corps », réglée sur 20 pompes (55 %).
    p = ok(avancer(p, heure(2)));
    const haut = feuille(p, 4);
    expect(haut.type === "seance" && haut.surtitre).toBe("Séance du jour · semaine 1 · 30 min");
    expect(haut.type === "seance" && haut.repere).toBe("Bloc 1 sur 12 · test dans 10 séances");
    expect(haut.type === "seance" && haut.exercices?.[0]).toMatchObject({ nom: "Pompes", quantite: "4 × 11", detail: "Repos 90 s", avant: null });

    for (let i = 2; i < 12; i += 1) p = ok(avancer(p, heure(5 + i * 2)));
    const test = epreuveDuJour(p, ajouterJours(DEPART, 28))!;
    expect(test.forme).toBe("mesures");
    expect(test.mesures).toEqual([{ nom: "Pompes d'affilée", unite: "repetitions", consigne: null, precedente: 20 }]);

    const rate = ok(tenterEpreuve(p, heure(28), { type: "mesures", valeurs: { "Pompes d'affilée": 18 } }, 0));
    expect(rate.bilan.reussie).toBe(false);
    expect(rate.bilan.mesures).toEqual(["Pompes d'affilée : 18 (−2)"]);
    // Un test raté ne baisse pas la barre.
    expect(dernieresMesures(rate.parcours.suivi.journal)).toEqual({ "Pompes d'affilée": 20 });

    const reussi = ok(tenterEpreuve(rate.parcours, heure(29), { type: "mesures", valeurs: { "Pompes d'affilée": 24 } }, 1));
    expect(reussi.bilan.reussie).toBe(true);
    expect(reussi.bilan.mesures).toEqual(["Pompes d'affilée : 24 (+4)"]);
    expect(calculerEtat(reussi.parcours.suivi, ajouterJours(DEPART, 29)).jalonsValides).toBe(1);

    const relu = importerJournal(exporterJournal(reussi.parcours.suivi, reussi.parcours.reglages, heure(30)), []);
    expect(relu.ok && dernieresMesures(relu.valeur.suivi.journal)).toEqual({ "Pompes d'affilée": 24 });
  });

  it("lit les champs saisis, virgule comprise, et laisse de côté ce qui n'est pas un nombre", () => {
    expect(lireSaisies({ a: " 12 ", b: "1,5", c: "", d: "beaucoup", e: "-3" })).toEqual({ a: 12, b: 1.5 });
  });
});

describe("EN5 · routine sans date de fin", () => {
  /** Le formulaire laissé sur sa durée par défaut : 6 semaines, sans date précise. */
  const COURTE: DemandePlan = { ...DEMANDE, date_cible: ajouterJours(DEPART, 6 * 7), type: "entrainement", sans_fin: true };
  const programme = { ok: true as const, texte: REPONSE, coupee: false };

  async function planGenere(d: DemandePlan): Promise<{ plan: Plan; prompt: string }> {
    const f = fournisseurFaux([programme]);
    const r = await genererPlan(d, f);
    if (!r.ok) throw new Error(r.message);
    const lu = lireDonneesPlan(r.fichier, { liensVerifies: false, pied: "" });
    if (!lu.ok) throw new Error(lu.raison);
    return { plan: lu.source.plan, prompt: f.recus[0]![1]!.content };
  }

  /** Déclare les séances puis passe le test, bloc après bloc ; `mesure` : le résultat du test numéro i. */
  function jouer(suivi: Suivi, tests: number, mesure: (i: number) => number): Suivi {
    let s = suivi;
    let jour = calculerEtat(s, DEPART).seancesUtilisateur;
    for (let i = 0; i < tests; i += 1) {
      const fin = calculerEtat(s, ajouterJours(DEPART, jour)).etapeCourante!.fin;
      while (calculerEtat(s, ajouterJours(DEPART, jour)).seancesUtilisateur < fin) {
        jour += 1;
        s = ok(declarerSeance(s, `${ajouterJours(DEPART, jour)}T19:00`));
      }
      const r = passerEpreuve(s, `${ajouterJours(DEPART, jour)}T20:00`, { type: "mesures", valeurs: { "Pompes d'affilée": mesure(i) } });
      s = ok(r).suivi;
    }
    return s;
  }

  it("l'application ne demande une routine que sans date précise ni imposée", () => {
    const d = { ...DIAGNOSTIC_PAR_DEFAUT, objectif: "Me renforcer avec des pompes" };
    expect(demandeDepuisDiagnostic(d, DEPART).sans_fin).toBe(true);
    expect(demandeDepuisDiagnostic({ ...d, dateVisee: "01/03/2027" }, DEPART).sans_fin).toBeUndefined();
    expect(demandeDepuisDiagnostic({ ...d, dateImposee: true }, DEPART).sans_fin).toBeUndefined();
  });

  it("le contrat garde sans_fin quand il est vrai, et refuse autre chose qu'un booléen", () => {
    expect(ok(validerDemande(COURTE)).sans_fin).toBe(true);
    expect("sans_fin" in ok(validerDemande({ ...COURTE, sans_fin: false }))).toBe(false);
    expect(validerDemande({ ...COURTE, sans_fin: "oui" }).ok).toBe(false);
  });

  it("le serveur écrit la première année et marque la routine, quelle que soit la durée choisie", async () => {
    const { plan, prompt } = await planGenere(COURTE);
    expect(prompt).toContain("pas de date de fin");
    expect(prompt).toContain("52 semaines");
    expect(plan.programme!.sans_fin).toEqual({ semaines_par_bloc: 4 });
    expect(plan.date_cible).toBe(ajouterJours(DEPART, 52 * 7));
    expect(totalSeances(plan)).toBe(156);
    expect(indexerEtapes(plan)[0]!.etape.jalon.epreuve.critere_reussite).toBe(
      "Note ton maximum : tes prochaines séries partent de ce résultat.",
    );
  });

  it("une date précise, une application d'avant ou un objectif mixte gardent une date de fin", async () => {
    for (const d of [{ ...COURTE, sans_fin: false }, { ...COURTE, type: "mixte" as const }]) {
      const { plan, prompt } = await planGenere(d);
      expect(plan.programme!.sans_fin).toBeUndefined();
      expect(totalSeances(plan)).toBe(18);
      expect(prompt).not.toContain("pas de date de fin");
    }
  });

  it("deux ans plus tard la routine continue, au niveau atteint la première année", async () => {
    const { plan } = await planGenere(COURTE);
    const depart = ok(demarrerSuivi(plan, DEPART));
    const unAn = indexerEtapes(plan).length;
    const s = jouer(depart, unAn * 2, () => 20);
    const etapes = indexerEtapes(s.plan);
    const etat = calculerEtat(s, ajouterJours(DEPART, 364 * 2));
    expect(etat.termine).toBe(false);
    expect(etat.sansFin).toBe(true);
    expect(etat.dateProjetee).toBeNull();
    expect(etapes).toHaveLength(unAn * 2 + 2);
    // Les blocs ajoutés : quatre semaines, la dernière allégée, les séances types de la dernière phase à tour de rôle.
    const ajoute = etapes.at(-1)!.etape;
    expect(ajoute.seances).toHaveLength(12);
    expect(ajoute.titre).toMatch(/^Intensité, bloc \d+$/);
    const suite = etapes.slice(-2).flatMap((x) => x.etape.seances.map((y) => y.titre));
    expect(new Set(suite)).toEqual(new Set(["Haut du corps", "Jambes"]));
    expect(suite.every((t, i) => i === 0 || t !== suite[i - 1])).toBe(true);
    expect(ajoute.seances.slice(-3).every((x) => x.allegee)).toBe(true);
    expect(etapes.map((x) => x.etape.jalon.date)).toEqual([...etapes.map((x) => x.etape.jalon.date)].sort());
    expect(s.plan.date_cible).toBe(ajoute.jalon.date);
    // Un exercice sans mesure ne monte plus après la première année.
    const quantites = (es: typeof etapes) =>
      es.flatMap((x) => x.etape.seances.filter((y) => !y.allegee).map((y) => quantitePrevue(corde, y, 0.7, {})));
    expect(Math.max(...quantites(etapes.slice(unAn)))).toBeLessThanOrEqual(Math.max(...quantites(etapes.slice(0, unAn))));
    expect(validerPlanAvecCatalogue(s.plan, []).ok).toBe(true);
    const relu = importerJournal(exporterJournal(s, { ...REGLAGES_PAR_DEFAUT }, `${ajouterJours(DEPART, 800)}T19:00`), []);
    expect(relu.ok && relu.valeur.suivi.plan).toEqual(s.plan);
  });

  it("un test moins bon ne bloque pas : les répétitions baissent avec", async () => {
    const { plan } = await planGenere(COURTE);
    const s = jouer(ok(demarrerSuivi(plan, DEPART)), 2, (i) => [20, 16][i]!);
    expect(calculerEtat(s, ajouterJours(DEPART, 60)).jalonsValides).toBe(2);
    expect(dernieresMesures(s.journal)).toEqual({ "Pompes d'affilée": 16 });
  });

  it("retirer un bloc à venir n'arrête pas la routine", async () => {
    const { plan } = await planGenere(COURTE);
    // On va jusqu'au dernier bloc écrit d'avance : il ne reste que lui et celui qui le suit.
    const n = indexerEtapes(plan).length;
    const s = jouer(ok(demarrerSuivi(plan, DEPART)), n - 1, () => 20);
    const avant = indexerEtapes(s.plan);
    const derniere = s.plan.competences.length - 1;
    const r = ok(
      modifierSuivi(s, `${ajouterJours(DEPART, 600)}T19:00`, {
        action: "retirer_etape",
        competence: derniere,
        etape: s.plan.competences[derniere]!.etapes.length - 1,
      }),
    );
    expect(indexerEtapes(r.plan)).toHaveLength(avant.length);
  });

  it("dans l'application : ni total ni date d'arrivée", async () => {
    const { plan } = await planGenere(COURTE);
    const source = { plan, depart: DEPART, catalogue: [] };
    expect(lignesApercu(apercuPlan(source, DEPART), (j) => j)).toEqual([
      "4 phases, puis ta routine continue.",
      "3 par semaine, d’environ 30 minutes.",
      "Pas de date de fin : un test toutes les 4 semaines règle tes répétitions.",
    ]);
    expect(detailPlan(source).map((l) => l.texte)).toContain("4. Intensité : 13 semaines, puis sans fin");
    expect(phrasesBienvenue(plan, plan.date_cible, DEPART)[1]).toBe("Pas de date de fin : ta routine continue aussi longtemps que tu veux.");

    let p = ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, heureEnvoi: "08:00" }, DEPART, source));
    p = ok(avancer(p, `${DEPART}T19:00`, undefined, 1, { "Pompes d'affilée": 20 }));
    const jour = ajouterJours(DEPART, 1);
    const vue = vueDuJour(p, jour);
    expect(compteur(vue)).toEqual({ valeur: 1, max: 12, legende: "1 séance faite" });
    expect(enTeteParcours(vue, jour).lignes).toEqual(["1 séance faite."]);
    expect(ligneEnCours(p, jour)).toBe("Séance 2 · 0 compétence validée sur 4");
    const f = feuilleDuJour(p, vue, jour);
    expect(f.type === "seance" && f.repere).toBe("Bloc 1 · test dans 11 séances");
    const dit = ok(apercu(p.suivi, "decaler", 7, `${jour}T19:00`));
    expect(dit).toContain("prochain test prévu le");
    expect(dit).not.toContain("arrivée");
  });
});
