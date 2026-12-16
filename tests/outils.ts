import catalogueJson from "../data/catalogue-python-fr.json";
import messagesJson from "../data/messages-fr.json";
import planJson from "../data/plan-python-debutant.json";
import {
  type EntreeCatalogue,
  type Epreuve,
  type Etape,
  type Instant,
  type Plan,
  type Reglages,
  type ReponseEpreuve,
  type Resultat,
  type Suivi,
  type TextesMessages,
  ajouterJours,
  calculerEtat,
  declarerSeance,
  demarrerSuivi,
  jourDe,
  numeroTentative,
  passerEpreuve,
  questionsDeTentative,
} from "../src/index.js";

/** Banque de messages réelle : l'affectation vérifie à la compilation qu'aucune clé ni aucun ton ne manque. */
export const TEXTES: TextesMessages = messagesJson;

export const DEBUT = "2027-01-01";

export const REGLAGES: Reglages = { ton: "exigeant", plage: { debut: "08:00", fin: "21:00" } };

/** Déballe un résultat réussi, ou fait échouer le test avec le code d'erreur. */
export function ok<T>(r: Resultat<T, unknown>): T {
  if (!r.ok) throw new Error(`Erreur inattendue : ${JSON.stringify(r.erreur)}`);
  return r.valeur;
}

export function copie<T>(x: T): T {
  return structuredClone(x);
}

function seances(n: number, ressource: string) {
  return Array.from({ length: n }, (_, i) => ({ titre: `Séance ${i + 1}`, duree_min: 30, ressource }));
}

function question(notion: string, reponse: number) {
  return { notion, niveau: "prediction" as const, question: `Question ${reponse} sur ${notion}`, choix: ["a", "b", "c"], reponse };
}

const quizEtape1: Epreuve = {
  type: "quiz",
  consigne: "Réponds aux 5 questions.",
  critere_reussite: "4 bonnes réponses sur 5",
  questions: [
    question("variables", 0),
    question("variables", 1),
    question("affichage", 2),
    question("affichage", 0),
    question("variables", 1),
  ],
};

const quizEtape3: Epreuve = {
  type: "quiz",
  consigne: "Réponds aux 5 questions.",
  critere_reussite: "3 bonnes réponses sur 5",
  seuil: 0.6,
  questions: [
    question("conditions", 1),
    question("conditions", 2),
    question("booléens", 0),
    question("booléens", 1),
    question("conditions", 0),
  ],
};

/**
 * Petit plan de test : 2 compétences, 4 étapes, 10 séances, départ le 1er janvier 2027.
 * Trajectoire du compagnon (séances prévues) :
 *   étape 1 (2 séances, jalon 01-05) : 01-03 → 1, 01-05 → 2
 *   étape 2 (4 séances, jalon 01-13) : 01-07 → 3, 01-09 → 4, 01-11 → 5, 01-13 → 6
 *   étape 3 (3 séances, jalon 01-19) : 01-15 → 7, 01-17 → 8, 01-19 → 9
 *   étape 4 (1 séance,  jalon 01-21) : 01-21 → 10
 */
export function planTest(): Plan {
  return {
    version_format: 1,
    objectif: "Objectif de test",
    date_cible: "2027-01-31",
    rythme: { seances_par_semaine: 4 },
    competences: [
      {
        titre: "Compétence A",
        capacites: ["capacité A"],
        etapes: [
          {
            titre: "Étape 1",
            notions: ["variables", "affichage"],
            seances: seances(2, "r1"),
            jalon: { date: "2027-01-05", epreuve: copie(quizEtape1) },
          },
          {
            titre: "Étape 2",
            notions: ["chaînes"],
            seances: seances(4, "r2"),
            jalon: {
              date: "2027-01-13",
              epreuve: {
                type: "sortie",
                consigne: "Écris un programme qui affiche Bonjour puis Python.",
                critere_reussite: "La sortie est exactement celle attendue.",
                sortie_attendue: "Bonjour\nPython",
              },
            },
          },
        ],
      },
      {
        titre: "Compétence B",
        capacites: ["capacité B"],
        etapes: [
          {
            titre: "Étape 3",
            notions: ["conditions", "booléens"],
            seances: seances(3, "r3"),
            jalon: { date: "2027-01-19", epreuve: copie(quizEtape3) },
          },
          {
            titre: "Étape 4",
            notions: ["projet"],
            seances: seances(1, "r4"),
            jalon: {
              date: "2027-01-21",
              epreuve: {
                type: "production",
                consigne: "Réalise le projet.",
                critere_reussite: "Le programme fait ce que dit la consigne.",
              },
            },
          },
        ],
      },
    ],
  };
}

export function catalogueTest(): EntreeCatalogue[] {
  return ["r1", "r2", "r3", "r4"].map((id, i) => ({
    id,
    source: "Source de test",
    titre: `Ressource ${id}`,
    url: `https://exemple.org/${id}`,
    type: "cours",
    duree_min: 30,
    notions: [`notion ${id}`],
    prerequis: i === 0 ? [] : [`r${i}`],
    licence: "CC BY-SA",
    verifie_le: null,
  }));
}

export function suiviTest(plan: Plan = planTest(), dateDebut = DEBUT): Suivi {
  return ok(demarrerSuivi(plan, dateDebut));
}

/** Données réelles du dépôt. */
export function planDonnees(): unknown {
  return copie(planJson);
}

export function catalogueDonnees(): unknown {
  return copie(catalogueJson);
}

/** Déclare une séance à chaque instant donné. */
export function avancer(suivi: Suivi, ...quands: Instant[]): Suivi {
  return quands.reduce((s, q) => ok(declarerSeance(s, q)), suivi);
}

/** Bonne réponse à l'épreuve d'une étape, pour la tentative donnée (à partir de 0). */
export function bonneReponse(etape: Etape, tentative = 0): ReponseEpreuve {
  const ep = etape.jalon.epreuve;
  if (ep.type === "quiz") return { type: "quiz", reponses: questionsDeTentative(etape, tentative).map((q) => q.reponse) };
  if (ep.type === "sortie") return { type: "sortie", sortie: ep.sortie_attendue ?? "" };
  return { type: "auto", reussie: true };
}

/** Mauvaise réponse : toutes les questions fausses, une autre sortie, ou un échec déclaré. */
export function mauvaiseReponse(etape: Etape, tentative = 0): ReponseEpreuve {
  const ep = etape.jalon.epreuve;
  if (ep.type === "quiz") {
    return {
      type: "quiz",
      reponses: questionsDeTentative(etape, tentative).map((q) => (q.reponse + 1) % q.choix.length),
    };
  }
  if (ep.type === "sortie") return { type: "sortie", sortie: "autre chose" };
  return { type: "auto", reussie: false };
}

/** Réussit l'épreuve de l'étape en cours. */
export function reussir(suivi: Suivi, quand: Instant): Suivi {
  const etape = calculerEtat(suivi, jourDe(quand)).etapeCourante;
  if (!etape) throw new Error("Aucune étape en cours");
  return ok(passerEpreuve(suivi, quand, bonneReponse(etape.etape, numeroTentative(suivi, etape.index)))).suivi;
}

/** Échoue à l'épreuve de l'étape en cours. */
export function echouer(suivi: Suivi, quand: Instant): Suivi {
  const etape = calculerEtat(suivi, jourDe(quand)).etapeCourante;
  if (!etape) throw new Error("Aucune étape en cours");
  return ok(passerEpreuve(suivi, quand, mauvaiseReponse(etape.etape, numeroTentative(suivi, etape.index)))).suivi;
}

/**
 * L'utilisateur suit exactement le compagnon jusqu'au jour `jusqua` inclus :
 * chaque soir, il fait les séances prévues et passe l'épreuve dès qu'elle est disponible.
 */
export function suivreLePlan(suivi: Suivi, depuis: string, jusqua: string): Suivi {
  let s = suivi;
  for (let jour = depuis; jour <= jusqua; jour = ajouterJours(jour, 1)) {
    let etat = calculerEtat(s, jour);
    let minute = 0;
    while (!etat.termine && etat.seancesUtilisateur < etat.seancesCompagnon) {
      s = ok(declarerSeance(s, `${jour}T19:${String(minute).padStart(2, "0")}`));
      minute += 1;
      etat = calculerEtat(s, jour);
    }
    if (etat.epreuveDisponible) s = reussir(s, `${jour}T20:00`);
  }
  return s;
}

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function aleatoire(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
