import { describe, expect, it } from "vitest";
import { ajouterRepondue } from "../app/src/logique/repondues";
import {
  ACTION_OUVRIR,
  ACTION_TOUCHER,
  BOUTONS_QUESTION,
  CATEGORIES_REVISION,
  LIBELLE_BOUTON,
  compterQuestionsEnBoutons,
  dejaRevisee,
  habillerRevision,
  idCategorieQuestion,
  ouvreRevision,
  questionDeRevision,
  questionsDuPlan,
  reviser,
  tientEnBoutons,
} from "../app/src/logique/revision";
import { PLAN } from "../app/src/moteur";
import { REGLAGES_PAR_DEFAUT, actualiser, avancer, nouveauParcours, type Parcours } from "../app/src/parcours";
import {
  BOUTONS_MAX,
  LIBELLE_MAX,
  REPONSES,
  aiguiller,
  categorie,
  categorieDeReponse,
  erreursRegistre,
  habillage,
  registre,
} from "../app/src/reponses";
import {
  type Instant,
  type NotificationProgrammee,
  ajouterJours,
  calculerEtat,
  fileDeRevision,
  indexerEtapes,
  jourDe,
} from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Révisions (lot A3) : question posée, catégories de notification dont les
 * choix sont les boutons, aiguillage d'une réponse, refus d'une deuxième
 * réponse. Plan Python réel, parcours fictif.
 */

const JOUR = "2026-12-17";

/** Valide les `n` premières étapes : une séance par jour, puis l'épreuve réussie le soir de la dernière. */
function etapesValidees(n: number): { p: Parcours; jour: string } {
  let p = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
  let jour = JOUR;
  for (const e of indexerEtapes(p.suivi.plan).slice(0, n)) {
    for (let i = e.debut; i < e.fin; i += 1) {
      p = ok(avancer(p, `${jour}T19:00`));
      jour = ajouterJours(jour, 1);
    }
    const veille = ajouterJours(jour, -1);
    p = { ...p, suivi: reussir(p.suivi, `${veille}T20:00`) };
  }
  return { p, jour: ajouterJours(jour, -1) };
}

/**
 * Étapes 1 (épreuve « sortie », sans question) et 2 (quiz) validées ; les
 * notions de l'étape 1 sont révisées le dernier jour : le lendemain, seules
 * celles de l'étape 2 sont dues.
 */
function etape2Due(): { p: Parcours; jour: string } {
  let { p, jour } = etapesValidees(2);
  for (const notion of indexerEtapes(p.suivi.plan)[0]!.etape.notions) p = ok(reviser(p, `${jour}T21:00`, notion, true));
  return { p, jour };
}

const notif = (quand: Instant, texte = "révision due."): NotificationProgrammee => ({
  cle: "revision",
  ton: "encourageant",
  registre: "personnage",
  variante: 0,
  texte,
  quand,
});

const revisions = (p: Parcours) => p.suivi.journal.filter((e) => e.type === "revision");

describe("RV1 · questions dont les choix tiennent en boutons", () => {
  it("41 questions sur 62 du plan Python ont au plus 3 choix de 10 caractères au plus", () => {
    expect(compterQuestionsEnBoutons(PLAN)).toEqual({ total: 62, enBoutons: 41 });
  });

  it("les limites recopiées sont celles du registre", () => {
    expect(LIBELLE_BOUTON).toBe(LIBELLE_MAX);
    expect(BOUTONS_QUESTION).toBe(BOUTONS_MAX);
    expect(tientEnBoutons({ notion: "n", niveau: "application", question: "q", choix: ["dix lettre", "b"], reponse: 0 })).toBe(true);
    expect(tientEnBoutons({ notion: "n", niveau: "application", question: "q", choix: ["onze lettre", "b"], reponse: 0 })).toBe(false);
  });

  it("le registre déclare la catégorie générique, puis une catégorie par question éligible, toutes valides", () => {
    expect(erreursRegistre()).toEqual([]);
    expect(CATEGORIES_REVISION).toHaveLength(42);
    // Lot P1 : REPONSES ne garde que les catégories fixes ; celles des questions dépendent du plan.
    expect(REPONSES.filter((c) => c.id.startsWith("revision"))).toHaveLength(1);
    expect(registre(PLAN).filter((c) => c.id.startsWith("revision"))).toHaveLength(42);
    expect(erreursRegistre(registre(PLAN))).toEqual([]);
    const generique = categorie("revision")!;
    expect(generique.cles).toEqual(["revision"]);
    expect(generique.boutons).toEqual([{ id: "ouvrir", titre: "Réviser", ouvreApplication: true }]);
    const qs = questionsDuPlan(PLAN);
    for (const c of CATEGORIES_REVISION.slice(1)) {
      const q = qs.find((x) => idCategorieQuestion(x) === c.id)!;
      expect(c.cles).toEqual([]);
      expect(c.boutons.map((b) => b.titre)).toEqual(q.choix);
      expect(c.boutons.every((b) => !b.ouvreApplication && !b.saisie)).toBe(true);
    }
  });
});

describe("RV2 · question posée", () => {
  it("reprend les questions du plan sur la notion, à tour de rôle d'une révision à l'autre", () => {
    const { p, jour } = etapesValidees(2);
    const lendemain = ajouterJours(jour, 1);
    const q1 = questionDeRevision(p.suivi, "modulo")!;
    expect(q1.notion).toBe("modulo");
    const apres = ok(reviser(p, `${lendemain}T19:00`, "modulo", true));
    const q2 = questionDeRevision(apres.suivi, "modulo")!;
    expect(q2.notion).toBe("modulo");
    expect(q2.question).not.toBe(q1.question);
    expect(questionDeRevision(p.suivi, "print")).toBeNull();
  });

  it("une révision ne fait avancer ni l'utilisateur ni le compagnon ; une notion hors de la file est refusée", () => {
    const { p, jour } = etapesValidees(2);
    const quand = `${ajouterJours(jour, 1)}T19:00`;
    const avant = calculerEtat(p.suivi, jourDe(quand));
    const apres = ok(reviser(p, quand, "variable", false));
    const etat = calculerEtat(apres.suivi, jourDe(quand));
    expect(etat.seancesUtilisateur).toBe(avant.seancesUtilisateur);
    expect(etat.seancesCompagnon).toBe(avant.seancesCompagnon);
    const refus = reviser(p, quand, "boucle while", true);
    expect(refus).toEqual({ ok: false, erreur: "Cette notion n’est pas encore en révision." });
  });
});

describe("RV3 · notification de révision", () => {
  it("les choix d'une question courte deviennent les boutons, la question s'ajoute au texte", () => {
    const { p, jour } = etape2Due();
    const quand = `${ajouterJours(jour, 1)}T08:00`;
    const due = fileDeRevision(p.suivi).find((c) => c.echeance <= jourDe(quand));
    expect(due).toBeDefined();
    const h = habillage(notif(quand), p);
    // Toutes dues le même jour : la première par nom, « division entière ».
    const q = questionDeRevision(p.suivi, "division entière")!;
    expect(tientEnBoutons(q)).toBe(true);
    expect(h.categorie).toMatch(/^revision_[0-9a-z]+$/);
    // Lot C : une dernière ligne rappelle les autres notions dues (écart A10 n° 1).
    expect(h.texte).toBe(`révision due.\n${q.question}\nEncore 3 notions à revoir dans l’application.`);
    expect(h.donnees).toEqual({ notion: "division entière", question: q.question });
    expect(categorie(h.categorie, p.suivi.plan)!.boutons.map((b) => b.titre)).toEqual(q.choix);
  });

  it("la file réelle du parcours contient une révision, habillée avec des boutons", () => {
    const { p, jour } = etape2Due();
    const actualise = actualiser(p, `${jour}T21:30`);
    const n = actualise.file.find((x) => x.cle === "revision");
    expect(n).toBeDefined();
    expect(habillage(n!, actualise).categorie).toMatch(/^revision/);
  });

  it("une notion sans question, ou une question aux choix trop longs : un bouton qui ouvre l'application", () => {
    const { p, jour } = etapesValidees(1);
    const h = habillage(notif(`${ajouterJours(jour, 1)}T08:00`), p);
    expect(h).toEqual({
      texte: "révision due.\nEncore 2 notions à revoir dans l’application.",
      categorie: "revision",
      donnees: { notion: "fichier .py" },
    });

    // Questions du plan rendues trop longues : même notion, catégorie générique.
    const { p: p2, jour: j2 } = etapesValidees(2);
    const longues = questionsDuPlan(PLAN).map((x) => ({ ...x, choix: x.choix.map((c) => `${c} un peu plus long`) }));
    const h2 = habillerRevision(notif(`${ajouterJours(j2, 1)}T08:00`), p2, longues);
    expect(h2.categorie).toBe("revision");
    expect(h2.texte.split("\n")[0]).toBe("révision due.");
  });

  it("une autre clé garde sa catégorie (séance)", () => {
    const { p, jour } = etapesValidees(2);
    expect(habillage({ ...notif(`${ajouterJours(jour, 1)}T08:00`), cle: "ensemble" }, p).categorie).toBe("seance");
  });
});

describe("RV4 · réponse depuis la notification", () => {
  function preparer() {
    const { p, jour } = etape2Due();
    const quand = `${ajouterJours(jour, 1)}T08:00`;
    const h = habillage(notif(quand), p);
    const q = questionDeRevision(p.suivi, "division entière")!;
    // Données telles que notifications.ts les programme.
    const donnees = { ...h.donnees, cle: "revision", quand, categorie: h.categorie! };
    return { p, q, donnees, reponse: `${ajouterJours(jour, 1)}T08:05` };
  }

  it("la bonne réponse est aiguillée vers la catégorie de la question et note une révision réussie", () => {
    const { p, q, donnees, reponse } = preparer();
    expect(categorieDeReponse(donnees, null)).toBe(donnees.categorie);
    const r = aiguiller(p, { categorie: donnees.categorie, action: `c${q.reponse}`, quand: reponse, donnees });
    expect(r?.confirmation).toBe(`Bonne réponse : « ${q.choix[q.reponse]} ». Révision notée.`);
    expect(revisions(r!.parcours).at(-1)).toEqual({ type: "revision", quand: reponse, notion: "division entière", reussie: true });
    expect(fileDeRevision(r!.parcours.suivi).find((c) => c.notion === "division entière")?.niveau).toBe(1);
  });

  it("une mauvaise réponse note une révision ratée et donne la bonne réponse", () => {
    const { p, q, donnees, reponse } = preparer();
    const faux = (q.reponse + 1) % q.choix.length;
    const r = aiguiller(p, { categorie: donnees.categorie, action: `c${faux}`, quand: reponse, donnees });
    expect(r?.confirmation).toBe(`La bonne réponse était « ${q.choix[q.reponse]} ». Révision notée, la notion revient bientôt.`);
    expect(revisions(r!.parcours).at(-1)).toMatchObject({ notion: "division entière", reussie: false });
  });

  it("refuse une deuxième réponse à la même notification, sans rien écrire", () => {
    const { p, q, donnees, reponse } = preparer();
    // Première barrière (actions.ts) : l'identifiant de la notification est déjà marqué.
    const marquees = ajouterRepondue([], `msg-${donnees.quand}`)!;
    expect(ajouterRepondue(marquees, `msg-${donnees.quand}`)).toBeNull();
    // Seconde barrière (logique pure) : une révision de la notion est déjà notée depuis l'envoi.
    const une = aiguiller(p, { categorie: donnees.categorie, action: `c${q.reponse}`, quand: reponse, donnees })!;
    const deux = aiguiller(une.parcours, { categorie: donnees.categorie, action: "c0", quand: `${reponse.slice(0, 11)}08:06`, donnees });
    expect(deux?.confirmation).toBe("Déjà noté : « division entière » est révisée.");
    expect(revisions(deux!.parcours)).toHaveLength(revisions(p).length + 1);
    expect(dejaRevisee(une.parcours.suivi, "division entière", donnees.quand)).toBe(true);
    expect(dejaRevisee(p.suivi, "division entière", donnees.quand)).toBe(false);
  });

  it("refuse une notification programmée pour une autre question, et un bouton inconnu", () => {
    const { p, q, donnees, reponse } = preparer();
    const r = aiguiller(p, {
      categorie: donnees.categorie,
      action: `c${q.reponse}`,
      quand: reponse,
      donnees: { ...donnees, question: "autre question" },
    });
    expect(r?.confirmation).toContain("Pas noté");
    expect(revisions(r!.parcours)).toEqual(revisions(p));
    expect(aiguiller(p, { categorie: donnees.categorie, action: "c7", quand: reponse, donnees })).toBeNull();
  });

  it("« Réviser » n'écrit aucune révision : l'écran de révision s'ouvre", () => {
    const { p, jour } = etapesValidees(1);
    const r = aiguiller(p, { categorie: "revision", action: ACTION_OUVRIR, quand: `${ajouterJours(jour, 1)}T08:05` });
    expect(r?.confirmation).toBe("La révision s’ouvre dans l’application.");
    expect(revisions(r!.parcours)).toHaveLength(0);
  });

  it("ouvre l'écran de révision pour « Réviser » ou la notification touchée, pas pour un choix ni une autre clé", () => {
    expect(ouvreRevision({ cle: "revision" }, ACTION_OUVRIR)).toBe(true);
    expect(ouvreRevision({ cle: "revision", categorie: "revision_3" }, ACTION_TOUCHER)).toBe(true);
    expect(ouvreRevision({ cle: "revision", categorie: "revision_3" }, "c0")).toBe(false);
    expect(ouvreRevision({ cle: "ensemble" }, ACTION_TOUCHER)).toBe(false);
    expect(ouvreRevision(undefined, ACTION_OUVRIR)).toBe(false);
  });
});
