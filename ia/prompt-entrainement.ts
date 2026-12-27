import type { TypeParcours } from "../src/index.js";
import type { DemandePlan } from "./contrat.js";
import { estRoutine } from "./entrainement.js";

/**
 * Entraînement (docs/spec-entrainement.md) : les deux prompts ajoutés à côté de celui du plan
 * d'apprentissage (ia/modele-prompt.ts, inchangé) : deviner le type de l'objectif, puis écrire
 * un programme d'exercices répétés.
 */

export const SYSTEME_TYPE =
  "Tu classes un objectif pour l'application Shuhari. Tu réponds toujours par un seul objet JSON valide, sans texte autour.";

const ou = (v: string | undefined, sinon: string) => v?.trim() || sinon;

function entrees(d: DemandePlan): string[] {
  return [
    `- Objectif : ${d.objectif}`,
    `- Motivation : ${ou(d.motivation, "non précisée")}`,
    `- Niveau visé : ${ou(d.niveau_vise, "non précisé")}`,
    `- Contraintes : ${ou(d.contraintes, "aucune")}`,
    ...(d.remarque ? [`- Remarque sur une version précédente : ${d.remarque}`] : []),
  ];
}

export function promptType(d: DemandePlan): string {
  return [
    "Quel type de parcours demande cet objectif ?",
    "",
    ...entrees(d),
    "",
    "- « apprentissage » : acquérir des connaissances ou un savoir-faire étape par étape, chaque séance apportant quelque chose de nouveau (la cardiologie, une langue, la programmation, mener un entretien).",
    "- « entrainement » : répéter les mêmes exercices sur une longue période pour en faire plus ou mieux (renforcement musculaire, course, corde à sauter, assouplissements).",
    "- « mixte » : les deux, chacun pour une part importante.",
    "",
    "En cas de doute, réponds « apprentissage ».",
    'Réponds par { "type": "apprentissage" }, { "type": "entrainement" } ou { "type": "mixte" }.',
  ].join("\n");
}

export function promptEntrainement(d: DemandePlan, type: TypeParcours, semaines: number): string {
  const mixte = type === "mixte";
  const routine = estRoutine(d, type);
  return `# Ton rôle

Tu écris un programme d'entraînement pour Shuhari : des exercices concrets qui reviennent de séance en séance et deviennent plus durs avec le temps. Pas de cours ni de théorie à la place des exercices. L'application déroule ton programme semaine par semaine et affiche à la personne chaque exercice avec ses séries et ses répétitions.

# Les entrées

${entrees(d).join("\n")}
- Niveau de départ : ${ou(d.niveau, "non précisé")}
- Durée du programme : ${
    routine
      ? `pas de date de fin. Écris la première année, ${semaines} semaines à partir du ${d.depart}`
      : `${semaines} semaines, à partir du ${d.depart}`
  }
- Séances par semaine : ${d.seances_par_semaine}
- Durée d'une séance : ${d.duree_seance} minutes

# Le format exact

Ta réponse est un objet JSON \`{ "programme": Programme }\` (TypeScript ; \`?\` marque un champ facultatif) :

\`\`\`ts
type Unite = "repetitions" | "secondes" | "minutes";

interface Programme {
  adaptation?: string;       // si la motivation est précisée : une phrase de 200 caractères au plus sur ce que tu as gardé ou sauté
  semaines_par_bloc: number; // 3 à 6 : un test clôt chaque bloc
  allegement: number;        // 0.3 à 1 : part gardée la dernière semaine du bloc, pour récupérer avant le test
  mesures: { nom: string; unite: Unite; consigne?: string }[]; // 1 à 6, faites au test
  phases: Phase[];           // 1 à 6 ; la somme des semaines fait ${semaines}
}

interface Phase {
  titre: string;             // « Les bases »
  capacite: string;          // ce que la personne sait faire à la fin de la phase
  semaines: number;${mixte ? "\n  verification?: string;     // ce que la personne vérifie aussi au test pour la partie à apprendre" : ""}
  seances: SeanceType[];     // 1 à 4, répétées à tour de rôle (A, B, A, puis B, A, B)
}

interface SeanceType {
  titre: string;             // « Haut du corps et corde »
  duree_min: number;
  exercices: Exercice[];     // ${mixte ? "vide pour une séance d'étude, dont le titre dit alors l'action à faire" : "jamais vide"}
}

interface Exercice {
  nom: string;               // « Pompes »
  series: number;            // 1 à 30
  quantite: number;          // entier : quantité par série pour le niveau de départ
  unite: Unite;
  repos_s?: number;          // repos entre les séries, en secondes
  consigne?: string;         // 80 caractères au plus : comment bien faire le geste
  ajout_par_semaine?: number; // ajouté à chaque série chaque semaine du bloc
  ajout_par_bloc?: number;    // ajouté à chaque bloc, pour un exercice sans mesure
  mesure?: string;           // nom exact d'une mesure de même unité, qui règle le niveau
  part_du_max?: number;      // avec « mesure » : part du résultat du test faite à chaque série (0.4 à 0.8 en général)
}
\`\`\`

# Les règles

1. ${mixte ? "Alterne des séances d'exercices et des séances d'étude ; chaque phase a au moins une séance d'exercices." : "Chaque séance est faite d'exercices à répéter, avec leurs séries et leurs répétitions."}
2. De 4 à 8 exercices par séance, échauffement compris ; la séance tient dans la durée demandée, repos inclus.
3. Matériel : le poids du corps, sauf si les contraintes citent un matériel ; n'en suppose aucun autre.
4. Les exercices restent les mêmes à l'intérieur d'une phase, pour qu'on voie le progrès ; ils deviennent plus difficiles d'une phase à l'autre.
5. Progression douce et tenable sur toute la durée : la première semaine est facile, les ajouts restent petits, les grands groupes musculaires se reposent entre deux séances.
6. Les principaux exercices ont une « mesure » et une « part_du_max » : après chaque test, les séries se règlent sur le résultat de la personne.
7. Une mesure se fait seul, sans matériel de laboratoire (« Pompes d'affilée », « Gainage tenu »).
8. Aucun conseil médical, aucune charge risquée ; si les contraintes évoquent une douleur ou un problème de santé, choisis des exercices doux et dis dans « consigne » de demander l'avis d'un soignant.
9. Langue : français, tutoiement, phrases courtes, aucun emoji.${
    routine
      ? "\n10. La routine continue après la première année : la dernière phase se répète sans limite, au même niveau, réglée par les tests. Elle doit rester tenable semaine après semaine, et chacun de ses exercices principaux a une « mesure »."
      : ""
  }

# Un exemple court (forme seulement)

\`\`\`json
{ "programme": { "semaines_par_bloc": 4, "allegement": 0.7,
  "mesures": [{ "nom": "Pompes d'affilée", "unite": "repetitions" }],
  "phases": [{ "titre": "Les bases", "capacite": "Enchaîner des séries de pompes propres", "semaines": 4,
    "seances": [{ "titre": "Haut du corps", "duree_min": 30, "exercices": [
      { "nom": "Pompes", "series": 4, "quantite": 8, "unite": "repetitions", "repos_s": 90, "ajout_par_semaine": 1, "mesure": "Pompes d'affilée", "part_du_max": 0.55 },
      { "nom": "Gainage", "series": 3, "quantite": 30, "unite": "secondes", "repos_s": 30, "ajout_par_semaine": 5 }
    ] }] }] } }
\`\`\`

# Ta réponse

Réponds avec un seul objet JSON \`{ "programme": … }\`, sans texte autour.
`;
}
