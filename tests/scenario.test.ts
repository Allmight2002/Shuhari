import { describe, expect, it } from "vitest";
import {
  type Instant,
  type Palier,
  type Plan,
  type Reglages,
  type Situation,
  type Suivi,
  SEUILS,
  ajouterJours,
  allegerRythme,
  calculerEtat,
  choisirMessageDuJour,
  declarerSeance,
  decalerDates,
  demarrerSuivi,
  enregistrerRevision,
  estDansPlage,
  exporterJournal,
  importerJournal,
  jourDe,
  messageApresEpreuve,
  noterMessage,
  passerEpreuve,
  refuserReplanification,
  revisionsDues,
  validerCatalogue,
  validerPlanAvecCatalogue,
} from "../src/index.js";
import {
  TEXTES,
  aleatoire,
  bonneReponse,
  catalogueDonnees,
  mauvaiseReponse,
  ok,
  planDonnees,
} from "./outils.js";

const catalogue = ok(validerCatalogue(catalogueDonnees()));
const planReel = (): Plan => ok(validerPlanAvecCatalogue(planDonnees(), catalogue));
const reglages: Reglages = { ton: "exigeant", plage: { debut: "08:00", fin: "21:00" }, motivation: "changer de métier" };

function verifierTexte(texte: string) {
  expect(texte).not.toMatch(/[{}!]/);
  expect(texte.trim()).toBe(texte);
  expect(texte.length).toBeGreaterThan(0);
}

describe("S1 · parcours complet du plan Python, au rythme prévu", () => {
  it("de la première séance à l'épreuve finale, avec messages, épreuves et révisions", () => {
    let s = ok(demarrerSuivi(planReel(), "2027-01-04"));
    const situations = new Set<Situation>();
    const paliers: Palier[] = [];
    const cles = new Set<string>();
    let jour = "2027-01-04";

    while (!calculerEtat(s, jour).termine && jour <= "2027-06-30") {
      // Matin : message du compagnon, et révision si c'est ce qu'il propose.
      const m = choisirMessageDuJour(s, reglages, `${jour}T09:00`, TEXTES);
      if (m) {
        verifierTexte(m.texte);
        cles.add(m.cle);
        s = ok(noterMessage(s, `${jour}T09:00`, m.cle, m.variante));
        if (m.cle === "revision") {
          const notion = revisionsDues(s, jour)[0]!.notion;
          s = ok(enregistrerRevision(s, `${jour}T09:05`, notion, true));
        }
      }
      // Soir : l'utilisateur fait les séances prévues, puis l'épreuve si elle est disponible.
      let etat = calculerEtat(s, jour);
      situations.add(etat.situation);
      expect(etat.replanificationProposee).toBe(false);
      let minute = 0;
      while (etat.seancesUtilisateur < etat.seancesCompagnon) {
        s = ok(declarerSeance(s, `${jour}T19:${String(minute).padStart(2, "0")}`));
        minute += 1;
        etat = calculerEtat(s, jour);
      }
      if (etat.epreuveDisponible && etat.etapeCourante) {
        const r = ok(passerEpreuve(s, `${jour}T20:00`, bonneReponse(etat.etapeCourante.etape)));
        expect(r.evaluation.reussie).toBe(true);
        s = r.suivi;
        const reaction = messageApresEpreuve(s, reglages, r.evaluation.notionsARevoir, jour, TEXTES);
        expect(reaction?.cle).toBe("epreuve_reussie");
        verifierTexte(reaction!.texte);
        s = ok(noterMessage(s, `${jour}T20:01`, reaction!.cle, reaction!.variante));
      }
      paliers.push(calculerEtat(s, jour).palier);
      jour = ajouterJours(jour, 1);
    }

    const fin = calculerEtat(s, jour);
    expect(fin.termine).toBe(true);
    expect(fin.jalonsValides).toBe(12);
    expect(fin.seancesUtilisateur).toBe(43);
    expect(jour).toBe("2027-04-18"); // fini le 17 avril, date visée
    expect(situations.has("absence")).toBe(false);
    expect(situations.has("retard")).toBe(false);
    expect([...new Set(paliers)]).toEqual([1, 2, 3, 4, 5]);
    for (let i = 1; i < paliers.length; i += 1) expect(paliers[i]!).toBeGreaterThanOrEqual(paliers[i - 1]!);
    expect(cles.has("revision")).toBe(true);
    expect(cles.has("seance_difficile")).toBe(true);
  });
});

describe("S2 · invariants sur des parcours aléatoires", () => {
  const graines = Array.from({ length: 40 }, (_, i) => i + 1);

  it.each(graines)("graine %i", (graine) => {
    const hasard = aleatoire(graine);
    const plan = planReel();
    let s: Suivi = ok(demarrerSuivi(plan, "2027-01-04"));
    const regl: Reglages = { ...reglages, ton: hasard() < 0.5 ? "encourageant" : "exigeant" };
    // Profil : assidu, irrégulier ou décrocheur.
    const assiduite = [0.9, 0.5, 0.15][graine % 3]!;
    let jour = "2027-01-04";
    let palierPrecedent = 1;
    let jalonsPrecedents = 0;

    for (let j = 0; j < 220; j += 1) {
      const a = (h: string): Instant => `${jour}T${h}`;
      // Message du jour à une heure au hasard.
      const heure = `${String(6 + Math.floor(hasard() * 17)).padStart(2, "0")}:00`;
      const m = choisirMessageDuJour(s, regl, a(heure), TEXTES);
      if (m) {
        expect(estDansPlage(a(heure), regl.plage)).toBe(true);
        verifierTexte(m.texte);
        s = ok(noterMessage(s, a(heure), m.cle, m.variante));
      }
      const etat0 = calculerEtat(s, jour);
      if (etat0.termine) break;

      // Réponse éventuelle à une proposition de replanification.
      if (etat0.replanificationProposee && hasard() < 0.7) {
        const choix = hasard();
        if (choix < 0.33) s = ok(refuserReplanification(s, a("23:00")));
        else if (choix < 0.66) s = ok(decalerDates(s, a("23:00"), 1 + Math.floor(hasard() * 30)));
        else s = ok(allegerRythme(s, a("23:00"), 1 + Math.floor(hasard() * 4)));
        expect(validerPlanAvecCatalogue(s.plan, catalogue).ok).toBe(true);
      }

      // Activité de la journée.
      if (hasard() < assiduite) {
        const due = revisionsDues(s, jour)[0];
        if (due && hasard() < 0.5) s = ok(enregistrerRevision(s, a("23:10"), due.notion, hasard() < 0.7));
        const n = 1 + Math.floor(hasard() * 2);
        for (let k = 0; k < n; k += 1) {
          const r = declarerSeance(s, a(`23:2${k}`));
          if (r.ok) s = r.valeur;
          else expect(["epreuve_requise", "parcours_termine"]).toContain(r.erreur);
        }
        const e = calculerEtat(s, jour);
        if (e.epreuveDisponible && e.etapeCourante) {
          const etape = e.etapeCourante.etape;
          const reponse = hasard() < 0.6 ? bonneReponse(etape) : mauvaiseReponse(etape);
          s = ok(passerEpreuve(s, a("23:30"), reponse)).suivi;
        }
      }

      // Invariants.
      const e = calculerEtat(s, jour);
      if (e.etapeCourante) {
        const { debut, fin } = e.etapeCourante;
        expect(e.seancesUtilisateur).toBeGreaterThanOrEqual(debut);
        expect(e.seancesUtilisateur).toBeLessThanOrEqual(fin);
        expect(e.seancesCompagnon).toBeLessThanOrEqual(fin); // jamais au-delà d'un jalon non validé
        expect(e.ecart).toBeLessThanOrEqual(fin - debut); // l'écart ne dépasse jamais une étape
        expect(e.epreuveDisponible).toBe(e.seancesUtilisateur === fin);
      }
      expect(e.palier).toBeGreaterThanOrEqual(palierPrecedent); // le personnage ne régresse jamais
      expect(e.jalonsValides).toBeGreaterThanOrEqual(jalonsPrecedents);
      if (e.joursSansActivite >= SEUILS.joursAbsenceTonEncourageant) {
        const mm = choisirMessageDuJour(s, regl, a("20:59"), TEXTES);
        if (mm) expect(mm.ton).toBe("encourageant");
      }
      // Le journal écrit par le moteur passe toujours l'import (rejeu des règles, audit 2).
      if (j % 10 === 0) expect(importerJournal(exporterJournal(s, regl, a("23:59")), catalogue).ok).toBe(true);
      palierPrecedent = e.palier;
      jalonsPrecedents = e.jalonsValides;
      jour = ajouterJours(jour, 1);
    }

    // Jamais plus d'un message par jour.
    const parJour = new Map<string, number>();
    for (const ev of s.journal) {
      if (ev.type === "message") parJour.set(jourDe(ev.quand), (parJour.get(jourDe(ev.quand)) ?? 0) + 1);
    }
    for (const n of parJour.values()) expect(n).toBe(1);
    expect(importerJournal(exporterJournal(s, regl, `${jour}T23:59`), catalogue).ok).toBe(true);
    // Le journal reste chronologique.
    for (let i = 1; i < s.journal.length; i += 1) expect(s.journal[i]!.quand >= s.journal[i - 1]!.quand).toBe(true);
  });
});
