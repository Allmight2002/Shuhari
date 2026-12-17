import { beforeAll, describe, expect, it } from "vitest";
import { bilanCompetence, bilanFinal, competencesAcquises, nouveauBilan } from "../app/src/logique/bilan";
import { recours } from "../app/src/logique/bloque";
import { etatCompagnon } from "../app/src/logique/compagnon";
import { epreuveDuJour, tenterEpreuve, type BilanEpreuve } from "../app/src/logique/epreuve";
import { evaluationAPasser, evaluationPassee, evaluationProposee, passer } from "../app/src/logique/evaluation";
import { galaxie } from "../app/src/logique/galaxie";
import { carteRetard, optionsProposees, propositionEnCours, transformation } from "../app/src/logique/replanification";
import { questionDeRevision, reviser } from "../app/src/logique/revision";
import { fichierExport, lireFichier, remplacerPar } from "../app/src/logique/sauvegarde";
import {
  REGLAGES_PAR_DEFAUT,
  actualiser,
  appliquer,
  avancer,
  nouveauParcours,
  vueDuJour,
  type Parcours,
} from "../app/src/parcours";
import { aiguiller, habillage } from "../app/src/reponses";
import {
  ajouterJours,
  calculerEtat,
  indexerEtapes,
  jourDe,
  questionsEvaluation,
  totalSeances,
  type DateJour,
  type Instant,
  type MomentEvaluation,
} from "../src/index.js";
import { bonneReponse, mauvaiseReponse, ok } from "./outils.js";

/**
 * Lot A10 : parcours complet sur le plan Python fictif, de bout en bout, en
 * passant uniquement par la logique de l'application (app/src), comme le
 * feraient les écrans et les notifications :
 * installation, évaluation de départ, séances (écran et notification),
 * retard puis replanification, épreuve ratée puis réussie, révision depuis une
 * notification, toutes les étapes, évaluation finale, bilans, galaxie, export
 * puis import sur un « nouveau téléphone ». Aucun test sur téléphone ici.
 */

const DEBUT: DateJour = "2026-12-17";
const a = (jour: DateJour, heure: string): Instant => `${jour}T${heure}`;

const reponses = (p: Parcours, m: MomentEvaluation, justes: boolean) =>
  questionsEvaluation(p.suivi, m).map((q) => (justes ? q.reponse : (q.reponse + 1) % q.choix.length));

interface Deroulement {
  installe: Parcours;
  departPropose: boolean;
  departPasse: boolean;
  seancesJour2: number;
  confirmationNotification: string;
  jourRetard: DateJour;
  retardCarte: ReturnType<typeof carteRetard>;
  optionsRetard: string[];
  jalonAvantDecalage: DateJour;
  jalonApresDecalage: DateJour;
  propositionApresDecalage: boolean;
  bloqueEnRetard: ReturnType<typeof recours>;
  echec: BilanEpreuve;
  reussite: BilanEpreuve;
  revisionNotif: { categorie: string; confirmation: string; reussie: boolean | undefined } | null;
  revisionsDansLApplication: number;
  carteBilanApresSoleil: string | null;
  epreuvesReussies: number;
  jourFin: DateJour;
  fin: Parcours;
  finaleProposee: boolean;
  avantImport: Parcours;
  importe: Parcours;
  refusFutur: boolean;
}

function derouler(): Deroulement {
  // 1. Installation, avec l'évaluation de départ proposée avant la première séance.
  const installe = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, DEBUT));
  const departPropose = evaluationProposee(installe, DEBUT)?.moment === "depart";
  let p = ok(passer(installe, a(DEBUT, "09:00"), "depart", reponses(installe, "depart", false))).parcours;
  const departPasse = evaluationPassee(p, "depart");

  // 2. Séances : la première depuis l'écran, la deuxième depuis la notification du lendemain.
  p = ok(avancer(p, a(DEBUT, "19:00"), "print et les variables"));
  let jour = ajouterJours(DEBUT, 1);
  p = actualiser(p, a(jour, "07:00"));
  const notif = p.file.find((n) => jourDe(n.quand) === jour && habillage(n, p).categorie === "seance");
  if (!notif) throw new Error("aucune notification de séance le deuxième jour");
  const h = habillage(notif, p);
  const r = aiguiller(p, {
    categorie: h.categorie,
    action: "avance",
    quand: a(jour, "12:00"),
    donnees: { ...h.donnees, cle: notif.cle, quand: notif.quand, categorie: h.categorie! },
  });
  if (!r) throw new Error("réponse de notification ignorée");
  p = r.parcours;
  const seancesJour2 = p.suivi.journal.filter((e) => e.type === "seance").length;

  // 3. Retard : plus rien jusqu'à ce que le moteur propose une replanification.
  jour = ajouterJours(jour, 1);
  while (!propositionEnCours(p.suivi, jour)) {
    jour = ajouterJours(jour, 1);
    if (jour > ajouterJours(DEBUT, 60)) throw new Error("aucune proposition de replanification en 60 jours");
  }
  const jourRetard = jour;
  const retardCarte = carteRetard(p.suivi, jour);
  const opts = optionsProposees(p.suivi, jour);
  const bloqueEnRetard = recours(p.suivi, a(jour, "10:00"));
  const jalonAvantDecalage = indexerEtapes(p.suivi.plan)[0]!.etape.jalon.date;
  const decaler = opts.find((o) => o.choix === "decaler")!;
  p = ok(appliquer(p, transformation("decaler", decaler.reglage!.parDefaut), a(jour, "10:00")));
  const jalonApresDecalage = indexerEtapes(p.suivi.plan)[0]!.etape.jalon.date;
  const propositionApresDecalage = propositionEnCours(p.suivi, jour);

  // 4. Toutes les étapes : une séance par soir ; une révision le matin quand une
  //    notification de révision à boutons arrive ; l'épreuve 1 ratée puis réussie.
  let echec: BilanEpreuve | null = null;
  let reussite: BilanEpreuve | null = null;
  let revisionNotif: Deroulement["revisionNotif"] = null;
  let carteBilanApresSoleil: string | null = null;
  let epreuvesReussies = 0;
  let revisionsDansLApplication = 0;
  jour = ajouterJours(jour, 1);

  while (!calculerEtat(p.suivi, jour).termine) {
    if (jour > ajouterJours(DEBUT, 400)) throw new Error("parcours non terminé en 400 jours");

    // Matin : notification de révision, si elle porte des boutons.
    p = actualiser(p, a(jour, "07:00"));
    if (!revisionNotif) {
      const n = p.file.find((x) => jourDe(x.quand) === jour && x.cle === "revision");
      const hr = n ? habillage(n, p) : null;
      if (n && hr && hr.categorie && /^revision_[0-9a-z]+$/.test(hr.categorie)) {
        const q = questionDeRevision(p.suivi, String(hr.donnees.notion))!;
        const rep = aiguiller(p, {
          categorie: hr.categorie,
          action: `c${q.reponse}`,
          quand: a(jour, "08:30"),
          donnees: { ...hr.donnees, cle: n.cle, quand: n.quand, categorie: hr.categorie },
        });
        if (rep) {
          p = rep.parcours;
          const derniere = p.suivi.journal.at(-1);
          revisionNotif = {
            categorie: hr.categorie,
            confirmation: rep.confirmation,
            reussie: derniere?.type === "revision" ? derniere.reussie : undefined,
          };
        }
      } else if (n && hr && typeof hr.donnees.notion === "string") {
        // Notion sans question à boutons : « Réviser » ouvre l'application, qui note la révision.
        p = ok(reviser(p, a(jour, "08:30"), hr.donnees.notion, true));
        revisionsDansLApplication += 1;
      }
    }

    const vue = vueDuJour(p, jour);
    if (vue.peutAvancer) {
      p = ok(avancer(p, a(jour, "19:00")));
    } else {
      const e = epreuveDuJour(p, jour)!;
      const etape = indexerEtapes(p.suivi.plan)[e.etape]!.etape;
      const rateeVoulue = e.etape === 0 && e.tentative === 0;
      const t = ok(
        tenterEpreuve(
          p,
          a(jour, "20:00"),
          rateeVoulue ? mauvaiseReponse(etape, e.tentative) : bonneReponse(etape, e.tentative),
          e.tentative,
        ),
      );
      p = t.parcours;
      if (rateeVoulue) echec = t.bilan;
      else {
        epreuvesReussies += 1;
        if (e.etape === 0) reussite = t.bilan;
        const nb = nouveauBilan(p, jour);
        if (nb && carteBilanApresSoleil === null) carteBilanApresSoleil = nb.competence;
      }
    }
    if (calculerEtat(p.suivi, jour).termine) break;
    jour = ajouterJours(jour, 1);
  }
  const jourFin = jour;

  // 5. Évaluation finale, le lendemain du dernier jalon.
  const lendemain = ajouterJours(jourFin, 1);
  const finaleProposee = evaluationAPasser(p, "finale", lendemain) !== null;
  p = ok(passer(p, a(lendemain, "09:00"), "finale", reponses(p, "finale", true))).parcours;
  const fin = p;

  // 6. Export, puis import sur un « nouveau téléphone » déjà installé.
  const exportLe = a(lendemain, "10:00");
  const f = fichierExport(fin, exportLe);
  const plusTard = a(lendemain, "10:05");
  const lu = lireFichier(f.texte, plusTard);
  if (!lu.ok) throw new Error(`import refusé : ${lu.raison}`);
  const avantImport = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, lendemain));
  const importe = ok(appliquer(avantImport, remplacerPar(lu.parcours), plusTard));
  const refusFutur = !lireFichier(f.texte, a(DEBUT, "08:00")).ok;

  return {
    installe,
    departPropose,
    departPasse,
    seancesJour2,
    confirmationNotification: r.confirmation,
    jourRetard,
    retardCarte,
    optionsRetard: opts.filter((o) => o.disponible).map((o) => o.choix),
    jalonAvantDecalage,
    jalonApresDecalage,
    propositionApresDecalage,
    bloqueEnRetard,
    echec: echec!,
    reussite: reussite!,
    revisionNotif,
    revisionsDansLApplication,
    carteBilanApresSoleil,
    epreuvesReussies,
    jourFin,
    fin,
    finaleProposee,
    avantImport,
    importe,
    refusFutur,
  };
}

let d: Deroulement;
beforeAll(() => {
  d = derouler();
});

describe("IN1 · installation et évaluation de départ", () => {
  it("le parcours démarre le jour de l'installation, l'évaluation de départ est proposée puis notée", () => {
    expect(d.installe.suivi.dateDebut).toBe(DEBUT);
    expect(d.departPropose).toBe(true);
    expect(d.departPasse).toBe(true);
  });
});

describe("IN2 · séances depuis l'écran et depuis la notification", () => {
  it("deux séances notées, la seconde confirmée dans la notification", () => {
    expect(d.seancesJour2).toBe(2);
    expect(d.confirmationNotification).toBe("Séance notée.");
  });
});

describe("IN3 · retard et replanification", () => {
  it("le moteur propose une replanification après l'arrêt ; la carte « Retard » et l'écran « Je suis bloqué » la relaient", () => {
    expect(d.jourRetard > ajouterJours(DEBUT, 2)).toBe(true);
    expect(d.retardCarte).not.toBeNull();
    expect(d.optionsRetard).toContain("decaler");
    expect(d.bloqueEnRetard.moment).toBe("seance");
    expect(d.bloqueEnRetard.replanifier.length).toBeGreaterThan(0);
  });

  it("décaler recule le jalon en cours et retire la proposition", () => {
    expect(d.jalonApresDecalage > d.jalonAvantDecalage).toBe(true);
    expect(d.propositionApresDecalage).toBe(false);
  });
});

describe("IN4 · épreuve ratée puis réussie", () => {
  it("l'échec donne les notions à revoir et une nouvelle tentative ; la réussite ouvre l'étape suivante", () => {
    expect(d.echec.reussie).toBe(false);
    expect(d.echec.prochaineTentative).toBe(1);
    expect(d.reussite.reussie).toBe(true);
    expect(d.reussite.etapeSuivante).toBe(indexerEtapes(d.fin.suivi.plan)[1]!.etape.titre);
  });
});

describe("IN5 · révision depuis une notification", () => {
  it("une notification de révision à boutons est arrivée, sa bonne réponse est notée", () => {
    expect(d.revisionNotif).not.toBeNull();
    expect(d.revisionNotif!.categorie).toMatch(/^revision_[0-9a-z]+$/);
    expect(d.revisionNotif!.reussie).toBe(true);
    expect(d.revisionNotif!.confirmation).toMatch(/^Bonne réponse/);
  });

  it("une notion sans question à boutons (étape 1) passe d'abord par l'application", () => {
    expect(d.revisionsDansLApplication).toBeGreaterThanOrEqual(1);
  });
});

describe("IN6 · fin du parcours", () => {
  it("toutes les séances et tous les jalons sont faits, le compagnon est au dernier palier", () => {
    const etat = calculerEtat(d.fin.suivi, d.jourFin);
    expect(etat.termine).toBe(true);
    expect(etat.seancesUtilisateur).toBe(totalSeances(d.fin.suivi.plan));
    expect(d.epreuvesReussies).toBe(indexerEtapes(d.fin.suivi.plan).length);
    expect(etatCompagnon(d.fin, d.jourFin).palier).toBe(5);
    expect(vueDuJour(d.fin, d.jourFin).peutAvancer).toBe(false);
  });

  it("la galaxie montre toutes les planètes et tous les soleils acquis", () => {
    const g = galaxie(d.fin, d.jourFin);
    expect(g.planetes.every((x) => x.etat === "acquise")).toBe(true);
    expect(g.soleils.every((x) => x.etat === "acquise")).toBe(true);
  });
});

describe("IN7 · évaluation finale et bilans", () => {
  it("la finale est proposée après le dernier jalon ; le bilan final compare départ et fin", () => {
    expect(d.finaleProposee).toBe(true);
    const b = bilanFinal(d.fin, ajouterJours(d.jourFin, 1))!;
    expect(b).not.toBeNull();
    expect(b.replanifications).toBe(1);
    expect(b.jalons).toBe(indexerEtapes(d.fin.suivi.plan).length);
    expect(b.tentatives).toBe(b.jalons + 1);
    expect(b.premierCoup).toBe(b.jalons - 1);
    expect(b.revisions).toBeGreaterThanOrEqual(1);
    expect(b.evaluations.depart).not.toBeNull();
    expect(b.evaluations.finale).not.toBeNull();
    expect(b.evolution).not.toBeNull();
  });

  it("un bilan par compétence, et la carte « Soleil atteint » après le premier soleil", () => {
    const jour = ajouterJours(d.jourFin, 1);
    const acquises = competencesAcquises(d.fin, jour);
    expect(acquises).toHaveLength(d.fin.suivi.plan.competences.length);
    for (const i of acquises) expect(bilanCompetence(d.fin, i, jour)).not.toBeNull();
    expect(d.carteBilanApresSoleil).toBe(d.fin.suivi.plan.competences[0]!.titre);
  });
});

describe("IN8 · export puis import sur un nouveau téléphone", () => {
  it("le parcours importé remplace celui du nouveau téléphone, journal et plan à l'identique", () => {
    expect(d.importe.suivi.journal).toEqual(d.fin.suivi.journal);
    expect(d.importe.suivi.plan).toEqual(d.fin.suivi.plan);
    expect(d.importe.reglages).toEqual(d.fin.reglages);
    expect(d.importe.suivi.dateDebut).not.toBe(d.avantImport.suivi.dateDebut);
  });

  it("un journal plus récent que l'heure du téléphone est refusé", () => {
    expect(d.refusFutur).toBe(true);
  });
});
