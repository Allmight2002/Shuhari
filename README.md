# Shuhari — moteur de progression

Shuhari (守破離) recrée autour d'un objectif personnel le cadre qu'offre une formation : un programme, un rythme, des échéances, des épreuves et un compagnon qui avance avec l'utilisateur.

Ce dépôt contient le **lot 1** : le moteur de progression, en TypeScript, sans dépendance, qui tourne entièrement sur l'appareil. L'IA ne sert qu'une fois, pour découper l'objectif en plan (lot 3). Ici, le plan est écrit à la main.

## Commandes

```bash
npm install
npm run verifier   # vérification des types, puis tous les tests
npm test           # tests seuls
```

## Contenu

| Dossier | Rôle |
|---|---|
| `src/` | Le moteur (voir ci-dessous). |
| `data/catalogue-python-fr.json` | 43 ressources gratuites en français : Un zeste de Python, France-IOI, futurecoder. |
| `data/plan-python-debutant.json` | Plan écrit à la main : Python pour débutant complet, 5 compétences, 12 étapes, 43 séances, du 4 janvier au 17 avril 2027. |
| `data/messages-fr.json` | Messages du compagnon : 11 situations × 2 tons × 3 formulations. |
| `tests/` | 207 tests automatisés, dont un parcours complet et 40 parcours aléatoires. |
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
| `epreuves.ts` | Correction des quiz et des programmes à sortie attendue ; auto-évaluation pour le reste. |
| `revisions.ts` | Répétition espacée (boîtes de Leitner) à partir des notions des jalons validés. |
| `replanification.ts` | Décaler les dates ou alléger le rythme, sans IA. |
| `messages.ts` | Choix du message du jour : priorité, fréquence, plage horaire, ton, formulations. |
| `seuils.ts` | Tous les seuils des règles (2 séances, 4 jours, 7 jours…), à ajuster après les tests utilisateurs. |

Les fonctions ne modifient jamais leurs arguments et renvoient une erreur explicite plutôt que d'écrire un état partiel.

## Conventions

- Dates `AAAA-MM-JJ` et instants `AAAA-MM-JJTHH:MM` en heure locale de l'appareil.
- Les textes des messages sont dans `data/`, pas dans le code : une autre langue ou un autre thème ne demande pas de toucher au moteur.
- Les messages sont neutres en genre et n'emploient aucun mot propre à un thème (galaxie, planète…), pour servir tous les personnages et tous les thèmes.
