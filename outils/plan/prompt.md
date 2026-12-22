<!--
Modèle du prompt de `npm run plan -- prompt` (lot P, docs/spec-plan-importe.md section 7).
La commande remplace les entrées entre doubles accolades et enlève ce commentaire.
Pour l'animateur : n'écris dans les entrées ni nom, ni donnée de santé, ni information sur
une autre personne. L'objectif du testeur part chez le fournisseur d'IA : il a donné son accord.
-->
# Ton rôle

Tu prépares un plan de progression pour Shuhari, une application qui accompagne une personne
vers un objectif d'apprentissage, séance après séance. Tu découpes l'objectif ci-dessous en
compétences, étapes et séances, avec une épreuve à chaque étape, en **une seule réponse**.
L'application vérifie le plan avec un programme : un seul champ hors format et le plan est refusé.

# Les entrées

- Objectif : {{objectif}}
- Date visée : {{date}} (échéance {{echeance}})
- Départ du plan : {{depart}}, soit {{semaines}} semaines jusqu'à la date visée
- Séances par semaine : {{rythme}}
- Durée d'une séance : {{duree}} minutes
- Niveau de départ : {{niveau}}
- Contraintes : {{contraintes}}
- Motivation (pourquoi la personne apprend) : {{motivation}}
- Niveau visé à l'arrivée : {{niveau_vise}}

# Le format exact

Ta réponse est un objet JSON `{ "plan": Plan, "catalogue": EntreeCatalogue[] }`, où les types
sont ceux-ci (TypeScript ; `?` marque un champ facultatif, `DateJour` est une date « AAAA-MM-JJ ») :

```ts
type TypeEpreuve = "quiz" | "sortie" | "mesure" | "production";
type NiveauQuestion = "comprehension" | "prediction" | "application";
type TypeRessource = "cours" | "exercices" | "interactif";

interface Plan {
  version_format: 1;
  objectif: string;
  date_cible: DateJour;
  rythme: { seances_par_semaine: number };
  echeance?: "fixe" | "souple";
  adaptation?: string; // une phrase de 200 caractères au plus (règle 17)
  evaluation?: { depart: QuestionQuiz[]; finale: QuestionQuiz[] };
  competences: Competence[];
}

interface Competence {
  titre: string;
  capacites: string[];
  etapes: Etape[];
}

interface Etape {
  titre: string;
  notions: string[];
  seances: Seance[];
  jalon: Jalon;
  a_placer?: MotAPlacer[]; // 2 ou 3 mots à placer dans la journée (règle 15)
  faits?: string[]; // 2 ou 3 faits « Le saviez-vous ? », 200 caractères au plus chacun (règle 16)
}

interface MotAPlacer {
  mot: string; // 40 caractères au plus, pris dans le vocabulaire de l'étape
  idee: string; // 140 caractères au plus : comment l'utiliser aujourd'hui
}

interface Seance {
  titre: string;
  duree_min: number;
  ressource?: string; // facultatif : identifiant d'une entrée du catalogue (règle 6)
}

interface Jalon {
  date: DateJour;
  epreuve: Epreuve;
}

interface Epreuve {
  type: TypeEpreuve;
  consigne: string;
  critere_reussite: string;
  seuil?: number; // quiz seulement : part de bonnes réponses exigée, entre 0 et 1
  questions?: QuestionQuiz[]; // quiz seulement
  sortie_attendue?: string; // épreuve « sortie » seulement
}

interface QuestionQuiz {
  notion: string; // une des notions de l'étape
  niveau: NiveauQuestion;
  question: string;
  choix: string[];
  reponse: number; // index de la bonne réponse dans choix, à partir de 0
}

interface EntreeCatalogue {
  id: string; // minuscules, chiffres et tirets
  source: string;
  titre: string;
  url: string; // adresse https
  type: TypeRessource;
  duree_min: number;
  notions: string[];
  prerequis: string[]; // identifiants d'autres entrées du catalogue
  licence: string;
  verifie_le: DateJour | null; // toujours null dans ta réponse
}
```

# Les règles

1. Taille : 4 à 12 semaines, 2 à 5 compétences, 1 à 4 étapes par compétence.
2. Séances : entre 10 et 90 minutes, proches de la durée demandée ; leur nombre par semaine suit le rythme demandé.
3. Dates : les jalons se suivent dans l'ordre, tous après le départ ; le dernier tombe au plus tard à la date visée, qui est la `date_cible`.
4. `rythme.seances_par_semaine` est le nombre de séances par semaine demandé ; `echeance` vaut « {{echeance}} ».
5. Séances : la personne ne verra que le titre de la séance, jamais de lien ni de ressource. Le titre dit donc l'action concrète à faire pendant la séance, avec un verbe (par exemple « Écrire une boucle qui compte de 1 à 10 », pas « Les boucles »).
6. Ressources : facultatives. Une séance ne cite une ressource que si tu es sûr que la page existe, qu'elle est gratuite et d'un éditeur connu ; sinon, ne mets pas de champ `ressource` : la personne travaille avec ses propres ressources. Le catalogue contient une entrée par ressource citée, et rien d'autre (une liste vide si aucune séance n'en cite) ; il n'est jamais montré à la personne. Chaque prérequis d'une ressource est placé avant elle dans le plan. `verifie_le` vaut toujours `null`.
7. Épreuves : un « quiz » vérifie des connaissances ; une « mesure » (par exemple « avoir mené 3 entretiens ») ou une « production » (par exemple « avoir rédigé une fiche de synthèse ») vérifie un savoir-faire, et la personne la juge elle-même face au critère. Hors programmation, préfère « mesure » et « production ». N'utilise « sortie » que pour un programme informatique.
8. Le critère de réussite est fixé d'avance et assez précis pour que la personne le juge seule.
9. L'épreuve de la dernière étape est une « production » ou une « mesure ».
10. Questions : 2 ou 3 choix, une seule bonne réponse sans ambiguïté, au moins 2 questions par notion de l'étape dans chaque quiz. Préfère des choix courts, de 10 caractères au plus : la question peut alors se répondre depuis une notification.
11. Évaluations de départ et finale : facultatives, 10 questions au plus chacune, sur les mêmes notions, avec des questions différentes.
12. Domaines sensibles (santé, droit, finances) : l'objectif est un apprentissage, jamais un conseil sur un cas réel ; aucune question ne porte sur un patient, un client ou une personne réelle.
13. Langue : français, tutoiement, phrases courtes, sans aucun emoji.
14. La première semaine est facile : la personne doit réussir sa première séance.
15. Mots à placer : pour chaque étape, 2 ou 3 mots de son vocabulaire, chacun avec une idée concrète, légère et faisable en public pour l'utiliser dans la journée (une phrase à glisser dans une conversation, une petite blague, un objet à repérer autour de soi). L'idée est en tutoiement, sans jargon, et ne demande ni matériel ni écran.
16. Le saviez-vous : pour chaque étape, 2 ou 3 faits courts, surprenants et exacts, liés à son sujet (une origine, un chiffre, une anecdote vérifiable). Chaque fait n'est montré qu'une fois : ils sont tous différents, dans l'étape comme d'une étape à l'autre, et ne redisent pas la même idée avec d'autres mots. Chacun tient en une ou deux phrases de 200 caractères au plus, en tutoiement si besoin, sans source inventée ni chiffre approximatif présenté comme exact. Dans le doute sur un fait, n'en mets pas.
17. Motivation et niveau visé : ils décident de ce que le plan garde et de ce qu'il saute. Garde d'abord ce qui sert ce but et coupe ce qui n'y sert pas. Pour un examen ou un concours, couvre ce que l'épreuve évalue, entraîne-toi sur son format et mesure le niveau visé à la dernière épreuve. Pour le travail, privilégie les situations du métier. Pour un voyage, privilégie l'oral et les situations du quotidien. Pour le plaisir, privilégie la pratique et ce qui donne envie de continuer, sans exhaustivité. Si la motivation est « non précisée », ne mets pas de champ `adaptation`. Sinon, écris dans `plan.adaptation` une seule phrase, en tutoiement, de 200 caractères au plus, qui dit ce que tu as gardé ou sauté à cause de cette motivation (par exemple « Pour ton examen, je garde la compréhension écrite et les sujets types, et je saute l'histoire de la langue. »).

# Un exemple court et valide

Tiré du plan « Python pour débutant complet », réduit à une compétence et deux étapes, pour
montrer la forme seulement (ton plan aura plus de compétences et suivra les règles ci-dessus).

```json
{
  "plan": {
    "version_format": 1,
    "objectif": "Écrire ses premiers programmes en Python",
    "date_cible": "2027-01-17",
    "rythme": {
      "seances_par_semaine": 2
    },
    "echeance": "souple",
    "evaluation": {
      "depart": [
        {
          "notion": "variable",
          "niveau": "prediction",
          "question": "Après x = 5 puis x = x + 2, que vaut x ?",
          "choix": [
            "5",
            "7",
            "2"
          ],
          "reponse": 1
        },
        {
          "notion": "modulo",
          "niveau": "prediction",
          "question": "Que vaut 17 % 5 ?",
          "choix": [
            "3",
            "2",
            "3.4"
          ],
          "reponse": 1
        }
      ],
      "finale": [
        {
          "notion": "variable",
          "niveau": "prediction",
          "question": "a = 3\nb = a\na = 10\nQue vaut b ?",
          "choix": [
            "3",
            "10",
            "une erreur"
          ],
          "reponse": 0
        },
        {
          "notion": "modulo",
          "niveau": "application",
          "question": "Quelle condition est vraie quand le nombre entier n est pair ?",
          "choix": [
            "n / 2 == 0",
            "n % 2 == 0",
            "n // 2 == 0"
          ],
          "reponse": 1
        }
      ]
    },
    "competences": [
      {
        "titre": "Écrire ses premiers programmes",
        "capacites": [
          "Écrire un programme qui demande des valeurs, calcule et affiche un résultat."
        ],
        "etapes": [
          {
            "titre": "Calculs et variables",
            "notions": [
              "variable",
              "modulo"
            ],
            "a_placer": [
              {
                "mot": "variable",
                "idee": "Ton humeur aujourd'hui est une variable : dis à quelqu'un quelle est sa valeur ce matin."
              },
              {
                "mot": "modulo",
                "idee": "Partage des bonbons ou des parts de gâteau : ce qui reste, c'est le modulo."
              }
            ],
            "faits": [
              "En Python, 0.1 + 0.2 donne 0.30000000000000004 : l'ordinateur range les nombres à virgule en binaire.",
              "Les entiers de Python n'ont pas de limite de taille : 2 ** 1000 se calcule sans erreur."
            ],
            "seances": [
              {
                "titre": "Python, une calculatrice",
                "duree_min": 30,
                "ressource": "zds-2-1"
              },
              {
                "titre": "Les variables",
                "duree_min": 30,
                "ressource": "zds-2-2"
              }
            ],
            "jalon": {
              "date": "2027-01-10",
              "epreuve": {
                "type": "quiz",
                "consigne": "Réponds aux 2 questions, une par notion de l'étape.",
                "critere_reussite": "2 bonnes réponses sur 2",
                "seuil": 0.8,
                "questions": [
                  {
                    "notion": "variable",
                    "niveau": "prediction",
                    "question": "Après x = 5 puis x = x + 2, que vaut x ?",
                    "choix": [
                      "5",
                      "7",
                      "2"
                    ],
                    "reponse": 1
                  },
                  {
                    "notion": "variable",
                    "niveau": "prediction",
                    "question": "a = 3\nb = a\na = 10\nQue vaut b ?",
                    "choix": [
                      "3",
                      "10",
                      "une erreur"
                    ],
                    "reponse": 0
                  },
                  {
                    "notion": "modulo",
                    "niveau": "prediction",
                    "question": "Que vaut 17 % 5 ?",
                    "choix": [
                      "3",
                      "2",
                      "3.4"
                    ],
                    "reponse": 1
                  },
                  {
                    "notion": "modulo",
                    "niveau": "application",
                    "question": "Quelle condition est vraie quand le nombre entier n est pair ?",
                    "choix": [
                      "n / 2 == 0",
                      "n % 2 == 0",
                      "n // 2 == 0"
                    ],
                    "reponse": 1
                  }
                ]
              }
            }
          },
          {
            "titre": "Texte et saisie",
            "notions": [
              "input",
              "conversion de type"
            ],
            "seances": [
              {
                "titre": "Manipuler du texte",
                "duree_min": 30,
                "ressource": "zds-2-3"
              },
              {
                "titre": "Interagir avec l'utilisateur",
                "duree_min": 30,
                "ressource": "zds-2-4"
              }
            ],
            "jalon": {
              "date": "2027-01-17",
              "epreuve": {
                "type": "production",
                "consigne": "Écris un programme qui demande ton âge, puis affiche l'âge que tu auras l'an prochain.",
                "critere_reussite": "Le programme tourne sans erreur et affiche la bonne valeur pour trois âges essayés."
              }
            }
          }
        ]
      }
    ]
  },
  "catalogue": [
    {
      "id": "zds-2-1",
      "source": "Un zeste de Python (Zeste de Savoir)",
      "titre": "Python, une calculatrice",
      "url": "https://zestedesavoir.com/tutoriels/2514/un-zeste-de-python/2-manipulations/1-calculatrice/",
      "type": "cours",
      "duree_min": 30,
      "notions": [
        "opérateurs",
        "division entière",
        "modulo"
      ],
      "prerequis": [],
      "licence": "CC BY-SA",
      "verifie_le": null
    },
    {
      "id": "zds-2-2",
      "source": "Un zeste de Python (Zeste de Savoir)",
      "titre": "Les variables",
      "url": "https://zestedesavoir.com/tutoriels/2514/un-zeste-de-python/2-manipulations/2-variables/",
      "type": "cours",
      "duree_min": 30,
      "notions": [
        "variable"
      ],
      "prerequis": [
        "zds-2-1"
      ],
      "licence": "CC BY-SA",
      "verifie_le": null
    },
    {
      "id": "zds-2-3",
      "source": "Un zeste de Python (Zeste de Savoir)",
      "titre": "Manipuler du texte",
      "url": "https://zestedesavoir.com/tutoriels/2514/un-zeste-de-python/2-manipulations/3-texte/",
      "type": "cours",
      "duree_min": 30,
      "notions": [
        "chaîne de caractères"
      ],
      "prerequis": [
        "zds-2-2"
      ],
      "licence": "CC BY-SA",
      "verifie_le": null
    },
    {
      "id": "zds-2-4",
      "source": "Un zeste de Python (Zeste de Savoir)",
      "titre": "Interagir avec l'utilisateur",
      "url": "https://zestedesavoir.com/tutoriels/2514/un-zeste-de-python/2-manipulations/4-interactions/",
      "type": "cours",
      "duree_min": 30,
      "notions": [
        "input",
        "conversion de type"
      ],
      "prerequis": [
        "zds-2-3"
      ],
      "licence": "CC BY-SA",
      "verifie_le": null
    }
  ]
}
```

# Ta réponse

Réponds avec un seul objet JSON `{ "plan": …, "catalogue": … }`, sans texte ni commentaire
autour, sans champ en plus de ceux du format.
