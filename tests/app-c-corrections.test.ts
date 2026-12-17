import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MENU } from "../app/src/menu";
import { ACTIONS_SAUVEGARDE, LIEN_RESTAURER_INSTALLATION } from "../app/src/logique/reglages";
import {
  RAPPEL_FILE,
  dues,
  habillerRevision,
  phraseFile,
  questionDeRevision,
  tientEnBoutons,
} from "../app/src/logique/revision";
import { confirmationRestauration } from "../app/src/logique/sauvegarde";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, type Parcours } from "../app/src/parcours";
import { type Instant, type NotificationProgrammee, ajouterJours, indexerEtapes, jourDe } from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Lot C : corrections des écarts relevés par A10 (file de révision) et V6 (libellé « Je
 * bloque », composants fusionnés), et restauration d'une sauvegarde à l'installation
 * (choix A8 n° 1). Plan Python réel, parcours fictif.
 */

const JOUR = "2026-12-17";

function etapesValidees(n: number): { p: Parcours; jour: string } {
  let p = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
  let jour = JOUR;
  for (const e of indexerEtapes(p.suivi.plan).slice(0, n)) {
    for (let i = e.debut; i < e.fin; i += 1) {
      p = ok(avancer(p, `${jour}T19:00`));
      jour = ajouterJours(jour, 1);
    }
    p = { ...p, suivi: reussir(p.suivi, `${ajouterJours(jour, -1)}T20:00`) };
  }
  return { p, jour: ajouterJours(jour, -1) };
}

const notif = (quand: Instant): NotificationProgrammee => ({
  cle: "revision",
  ton: "encourageant",
  registre: "personnage",
  variante: 0,
  texte: "révision due.",
  quand,
});

const lire = (chemin: string) => readFileSync(chemin, "utf8");

describe("C1 · notifications de révision (écarts A10 n° 1 et 2)", () => {
  it("une notion sans question à boutons en tête de file ne bloque plus les suivantes", () => {
    const { p, jour } = etapesValidees(2);
    const quand = `${ajouterJours(jour, 1)}T08:00`;
    const file = dues(p, jourDe(quand));
    const premiere = file[0]!;
    const q0 = questionDeRevision(p.suivi, premiere.notion);
    expect(q0 === null || !tientEnBoutons(q0)).toBe(true);

    const h = habillerRevision(notif(quand), p);
    expect(h.categorie).toMatch(/^revision_[0-9a-z]+$/);
    const notion = String(h.donnees.notion);
    expect(notion).not.toBe(premiere.notion);
    expect(file.map((c) => c.notion)).toContain(notion);
    const q = questionDeRevision(p.suivi, notion)!;
    expect(tientEnBoutons(q)).toBe(true);
    // Le texte nomme la notion posée, puisque ce n'est pas celle du message du moteur.
    expect(h.texte.split("\n").slice(0, 2)).toEqual([`Révision de « ${notion} ».`, q.question]);
  });

  it("au-delà de quelques notions dues, la notification dit combien attendent", () => {
    expect(RAPPEL_FILE).toBe(3);
    expect(phraseFile(1)).toBeNull();
    expect(phraseFile(2)).toBeNull();
    expect(phraseFile(3)).toBe("Encore 2 notions à revoir dans l’application.");
    const { p, jour } = etapesValidees(2);
    const quand = `${ajouterJours(jour, 1)}T08:00`;
    const n = dues(p, jourDe(quand)).length;
    expect(n).toBeGreaterThanOrEqual(RAPPEL_FILE);
    expect(habillerRevision(notif(quand), p).texte.split("\n").at(-1)).toBe(phraseFile(n));
  });
});

describe("C2 · « Je bloque » partout (écart V6 n° 1)", () => {
  it("la section Plus dit « Je bloque », comme l'écran et la carte de séance", () => {
    expect(MENU).toContainEqual({ libelle: "Je bloque", route: "/bloque" });
    expect(MENU.some((e) => e.libelle === "Je suis bloqué")).toBe(false);
  });
});

describe("C3 · un seul bloc autour du compagnon (écart V6 n° 3)", () => {
  it("EtatVide n'est plus qu'un réglage de BlocCompagnon", () => {
    const etatVide = lire("app/src/composants/EtatVide.tsx");
    expect(etatVide).toContain("<BlocCompagnon");
    expect(etatVide).not.toContain("FigureCompagnon");
    expect(lire("app/src/composants/BlocCompagnon.tsx")).toContain("sansParcours");
  });
});

describe("C4 · restaurer une sauvegarde à l'installation (choix A8 n° 1)", () => {
  it("l'installation propose un lien discret vers la restauration", () => {
    const installation = lire("app/src/app/installation.tsx");
    expect(installation).toContain("LIEN_RESTAURER_INSTALLATION");
    expect(installation).toContain("router.push('/sauvegarde')");
    expect(LIEN_RESTAURER_INSTALLATION).toBe("J’ai déjà une sauvegarde");
    expect(ACTIONS_SAUVEGARDE.restaurer.titre).toBe("Restaurer une sauvegarde");
  });

  it("l'écran Sauvegarde s'ouvre sans parcours et n'y propose que la restauration", () => {
    const ecran = lire("app/src/app/sauvegarde.tsx");
    expect(ecran).not.toContain("Redirect");
    expect(ecran).toContain("ACTIONS_SAUVEGARDE.restaurer");
    expect(ecran).toContain("enregistrer(importe)");
  });

  it("la confirmation ne parle d'effacer que s'il y a un parcours en cours", () => {
    const sans = confirmationRestauration("Objectif fictif", "Départ le 1er mars.", null);
    expect(sans.titre).toBe("Reprendre ce parcours ?");
    expect(sans.bouton).toBe("Reprendre");
    expect(sans.message).not.toContain("effacé");
    const avec = confirmationRestauration("Objectif fictif", "Départ le 1er mars.", "Départ le 2 février.");
    expect(avec.titre).toBe("Remplacer le parcours en cours ?");
    expect(avec.bouton).toBe("Remplacer");
    expect(avec.message).toContain("qui sera effacé de ce téléphone :\nDépart le 2 février.");
  });
});

describe("C5 · spécification à jour (écart V6 n° 2)", () => {
  it("la section 10.2 de la spécification visuelle s'appelle « Carte »", () => {
    expect(lire("docs/spec-visuel.md")).toContain("### 10.2 Carte");
  });
});
