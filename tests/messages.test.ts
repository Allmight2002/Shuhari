import { describe, expect, it } from "vitest";
import {
  type CleMessage,
  type Instant,
  type Reglages,
  type Suivi,
  type Ton,
  calculerEtat,
  choisirMessageDuJour,
  dureeEnMots,
  enregistrerRevision,
  estDansPlage,
  messageApresEpreuve,
  noterMessage,
  pluriel,
  refuserReplanification,
} from "../src/index.js";
import { REGLAGES, TEXTES, avancer, echouer, ok, planTest, reussir, suiviTest } from "./outils.js";

const msg = (s: Suivi, maintenant: Instant, reglages: Reglages = REGLAGES) =>
  choisirMessageDuJour(s, reglages, maintenant, TEXTES);

/** Envoie le message du jour s'il y en a un et le note dans le journal. */
function envoyer(s: Suivi, maintenant: Instant, reglages: Reglages = REGLAGES) {
  const m = msg(s, maintenant, reglages);
  return { m, suivi: m ? ok(noterMessage(s, maintenant, m.cle, m.variante)) : s };
}

/** Plan sans contrainte de date visée, pour isoler les autres règles de la replanification. */
function suiviLoin(): Suivi {
  const plan = planTest();
  plan.date_cible = "2027-12-31";
  return suiviTest(plan);
}

/** Étape 1 validée le 01-03 : les notions « variables » et « affichage » sont à réviser dès le 01-04. */
function etape1Validee(s: Suivi = suiviTest()): Suivi {
  return reussir(avancer(s, "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
}

describe("M1 · plage horaire", () => {
  it("aucun message hors de la plage choisie, bornes comprises", () => {
    const s = suiviTest();
    expect(msg(s, "2027-01-01T07:59")).toBeNull();
    expect(msg(s, "2027-01-01T08:00")).not.toBeNull();
    expect(msg(s, "2027-01-01T21:00")).not.toBeNull();
    expect(msg(s, "2027-01-01T21:01")).toBeNull();
  });
  it("une plage peut passer minuit", () => {
    const nuit = { debut: "22:00", fin: "07:00" };
    expect(estDansPlage("2027-01-01T23:30", nuit)).toBe(true);
    expect(estDansPlage("2027-01-01T06:59", nuit)).toBe(true);
    expect(estDansPlage("2027-01-01T12:00", nuit)).toBe(false);
  });
  it("une plage mal écrite n'autorise aucun message", () => {
    expect(estDansPlage("2027-01-01T12:00", { debut: "8h", fin: "21:00" })).toBe(false);
  });
});

describe("M2 · un message par jour au plus", () => {
  it("rien d'autre le jour même une fois un message envoyé ; le lendemain, oui", () => {
    const { suivi } = envoyer(suiviTest(), "2027-01-01T09:00");
    expect(msg(suivi, "2027-01-01T19:00")).toBeNull();
    expect(msg(suivi, "2027-01-02T09:00")).not.toBeNull();
  });
});

describe("M3 · ralentir après 3 messages sans réaction", () => {
  function troisMessages(): Suivi {
    let s = suiviTest();
    for (const jour of ["01", "02", "03"]) s = envoyer(s, `2027-01-${jour}T09:00`).suivi;
    expect(s.journal.filter((e) => e.type === "message")).toHaveLength(3);
    return s;
  }
  it("après 3 messages sans réaction, un message tous les 3 jours", () => {
    const s = troisMessages();
    expect(msg(s, "2027-01-04T09:00")).toBeNull();
    expect(msg(s, "2027-01-05T09:00")).toBeNull();
    const { m, suivi } = envoyer(s, "2027-01-06T09:00");
    expect(m).not.toBeNull();
    expect(msg(suivi, "2027-01-07T09:00")).toBeNull();
    expect(msg(suivi, "2027-01-09T09:00")).not.toBeNull();
  });
  it("une séance déclarée rétablit le rythme normal", () => {
    const sans = troisMessages();
    expect(msg(sans, "2027-01-05T09:00")).toBeNull();
    const avec = avancer(sans, "2027-01-04T19:00");
    expect(msg(avec, "2027-01-05T09:00")).not.toBeNull();
  });
  it("répondre à une proposition de replanification compte aussi comme réaction", () => {
    const s = ok(refuserReplanification(troisMessages(), "2027-01-04T08:00"));
    expect(msg(s, "2027-01-04T09:00")).not.toBeNull();
  });
});

describe("M4 · ordre de priorité", () => {
  it("épreuve disponible avant absence", () => {
    const s = avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00");
    expect(calculerEtat(s, "2027-01-20").joursSansActivite).toBeGreaterThanOrEqual(4);
    expect(msg(s, "2027-01-20T09:00")?.cle).toBe("epreuve_disponible");
  });

  it("absence avant replanification", () => {
    const s = suiviTest();
    expect(calculerEtat(s, "2027-01-12").replanificationProposee).toBe(true);
    expect(msg(s, "2027-01-12T09:00")?.cle).toBe("absence");
  });

  it("replanification avant « attend »", () => {
    const s = avancer(etape1Validee(), "2027-01-08T19:00", "2027-01-19T19:00");
    const e = calculerEtat(s, "2027-01-20");
    expect([e.situation, e.replanificationProposee]).toEqual(["attend", true]);
    expect(msg(s, "2027-01-20T09:00")?.cle).toBe("replanification");
  });

  it("« attend » avant la révision due", () => {
    const s = avancer(etape1Validee(), "2027-01-08T19:00", "2027-01-12T19:00");
    const e = calculerEtat(s, "2027-01-13");
    expect([e.situation, e.replanificationProposee]).toEqual(["attend", false]);
    expect(msg(s, "2027-01-13T09:00")?.cle).toBe("attend");
  });

  it("retard avant la révision due", () => {
    const s = ok(enregistrerRevision(etape1Validee(suiviLoin()), "2027-01-07T19:00", "variables", false));
    expect(calculerEtat(s, "2027-01-09").situation).toBe("retard");
    expect(msg(s, "2027-01-09T09:00")?.cle).toBe("retard");
  });

  it("révision due avant les messages ordinaires ; la notion la plus en retard d'abord", () => {
    const s = ok(enregistrerRevision(etape1Validee(suiviLoin()), "2027-01-07T19:00", "variables", false));
    expect(calculerEtat(s, "2027-01-08").situation).toBe("ensemble");
    const m = msg(s, "2027-01-08T09:00");
    expect(m?.cle).toBe("revision");
    expect(m?.texte).toContain("affichage");
  });

  it("séance difficile avant « ensemble »", () => {
    expect(msg(suiviTest(), "2027-01-03T09:00")?.cle).toBe("seance_difficile");
  });

  it("en avance : le compagnon le remarque", () => {
    let s = etape1Validee(suiviLoin());
    s = ok(enregistrerRevision(s, "2027-01-04T08:00", "variables", true));
    s = ok(enregistrerRevision(s, "2027-01-04T08:01", "affichage", true));
    s = avancer(s, "2027-01-04T08:30");
    expect(calculerEtat(s, "2027-01-05").situation).toBe("en_avance");
    const m = msg(s, "2027-01-05T09:00");
    expect(m?.cle).toBe("en_avance");
  });

  it("aucun message une fois le parcours terminé", () => {
    const plan = planTest();
    plan.competences = [{ ...plan.competences[0]!, etapes: [plan.competences[0]!.etapes[0]!] }];
    const s = etape1Validee(suiviTest(plan));
    expect(msg(s, "2027-01-10T09:00")).toBeNull();
  });
});

describe("M5 · pas de relance après une séance du jour", () => {
  it("« ensemble » et « en avance » ne sont pas envoyés si une séance est déjà déclarée aujourd'hui", () => {
    const s = avancer(suiviTest(), "2027-01-02T08:00");
    expect(calculerEtat(s, "2027-01-02").situation).toBe("en_avance");
    expect(msg(s, "2027-01-02T09:00")).toBeNull();
  });
});

describe("M6 · séance difficile, une fois par étape au plus", () => {
  it("racontée une fois dans l'étape, puis de nouveau dans l'étape suivante", () => {
    let { m, suivi: s } = envoyer(suiviTest(), "2027-01-03T09:00");
    expect(m?.cle).toBe("seance_difficile");
    s = avancer(s, "2027-01-03T10:00");
    expect(msg(s, "2027-01-04T09:00")?.cle).toBe("ensemble");

    s = reussir(avancer(s, "2027-01-04T10:00"), "2027-01-04T10:30");
    s = ok(enregistrerRevision(s, "2027-01-05T08:00", "variables", true));
    s = ok(enregistrerRevision(s, "2027-01-05T08:01", "affichage", true));
    expect(msg(s, "2027-01-07T09:00")?.cle).toBe("seance_difficile");
  });
  it("pas avant que le compagnon ait commencé l'étape", () => {
    expect(msg(suiviTest(), "2027-01-02T09:00")?.cle).toBe("ensemble");
  });
});

describe("M7 · formulations", () => {
  it("jamais la même formulation deux fois de suite pour un même état", () => {
    let s = suiviTest();
    const vues: number[] = [];
    for (let j = 5; j <= 31; j += 1) {
      const { m, suivi } = envoyer(s, `2027-01-${String(j).padStart(2, "0")}T09:00`);
      s = suivi;
      if (m) {
        expect(m.cle).toBe("absence");
        vues.push(m.variante);
      }
    }
    expect(vues.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < vues.length; i += 1) expect(vues[i]).not.toBe(vues[i - 1]);
    expect(new Set(vues).size).toBe(3);
  });

  it("passe à la formulation suivante, en boucle", () => {
    const s = ok(noterMessage(suiviTest(), "2027-01-01T09:00", "ensemble", 2));
    expect(msg(s, "2027-01-02T09:00")).toMatchObject({ cle: "ensemble", variante: 0 });
  });

  it("saute une formulation dont une variable manque (motivation non renseignée)", () => {
    const s = ok(enregistrerRevision(etape1Validee(suiviLoin()), "2027-01-07T19:00", "variables", false));
    const sans = msg(s, "2027-01-09T09:00");
    expect(sans).toMatchObject({ cle: "retard", variante: 1 });
    const avec = msg(s, "2027-01-09T09:00", { ...REGLAGES, motivation: "mon stage de juin" });
    expect(avec).toMatchObject({ cle: "retard", variante: 0 });
    expect(avec?.texte).toBe("2 séances de retard. tu m'as dit que c'était pour mon stage de juin. on rattrape ce soir ?");
  });
});

describe("M8 · ton", () => {
  it("le ton choisi est utilisé", () => {
    expect(msg(suiviTest(), "2027-01-02T09:00")?.ton).toBe("exigeant");
    expect(msg(suiviTest(), "2027-01-02T09:00", { ...REGLAGES, ton: "encourageant" })?.ton).toBe("encourageant");
  });
  it("après 14 jours sans activité, le ton redevient encourageant quel que soit le réglage", () => {
    const s = suiviTest();
    expect(msg(s, "2027-01-14T09:00")).toMatchObject({ cle: "absence", ton: "exigeant" });
    expect(msg(s, "2027-01-15T09:00")).toMatchObject({ cle: "absence", ton: "encourageant" });
  });
});

describe("M9 · réaction à une épreuve", () => {
  it("après une réussite", () => {
    const s = etape1Validee();
    const m = messageApresEpreuve(s, REGLAGES, [], "2027-01-03", TEXTES);
    expect(m).toMatchObject({ cle: "epreuve_reussie", ton: "exigeant", variante: 0 });
    const suivant = ok(noterMessage(s, "2027-01-03T19:31", "epreuve_reussie", 0));
    expect(messageApresEpreuve(suivant, REGLAGES, [], "2027-01-03", TEXTES)?.texte).toBe(
      "jalon 1 réussi. garde cet élan pour la suite",
    );
  });
  it("après un échec, le message cite la première notion à revoir", () => {
    const s = echouer(avancer(suiviTest(), "2027-01-02T19:00", "2027-01-03T19:00"), "2027-01-03T19:30");
    const m = messageApresEpreuve(s, REGLAGES, ["affichage"], "2027-01-03", TEXTES);
    expect(m?.cle).toBe("epreuve_echouee");
    expect(m?.texte).toBe("pas encore. on revoit « affichage » et on retente demain ?");
  });
  it("rien sans épreuve passée", () => {
    expect(messageApresEpreuve(suiviTest(), REGLAGES, [], "2027-01-03", TEXTES)).toBeNull();
  });
});

describe("M10 · mise en forme des variables", () => {
  it("accorde au pluriel", () => {
    expect(pluriel(0, "jour")).toBe("0 jour");
    expect(pluriel(1, "séance")).toBe("1 séance");
    expect(pluriel(2, "séance")).toBe("2 séances");
    expect(pluriel(3, "mois")).toBe("3 mois");
  });
  it("exprime une durée en jours, semaines ou mois", () => {
    expect([5, 13, 14, 21, 59, 60, 90].map(dureeEnMots)).toEqual([
      "5 jours",
      "13 jours",
      "2 semaines",
      "3 semaines",
      "8 semaines",
      "2 mois",
      "3 mois",
    ]);
  });
});

// ---------------------------------------------------------------------------
// Banque de messages : règles de ton et de forme
// ---------------------------------------------------------------------------

const CLES: CleMessage[] = [
  "ensemble",
  "en_avance",
  "retard",
  "attend",
  "absence",
  "epreuve_disponible",
  "epreuve_reussie",
  "epreuve_echouee",
  "revision",
  "seance_difficile",
  "replanification",
  "replanification_date_fixe",
];
const TONS: Ton[] = ["encourageant", "exigeant"];
/** Les deux tons du personnage, puis la série unique du registre sobre. */
const COLONNES = [...TONS, "sobre"] as const;
const BASE = ["etape", "jalon", "restantes", "jours"];
/** Variables toujours disponibles dans la situation de chaque clé. */
const GARANTIES: Record<CleMessage, string[]> = {
  ensemble: BASE,
  en_avance: [...BASE, "avance"],
  retard: [...BASE, "ecart"],
  attend: BASE,
  absence: BASE,
  epreuve_disponible: BASE,
  epreuve_reussie: ["etape", "jalon", "notion"],
  epreuve_echouee: ["etape", "jalon", "notion"],
  revision: ["notion", "depuis"],
  seance_difficile: BASE,
  replanification: BASE,
  // Le rythme nécessaire manque seulement si toutes les séances sont faites : l'épreuve passe alors avant.
  replanification_date_fixe: [...BASE, "rythme"],
};
/** Variables possibles, selon la situation. */
const POSSIBLES: Record<CleMessage, string[]> = {
  ensemble: [...BASE, "motivation"],
  en_avance: [...GARANTIES.en_avance, "motivation"],
  retard: [...GARANTIES.retard, "motivation"],
  attend: [...BASE, "attente", "ecart", "motivation"],
  absence: [...BASE, "attente", "ecart", "avance", "motivation"],
  epreuve_disponible: [...BASE, "motivation"],
  epreuve_reussie: [...GARANTIES.epreuve_reussie, "motivation"],
  epreuve_echouee: [...GARANTIES.epreuve_echouee, "motivation"],
  revision: [...BASE, "notion", "depuis", "motivation"],
  seance_difficile: [...BASE, "motivation"],
  replanification: [...BASE, "attente", "motivation"],
  replanification_date_fixe: [...BASE, "attente", "rythme", "motivation"],
};
const INTERDITS = [
  /\bsérie\b/,
  /\bstreak\b/,
  /\bflamme\b/,
  /\bhonte\b/,
  /\bnul(le)?\b/,
  /\bparesse/,
  /\burgen/,
  /dernière chance/,
  /\bvite\b/,
  /\bperdu ta\b/,
  // Mots propres à un thème : le moteur est commun à tous les thèmes.
  /galaxie|planète|soleil|étoile|mage|chevalier/,
];
/** Vécu inventé : le compagnon est le soi idéal, il ne raconte pas de difficulté qu'il aurait eue. */
const VECU = [
  /moi aussi,? (j'|je )|pour moi|m'a donné|m'a pris/,
  /\bj'ai (buté|bloqué|galéré|eu du mal|dû|refait|relu|eu peur|douté|hésité|ramé)/,
  /\bje (bloque|bute|galère|n'y arrive|n'arrive)/,
];
/** Première personne, interdite dans le registre sobre. */
const PREMIERE_PERSONNE = /(^|[\s«(])(je|j'|me|m'|moi|mon|ma|mes|nous|on|notre|nos)(?=[\s',.?»]|$)/i;
/** « je suis » ou « tu es » suivi d'un adjectif ou participe qui s'accorde : les personnages sont de genres différents. */
const GENRE =
  /\b(je suis|tu es|t'es)\s+((déjà|encore|un peu|pas|toujours|bien|trop)\s+)*(arrivée?|prête?|contente?|fatiguée?|restée?|allée?|venue?|bloquée?|perdue?|partie?|seule?|déçue?|fière?|fier|motivée?|désolée?|sûre?|heureux|heureuse|lente?|prêts?)(?=[\s.,;:?»]|$)/;

const variablesDe = (modele: string) => [...modele.matchAll(/\{(\w+)\}/g)].map((x) => x[1]!);

describe("M11 · banque de messages", () => {
  it("chaque clé a au moins 3 formulations dans chaque ton et dans le registre sobre", () => {
    expect(Object.keys(TEXTES).sort()).toEqual([...CLES].sort());
    for (const cle of CLES) {
      for (const ton of COLONNES) expect(TEXTES[cle][ton].length, `${cle}/${ton}`).toBeGreaterThanOrEqual(3);
    }
  });

  const tous = CLES.flatMap((cle) => COLONNES.flatMap((ton) => TEXTES[cle][ton].map((texte) => ({ cle, ton, texte }))));

  it("registre familier : minuscule en tête, aucun point d'exclamation, phrases courtes", () => {
    for (const { cle, ton, texte } of tous) {
      const id = `${cle}/${ton} : ${texte}`;
      expect(texte, id).not.toMatch(/!/);
      expect(texte, id).toMatch(/^[a-zà-ÿ0-9«{]/);
      expect(texte.length, id).toBeLessThanOrEqual(120);
    }
  });

  it("aucun mot interdit : culpabilisation, urgence artificielle, série perdue, vocabulaire d'un thème", () => {
    for (const { cle, ton, texte } of tous) {
      for (const motif of INTERDITS) expect(texte.toLowerCase(), `${cle}/${ton} : ${texte}`).not.toMatch(motif);
    }
  });

  it("formulations neutres en genre, pour le compagnon comme pour l'utilisateur", () => {
    for (const { cle, ton, texte } of tous) expect(texte, `${cle}/${ton}`).not.toMatch(GENRE);
    expect("je suis arrivée au jalon").toMatch(GENRE); // le contrôle détecte bien un accord
  });

  it("n'utilise que des variables disponibles dans la situation", () => {
    for (const { cle, ton, texte } of tous) {
      for (const v of variablesDe(texte)) expect(POSSIBLES[cle], `${cle}/${ton} : {${v}}`).toContain(v);
    }
  });

  it("le compagnon ne prétend jamais avoir vécu une expérience ou une difficulté", () => {
    for (const { cle, ton, texte } of tous) {
      for (const motif of VECU) expect(texte.toLowerCase(), `${cle}/${ton} : ${texte}`).not.toMatch(motif);
    }
    expect("pas grave, moi aussi j'ai buté là-dessus").toMatch(VECU[0]!); // le contrôle détecte bien un vécu inventé
  });

  it("registre sobre : factuel, sans première personne", () => {
    for (const cle of CLES) {
      for (const texte of TEXTES[cle].sobre) expect(texte, `${cle}/sobre`).not.toMatch(PREMIERE_PERSONNE);
    }
    expect("je t'attends au jalon").toMatch(PREMIERE_PERSONNE);
  });

  it("au moins 2 formulations par clé et par ton n'ont besoin que des variables toujours disponibles", () => {
    for (const cle of CLES) {
      for (const ton of COLONNES) {
        const sures = TEXTES[cle][ton].filter((t) => variablesDe(t).every((v) => GARANTIES[cle].includes(v)));
        expect(sures.length, `${cle}/${ton}`).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
