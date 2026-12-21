import { describe, expect, it } from "vitest";
import { type Humeur, dureeAdaptee, humeurVide, indicateur, lireHumeurStockee, noterQuestionsPassees, points, question, questionsEnSilence, repondreHumeur, reponseDu, scoreDuJour } from "../app/src/logique/humeur";
import {
  TITRE_SAVOIR,
  confirmationMatin,
  fileSavoir,
  jourDeFait,
  lireFaitsStockes,
  noterFaitsPasses,
  prochainFait,
  heureSavoir,
  fileLegere,
  momentDeCategorie,
  momentsDuJour,
  motDuJour,
  noteDeSeance,
  questionOuverte,
  seanceAdaptee,
} from "../app/src/logique/rappels";
import { fichierExport, profilDuFichier } from "../app/src/logique/sauvegarde";
import { type Parcours, REGLAGES_PAR_DEFAUT, actualiser, avancer, erreursReglages, nouveauParcours } from "../app/src/parcours";
import { avecPrenom, erreurPrenom, lireProfilStocke, profilParDefaut, salutation } from "../app/src/profil";
import catalogueJson from "../data/catalogue-python-fr.json";
import planJson from "../data/plan-python-debutant.json";
import { type Plan, ajouterJours, faitsDeLEtape, indexerEtapes, motsAPlacer, nettoyerFaits, nettoyerMotsAPlacer, validerPlanAvecCatalogue } from "../src/index.js";
import { ok } from "./outils.js";

const JOUR = "2026-12-17";
const depart = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));

describe("N1 · prénom", () => {
  it("le prénom est facultatif, nettoyé et limité à 24 caractères", () => {
    expect(profilParDefaut()).toEqual({ motDuJour: true, questions: true, saviezVous: true });
    expect(avecPrenom(profilParDefaut(), "  Bonheur  ").prenom).toBe("Bonheur");
    expect(avecPrenom({ ...profilParDefaut(), prenom: "A" }, "   ").prenom).toBeUndefined();
    expect(erreurPrenom("x".repeat(25))).not.toBeNull();
    expect(erreurPrenom("Bonheur")).toBeNull();
  });

  it("salutation : Bonjour avant 18 h, Bonsoir après, avec le prénom s'il existe", () => {
    expect(salutation({ ...profilParDefaut(), prenom: "Bonheur" }, "09:00")).toBe("Bonjour, Bonheur");
    expect(salutation(profilParDefaut(), "19:30")).toBe("Bonsoir");
  });

  it("un profil stocké illisible revient aux réglages par défaut", () => {
    expect(lireProfilStocke(null)).toEqual(profilParDefaut());
    expect(lireProfilStocke("{pas du json")).toEqual(profilParDefaut());
    expect(lireProfilStocke(JSON.stringify({ prenom: "Ana", questions: false }))).toEqual({ prenom: "Ana", motDuJour: true, questions: false, saviezVous: true });
  });

  it("la sauvegarde emporte le profil, et le relit", () => {
    const p = { ...depart(), profil: { prenom: "Ana", motDuJour: false, questions: true, saviezVous: false } };
    const { texte } = fichierExport(p, `${JOUR}T10:00`);
    expect(profilDuFichier(texte)).toEqual({ prenom: "Ana", motDuJour: false, questions: true, saviezVous: false });
    expect(profilDuFichier("{}")).toEqual(profilParDefaut());
  });
});

describe("N2 · score d'humeur", () => {
  it("Oui +1, Bof 0, Non −1", () => {
    expect([points("oui"), points("bof"), points("non")]).toEqual([1, 0, -1]);
  });

  it("la question tourne d'un jour à l'autre et peut porter le prénom", () => {
    const textes = new Set([0, 1, 2].map((i) => question("matin", ajouterJours(JOUR, i))));
    expect(textes.size).toBe(3);
    expect(question("matin", JOUR, "Bonheur")).toContain("Bonheur");
  });

  it("une réponse remplace la précédente du même moment", () => {
    let h = repondreHumeur(humeurVide(), JOUR, "matin", "non", `${JOUR}T08:05`);
    h = repondreHumeur(h, JOUR, "matin", "oui", `${JOUR}T08:06`);
    expect(reponseDu(h, JOUR, "matin")).toBe("oui");
    expect(h.reponses).toHaveLength(1);
    expect(reponseDu(h, JOUR, "apresmidi")).toBeNull();
  });

  it("un stockage illisible donne une humeur vide", () => {
    expect(lireHumeurStockee("n'importe quoi")).toEqual(humeurVide());
    expect(lireHumeurStockee(JSON.stringify({ reponses: [{ jour: "x" }] })).reponses).toEqual([]);
  });

  it("le score cumule matin, après-midi et activité, et choisit le niveau", () => {
    const s = depart().suivi;
    const deux = (m: "oui" | "bof" | "non", a: "oui" | "bof" | "non"): Humeur =>
      repondreHumeur(repondreHumeur(humeurVide(), JOUR, "matin", m, `${JOUR}T08:00`), JOUR, "apresmidi", a, `${JOUR}T15:00`);
    expect(scoreDuJour(deux("oui", "oui"), s, JOUR, null).niveau).toBe("elan");
    expect(scoreDuJour(deux("oui", "bof"), s, JOUR, null).niveau).toBe("normal");
    expect(scoreDuJour(deux("non", "bof"), s, JOUR, null).niveau).toBe("fatigue");
    expect(scoreDuJour(deux("non", "non"), s, JOUR, null).niveau).toBe("difficile");
    // Petites questions coupées : aucun score.
    expect(scoreDuJour(deux("non", "non"), s, JOUR, null, false)).toEqual({ score: 0, niveau: "normal", aDesDonnees: false });
  });

  it("une séance déclarée hier ajoute un point ; « Pas aujourd'hui » hier en retire un", () => {
    const hier = ajouterJours(JOUR, 1);
    const p = ok(avancer(depart(), `${JOUR}T18:30`));
    expect(scoreDuJour(humeurVide(), p.suivi, hier, null).score).toBe(1);
    expect(scoreDuJour(humeurVide(), depart().suivi, hier, JOUR).score).toBe(-1);
  });

  it("durée adaptée : 2/3 arrondis à 5 min en fatigue, 10 min en journée difficile", () => {
    expect(dureeAdaptee(30, "fatigue")).toBe(20);
    expect(dureeAdaptee(45, "fatigue")).toBe(30);
    expect(dureeAdaptee(12, "fatigue")).toBe(10);
    expect(dureeAdaptee(30, "difficile")).toBe(10);
    expect(dureeAdaptee(30, "elan")).toBe(30);
  });

  it("l'indicateur ne s'affiche qu'avec une réponse ou un signal", () => {
    expect(indicateur({ score: 0, niveau: "normal", aDesDonnees: false })).toBeNull();
    expect(indicateur({ score: 3, niveau: "elan", aDesDonnees: true })).toEqual({ points: 3, mot: "en forme" });
  });

  it("trois questions restées sans réponse : les questions se taisent", () => {
    const s = depart().suivi;
    let h = humeurVide();
    h = { ...h, programmees: [0, 1, 2].map((i) => ({ jour: ajouterJours(JOUR, i), moment: "matin" as const, quand: `${ajouterJours(JOUR, i)}T08:00` })) };
    h = noterQuestionsPassees(h, `${ajouterJours(JOUR, 2)}T09:00`);
    expect(questionsEnSilence(h, s)).toBe(true);
    h = repondreHumeur(h, ajouterJours(JOUR, 2), "matin", "oui", `${ajouterJours(JOUR, 2)}T09:01`);
    expect(questionsEnSilence(h, s)).toBe(false);
  });
});

describe("N3 · rappels légers", () => {
  it("séance à 18 h par défaut : question du matin à l'ouverture de la plage, après-midi à 15 h", () => {
    expect(REGLAGES_PAR_DEFAUT.heureEnvoi).toBe("18:00");
    expect(momentsDuJour(REGLAGES_PAR_DEFAUT)).toEqual({ seance: "18:00", matin: "08:00", apresmidi: "15:00" });
    expect(momentsDuJour({ ...REGLAGES_PAR_DEFAUT, heureEnvoi: "09:00" })).toEqual({ seance: "09:00", matin: null, apresmidi: null });
  });

  it("l'heure de séance doit tomber dans la plage", () => {
    expect(erreursReglages({ ...REGLAGES_PAR_DEFAUT, heureEnvoi: "22:30" })).toHaveLength(1);
    expect(erreursReglages(REGLAGES_PAR_DEFAUT)).toEqual([]);
  });

  it("une question du matin par jour, avec le mot du jour, et une question l'après-midi les jours de rappel", () => {
    const p = actualiser(depart(), `${JOUR}T07:00`);
    const file = fileLegere({ parcours: p, humeur: humeurVide(), reporte: null, maintenant: `${JOUR}T07:00` });
    const matins = file.filter((n) => n.moment === "matin");
    // Un jour par jour jusqu'à l'absence que le moteur prévoit sans séance déclarée.
    expect(matins.length).toBeGreaterThanOrEqual(3);
    matins.forEach((n, i) => expect(n.identifiant).toBe(`mat-${ajouterJours(JOUR, i)}`));
    expect(matins[0]!.quand).toBe(`${JOUR}T08:00`);
    expect(matins[0]!.categorie).toBe("matin");
    expect(matins[0]!.corps).toContain("Mot du jour");
    for (const n of file.filter((x) => x.moment === "apresmidi")) {
      expect(n.quand.endsWith("T15:00")).toBe(true);
      expect(n.corps).toBe("Ta séance est prévue à 18 h.");
    }
    // Jamais plus de 3 messages par jour : matin, après-midi, rappel de séance.
    const parJour = new Map<string, number>();
    for (const n of [...file, ...p.file]) parJour.set(n.quand.slice(0, 10), (parJour.get(n.quand.slice(0, 10)) ?? 0) + 1);
    for (const n of parJour.values()) expect(n).toBeLessThanOrEqual(3);
  });

  it("sans petites questions, le mot du jour arrive seul, sans bouton", () => {
    const p = { ...actualiser(depart(), `${JOUR}T07:00`), profil: { motDuJour: true, questions: false, saviezVous: true } };
    const file = fileLegere({ parcours: p, humeur: humeurVide(), reporte: null, maintenant: `${JOUR}T07:00` });
    expect(file.every((n) => n.moment === "matin" && n.categorie === null)).toBe(true);
  });

  it("une question déjà répondue n'est pas reprogrammée", () => {
    const p = actualiser(depart(), `${JOUR}T07:00`);
    const h = repondreHumeur(humeurVide(), ajouterJours(JOUR, 1), "matin", "oui", `${JOUR}T07:30`);
    const file = fileLegere({ parcours: p, humeur: h, reporte: null, maintenant: `${JOUR}T07:00` });
    expect(file.some((n) => n.identifiant === `mat-${ajouterJours(JOUR, 1)}`)).toBe(false);
  });

  it("les catégories légères se reconnaissent à leur identifiant", () => {
    expect(momentDeCategorie("matin")).toBe("matin");
    expect(momentDeCategorie("apresmidi")).toBe("apresmidi");
    expect(momentDeCategorie("seance")).toBeNull();
  });

  it("le mot du jour vient du plan, et ne change pas d'un calcul à l'autre", () => {
    const p = depart();
    const etapes = indexerEtapes(p.suivi.plan).map((e) => e.etape);
    const tous = new Set(etapes.flatMap((e) => [...motsAPlacer(e).map((m) => m.mot), ...e.notions]));
    for (let i = 0; i < 6; i += 1) {
      const m = motDuJour(p, ajouterJours(JOUR, i), JOUR);
      expect(m).not.toBeNull();
      expect(tous.has(m!.mot)).toBe(true);
      expect(motDuJour(p, ajouterJours(JOUR, i), JOUR)).toEqual(m);
    }
  });

  it("confirmation du matin : rappelle le mot", () => {
    expect(confirmationMatin("oui", "variable")).toBe("Tant mieux. Pense à « variable » aujourd’hui.");
    expect(confirmationMatin("non", null)).toBe("Repose-toi quand tu peux.");
  });

  it("une question passée sans réponse se repose dans la feuille du jour", () => {
    const p = depart();
    const h: Humeur = { ...humeurVide(), programmees: [{ jour: JOUR, moment: "matin", quand: `${JOUR}T08:00` }] };
    const q = questionOuverte({ parcours: p, humeur: h, reporte: null, maintenant: `${JOUR}T10:00` });
    expect(q?.moment).toBe("matin");
    expect(q?.reponses.map((r) => r.id)).toEqual(["oui", "non"]);
    expect(questionOuverte({ parcours: p, humeur: h, reporte: null, maintenant: `${JOUR}T07:00` })).toBeNull();
  });
});

describe("N4 · séance adaptée", () => {
  it("raccourcit selon le niveau plutôt que de sauter la séance", () => {
    expect(seanceAdaptee(30, "normal", false, false).version).toBe("normale");
    const allegee = seanceAdaptee(30, "fatigue", false, false);
    expect(allegee).toMatchObject({ version: "allegee", duree: 20, lienNormale: "Séance normale (30 min)" });
    expect(seanceAdaptee(30, "difficile", false, false)).toMatchObject({ version: "courte", duree: 10 });
    expect(seanceAdaptee(30, "difficile", true, false)).toMatchObject({ version: "normale", duree: 30 });
    expect(seanceAdaptee(30, "elan", false, true).ligne).toContain("5 min de révision");
  });

  it("la note d'une séance raccourcie le dit", () => {
    expect(noteDeSeance("boucles", "courte")).toBe("(version courte) boucles");
    expect(noteDeSeance("", "allegee")).toBe("(version allégée)");
    expect(noteDeSeance(" boucles ", "normale")).toBe("boucles");
  });
});

describe("N5 · mots à placer dans le plan", () => {
  const plan = planJson as unknown as Plan;

  it("le plan d'exemple reste valide et donne 2 ou 3 mots par étape", () => {
    expect(validerPlanAvecCatalogue(planJson, catalogueJson as never).ok).toBe(true);
    for (const { etape } of indexerEtapes(plan)) {
      const mots = motsAPlacer(etape);
      expect(mots.length).toBeGreaterThanOrEqual(2);
      expect(mots.length).toBeLessThanOrEqual(3);
    }
  });

  it("un mot mal formé est retiré avec un avertissement, sans refuser le plan", () => {
    const etape = indexerEtapes(plan)[0]!.etape;
    const abime = structuredClone(plan);
    const premiere = abime.competences[0]!.etapes[0]! as unknown as { a_placer: unknown[] };
    premiere.a_placer = [{ mot: "  boucle ", idee: " Compte tes pas. " }, { mot: 3 }, { mot: "x".repeat(41), idee: "trop long" }];
    expect(motsAPlacer(premiere as never)).toEqual([{ mot: "boucle", idee: "Compte tes pas." }]);
    const r = nettoyerMotsAPlacer(abime);
    expect(r.avertissements).toHaveLength(2);
    expect(r.avertissements[0]).toContain("a_placer[1]");
    expect(motsAPlacer(etape).length).toBeGreaterThan(0); // le plan reçu n'est pas modifié
  });
});

describe("N6 · Le saviez-vous ?", () => {
  it("se place au milieu du plus grand creux, à une heure au moins des autres rappels", () => {
    expect(heureSavoir(REGLAGES_PAR_DEFAUT)).toBe("11:30");
    // Séance à 9 h : ni matin ni après-midi, le creux va de 10 h à 21 h.
    expect(heureSavoir({ ...REGLAGES_PAR_DEFAUT, heureEnvoi: "09:00" })).toBe("15:30");
    // Plage trop courte : pas de place.
    expect(heureSavoir({ ...REGLAGES_PAR_DEFAUT, plage: { debut: "17:30", fin: "18:30" }, heureEnvoi: "18:00" })).toBeNull();
  });

  it("un jour sur deux, les faits de l'étape en cours, dans l'ordre", () => {
    const p = depart();
    const faits = faitsDeLEtape(indexerEtapes(p.suivi.plan)[0]!.etape);
    expect([0, 1, 2, 3].map((i) => jourDeFait(p, ajouterJours(JOUR, i)))).toEqual([false, true, false, true]);
    expect(prochainFait(p, JOUR, new Set())).toBe(faits[0]);
    expect(prochainFait(p, JOUR, new Set([faits[0]!]))).toBe(faits[1]);
    expect(prochainFait(p, JOUR, new Set(faits))).toBeNull();
  });

  it("titre à part, le fait seul, jamais deux jours de suite", () => {
    const p = depart();
    const faits = faitsDeLEtape(indexerEtapes(p.suivi.plan)[0]!.etape);
    const file = fileSavoir(p, `${JOUR}T07:00`);
    expect(file.map((n) => n.corps)).toEqual(faits.slice(0, file.length));
    for (const n of file) {
      expect(n.titre).toBe(TITRE_SAVOIR);
      expect(n.quand.endsWith("T11:30")).toBe(true);
    }
    const jours = file.map((n) => n.quand.slice(0, 10));
    for (let i = 1; i < jours.length; i += 1) expect(jours[i]).not.toBe(ajouterJours(jours[i - 1]!, 1));
  });

  it("un fait envoyé ne revient pas à la programmation suivante ; tout dit, plus rien", () => {
    const p = depart();
    const faits = faitsDeLEtape(indexerEtapes(p.suivi.plan)[0]!.etape);
    let suivi = lireFaitsStockes(null);
    const recus: string[] = [];
    // L'application ouverte chaque matin ; le fait de 11 h 30 part entre deux ouvertures.
    for (let i = 0; i < 14; i += 1) {
      const maintenant = `${ajouterJours(JOUR, i)}T07:00`;
      suivi = noterFaitsPasses(lireFaitsStockes(JSON.stringify(suivi)), maintenant);
      const file = fileSavoir(p, maintenant, 7, { envoyes: suivi.envoyes });
      suivi = { envoyes: suivi.envoyes, programmes: file.map((n) => ({ quand: n.quand, fait: n.corps })) };
      recus.push(...file.filter((n) => n.quand.slice(0, 10) === ajouterJours(JOUR, i)).map((n) => n.corps));
    }
    // Sans séance déclarée, l'absence coupe la suite : deux faits seulement, et pas deux fois le même.
    expect(recus).toEqual(faits.slice(0, 2));
    expect(fileSavoir(p, `${JOUR}T07:00`, 7, { envoyes: faits.slice(0, 2) }).map((n) => n.corps)).toEqual(faits.slice(2));
    expect(fileSavoir(p, `${JOUR}T07:00`, 7, { envoyes: faits })).toEqual([]);
  });

  it("un fait programmé mais pas encore parti reste à venir ; un stockage illisible ne bloque rien", () => {
    const suivi = { envoyes: ["a"], programmes: [{ quand: `${JOUR}T11:30`, fait: "b" }] };
    expect(noterFaitsPasses(suivi, `${JOUR}T11:00`).envoyes).toEqual(["a"]);
    expect(noterFaitsPasses(suivi, `${JOUR}T12:00`)).toEqual({ envoyes: ["a", "b"], programmes: [] });
    expect(lireFaitsStockes("{abîmé")).toEqual({ envoyes: [], programmes: [] });
    expect(lireFaitsStockes(JSON.stringify({ envoyes: ["a", 3], programmes: [null, { quand: 1 }] }))).toEqual({ envoyes: ["a"], programmes: [] });
  });

  it("coupé dans Réglages, ou sans fait dans le plan : rien", () => {
    const p = depart();
    expect(fileSavoir({ ...p, profil: { motDuJour: true, questions: true, saviezVous: false } }, `${JOUR}T07:00`)).toEqual([]);
    const sansFaits = structuredClone(p);
    for (const c of sansFaits.suivi.plan.competences) for (const e of c.etapes) delete e.faits;
    expect(fileSavoir(sansFaits, `${JOUR}T07:00`)).toEqual([]);
  });

  it("le plan Python a 2 ou 3 faits par étape ; un fait mal formé est retiré avec un avertissement", () => {
    for (const { etape } of indexerEtapes(planJson as unknown as Plan)) {
      expect(faitsDeLEtape(etape).length).toBeGreaterThanOrEqual(2);
      expect(faitsDeLEtape(etape).length).toBeLessThanOrEqual(3);
    }
    const abime = structuredClone(planJson as unknown as Plan);
    (abime.competences[0]!.etapes[0]! as unknown as { faits: unknown[] }).faits = ["  Un fait.  ", 4, "x".repeat(201)];
    const r = nettoyerFaits(abime);
    expect(r.avertissements).toHaveLength(2);
    expect(r.plan.competences[0]!.etapes[0]!.faits).toEqual(["Un fait."]);
  });
});
