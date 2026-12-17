import { describe, expect, it } from "vitest";
import { ajouterRepondue, REPONDUES_GARDEES } from "../app/src/logique/repondues";
import {
  REGLAGES_PAR_DEFAUT,
  actualiser,
  appliquer,
  avancer,
  nouveauParcours,
  type Parcours,
} from "../app/src/parcours";
import {
  BOUTONS_MAX,
  LIBELLE_MAX,
  REPONSES,
  aiguiller,
  categorieDe,
  categorieDeReponse,
  categoriePourAction,
  erreursRegistre,
  habillage,
  type CategorieNotification,
} from "../app/src/reponses";
import { indexerEtapes } from "../src/index.js";
import { ok } from "./outils.js";

/**
 * Points d'extension de l'application (lot A0) : registre des catégories de
 * notification, aiguillage des réponses, une seule réponse par notification,
 * transformation générique du parcours. Logique pure, sans React Native.
 */

const JOUR = "2026-12-17";
/** Messages à 8 h : ces scénarios répondent à un message parti avant la séance. */
const depart = (): Parcours => ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, heureEnvoi: "08:00" }, JOUR));
const seances = (p: Parcours) => p.suivi.journal.filter((e) => e.type === "seance").length;

/** Catégorie fictive, pour vérifier l'aiguillage d'un registre à plusieurs entrées. */
const ESSAI: CategorieNotification = {
  id: "essai",
  boutons: [
    { id: "oui", titre: "Oui" },
    { id: "non", titre: "Non" },
  ],
  cles: ["revision"],
  repondre: (p, action, _quand, _texte, donnees) => ({
    parcours: p,
    confirmation: `essai ${action} ${String(donnees?.question ?? "")}`.trim(),
  }),
};

describe("RG1 · registre des catégories de notification", () => {
  it("chaque catégorie a 1 à 3 boutons de 10 caractères au plus, des identifiants valides et uniques", () => {
    expect(erreursRegistre()).toEqual([]);
    for (const c of REPONSES) {
      expect(c.boutons.length).toBeLessThanOrEqual(BOUTONS_MAX);
      for (const b of c.boutons) expect([...b.titre].length).toBeLessThanOrEqual(LIBELLE_MAX);
    }
  });

  it("signale un libellé trop long, un quatrième bouton et un identifiant avec « - »", () => {
    const fautive: CategorieNotification = {
      ...ESSAI,
      id: "mal-nommee",
      boutons: [
        { id: "a", titre: "Onze lettres" },
        { id: "b", titre: "B" },
        { id: "c", titre: "C" },
        { id: "d", titre: "D" },
      ],
    };
    expect(erreursRegistre([fautive])).toHaveLength(3);
  });

  it("la catégorie « seance » est la première, avec ses trois boutons et la saisie de « Je retiens »", () => {
    const seance = REPONSES[0]!;
    expect(seance.id).toBe("seance");
    expect(seance.boutons.map((b) => b.id)).toEqual(["avance", "retiens", "demain"]);
    expect(seance.boutons[1]!.saisie).toBeDefined();
    expect(seance.boutons.every((b) => !b.ouvreApplication)).toBe(true);
  });

  it("associe une clé de message à sa catégorie et habille la notification", () => {
    const p = actualiser(depart(), `${JOUR}T07:00`);
    const n = p.file[0]!;
    expect(categorieDe(n.cle)).toBe("seance");
    expect(habillage(n, p)).toEqual({ texte: n.texte, categorie: "seance", donnees: {} });
    expect(habillage({ ...n, cle: "epreuve_disponible" }, p).categorie).toBeNull();
  });
});

describe("RG2 · aiguillage des réponses par catégorie", () => {
  it("une réponse « seance » passe par la fonction de la catégorie", () => {
    const r = aiguiller(depart(), { categorie: "seance", action: "retiens", quand: `${JOUR}T19:00`, texte: "les listes" });
    expect(r?.confirmation).toBe("Séance notée, avec « les listes ».");
    expect(r?.parcours.suivi.journal.at(-1)).toMatchObject({ type: "seance", note: "les listes" });
  });

  it("chaque catégorie reçoit ses réponses, avec les données de la notification", () => {
    const registre = [...REPONSES, ESSAI];
    const p = depart();
    const r = aiguiller(p, { categorie: "essai", action: "non", quand: `${JOUR}T19:00`, donnees: { question: 12 } }, registre);
    expect(r?.confirmation).toBe("essai non 12");
    expect(r?.parcours).toBe(p);
    const s = aiguiller(p, { categorie: "seance", action: "avance", quand: `${JOUR}T19:00` }, registre);
    expect(s && seances(s.parcours)).toBe(1);
  });

  it("une catégorie inconnue, ou un bouton qu'elle ne déclare pas, est sans effet", () => {
    const p = depart();
    expect(aiguiller(p, { categorie: "inconnue", action: "avance", quand: `${JOUR}T19:00` })).toBeNull();
    expect(aiguiller(p, { categorie: null, action: "avance", quand: `${JOUR}T19:00` })).toBeNull();
    expect(aiguiller(p, { categorie: "seance", action: "oui", quand: `${JOUR}T19:00` })).toBeNull();
    expect(categoriePourAction("seance", "expo.modules.notifications.actions.DEFAULT")).toBeNull();
    expect(categoriePourAction("inconnue", "avance")).toBeNull();
    expect(categoriePourAction("seance", "demain")?.id).toBe("seance");
    expect(seances(p)).toBe(0);
  });

  it("retrouve la catégorie d'une réponse : données, puis système, puis clé du message", () => {
    expect(categorieDeReponse({ categorie: "essai", cle: "ensemble" }, "seance")).toBe("essai");
    expect(categorieDeReponse({ cle: "ensemble" }, "autre")).toBe("autre");
    // Notification programmée avant le lot A0 : seulement la clé et l'instant.
    expect(categorieDeReponse({ cle: "ensemble", quand: `${JOUR}T08:00` }, null)).toBe("seance");
    expect(categorieDeReponse({ cle: "attend" }, null)).toBeNull();
    expect(categorieDeReponse({}, null)).toBeNull();
  });
});

describe("RG3 · une seule réponse par notification", () => {
  it("refuse une deuxième réponse à la même notification", () => {
    const une = ajouterRepondue([], "msg-2026-12-17T08:00");
    expect(une).toEqual(["msg-2026-12-17T08:00"]);
    expect(ajouterRepondue(une!, "msg-2026-12-17T08:00")).toBeNull();
    expect(ajouterRepondue(une!, "msg-2026-12-18T08:00")).toHaveLength(2);
  });

  it("garde la trace des dernières notifications répondues seulement", () => {
    let liste: string[] = [];
    for (let i = 0; i < REPONDUES_GARDEES + 5; i += 1) liste = ajouterRepondue(liste, `n${i}`)!;
    expect(liste).toHaveLength(REPONDUES_GARDEES);
    expect(liste[0]).toBe("n5");
  });
});

describe("RG4 · transformation générique du parcours (modifier)", () => {
  it("accepte une action du moteur qui rend un Resultat, et recalcule la file", () => {
    const p = actualiser(depart(), `${JOUR}T07:00`);
    const r = ok(appliquer(p, (q, quand) => avancer(q, quand, "boucles"), `${JOUR}T08:30`));
    expect(r.suivi.journal.map((e) => e.type)).toEqual(["message", "seance"]);
    expect(r.file.every((n) => n.quand > `${JOUR}T08:30`)).toBe(true);
  });

  it("accepte une transformation qui rend directement un parcours", () => {
    const p = depart();
    const r = ok(appliquer(p, (q) => ({ ...q, reglages: { ...q.reglages, ton: "exigeant" } }), `${JOUR}T07:00`));
    expect(r.reglages.ton).toBe("exigeant");
    expect(p.reglages.ton).toBe("encourageant");
  });

  it("un refus renvoie l'erreur sans rien changer", () => {
    let p = depart();
    const n = indexerEtapes(p.suivi.plan)[0]!.fin;
    for (let i = 0; i < n; i += 1) p = ok(avancer(p, `2026-12-${String(17 + i).padStart(2, "0")}T19:00`));
    const avant = JSON.stringify(p);
    const r = appliquer(p, (q, quand) => avancer(q, quand), "2026-12-30T19:00");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur).toContain("épreuve");
    expect(JSON.stringify(p)).toBe(avant);
  });
});
