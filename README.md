# Shuhari — moteur de progression

Shuhari (守破離) recrée autour d'un objectif personnel le cadre qu'offre une formation : un programme, un rythme, des échéances, des épreuves et un compagnon qui avance avec l'utilisateur.

Ce dépôt contient le **lot 1** et le **lot 1 bis** : le moteur de progression, en TypeScript, sans dépendance, qui tourne entièrement sur l'appareil. L'IA ne sert qu'une fois, pour découper l'objectif en plan (lot 3). Ici, le plan est écrit à la main.

## Commandes

```bash
npm install
npm run verifier   # vérification des types, puis tous les tests
npm test           # tests seuls
npm run oz         # outil du test Magicien d'Oz (aide sans argument)
```

## Contenu

| Dossier | Rôle |
|---|---|
| `src/` | Le moteur (voir ci-dessous). |
| `data/catalogue-python-fr.json` | 43 ressources gratuites en français : Un zeste de Python, France-IOI, futurecoder. |
| `data/plan-python-debutant.json` | Plan écrit à la main : Python pour débutant complet, 5 compétences, 12 étapes, 43 séances, du 4 janvier au 17 avril 2027 ; 62 questions d'épreuve et 10 + 10 questions d'évaluation de départ et finale. |
| `data/messages-fr.json` | Messages du compagnon : 12 situations × 3 formulations, dans 2 tons pour le personnage et 1 registre sobre. |
| `outils/oz/` | Outil du test Magicien d'Oz (voir plus bas). |
| `tests/` | 283 tests automatisés, dont un parcours complet et 40 parcours aléatoires. |
| `docs/regles-et-tests.md` | Chaque règle de gestion et les tests qui la couvrent. |

## Le moteur en bref

L'état n'est jamais stocké : il est recalculé à partir du plan, de la date de départ et d'un journal d'événements.

```ts
import { demarrerSuivi, declarerSeance, calculerEtat, choisirMessageDuJour } from "./src/index.js";

let suivi = demarrerSuivi(plan, "2027-01-04");           // { ok, valeur } ou { ok: false, erreur }
suivi = declarerSeance(suivi.valeur, "2027-01-06T19:30"); // « J'ai avancé »
const etat = calculerEtat(suivi.valeur, "2027-01-06");   // positions, écart, situation, palier, date projetée…
const message = choisirMessageDuJour(suivi.valeur, reglages, "2027-01-07T09:00", textes);
```

| Module | Rôle |
|---|---|
| `validation.ts` | Refuse tout plan ou catalogue hors format, avec le chemin du champ fautif. |
| `trajectoire.ts` | Séances prévues à une date : la trajectoire du compagnon. |
| `etat.ts` | Positions, écart, situation, absence, palier du personnage, date projetée, proposition de replanification. |
| `actions.ts` | Déclarer une séance, passer une épreuve, réviser, noter un message, refuser une replanification. |
| `evaluations.ts` | Évaluation de départ (facultative) et évaluation finale, comparées notion par notion. |
| `epreuves.ts` | Questions de chaque tentative (une par notion, différentes d'une tentative à l'autre), correction des quiz et des programmes à sortie attendue ; auto-évaluation pour le reste. |
| `revisions.ts` | Répétition espacée à intervalles fixes (1, 3, 7, 14, 30, 60 jours) à partir des notions des jalons validés. |
| `replanification.ts` | Date souple : décaler les dates ou alléger le rythme. Date fixe : intensifier, avec le rythme nécessaire. Sans IA. |
| `messages.ts` | Choix du message du jour : priorité, fréquence, plage horaire, ton, formulations. |
| `notifications.ts` | File des messages des 7 prochains jours, à programmer sur le téléphone et à recalculer à chaque ouverture. |
| `sauvegarde.ts` | Export du journal en JSON et import vérifié, pour changer de téléphone sans perdre le parcours. |
| `seuils.ts` | Tous les seuils des règles (2 séances, 4 jours, 7 jours…), à ajuster après les tests utilisateurs. |

Les fonctions ne modifient jamais leurs arguments et renvoient une erreur explicite plutôt que d'écrire un état partiel.

## Outil du test Magicien d'Oz

Pendant le test, les testeurs suivent le plan sans application et déclarent leurs séances par WhatsApp. L'animateur saisit ces déclarations ; l'outil applique les règles du moteur et dit, chaque soir, quoi envoyer à qui.

```bash
npm run oz -- nouveau awa Awa 2027-01-11 --ton encourageant   # crée un testeur, plan décalé à son départ
npm run oz -- plan awa                                       # plan daté à lui envoyer
npm run oz -- seance awa 2027-01-12T19:30                    # « séance faite »
npm run oz -- jour                                           # aperçu des envois du jour
npm run oz -- jour --noter                                   # une fois les messages envoyés
npm run oz -- epreuve awa                                    # questions de la tentative en cours
npm run oz -- epreuve awa 2,1,3                              # ses réponses
npm run oz -- bilan awa
```

Les données des testeurs restent dans `oz-donnees/`, ignoré par git : elles ne quittent pas l'ordinateur de l'animateur.

## Conventions

- Dates `AAAA-MM-JJ` et instants `AAAA-MM-JJTHH:MM` en heure locale de l'appareil.
- Les textes des messages sont dans `data/`, pas dans le code : une autre langue ou un autre thème ne demande pas de toucher au moteur.
- Les messages sont neutres en genre et n'emploient aucun mot propre à un thème (galaxie, planète…), pour servir tous les personnages et tous les thèmes.
