# Shuhari — moteur et application de progression

Shuhari (守破離) recrée autour d'un objectif personnel le cadre qu'offre une formation : un programme, un rythme, des échéances, des épreuves et un compagnon qui avance avec l'utilisateur.

Ce dépôt contient tout ce qui tourne sans IA, sur l'appareil :

- le **moteur de progression** (lots 1 et 1 bis), en TypeScript, sans dépendance ;
- l'**application Android** (lot 2, apparence du lot V, lots C, P1, U2 et I), dans `app/` ;
- l'**outil du test Magicien d'Oz** (`npm run oz`) et l'**outil du plan importé** (`npm run plan`).

L'IA ne sert qu'une fois, pour découper l'objectif en plan. Pour la bêta, ce plan est produit hors de l'application : l'animateur colle un prompt dans l'IA de son choix, vérifie le résultat avec `npm run plan`, puis envoie le fichier au testeur, qui l'ouvre à l'installation. La génération dans l'application est le lot 3 (DeepSeek `deepseek-flash`, par une fonction serveur qui garde la clé ; voir [`docs/spec-plan-ia.md`](docs/spec-plan-ia.md)) : elle reste cachée tant que l'adresse du serveur n'est pas réglée. L'état de tous les lots est dans [`docs/feuille-de-route.md`](docs/feuille-de-route.md).

## Commandes

```bash
npm install
(cd app && npm ci --legacy-peer-deps)   # dépendances de l'application, utiles aussi aux tests app-*
npm run verifier   # vérification des types, puis tous les tests (plus de 1 000)
npm test           # tests seuls
npm run oz         # outil du test Magicien d'Oz (aide sans argument)
npm run plan       # outil du plan importé (aide sans argument)
npm run ia:construire  # fonction serveur du plan sur mesure, dans dist-serveur/
npm run ia:local -- --faux  # la même fonction en local, avec un faux fournisseur
(cd app && npx tsc --noEmit)            # types de l'application
```

L'APK de test se construit sur GitHub Actions (workflow « APK Android », lancé à la main) et se publie dans une pré-version du dépôt. Il est signé avec la clé de débogage : il s'installe pour les tests, pas sur le Play Store.

## Contenu

| Dossier | Rôle |
|---|---|
| `src/` | Le moteur (voir ci-dessous). |
| `app/` | L'application Android (Expo, expo-router) : Aujourd'hui, Carte, Bilans, épreuves, évaluations, révisions, replanification, « Je bloque », sauvegarde, notifications à boutons, plan importé, compagnon Mira, Rigel ou cercle. |
| `app/src/univers/` | L'univers galaxie : vocabulaire (planète, soleil, dernier soleil) et croquis SVG de Mira et Rigel, cinq paliers chacun. |
| `data/catalogue-python-fr.json` | 43 ressources gratuites en français : Un zeste de Python, France-IOI, futurecoder. |
| `data/plan-python-debutant.json` | Le parcours d'exemple : Python pour débutant complet, 5 compétences, 12 étapes, 43 séances ; 62 questions d'épreuve et 10 + 10 questions d'évaluation de départ et finale. |
| `data/exemples/` | Deux plans d'exemple hors programmation (vente, santé), avec leurs fiches de relecture. |
| `data/messages-fr.json` | Messages du compagnon : 12 situations × 3 formulations, dans 2 tons pour le personnage et 1 registre sobre. |
| `outils/oz/` | Outil du test Magicien d'Oz (voir plus bas). |
| `outils/plan/` | Outil du plan importé : prompt, assemblage, vérification, fiche de relecture, liens, marquage. |
| `ia/`, `serveur/`, `outils/ia/` | Plan sur mesure (lot 3) : fonction serveur qui appelle DeepSeek et vérifie le plan, adaptateurs Supabase et Cloudflare, construction et serveur local. |
| `tests/` | Plus de 1 000 tests automatisés (moteur, outils et logique de l'application), dont un parcours complet et 40 parcours aléatoires. |
| `docs/` | Feuille de route, spécifications, comptes rendus et règles (voir plus bas). |

## L'application en bref

- **Installation**, une étape par écran : « Ton parcours » (ouvrir un plan `.shuhari.json`, essayer le parcours d’exemple, ou « J’ai déjà une sauvegarde »), « Bienvenue », « Ton compagnon » (Mira, Rigel ou un simple cercle, et son nom), « Ton », « Moments ».
- **Onglets** : Aujourd'hui (la séance, la situation par rapport au compagnon, une carte de contexte au plus), Carte (planètes pour les étapes, soleils pour les compétences), Bilans.
- **Réglages** : jeu de couleurs (Aube, Nuit calme, Papier et encre), compagnon, ton, motivation, plage des messages, autorisations, et la section « Plus » : Sauvegarde, Je bloque, Changer de parcours.
- **Données** : tout reste sur le téléphone (AsyncStorage). La sauvegarde exporte le journal, le catalogue du parcours et le compagnon dans un fichier JSON.

## Outil du plan importé

```bash
npm run plan -- prompt --objectif "Mener un entretien de découverte" --date 2027-06-04 --echeance souple --rythme 3 --duree 30 --sortie prompt.txt
npm run plan -- assembler reponse.txt --depart 2027-01-04 --sortie plan.shuhari.json
npm run plan -- verifier plan.shuhari.json --brouillon   # contrôle comme l'application, plus les règles de contenu
npm run plan -- fiche plan.shuhari.json --sortie fiche.md
npm run plan -- liens plan.shuhari.json                  # adresses à ouvrir une par une
npm run plan -- marquer plan.shuhari.json --tout         # après les avoir ouvertes
npm run plan -- verifier plan.shuhari.json
```

L'application refuse toute ressource citée qui n'a pas été ouverte par une personne (`verifie_le`). La liste de relecture est dans [`docs/relecture-plan.md`](docs/relecture-plan.md). Les plans des vrais testeurs restent dans `plans-testeurs/`, ignoré par git.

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

## Documentation

| Document | Contenu |
|---|---|
| [`docs/feuille-de-route.md`](docs/feuille-de-route.md) | Tous les lots, ce qui est fait, ce qui reste, les décisions ouvertes et prises. |
| [`docs/lots-paralleles.md`](docs/lots-paralleles.md) | Découpage du lot 2 en morceaux parallèles et suivi de chaque fusion. |
| [`docs/spec-visuel.md`](docs/spec-visuel.md) | Apparence (lot V) : jeux de couleurs, composants, navigation, écran par écran. |
| [`docs/spec-plan-importe.md`](docs/spec-plan-importe.md) | Plan importé (lots P1 à P3) : format du fichier, outil, application. |
| [`docs/spec-univers.md`](docs/spec-univers.md) | Univers galaxie et personnages (lots U1 et U2). |
| [`docs/relecture-plan.md`](docs/relecture-plan.md) | Liste de relecture d'un plan avant l'envoi à un testeur. |
| [`docs/regles-et-tests.md`](docs/regles-et-tests.md) | Chaque règle de gestion du moteur et les tests qui la couvrent. |
| `docs/compte-rendu-*.md` | Comptes rendus des intégrations A10, V6 et I, avec la liste de contrôle sur le téléphone. |

## Conventions

- Dates `AAAA-MM-JJ` et instants `AAAA-MM-JJTHH:MM` en heure locale de l'appareil.
- Les textes des messages sont dans `data/`, pas dans le code : une autre langue ou un autre thème ne demande pas de toucher au moteur.
- Les messages sont neutres en genre et n'emploient aucun mot propre à un thème (galaxie, planète…), pour servir tous les personnages et tous les thèmes.
