# Lot P — Plan importé : des objectifs autres que Python pour la bêta

- Statut : **réalisée**. P2 (PR 13), P1 (PR 15) et P3 (PR 16) sont fusionnés dans `main` le
  17 décembre 2026 ; contrôles et écarts restants dans [`compte-rendu-i.md`](compte-rendu-i.md).
- Rédigée le 17 décembre 2026, après la décision d'ouvrir la bêta à des testeurs non
  informaticiens (vente, médecine…).
- Place dans la feuille de route : [`feuille-de-route.md`](feuille-de-route.md). S'appuie sur
  l'apparence du lot V, déjà fusionnée ([`spec-visuel.md`](spec-visuel.md)) ; le lot U
  (univers et personnages, [`spec-univers.md`](spec-univers.md)) passe après P1.

## 1. Pourquoi ce lot

L'application ne connaît qu'un plan : « Python pour débutant complet », intégré au moment de
la compilation (`app/src/moteur.ts`). Un testeur qui travaille dans la vente ou en médecine
ouvre l'application, voit un parcours de programmation qui ne correspond pas à son objectif,
et s'arrête. La bêta ne mesurerait alors rien.

Le moteur, lui, sait déjà suivre n'importe quel objectif. Il lit un plan au format JSON et un
catalogue de ressources, et refuse tout plan hors format. Il a des épreuves faites pour les
objectifs hors informatique : « mesure » (par exemple « avoir mené 3 entretiens ») et
« production » (« avoir rédigé une fiche de synthèse »), que l'utilisateur juge lui-même face
au critère.

**Le principe du lot.** L'IA est appelée **une fois par testeur**, comme le prévoit le cahier
des charges, mais c'est l'animateur qui l'appelle, pas l'application. Un outil vérifie le plan
avec le moteur, l'animateur le relit, puis l'envoie au testeur sous forme de fichier.
L'application ouvre ce fichier à l'installation. C'est le test Magicien d'Oz appliqué à la
génération du plan : l'animateur joue le rôle de l'IA du lot 3.

**Écart assumé avec le cahier des charges.** Le cahier retient « Python seul en V1 » et met
« toute autre niche » hors périmètre, parce qu'un produit générique produirait des plans
médiocres partout. Ce lot change cette décision **pour la bêta seulement** : la programmation
« sert de terrain d'essai au cadre ; elle n'est pas la finalité du produit ». La parade au
risque de plans médiocres est la relecture de chaque plan par l'animateur (section 5), et la
préférence pour des épreuves que le testeur juge lui-même dans les domaines que l'animateur
ne maîtrise pas (section 4). Décision prise le 17 décembre 2026.

**Ce que ce lot prépare pour le lot 3.** Le prompt, le format du fichier et l'outil de
vérification serviront tels quels à la génération dans l'application.

## 2. Le parcours, de l'objectif au téléphone

| Étape | Qui | Quoi |
|---|---|---|
| 1 | Testeur → animateur | Objectif, date visée (fixe ou souple), séances par semaine, durée d'une séance, niveau de départ, contraintes, motivation. Un questionnaire court, sans nom ni donnée de santé. |
| 2 | Animateur | `npm run plan -- prompt …` produit le prompt complet. |
| 3 | Animateur | Colle le prompt dans l'IA de son choix ; enregistre la réponse dans `plans-testeurs/<id>/reponse.txt`. |
| 4 | Animateur | `npm run plan -- assembler …` en tire le fichier de plan ; `npm run plan -- verifier …` le contrôle avec le moteur. On recommence l'étape 3 avec les erreurs tant que le plan est refusé. |
| 5 | Animateur | `npm run plan -- fiche …` produit une fiche lisible ; il la relit avec la liste de la section 5, ouvre chaque lien, puis `npm run plan -- marquer …` date les ressources vérifiées. |
| 6 | Animateur → testeur | Envoie `plan.shuhari.json` (WhatsApp, courriel). |
| 7 | Testeur | À l'installation, « Ouvrir mon plan », choisit le fichier, voit l'aperçu, commence. |

## 3. Le fichier de plan

Un fichier JSON, extension `.shuhari.json` :

```json
{
  "format": "shuhari-plan",
  "version": 1,
  "depart": "2027-01-04",
  "plan": { "version_format": 1, "objectif": "…", "date_cible": "…", "rythme": { "seances_par_semaine": 3 }, "competences": [] },
  "catalogue": [ { "id": "…", "source": "…", "titre": "…", "url": "https://…", "type": "cours", "duree_min": 30, "notions": [], "prerequis": [], "licence": "…", "verifie_le": "2026-12-20" } ]
}
```

- `plan` suit le type `Plan` de `src/types.ts` (format version 1), sans changement.
- `catalogue` suit le type `EntreeCatalogue[]`. Il contient **au moins** les ressources que le
  plan cite ; il peut en contenir d'autres, que « Je suis bloqué » proposera comme
  alternatives.
- `depart` est le jour pour lequel les dates du plan ont été écrites. À l'ouverture,
  l'application décale toutes les dates pour que `depart` devienne aujourd'hui
  (`decalerPlan` du moteur, comme pour le plan Python avec `DEPART_DU_PLAN`).

**Règles d'ouverture dans l'application, dans cet ordre :**

1. JSON lisible, `format` = `"shuhari-plan"`, `version` = 1.
2. `validerCatalogue` puis `validerPlanAvecCatalogue` du moteur.
3. Chaque ressource **citée par le plan** a une date `verifie_le`. Une ressource jamais
   ouverte par une personne est refusée : c'est le seul garde-fou contre un lien inventé par
   l'IA.
4. Tout refus est total : rien n'est enregistré, rien n'est remplacé. Le message dit en clair
   ce qui ne va pas (trois erreurs au plus, puis « et <n> autres »), sans trace technique, et
   propose de redemander le fichier à la personne qui l'a envoyé.

## 4. Règles de contenu d'un plan

Ces règles vont dans le prompt (section 6) ; l'outil vérifie celles qui se vérifient.

| Sujet | Règle | Vérifiée par |
|---|---|---|
| Taille | 4 à 12 semaines pour la bêta ; 2 à 5 compétences ; 1 à 4 étapes par compétence | outil (avertissement) |
| Séances | 10 à 90 minutes, proches de la durée demandée ; le nombre par semaine suit le rythme demandé | outil (avertissement) |
| Dates | Jalons croissants, tous après `depart`, le dernier au plus tard à la date visée | moteur et outil |
| Ressources | Gratuites, en français si possible, d'éditeurs connus et stables ; l'IA ne doit citer que des pages dont elle est sûre ; `verifie_le` à `null` jusqu'à la relecture | outil (bloquant tant que `null`) |
| Épreuves | Quiz pour vérifier des connaissances ; « mesure » ou « production » pour un savoir-faire. Dans un domaine que l'animateur ne maîtrise pas, préférer « mesure » et « production », que le testeur juge lui-même. L'épreuve finale est une « production » ou une « mesure » | relecture |
| Questions | 2 ou 3 choix ; au moins 2 questions par notion dans chaque quiz ; une seule bonne réponse, sans ambiguïté ; choix courts (ceux qui tiennent dans un bouton de notification servent aux révisions sans ouvrir l'application) | moteur, puis outil (part des questions en boutons) |
| Évaluations | Départ et finale facultatives, 10 questions au plus chacune, mêmes notions, questions différentes | moteur |
| Échéance | `fixe` pour un examen ou un concours, `souple` sinon | relecture |
| Domaines sensibles | Santé, droit, finances : l'objectif est un apprentissage (lire un article, préparer une présentation), jamais un conseil sur un cas réel ; aucune question ne porte sur un patient, un client ou une personne réelle | relecture |
| Langue | Français, tutoiement, phrases courtes | relecture |

## 5. Relecture par l'animateur

L'outil écrit `docs/relecture-plan.md` (créé par P2) et la commande `fiche` reprend cette
liste en cases à cocher en tête de chaque fiche :

- [ ] L'objectif est celui du testeur, dans ses mots.
- [ ] La date d'arrivée et le rythme sont tenables pour sa semaine.
- [ ] Chaque lien s'ouvre, est gratuit, et correspond au titre de la séance.
- [ ] Chaque question a une seule bonne réponse, et je saurais la justifier.
- [ ] Les épreuves « mesure » et « production » ont un critère que le testeur peut juger seul.
- [ ] Rien ne ressemble à un conseil professionnel sur un cas réel.
- [ ] La première semaine est facile : le testeur doit réussir sa première séance.

## 6. L'outil `npm run plan` (lot P2)

Dans `outils/plan/`, sur le modèle de `outils/oz/` (TypeScript compilé par
`tsconfig.outil.json`, logique dans un module testable, entrée en ligne de commande).
Données des vrais testeurs dans `plans-testeurs/`, **ignoré par Git**.

| Commande | Rôle |
|---|---|
| `prompt --objectif "…" --date AAAA-MM-JJ --echeance souple\|fixe --rythme <n> --duree <min> [--niveau "…"] [--contraintes "…"] [--motivation "…"] [--depart AAAA-MM-JJ]` | Écrit sur la sortie standard le prompt complet (section 7), avec le format, les règles et les entrées. `--depart` vaut demain par défaut. |
| `assembler <reponse> --depart AAAA-MM-JJ --sortie <fichier>` | Extrait l'objet JSON de la réponse de l'IA (accepte un bloc de code Markdown autour), vérifie qu'il a `plan` et `catalogue`, écrit le fichier de plan de la section 3. |
| `verifier <fichier> [--brouillon]` | Vérifie le fichier comme l'application (section 3), puis les règles de la section 4. Sortie : erreurs **bloquantes**, puis **avertissements**, chacune avec son chemin (`plan.competences[1].etapes[0]…`). Code de sortie non nul s'il y a une erreur bloquante. `--brouillon` ne bloque pas sur `verifie_le: null`. |
| `fiche <fichier>` | Fiche Markdown lisible : la liste de relecture, l'objectif, le calendrier, chaque compétence, étape et séance avec son lien, chaque épreuve avec ses questions et la bonne réponse marquée, les évaluations. |
| `liens <fichier>` | Les URL des ressources citées, une par ligne, pour les ouvrir une à une. |
| `marquer <fichier> --tout\|--ids a,b,c [--le AAAA-MM-JJ]` | Met `verifie_le` à aujourd'hui (ou à la date donnée) pour les ressources désignées, après que l'animateur les a ouvertes. |

Les messages de l'outil sont en français, sans trace technique, comme ceux de `npm run oz`.

## 7. Le prompt

Fichier `outils/plan/prompt.md`, lu par la commande `prompt`, qui y remplace les entrées.
Il doit contenir :

1. **Le rôle** : découper un objectif d'apprentissage en plan de progression pour Shuhari, en
   une seule réponse.
2. **Les entrées** du testeur.
3. **Le format exact** : les types `Plan`, `Competence`, `Etape`, `Seance`, `Jalon`,
   `Epreuve`, `QuestionQuiz`, `EntreeCatalogue` recopiés de `src/types.ts`, et l'enveloppe
   `{ "plan": …, "catalogue": … }`. Un test vérifie que les champs cités dans le prompt sont
   ceux de `src/types.ts`, pour que le prompt ne dérive pas du moteur.
4. **Les règles de la section 4**, chacune en une phrase.
5. **Un exemple court et valide** (une compétence, deux étapes) tiré du plan Python, pour
   montrer la forme.
6. **La consigne de sortie** : un seul objet JSON, sans commentaire autour.

Pas de nom, pas de donnée de santé, pas d'information sur des tiers dans les entrées : le
prompt le rappelle en tête, pour l'animateur.

## 8. L'application (lot P1)

### 8.1 Le plan actif

Aujourd'hui, `PLAN` et `CATALOGUE` sont des constantes de `app/src/moteur.ts`, utilisées par
`parcours.ts`, `stockage.ts`, `logique/sauvegarde.ts`, `logique/bloque.ts`,
`logique/revision.ts` et `app/installation.tsx`.

- Le **plan** du parcours en cours est déjà dans `suivi.plan` : tout code qui lit le plan
  pendant le parcours lit `suivi.plan`, jamais `PLAN`.
- Le **catalogue actif** devient une donnée enregistrée sous la clé AsyncStorage
  `shuhari.catalogue`. Clé absente : catalogue Python intégré (les installations du lot 2
  continuent de fonctionner sans rien faire).
- `moteur.ts` garde le plan et le catalogue Python comme **parcours d'exemple**
  (`PLAN_EXEMPLE`, `CATALOGUE_EXEMPLE`, `DEPART_EXEMPLE`) et offre un accès au catalogue
  actif (par exemple `catalogueActif()`), chargé avec le parcours. Les signatures
  publiques utilisées par les écrans ne changent pas, pour limiter les écrans touchés.
- `nouveauParcours` reçoit le plan, son jour de départ et son catalogue.
- L'écriture du parcours et du catalogue se fait en une seule fois (`multiSet`), sous le
  verrou `enSerie`.

### 8.2 Notifications

Les catégories de révision (une par question qui tient en boutons) sont aujourd'hui
calculées **au chargement du module**, à partir de `PLAN` (`CATEGORIES_REVISION`).

- Elles sont désormais calculées à partir du **plan du parcours enregistré**, à l'ouverture
  de l'application, dans la tâche en arrière-plan, et après chaque changement de parcours
  (nouveau plan, restauration).
- Une réponse reçue pour une catégorie inconnue (notification d'un ancien plan) ne change
  rien au journal et ouvre l'application.
- L'identifiant d'une catégorie ne doit pas pouvoir désigner une autre question après un
  changement de plan (par exemple un identifiant tiré du contenu de la question plutôt que
  de son rang).

### 8.3 Installation

La première étape devient **« Ton parcours »** :

- **« Ouvrir mon plan »** : sélecteur de fichier (`expo-document-picker`, déjà utilisé par la
  sauvegarde), puis règles de la section 3, puis un **aperçu** : l'objectif, le nombre de
  compétences et de séances, le rythme, la durée moyenne d'une séance (calculée), la date
  d'arrivée après décalage. Boutons « Commencer ce parcours » et « Choisir un autre
  fichier ».
- **« Essayer le parcours d'exemple »** : le plan Python, présenté comme un exemple
  (« Python pour débutant complet »).
- « Restaurer une sauvegarde » reste à part (choix A8 n° 1 du document des choix à valider).

L'écran garde l'apparence du lot V : composants de `app/src/composants/ui/`, une étape par
écran avec `Etapes` (la liste `ETAPES_INSTALLATION` de `app/src/logique/reglages.ts` gagne
une étape). Les étapes suivantes (ton, moments) ne changent pas. Le texte « séances d'environ 30
minutes » est calculé à partir du plan choisi.

### 8.4 Changer de parcours

Un testeur peut avoir installé l'application avant de recevoir son plan. Une entrée
**« Changer de parcours »** s'ajoute à la fin de `MENU` (`app/src/menu.ts`), vers un nouvel
écran `app/src/app/changer-parcours.tsx` :

1. Il rappelle que le parcours en cours sera remplacé et propose d'abord une sauvegarde
   (lien vers l'écran Sauvegarde).
2. Il ouvre un fichier de plan comme à l'installation (même aperçu).
3. Une confirmation explicite remplace le parcours. Les réglages (ton, plage, motivation) sont
   gardés ; les notifications sont reprogrammées.

### 8.5 Sauvegarde

- L'export ajoute le catalogue actif au fichier, dans un champ `catalogue` au niveau
  principal, à côté de ceux du moteur (`exporterJournal` reste inchangé ; vérifier par un
  test que `importerJournal` ignore ce champ).
- L'import lit ce champ s'il existe, le vérifie (`validerCatalogue`) et l'utilise pour
  vérifier le plan du journal ; sinon, il utilise le catalogue Python. Les sauvegardes du
  lot 2 se restaurent toujours.
- Le catalogue restauré est enregistré avec le parcours, en une seule écriture.

### 8.6 Textes propres à Python

Aucun texte de l'application ne doit supposer Python ou la programmation, sauf ceux d'une
épreuve « sortie » (« Colle ici la sortie de ton programme »), qui n'existe que dans un plan
de programmation. À reprendre : la durée « environ 30 minutes » de l'installation, et
toute mention du plan Python dans un texte visible.

## 9. Les plans d'exemple (lot P3)

Deux plans écrits avec l'outil P2, pour montrer que la chaîne fonctionne hors programmation
et servir de référence de qualité au lot 3 (« exemples de plans de référence » du cahier).
Objectifs proposés, proches des testeurs :

| Fichier | Objectif | Durée | Épreuves dominantes |
|---|---|---|---|
| `data/exemples/vente-entretien-decouverte.shuhari.json` | Mener un entretien de découverte client structuré | 6 semaines, 3 séances de 30 min | mesure (entretiens menés, grille remplie), production (trame d'entretien) |
| `data/exemples/sante-lecture-critique.shuhari.json` | Lire et critiquer un article scientifique en santé | 6 semaines, 3 séances de 30 min | quiz (notions de méthode), production (fiche de lecture critique) |

Chaque plan est accompagné de sa fiche (`.md`) produite par `npm run plan -- fiche`. Les
ressources restent à `verifie_le: null` : **le propriétaire du projet** ouvre chaque lien,
puis `npm run plan -- marquer`. Ces plans ne sont pas intégrés à l'application ; ils
s'envoient comme le plan d'un testeur.

## 10. Données des testeurs

- Les entrées, réponses de l'IA et fichiers de plan des vrais testeurs restent dans
  `plans-testeurs/`, ignoré par Git, sur l'ordinateur de l'animateur.
- L'objectif d'un testeur part chez le fournisseur d'IA choisi par l'animateur : le testeur
  en est informé et donne son accord avant l'étape 1.
- Les tests et les exemples n'utilisent que des données fictives.

## 11. Hors périmètre

- La génération dans l'application, le diagnostic à l'écran, la relecture et la modification
  du plan par l'utilisateur (F2, F3, F4) : lot 3.
- Le choix du fournisseur d'IA : lot 3. Pour la bêta, l'animateur utilise celui qu'il veut.
- Les messages personnels générés par l'IA (F30) : lot 3.
- Plusieurs parcours en même temps (F17).
- L'outil Magicien d'Oz (`npm run oz`) n'est pas modifié.

## 12. Lots

| Lot | Objet | Fichiers | Prérequis | En parallèle de |
|---|---|---|---|---|
| **P2** | Outil `npm run plan`, prompt, relecture | `outils/plan/` (nouveau), `package.json` (une ligne de script), `.gitignore` (une ligne), `docs/relecture-plan.md`, `tests/plan-*.test.ts` | — (peut démarrer tout de suite) | tout |
| **P3** | Deux plans d'exemple | `data/exemples/` (nouveau) | P2 fusionné | tout |
| **P1** | Plan importé dans l'application | `app/src/moteur.ts`, `parcours.ts`, `stockage.ts`, `notifications.ts`, `reponses.ts`, `tache.ts`, `logique/revision.ts`, `logique/sauvegarde.ts`, `logique/bloque.ts`, `logique/reglages.ts` (étapes d'installation), `menu.ts` (une ligne), `app/installation.tsx`, `app/changer-parcours.tsx` (nouveau), `logique/plan-importe.ts` (nouveau), `tests/app-plan-importe.test.ts` | C fusionné s'il est prêt (sinon C passe après) | P2, P3, U1 ; **avant U2** |

**Collisions.** P1 et U2 touchent tous deux l'installation et la sauvegarde : U2 passe après
P1. P1 et C touchent la sauvegarde : C avant P1 s'il est prêt, sinon après U2. P2, P3 et U1
ne créent que des fichiers nouveaux et tournent en même temps que n'importe quel lot.

### Règles communes aux lots P

1. Lire cette spécification, la section de son lot, puis le code réel des fichiers touchés.
2. Ne pas modifier `src/` (le moteur) ni le format du plan : tout se fait avec les fonctions
   existantes. Un manque dans le moteur est signalé, pas contourné.
3. Données fictives seulement, dans les tests comme dans les exemples.
4. Un refus ne change rien : pas d'écriture partielle, message clair sans trace technique.
5. Apparence : celle du lot V (composants de `app/src/composants/ui/`, `useTheme()`), sans
   couleur écrite en dur (le test `tests/app-v6.test.ts` le vérifie).
6. « Terminé » = `npm run verifier` vert à la racine ; pour P1, en plus, `npx tsc --noEmit`
   vert dans `app/` et bundle Android construit. Compte rendu : fichiers touchés, écarts,
   choix à valider, contrôles exécutés et leurs résultats, ce qui n'a pas été vérifié.
7. Ne pas pousser, fusionner ni déployer sans demande explicite.

### Prompts

Chaque prompt est autonome : le copier dans une session ouverte sur le dépôt Shuhari, sur une
branche neuve `lot-p<n>-<sujet>` créée depuis `main` à jour.

#### Clause commune (à coller en fin de chaque prompt)

```text
Lis docs/spec-plan-importe.md en entier, puis le code réel des fichiers que tu vas toucher.
Ne modifie ni src/ (le moteur) ni le format du plan : utilise les fonctions existantes
(validerCatalogue, validerPlanAvecCatalogue, decalerPlan, exporterJournal, importerJournal…).
Si le moteur ne suffit pas, arrête-toi et signale-le. Données fictives seulement. Un refus ne
change rien et s'explique en français clair, sans trace technique. Si un point est ambigu,
choisis l'interprétation la plus simple et liste-la comme « choix à valider ».

Terminé = npm run verifier vert à la racine (et, si tu touches app/, npx tsc --noEmit vert
dans app/ et bundle Android construit : cd app && npx expo export:embed --platform android
--dev false --entry-file index.ts --bundle-output /tmp/bundle.js ; la CLI Expo demande
Node 24). Compte rendu : fichiers touchés, écarts avec la spécification, choix à valider,
contrôles exécutés et leurs résultats, ce qui n'a pas pu être vérifié.
Ne pousse, ne fusionne et ne déploie rien sans demande explicite.
```

#### P2 — Outil de génération et de vérification (peut démarrer tout de suite)

```text
Tu reprends le lot P2 du projet Shuhari : l'outil « npm run plan » (sections 3 à 7 de
docs/spec-plan-importe.md).

Crée outils/plan/ sur le modèle de outils/oz/ : la logique dans un module testable
(commandes.ts), l'entrée en ligne de commande (main.ts), compilée par tsconfig.outil.json.
Ajoute le script « plan » à package.json, comme « oz ». Commandes : prompt, assembler,
verifier (avec --brouillon), fiche, liens, marquer, avec les sorties décrites section 6.
verifier applique d'abord les règles d'ouverture de la section 3 (les mêmes que
l'application), puis les règles vérifiables de la section 4, en séparant erreurs bloquantes
et avertissements, chacune avec son chemin dans le fichier.

Écris outils/plan/prompt.md (section 7) : rôle, entrées, format exact recopié de
src/types.ts, règles de la section 4, exemple court et valide tiré de
data/plan-python-debutant.json, consigne de sortie. Écris docs/relecture-plan.md (section 5).
Ajoute « plans-testeurs/ » à .gitignore, avec un commentaire comme pour oz-donnees/.

Tests (vitest, dossier tests/) : assembler accepte une réponse entourée d'un bloc de code
et refuse une réponse sans plan ou sans catalogue ; verifier refuse un lien non vérifié
(sauf --brouillon), un plan hors format, une ressource absente du catalogue, et accepte un
fichier construit à partir du plan Python avec des dates verifie_le ; marquer ne touche que
les ressources désignées ; les champs cités par prompt.md sont ceux des types de
src/types.ts. Aucune donnée réelle : objectifs fictifs.
```
(+ clause commune)

#### P3 — Deux plans d'exemple (après P2)

```text
Tu reprends le lot P3 du projet Shuhari : deux plans d'exemple hors programmation
(section 9 de docs/spec-plan-importe.md), écrits avec l'outil du lot P2.

Pour chacun des deux objectifs de la section 9 : produis le prompt avec npm run plan --
prompt (entrées fictives : rythme 3, séances de 30 minutes, 6 semaines, niveau débutant),
rédige toi-même la réponse en suivant ce prompt à la lettre, puis assembler, verifier
--brouillon jusqu'à zéro erreur bloquante, et fiche. Range les fichiers dans
data/exemples/ (le .shuhari.json et sa fiche .md). Respecte les règles de la section 4, en
particulier : épreuves « mesure » et « production » pour les savoir-faire, épreuve finale
« production » ou « mesure », aucune question sur un cas réel de patient ou de client,
ressources gratuites d'éditeurs connus que tu sais exister.

Laisse verifie_le à null : le propriétaire du projet ouvrira chaque lien. Dans ton compte
rendu, liste pour chaque plan les ressources à vérifier et les points de la liste de
relecture dont tu n'es pas sûr. Ajoute un test qui vérifie que les deux fichiers passent
verifier --brouillon sans erreur bloquante.
```
(+ clause commune)

#### P1 — Plan importé dans l'application (après C s'il est prêt, avant U2)

```text
Tu reprends le lot P1 du projet Shuhari : ouvrir dans l'application un plan généré hors
de l'application (section 8 de docs/spec-plan-importe.md, format section 3).

Plan actif (8.1) : tout code qui lit le plan pendant le parcours lit suivi.plan ; le
catalogue actif est enregistré sous la clé AsyncStorage « shuhari.catalogue » (absente :
catalogue Python), écrit avec le parcours en une seule écriture sous enSerie ; le plan
Python devient le parcours d'exemple. Garde les signatures publiques utilisées par les
écrans, pour en toucher le moins possible. Crée
app/src/logique/plan-importe.ts (lecture et vérification d'un fichier de plan, aperçu),
testé sans React Native.

Notifications (8.2) : catégories de révision calculées à partir du plan enregistré, à
l'ouverture, dans la tâche en arrière-plan et après chaque changement de parcours ;
identifiants qui ne peuvent pas désigner une autre question après un changement de plan ;
réponse à une catégorie inconnue sans effet sur le journal.

Installation (8.3) : première étape « Ton parcours » avec « Ouvrir mon plan » (sélecteur,
vérification, aperçu, « Commencer ce parcours ») et « Essayer le parcours d'exemple ».
Garde l'apparence du lot V (docs/spec-visuel.md, composants de app/src/composants/ui/,
useTheme(), aucune couleur en dur) ; ajoute l'étape à ETAPES_INSTALLATION.
Changer de parcours (8.4) : une ligne à la fin de MENU et l'écran
app/src/app/changer-parcours.tsx. Sauvegarde (8.5) : champ « catalogue » ajouté à
l'export, lu à l'import s'il existe, sauvegardes du lot 2 toujours restaurables. Textes
(8.6) : plus de « environ 30 minutes » en dur ni de mention du plan Python.

Tests (tests/app-plan-importe.test.ts et tests existants) : un fichier valide démarre un
parcours daté à partir d'aujourd'hui ; chaque règle de refus de la section 3 refuse sans
rien écrire ; une sauvegarde avec catalogue se restaure, une sauvegarde du lot 2 aussi ;
les catégories de révision d'un plan importé correspondent à ses questions ; une réponse à
une catégorie inconnue ne change pas le journal. Un plan d'exemple fictif hors
programmation sert de donnée de test (pas les fichiers de P3, qui peuvent ne pas être
fusionnés).
```
(+ clause commune)

## 13. Décisions ouvertes

| N° | Question | Recommandation |
|---|---|---|
| P-D1 | Refuser dans l'application une ressource citée sans date `verifie_le` | **Oui** : c'est le seul garde-fou contre un lien inventé. |
| P-D2 | Garder le parcours Python comme exemple à l'installation | **Oui** : il permet de découvrir l'application avant de recevoir son plan. |
| P-D3 | Objectifs des plans d'exemple | **Vente** (entretien de découverte) et **santé** (lecture critique d'un article) ; à remplacer par des objectifs réels de testeurs si vous en avez. |
| P-D4 | Fournisseur d'IA pendant la bêta | Celui de l'animateur ; la comparaison de 2 ou 3 fournisseurs reste au lot 3. |

P-D1 à P-D3 sont appliquées selon la recommandation. P-D4 est close : DeepSeek, modèle `deepseek-flash` (voir `spec-plan-ia.md`). P-D1 ne vaut que pour les fichiers importés ; un plan écrit dans l'application suit `spec-plan-ia.md` § 3.2.

**Constat à traiter avant la bêta.** Les 43 ressources du catalogue Python ont toutes
`verifie_le: null` : aucune n'a encore été ouverte par une personne. La règle P-D1 ne
s'applique qu'aux plans importés, mais le parcours d'exemple mérite la même vérification
(`npm run plan -- liens` puis `marquer` sur un fichier construit à partir du plan Python).
Il en va de même pour les deux plans d'exemple de `data/exemples/` : tant que leurs liens ne
sont pas marqués, l'application les refuse.
