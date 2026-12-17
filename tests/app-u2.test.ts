import { describe, expect, it } from "vitest";
import {
  CLE_COMPAGNON,
  EXPLICATION_COMPAGNON,
  NOM_MAX,
  appliquerChoix,
  choixActuel,
  compagnonDe,
  compagnonParDefaut,
  erreurNom,
  lireCompagnonStocke,
  nomRetenu,
  optionsCompagnon,
} from "../app/src/compagnon-choisi";
import { changementDePalier, TEXTES_BILAN } from "../app/src/logique/bilan";
import { legendeCarte, resumeCarte } from "../app/src/logique/carteEtBilans";
import { apparenceCompagnon, etatCompagnon, nomCompagnon, vueCompagnon } from "../app/src/logique/compagnon";
import { galaxie, libelleAstre } from "../app/src/logique/galaxie";
import { changerDeParcours } from "../app/src/logique/plan-importe";
import { confirmation } from "../app/src/logique/replanification";
import { compagnonDuFichier, fichierExport, lireFichier } from "../app/src/logique/sauvegarde";
import { REGLAGES_PAR_DEFAUT, SOURCE_EXEMPLE, appliquer, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import { UNIVERS } from "../app/src/univers";
import { exporterJournal } from "../src/index";
import { ok } from "./outils.js";

/** Lot U2 (docs/spec-univers.md, section 6) : Mira et Rigel branchés dans l'application. */

const JOUR = "2027-01-04";
const RIGEL = { personnage: "rigel" as const, nom: "Rigel" };

function parcours(registre: "personnage" | "sobre" = "personnage"): Parcours {
  return ok(nouveauParcours({ ...REGLAGES_PAR_DEFAUT, registre }, JOUR));
}

function avecSeances(p: Parcours, n: number): Parcours {
  for (let i = 0; i < n; i += 1) p = ok(appliquer(p, (x, q) => avancer(x, q), `${JOUR}T${String(8 + i).padStart(2, "0")}:00`));
  return p;
}

describe("U2-1 · préférences du compagnon (clé « shuhari.compagnon »)", () => {
  it("absente ou illisible : Mira et son nom par défaut, sans erreur", () => {
    expect(CLE_COMPAGNON).toBe("shuhari.compagnon");
    expect(lireCompagnonStocke(null)).toEqual({ personnage: "mira", nom: "Mira" });
    expect(lireCompagnonStocke("{abîmé")).toEqual(compagnonParDefaut());
    expect(lireCompagnonStocke("null")).toEqual(compagnonParDefaut());
    expect(lireCompagnonStocke(JSON.stringify({ personnage: "zorg", nom: "Z" }))).toEqual(compagnonParDefaut());
  });

  it("valide : le personnage et le nom, sans espaces autour", () => {
    expect(lireCompagnonStocke(JSON.stringify({ personnage: "rigel", nom: "  Orion  " }))).toEqual({ personnage: "rigel", nom: "Orion" });
  });

  it("nom vide ou trop long : le nom par défaut du personnage", () => {
    expect(lireCompagnonStocke(JSON.stringify({ personnage: "rigel", nom: "   " }))).toEqual(RIGEL);
    expect(lireCompagnonStocke(JSON.stringify({ personnage: "rigel", nom: "x".repeat(NOM_MAX + 1) }))).toEqual(RIGEL);
    expect(nomRetenu("x".repeat(NOM_MAX), "mira")).toBe("x".repeat(NOM_MAX));
    expect(erreurNom("x".repeat(NOM_MAX + 1))).toMatch(/20 caractères/);
    expect(erreurNom("")).toBeNull();
    expect(erreurNom(`  ${"x".repeat(NOM_MAX)}  `)).toBeNull();
  });

  it("un parcours sans compagnon rangé a Mira", () => {
    expect(compagnonDe(parcours())).toEqual(compagnonParDefaut());
  });
});

describe("U2-2 · le choix à l'installation et dans les réglages (6.1, 6.2)", () => {
  it("trois choix : Mira, Rigel, un simple cercle", () => {
    expect(optionsCompagnon().map((o) => o.titre)).toEqual(["Mira", "Rigel", "Un simple cercle"]);
    expect(optionsCompagnon()[2]!.effet).toBe("Des messages factuels, sans personnage");
    expect(EXPLICATION_COMPAGNON).toMatch(/^Ton compagnon, c’est toi qui suis le plan à la lettre\./);
  });

  it("le cercle met le registre à sobre ; un personnage le remet à personnage", () => {
    const r = appliquerChoix(REGLAGES_PAR_DEFAUT, compagnonParDefaut(), "cercle");
    expect(r.reglages.registre).toBe("sobre");
    expect(choixActuel(r.reglages.registre, r.compagnon)).toBe("cercle");
    const s = appliquerChoix(r.reglages, r.compagnon, "rigel");
    expect(s.reglages.registre).toBe("personnage");
    expect(s.compagnon).toEqual(RIGEL);
  });

  it("le nom donné par l'utilisateur reste quand il change de personnage", () => {
    expect(appliquerChoix(REGLAGES_PAR_DEFAUT, { personnage: "mira", nom: "Stella" }, "rigel").compagnon).toEqual({
      personnage: "rigel",
      nom: "Stella",
    });
  });

  it("changer de personnage ne change ni le journal ni le palier", () => {
    const p = avecSeances(parcours(), 3);
    const r = appliquerChoix(p.reglages, compagnonDe(p), "rigel");
    const q: Parcours = { ...p, reglages: r.reglages, compagnon: r.compagnon };
    expect(q.suivi.journal).toEqual(p.suivi.journal);
    const jour = "2027-02-01";
    expect(etatCompagnon(q, jour).palier).toBe(etatCompagnon(p, jour).palier);
    expect(etatCompagnon(q, jour).compagnon).toEqual(RIGEL);
  });
});

describe("U2-3 · figure et description accessible (6.3)", () => {
  it("registre personnage : le nom choisi et le palier", () => {
    const a = apparenceCompagnon(2, "personnage", { personnage: "mira", nom: "Stella" });
    expect(a.forme).toBe("personnage");
    expect(a.description).toMatch(/^Stella, .*palier 2 sur 5 : /);
    expect(a.compagnon).toEqual({ personnage: "mira", nom: "Stella" });
  });

  it("registre sobre : le cercle, sans personnage", () => {
    const a = apparenceCompagnon(3, "sobre", RIGEL);
    expect(a.forme).toBe("repere");
    expect(a.compagnon).toBeUndefined();
    expect(a.description).toBe("Repère du plan");
  });

  it("chaque palier de chaque personnage donne une image SVG avec les couleurs du jeu courant", () => {
    for (const perso of UNIVERS.personnages) {
      for (const palier of perso.paliers) {
        const svg = palier.image({ contour: "#010203", fond: "#040506" });
        expect(svg).toMatch(/^<svg/);
        expect(svg).toContain("#010203");
      }
    }
  });
});

describe("U2-4 · bilan de compétence : la nouvelle image et sa ligne (6.4)", () => {
  it("quand le palier change, « Mira a changé : … » avec le nom choisi", () => {
    const p = { ...parcours(), compagnon: { personnage: "mira" as const, nom: "Stella" } };
    const c = changementDePalier(p, 0, 5);
    expect(c?.palier).toBe(2);
    expect(c?.phrase).toMatch(/^Stella a changé : \+ /);
  });

  it("pas de changement de palier : rien ; registre sobre : rien", () => {
    expect(changementDePalier(parcours(), 1, 5)).toBeNull();
    expect(changementDePalier(parcours("sobre"), 0, 5)).toBeNull();
  });

  it("la dernière compétence mène au dernier palier", () => {
    expect(changementDePalier(parcours(), 4, 5)?.palier).toBe(5);
  });
});

describe("U2-5 · les textes de la carte et des bilans viennent du vocabulaire (6.5)", () => {
  const v = UNIVERS.vocabulaire;

  it("légende de la carte", () => {
    const l = legendeCarte(false);
    expect(l[0]).toBe(`Une ${v.etape.singulier} est une étape. Elle s’allume quand son jalon est validé.`);
    expect(l[1]).toBe(`Un ${v.competence.singulier} est une compétence. Il brille quand elle est acquise.`);
    expect(l[2]).toBe(`Le ${v.objectif.singulier}, en pointillés, est ton objectif.`);
  });

  it("résumé et libellés des astres", () => {
    const p = parcours();
    const g = galaxie(p, JOUR);
    expect(resumeCarte(g)).toMatch(new RegExp(`^0 ${v.competence.singulier} allumé sur \\d+`));
    expect(libelleAstre(g, { type: "planete", index: 0 })).toMatch(/^Planète, étape 1 : /);
    expect(libelleAstre(g, { type: "soleil", index: 0 })).toMatch(/^Soleil, compétence 1 : /);
  });

  it("bilans de compétence", () => {
    expect(TEXTES_BILAN.encourageant({ competence: "X", dernier: false })).toMatch(/^Un soleil de plus : « X »/);
    expect(TEXTES_BILAN.encourageant({ competence: "X", dernier: true })).toMatch(/^Dernier soleil atteint : « X »/);
    expect(TEXTES_BILAN.exigeant({ competence: "X", dernier: true })).toContain("c’était le dernier soleil");
  });
});

describe("U2-6 · le nom dans les phrases à la troisième personne (6.6)", () => {
  it("le nom choisi, en registre personnage ; « Ton soi idéal » en registre sobre", () => {
    const p = { ...parcours(), compagnon: RIGEL };
    expect(nomCompagnon(p)).toBe("Rigel");
    expect(nomCompagnon({ ...parcours("sobre"), compagnon: RIGEL })).toBe("Ton soi idéal");
    expect(vueCompagnon(p, vueDuJour(p, JOUR)).nom).toBe("Rigel");
    expect(legendeCarte(false, "Rigel").at(-1)).toBe("Rigel est ton soi idéal.");
    expect(confirmation("decaler", p.suivi, "Rigel")).toMatch(/Rigel repart de là où tu en es\.$/);
  });

  it("la situation d'Aujourd'hui nomme le compagnon", () => {
    const p = { ...avecSeances(parcours(), 4), compagnon: RIGEL };
    expect(vueDuJour(p, JOUR).situation).toMatch(/^Tu as \d+ séances? d’avance sur Rigel\.$/);
  });
});

describe("U2-7 · sauvegarde avec le compagnon (6.7)", () => {
  const quand = `${JOUR}T20:00`;

  it("l'export ajoute le compagnon ; la restauration le reprend", () => {
    const p = { ...avecSeances(parcours(), 1), compagnon: { personnage: "rigel" as const, nom: "Orion" } };
    const f = fichierExport(p, quand);
    expect(JSON.parse(f.texte).compagnon).toEqual({ personnage: "rigel", nom: "Orion" });
    const l = lireFichier(f.texte, `${JOUR}T21:00`);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.compagnon).toEqual({ personnage: "rigel", nom: "Orion" });
  });

  it("une sauvegarde plus ancienne, sans champ compagnon, se restaure avec Mira", () => {
    const p = avecSeances(parcours(), 1);
    const l = lireFichier(exporterJournal(p.suivi, p.reglages, quand), `${JOUR}T21:00`);
    if (!l.ok) throw new Error(l.raison);
    expect(l.parcours.compagnon).toEqual(compagnonParDefaut());
  });

  it("un champ compagnon illisible est ignoré, sans refuser la sauvegarde", () => {
    const p = avecSeances(parcours(), 1);
    const f = JSON.parse(fichierExport(p, quand).texte) as Record<string, unknown>;
    f["compagnon"] = { personnage: "zorg" };
    expect(compagnonDuFichier(JSON.stringify(f))).toEqual(compagnonParDefaut());
    expect(lireFichier(JSON.stringify(f), `${JOUR}T21:00`).ok).toBe(true);
  });

  it("changer de parcours garde le compagnon", () => {
    const p = { ...parcours(), compagnon: RIGEL };
    const apres = ok(appliquer(p, changerDeParcours(SOURCE_EXEMPLE), `${JOUR}T10:00`));
    expect(apres.compagnon).toEqual(RIGEL);
  });
});
