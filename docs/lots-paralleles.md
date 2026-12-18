# Lots de développement parallélisables

- Établi le 2026-12-16, sur le modèle du découpage MedData
- Objet : confier les fonctionnalités restantes du lot 2 à **plusieurs agents, dans des
  sessions distinctes**, sans que leurs branches se marchent dessus, puis tout réunir.
- Portée : les étapes 2 à 5 du lot 2 (épreuves et évaluations ; révisions et
  replanification ; galaxie et personnage ; reste de la V1). L'étape 1, le socle, est
  menée d'un seul tenant et précède tout le reste.

> **Carte de tous les lots : [`feuille-de-route.md`](feuille-de-route.md).** Ce document
> couvre les morceaux S1 et A0 à A10 du lot 2, tous fusionnés. La suite de la V1 est
> spécifiée à part, avec un prompt par lot :
>
> - **V1 à V6**, l'apparence (jeux de couleurs, composants, navigation, maquettes) :
>   [`spec-visuel.md`](spec-visuel.md), **fusionnés** ;
> - **U1, U2**, l'univers galaxie et les personnages Mira et Rigel :
>   [`spec-univers.md`](spec-univers.md), **fusionnés** ;
> - **P1 à P3**, le plan importé pour des objectifs autres que Python :
>   [`spec-plan-importe.md`](spec-plan-importe.md), **fusionnés** ;
> - **C**, les corrections issues des choix à valider, **fusionné** ;
> - **I**, l'intégration de la bêta, **fusionné** ([`compte-rendu-i.md`](compte-rendu-i.md)).
>
> Chaque fusion est notée dans la section Suivi, en fin de document.

## Le principe

Le moteur (`src/`) implémente déjà toutes les règles : épreuves, évaluations, révisions,
replanification, paliers du personnage, sauvegarde. Le travail restant est surtout de
**l'interface et du câblage** dans `app/`. C'est ce qui rend le parallélisme possible :
chaque fonctionnalité peut vivre dans ses propres fichiers.

Le critère de découpage est le **fichier touché**, pas le thème. Deux lots qui modifient le
même fichier produisent un conflit de fusion, même si leurs sujets n'ont aucun rapport.
D'où un lot **A0** préalable, mené seul, qui crée les points d'extension : après lui,
ajouter une fonctionnalité revient à **créer des fichiers** et à **ajouter une ligne** dans
un registre, jamais à réécrire un fichier commun.

## Règles communes à tous les lots

1. **Une branche par lot**, créée depuis `main` à jour : `lot-2-a<n>-<sujet>`. Fusion dans
   `main` dans l'ordre des vagues ci-dessous. Aucun lot ne pousse ni ne fusionne sans
   demande explicite.
2. **Fichiers gelés** après A0 — un lot qui croit devoir les modifier s'arrête et le
   signale au lieu de le faire :
   - le moteur `src/` et les données `data/` (un besoin moteur devient un lot moteur à
     part, avec un seul responsable) ;
   - `app/package.json`, `package-lock.json`, `app/app.json` (A0 installe d'avance toutes
     les dépendances prévues) ;
   - `app/src/parcours.ts`, `app/src/stockage.ts`, `app/src/actions.ts`,
     `app/src/notifications.ts`, `app/src/app/_layout.tsx`, `app/src/composants/Quiz.tsx`.
3. **Registres : ajouter à la fin, une ligne.** Les trois registres créés par A0
   (`app/src/cartes.ts`, `app/src/menu.ts`, `app/src/reponses.ts`) sont touchés par
   plusieurs lots. Les conflits y sont additifs et sans risque ; on les résout en gardant
   les deux lignes.
4. **Chaque lot apporte ses tests** dans son propre fichier `tests/app-<sujet>.test.ts`,
   sur la logique pure (`app/src/logique/<sujet>.ts`), sans React Native.
5. **Données fictives seulement.** Aucune donnée de testeur réel (`oz-donnees/`) ne sort du
   téléphone ni n'entre dans le dépôt.
6. **Le journal de suivi** (section « Suivi » en fin de ce document) est mis à jour **dans
   un commit séparé, après fusion** — c'est la leçon MedData : deux lots qui finissent le
   même jour se percutent toujours sur le journal.
7. **« Terminé »** = `npm run verifier` vert à la racine, `npx tsc --noEmit` vert dans
   `app/`, le bundle Android construit (`npx expo export:embed --platform android`), et un
   compte rendu qui sépare ce qui a été vérifié de ce qui ne l'a pas été (en particulier :
   rien n'est testé sur téléphone tant que l'utilisateur ne l'a pas fait).

## Vue d'ensemble

| Lot | Objet | Fichiers principaux (créés sauf mention) | Prérequis | En parallèle de |
|---|---|---|---|---|
| **S1** | Socle : app Expo, Aujourd'hui, notifications, installation | `app/` entier | — | **seul** |
| **A0** | Points d'extension et dépendances | `parcours.ts`, `actions.ts`, `notifications.ts`, `index.tsx`, `reglages.tsx` (modifiés) ; `cartes.ts`, `menu.ts`, `reponses.ts`, `composants/Quiz.tsx` | S1 | **seul** |
| **A1** | Épreuve d'un jalon | `app/epreuve.tsx`, `logique/epreuve.ts`, `cartes/Epreuve.tsx` | A0 | A3, A4, A8 |
| **A2** | Évaluations de départ et finale | `app/evaluation.tsx`, `logique/evaluation.ts`, `cartes/Evaluation.tsx` | A0 | A3, A4, A5, A6, A8, A9 |
| **A3** | Révisions (application et notification) | `app/revision.tsx`, `logique/revision.ts`, `cartes/Revision.tsx` | A0 | tous sauf A10 |
| **A4** | Replanification : décaler, alléger, intensifier | `app/replanifier.tsx`, `logique/replanification.ts`, `cartes/Retard.tsx` | A0 | tous sauf A9, A10 |
| **A5** | Galaxie : carte des étapes | `app/galaxie.tsx`, `composants/Galaxie.tsx`, `logique/galaxie.ts` | A0 | tous sauf A6, A10 |
| **A6** | Compagnon, paliers et registre sobre | `composants/Compagnon.tsx` (modifié), `logique/compagnon.ts` | A0 | tous sauf A5, A10 |
| **A7** | Bilan de compétence et bilan final | `app/bilan.tsx`, `logique/bilan.ts` | A2 | A3, A4, A5, A6, A8, A9 |
| **A8** | Export et import du journal | `app/sauvegarde.tsx`, `logique/sauvegarde.ts` | A0 | tous sauf A10 |
| **A9** | « Je suis bloqué » | `app/bloque.tsx`, `logique/bloque.ts` | A4 | A1, A2, A3, A5, A6, A7, A8 |
| **A10** | Intégration, APK et preuves | tests, documentation | tous | **seul, validation** |

Les chemins sont relatifs à `app/src/`.

### Collisions à connaître

- **A1 et A2** utilisent tous deux le composant `Quiz.tsx`. A0 le livre et il est gelé :
  les deux lots peuvent tourner ensemble. Si l'un d'eux doit le modifier, il s'arrête —
  la modification passe par un petit lot dédié, puis les deux reprennent.
- **A5 et A6** touchent tous deux à l'apparence du compagnon (le personnage figure aussi
  sur la galaxie). Les mener l'un après l'autre ; A6 d'abord si la maquette du personnage
  arrive avant celle de la galaxie.
- **A9** propose d'alléger ou de décaler : il réutilise l'écran de replanification d'A4
  plutôt que d'en créer un second. Il attend donc A4.
- **A7** affiche la comparaison des évaluations : il attend A2 pour la donnée de fin, même
  s'il ne touche aucun de ses fichiers.
- **A5 et A6 dépendent du test Magicien d'Oz** pour l'apparence. Ils livrent une version
  sobre et fonctionnelle ; l'habillage définitif viendra après les retours.

## Ordre suggéré

1. **S1**, le socle — en cours sur la branche `lot-2`, un seul agent.
2. **A0**, seul. Rien d'autre ne démarre avant sa fusion.
3. **Vague 1**, en parallèle : **A1, A3, A4, A8**. Quatre agents, aucun fichier commun hors
   registres.
4. **Vague 2**, en parallèle : **A2, A6, A9**, puis **A5** une fois A6 fusionné.
5. **Vague 3** : **A7**.
6. **A10**, seul, en validation : un APK, le parcours complet sur un plan fictif, le
   compte rendu.

Avec ce découpage, le chemin critique passe de neuf lots en file à six étapes, dont trois
vagues parallèles.

## Fiches et prompts

Chaque prompt est autonome : le copier tel quel dans une session ouverte sur le dépôt
Shuhari, sur une branche neuve créée depuis `main`. Trois clauses y reviennent à
l'identique : poser les questions avant de commencer, aller jusqu'au bout des
vérifications autorisées, et la définition de « terminé ».

### Clause commune (à coller en fin de chaque prompt)

```text
Avant d'écrire : lis README.md, docs/regles-et-tests.md et la fiche de ton lot dans
docs/lots-paralleles.md, puis le code réellement présent (app/src, src/). Si un point
métier est ambigu après lecture, pose la question avant de coder.

Respecte les fichiers gelés de docs/lots-paralleles.md : si tu crois devoir modifier le
moteur src/, data/, app/package.json, app/app.json ou un fichier gelé d'app/src, arrête-toi
et explique pourquoi. Dans les registres (cartes.ts, menu.ts, reponses.ts), ajoute une
ligne à la fin, rien d'autre.

Écris la logique dans app/src/logique/<sujet>.ts, pure et testable sans React Native, et
ses tests dans tests/app-<sujet>.test.ts. Données fictives seulement.

Terminé = npm run verifier vert à la racine, npx tsc --noEmit vert dans app/, et le bundle
Android construit (cd app && PATH=/opt/node24/bin:$PATH npx expo export:embed --platform android --dev false
--entry-file index.ts --bundle-output /tmp/bundle.js). Rapporte les contrôles exécutés et
ceux qui ne l'ont pas été (aucun test sur téléphone n'est fait par toi). Ne committe que
sur ta branche ; ne pousse, ne fusionne et ne modifie le journal de suivi que sur demande
explicite.
```

---

### A0 — Points d'extension et dépendances (à lancer SEUL)

**Objet.** Transformer les fichiers communs du socle en points d'extension, pour que les
lots suivants n'aient plus à les modifier.

**Contenu.**
- `app/src/cartes.ts` : registre ordonné des cartes de l'écran Aujourd'hui. Une carte
  reçoit la vue du jour et le parcours, et décide seule si elle s'affiche. `index.tsx`
  rend le registre au lieu de cartes codées en dur ; la carte « séance » du socle devient
  la première entrée.
- `app/src/menu.ts` : registre des entrées de navigation secondaire (libellé, route),
  affiché en bas d'Aujourd'hui et dans Réglages.
- `app/src/reponses.ts` : registre des catégories de notification — identifiant, boutons
  (≤ 10 caractères, trois au plus), et fonction pure `(parcours, action, quand, texte) →
  {parcours, confirmation}`. `notifications.ts` déclare les catégories à partir du
  registre, `actions.ts` aiguille les réponses par catégorie. La catégorie « séance » du
  socle devient la première entrée.
- `app/src/actions.ts` : une fonction générique `modifier(f)` qui lit, applique une
  transformation pure du parcours, écrit et reprogramme, sous le verrou `enSerie` —
  chaque lot l'appelle au lieu d'ajouter sa propre action.
- `app/src/composants/Quiz.tsx` : affiche une liste de `QuestionQuiz` et rend les
  réponses choisies ; aucune notion de score (c'est le moteur qui évalue).
- `app/src/composants/Compagnon.tsx` : la carte du compagnon extraite d'`index.tsx`, à
  l'identique, pour qu'A6 la fasse évoluer seul.
- Dépendances installées d'avance : `react-native-svg` (A5), `expo-document-picker`,
  `expo-file-system`, `expo-sharing` (A8).

**Hors périmètre.** Aucune fonctionnalité nouvelle visible. Le comportement du socle doit
rester identique.

```text
Tu reprends le lot A0 du projet Shuhari : les points d'extension de l'application.

Le socle (app/) fonctionne : écran Aujourd'hui, installation, réglages, notifications
avec réponses. Ton travail est de le rendre extensible sans rien changer à son
comportement, pour que les lots A1 à A9 puissent tourner en parallèle en créant leurs
propres fichiers.

Crée les trois registres app/src/cartes.ts, app/src/menu.ts et app/src/reponses.ts, la
fonction modifier(f) dans app/src/actions.ts, et les composants Quiz.tsx et
Compagnon.tsx, comme décrit dans la fiche A0. Convertis l'existant pour qu'il passe par
ces registres : la carte séance, la catégorie de notification « seance » et ses trois
boutons. Installe d'avance react-native-svg, expo-document-picker, expo-file-system et
expo-sharing avec npx expo install. Les tests existants (tests/app-parcours.test.ts)
doivent passer sans modification de leurs attentes ; ajoute tests/app-registres.test.ts
pour l'aiguillage des réponses par catégorie.

Ce lot tourne seul : aucun autre lot ne démarre avant sa fusion.
```
(+ clause commune ; l'interdiction de toucher les fichiers gelés ne s'applique pas à A0,
qui les crée ou les prépare.)

---

### A1 — Épreuve d'un jalon

**Objet.** Quand l'étape est terminée, passer son épreuve (quiz ou sortie de programme),
voir le résultat, et retenter si besoin.

**Moteur utilisé.** `numeroTentative`, `questionsDeTentative`, `evaluerEpreuve`,
`passerEpreuve`, `normaliserSortie`.

**Interface.** Une carte « Épreuve » sur Aujourd'hui quand l'épreuve est due (elle
remplace le texte d'attente du socle), un écran `epreuve.tsx` : quiz via `Quiz.tsx`, ou
champ de saisie pour une épreuve « sortie ». Résultat : réussite et étape suivante, ou
échec avec la notion à revoir et la nouvelle tentative. Le texte d'attente du socle est dans
`cartes/Seance.tsx` (carte « séance ») : A1 est le seul lot à le modifier.

```text
Tu reprends le lot A1 du projet Shuhari : l'épreuve d'un jalon.

Le moteur implémente déjà les épreuves (src/epreuves.ts, passerEpreuve dans
src/actions.ts). Crée l'écran app/src/app/epreuve.tsx, la carte
app/src/cartes/Epreuve.tsx (ajoutée à la fin du registre cartes.ts) et la logique
app/src/logique/epreuve.ts. L'écran utilise le composant Quiz.tsx pour les épreuves à
questions, un champ texte pour les épreuves « sortie ». Enregistre le résultat avec
modifier() d'actions.ts. Après une réussite, l'écran Aujourd'hui doit montrer l'étape
suivante ; après un échec, la tentative suivante doit poser les questions prévues par
questionsDeTentative.

Ne modifie pas Quiz.tsx : il est partagé avec A2. S'il ne suffit pas, arrête-toi et dis
ce qui manque.
```
(+ clause commune)

---

### A2 — Évaluations de départ et finale

**Objet.** L'évaluation de départ, proposée au début du parcours ; l'évaluation finale,
à la fin ; la comparaison des deux.

**Moteur utilisé.** `evaluationDisponible`, `questionsEvaluation`, `passerEvaluation`,
`comparerEvaluations`.

```text
Tu reprends le lot A2 du projet Shuhari : les évaluations de départ et finale.

Le moteur implémente déjà les évaluations (src/evaluations.ts). Crée l'écran
app/src/app/evaluation.tsx (paramètre : départ ou finale), la carte
app/src/cartes/Evaluation.tsx (ajoutée à la fin du registre cartes.ts), affichée quand
evaluationDisponible le dit, et la logique app/src/logique/evaluation.ts. Utilise
Quiz.tsx sans le modifier. Après l'évaluation finale, affiche le score de départ, le
score final et la comparaison notion par notion que rend comparerEvaluations.

L'évaluation de départ ne doit jamais bloquer le parcours : elle se propose, elle ne
s'impose pas. Vérifie ce que dit docs/regles-et-tests.md à ce sujet avant de coder.
```
(+ clause commune)

---

### A3 — Révisions

**Objet.** Les révisions espacées, depuis l'application et depuis la notification.

**Moteur utilisé.** `fileDeRevision`, `revisionsDues`, `enregistrerRevision`.

**Notification.** Une catégorie « revision » ajoutée au registre `reponses.ts`, avec des
boutons de 10 caractères au plus (leçon du prototype : au-delà, Xiaomi tronque) et une
seule réponse par notification, remplacée par « Noté ».

**Interface livrée par A0** (`reponses.ts`). Une entrée déclare `id` (minuscules, chiffres,
`_`), `boutons` (`{ id, titre, saisie?, ouvreApplication? }`), `cles` (les clés de message
du moteur qui portent la catégorie, ici `revision`) et `repondre(parcours, action, quand,
texte?, donnees?)`. Les catégories sont déclarées au lancement avec des libellés fixes :
pour que les choix d'une question deviennent les boutons, déclarer une catégorie par
question éligible (entrées générées à partir du plan, ajoutées en une ligne
`...categoriesRevision`) et choisir la bonne avec `habiller(notification, parcours) →
{ texte, categorie, donnees }` ; les `donnees` (ex. la question posée) reviennent dans
`repondre`.

```text
Tu reprends le lot A3 du projet Shuhari : les révisions.

Le moteur implémente déjà la file de révision (src/revisions.ts, enregistrerRevision
dans src/actions.ts). Crée l'écran app/src/app/revision.tsx, la carte
app/src/cartes/Revision.tsx et la logique app/src/logique/revision.ts. Ajoute à la fin
du registre reponses.ts une catégorie « revision » : pour une question à choix courts
(10 caractères au plus chacun, trois au plus), les choix deviennent les boutons de la
notification ; sinon, un seul bouton qui ouvre l'application sur la révision.
Vérifie dans data/ combien de questions remplissent la condition des 10 caractères.

Les réponses depuis la notification passent par le registre : ne modifie ni
notifications.ts ni actions.ts. Teste l'aiguillage d'une réponse de révision, et le
refus d'une deuxième réponse à la même notification.
```
(+ clause commune)

---

### A4 — Replanification

**Objet.** Quand le retard dépasse ce que le rythme permet de rattraper, proposer de
décaler les dates, d'alléger ou d'intensifier — ou de refuser.

**Moteur utilisé.** `rythmeNecessaire`, `RYTHME_MAX`, `optionsDeReplanification`,
`decalerDates`, `allegerRythme`, `intensifierRythme`, `refuserReplanification`.

```text
Tu reprends le lot A4 du projet Shuhari : la replanification.

Le moteur implémente déjà les options (src/replanification.ts). Crée l'écran
app/src/app/replanifier.tsx, la carte app/src/cartes/Retard.tsx (visible quand le moteur
juge le plan intenable) et la logique app/src/logique/replanification.ts. L'écran expose
les options que rend optionsDeReplanification, explique en une phrase l'effet de chacune
(nouvelle date de fin, séances par semaine), et applique le choix avec modifier().
« Refuser » est un choix à part entière, pas une fermeture d'écran.

L'écran doit pouvoir être ouvert avec une option présélectionnée : le lot A9
(« Je suis bloqué ») y renverra.
```
(+ clause commune)

---

### A5 — Galaxie

**Objet.** La carte du parcours : chaque planète est une étape, chaque soleil une
compétence, le dernier soleil l'objectif. La progression se voit par des changements
d'état (planète allumée, soleil qui brille), sans animation.

```text
Tu reprends le lot A5 du projet Shuhari : la galaxie.

Crée l'écran app/src/app/galaxie.tsx, le composant app/src/composants/Galaxie.tsx
(react-native-svg, déjà installé) et la logique pure app/src/logique/galaxie.ts, qui
calcule à partir de calculerEtat la liste des planètes et des soleils, leur état
(à venir, en cours, acquise) et leur disposition. La disposition est déterministe : le
même plan donne toujours la même carte. Ajoute l'entrée « Galaxie » à la fin du registre
menu.ts. Toucher une planète affiche le titre de l'étape et sa compétence.

Style sobre, sombre et étoilé, comme le socle. Pas d'animation. L'apparence définitive
viendra après le test Magicien d'Oz : privilégie une structure facile à rhabiller.
Ne touche pas Compagnon.tsx (lot A6).
```
(+ clause commune)

---

### A6 — Compagnon, paliers et registre sobre

**Objet.** Faire évoluer la carte du compagnon : son palier (`palierPersonnage`), son
écart avec la courbe prévue, et le respect du réglage « registre » (personnage ou
sobre) et du ton.

```text
Tu reprends le lot A6 du projet Shuhari : le compagnon.

Fais évoluer app/src/composants/Compagnon.tsx, créé par A0, et crée la logique
app/src/logique/compagnon.ts. Le compagnon suit la courbe prévue : il montre son palier
(palierPersonnage), la position de l'utilisateur par rapport à lui, et un message tiré
des textes du moteur selon le ton choisi. En registre sobre, plus de personnage : la même
information en chiffres et en phrases neutres. Les deux registres doivent être testés.

L'apparence du personnage reste provisoire jusqu'au test Magicien d'Oz : une forme simple
par palier suffit. Ne touche pas Galaxie.tsx (lot A5).
```
(+ clause commune)

---

### A7 — Bilans

**Objet.** Le bilan de compétence affiché à chaque soleil atteint, et le bilan final du
parcours.

```text
Tu reprends le lot A7 du projet Shuhari : les bilans.

Crée l'écran app/src/app/bilan.tsx et la logique app/src/logique/bilan.ts. Deux usages :
le bilan d'une compétence quand ses étapes sont acquises (texte du moteur, séances
faites, épreuves et tentatives), et le bilan final (durée, régularité, comparaison des
évaluations via comparerEvaluations). Ajoute l'entrée à la fin du registre menu.ts, et
une carte à la fin de cartes.ts quand un nouveau bilan de compétence est disponible.
Vérifie dans docs/regles-et-tests.md ce qui est prévu pour le bilan de compétence avant
de coder.
```
(+ clause commune)

---

### A8 — Export et import du journal

**Objet.** Sauvegarder son parcours dans un fichier, et le restaurer — sur le même
téléphone ou un autre.

**Moteur utilisé.** `exporterJournal`, `importerJournal` (format `shuhari-journal`).

```text
Tu reprends le lot A8 du projet Shuhari : l'export et l'import du journal.

Crée l'écran app/src/app/sauvegarde.tsx et la logique app/src/logique/sauvegarde.ts.
Export : exporterJournal, puis partage du fichier (expo-file-system, expo-sharing, déjà
installés). Import : choix du fichier (expo-document-picker), importerJournal, puis
confirmation explicite avant de remplacer le parcours en cours ; un fichier illisible
ne touche à rien et affiche une raison compréhensible, jamais l'erreur brute. Ajoute
l'entrée à la fin du registre menu.ts. Teste l'aller-retour export/import et le refus
d'un fichier invalide sans écriture partielle.
```
(+ clause commune)

---

### A9 — « Je suis bloqué »

**Objet.** Un recours quand l'utilisateur bute : revoir la ressource, une ressource
alternative si le catalogue en propose, alléger le rythme ou décaler — en renvoyant à
l'écran d'A4.

```text
Tu reprends le lot A9 du projet Shuhari : « Je suis bloqué ».

Crée l'écran app/src/app/bloque.tsx et la logique app/src/logique/bloque.ts, avec une
entrée à la fin du registre menu.ts. L'écran propose, dans l'ordre : revoir la ressource
de la séance en cours, une autre ressource du catalogue sur la même notion s'il en
existe, puis alléger ou décaler en ouvrant replanifier.tsx (lot A4) avec l'option
présélectionnée. Ne crée pas de second écran de replanification.

Avant de coder, cherche dans docs/regles-et-tests.md et le moteur ce qui est déjà prévu
pour ce recours ; s'il n'y a rien, propose le comportement et attends la validation.
```
(+ clause commune)

---

### A10 — Intégration, APK et preuves (validation seule)

```text
Tu reprends le lot A10 du projet Shuhari : l'intégration de l'étape 2 à 5.

Tous les lots A0 à A9 sont fusionnés dans main. Ne développe aucune fonctionnalité.
Vérifie : npm run verifier, npx tsc --noEmit dans app/, le bundle Android, puis
construis l'APK de release. Déroule sur la logique pure un parcours complet sur un plan
fictif : installation, séances, retard et replanification, épreuve ratée puis réussie,
révision depuis une notification, évaluations, bilans, export puis import. Liste ce qui
reste à vérifier sur le téléphone par l'utilisateur, sous forme de liste de contrôle.
Rapporte les écarts trouvés sans les corriger : chacun deviendra un lot.
```
(+ clause commune)

## Suivi

Une ligne par lot fusionné, ajoutée **après** la fusion, dans un commit séparé.

| Lot | État | Branche | Remarques |
|---|---|---|---|
| S1 | fusionné | `lot-2` | Socle ; non testé sur téléphone |
| A0 | fusionné | `lot-2-a0-extension` | Bouton de notification « J'ai fait » (≤ 10 caractères) |
| A1 | fusionné | `lot-2-a1-epreuve` | Ajout de l'auto-évaluation (épreuves production et mesure) ; 4 choix à valider |
| A3 | fusionné | `lot-2-a3-revisions` | 41 questions sur 62 en boutons ; 4 choix à valider |
| A4 | fusionné | `lot-2-a4-replanification` | Route `/replanifier?option=…&valeur=…` pour A9 ; 7 choix à valider |
| A8 | fusionné | `lot-2-a8-sauvegarde` | Pas de restauration depuis l'installation ; 5 choix à valider |
| A2 | fusionné | `lot-2-a2-evaluations` | Comparaison finale à rendre accessible par A7 ; 5 choix à valider |
| A6 | fusionné | `lot-2-a6-compagnon` | `etatCompagnon` et `FigureCompagnon` pour A5 ; « 0 séances » à accorder ; 6 choix à valider |
| A9 | fusionné | `lot-2-a9-bloque` | Aucune écriture au journal ; décalage par défaut de 1 jour à revoir ; 8 choix à valider |
| A5 | fusionné | `lot-2-a5-galaxie` | Disposition fixe, indépendante des dates ; habillage dans `HABILLAGE`, à revoir après le test Magicien d'Oz |
| A7 | fusionné | `lot-2-a7-bilans` | Textes dans `TEXTES_BILAN` (rien dans `data/`) ; carte affichée 7 jours, sans marqueur « vu » ; 2 choix à valider |
| A10 | fusionné | `lot-2-a10-integration` | APK construit sur GitHub Actions (pré-version `apk-c513a6c`, la première refusée par le téléphone) ; parcours complet IN1-IN8 ; 5 écarts et liste de contrôle dans `docs/compte-rendu-a10.md` |
| V1 | fusionné | `lot-v1-fondations` | Thèmes Aube, Nuit, Encre (Aube par défaut), polices, 16 composants dans `ui/` ; `COULEURS` et `s` gardés pour compatibilité jusqu'à V6 ; `npm ci` sans `--legacy-peer-deps` (écart A10 n°5) ; non vu sur téléphone |
| V3 | fusionné | `lot-v3-navigation` | Onglets Aujourd'hui, Galaxie, Bilans ; priorités dans `logique/aujourdhui.ts` (`ouEnEs` pour V4d, `messagesAVenir` pour V4c) ; `Menu.tsx` = section « Plus » ; en-tête natif masqué, écrans empilés sans titre jusqu'aux lots V4 ; 2 choix à valider ; non vu sur téléphone |
| V4c | fusionné | `visuel/v4c` | Installation, Réglages (six sections, thème appliqué tout de suite), Sauvegarde ; fichiers propres `logique/reglages.ts` et `composants/ApercuTheme.tsx` ; pas de « Restaurer » à l'installation (A8 n° 1 non validé) ; non vu sur téléphone |
| V4b | fusionné | `visuel/v4b` | Révision, Revoir le plan, Je bloque ; fichiers propres `logique/revisionEcran.ts`, `logique/revoirLePlan.ts` et `composants/EtatVide.tsx` (à promouvoir dans `ui/` ou non en V6) ; non vu sur téléphone |
| V4a | fusionné | `visuel/v4a` | Épreuve, évaluations, quiz ; fichiers propres `logique/quiz.ts` et `composants/BlocCompagnon.tsx` (à promouvoir dans `ui/` ou non en V6) ; non vu sur téléphone |
| V2 | fusionné | `visuel/v2-icone` | Icône, icône adaptative et monochrome, écran de démarrage, icône et couleur de notification ; images générées par `outils/icones.ts` ; non vu sur téléphone |
| V4d | fusionné | `lot-v4d-carte-bilans` | Onglet « Galaxie » affiché « Carte » (route `/galaxie` inchangée), Bilans avec « Où tu en es » en tête ; fichier propre `logique/carteEtBilans.ts` ; non vu sur téléphone |
| V6 | fusionné | `lot-v6-integration` | Intégration (PR 10) : anciennes constantes du thème et `Bouton` retirés, « Galaxie » affiché « Carte » partout, `BlocCompagnon` et `EtatVide` laissés hors de `ui/` (ils dépendent du parcours) ; compte rendu et liste de contrôle téléphone dans `docs/compte-rendu-v6.md` ; APK `apk-b6e8f8e` publié, signatures v1/v2/v3 et deux ABI vérifiées ; non vu sur téléphone |
| 0 (bêta) | fusionné | `lot-0-fondations-beta` | Script `npm run plan` et `plans-testeurs/` ignoré, posés avant P2 et U1 (PR 11) ; lots suivants dans `docs/feuille-de-route.md` |
| C | fusionné | `lot-c-corrections` | PR 12 : notification de révision qui pose la première notion à boutons et rappelle les notions dues (A10 n° 1 et 2), « Je bloque » partout, `EtatVide` réglage de `BlocCompagnon`, lien « J'ai déjà une sauvegarde » à l'installation (A8 n° 1) ; choix A7 non traités ; non vu sur téléphone |
| P2 | fusionné | `lot-p2-outil-plan` | PR 13 : outil `npm run plan` (prompt, assembler, verifier, fiche, liens, marquer) et `docs/relecture-plan.md` ; vérifié sur main à jour : 40 fichiers, 677 tests verts, outil compilé et prompt écrit sur un objectif de test |
| U1 | fusionné | `lot-u1-univers` | PR 14 : univers galaxie, croquis SVG de Mira et Rigel par palier (`app/src/univers/`), palettes `theme/personnages.ts`, planche `docs/maquettes/personnages.png` (à valider par le propriétaire) ; pas encore branché dans les écrans (U2) ; vérifié sur main à jour avec P2 : 41 fichiers, 712 tests verts, types de l’appli et outils compilés |
| P1 | fusionné | `lot-p1-plan-importe` | PR 15 : étape « Ton parcours » à l’installation (plan importé avec aperçu, ou exemple), « Changer de parcours » en fin de menu, catalogue rangé avec le parcours et la sauvegarde, catégories de révision tirées du plan (identifiant par empreinte de la question) ; 738 tests verts, types et bundle Android OK ; choix à valider listés dans la PR ; non vu sur téléphone |
| P3 | fusionné | `lot-p3-exemples` | PR 16 : deux plans d’exemple hors programmation (vente : entretien de découverte ; santé : lecture critique d’un article) avec leurs fiches de relecture ; vérifiés en brouillon sans erreur bloquante ; liens pas encore ouverts par une personne (`verifie_le` vide), donc refusés par l’application tant qu’ils ne sont pas marqués ; adresses OpenClassrooms /fr/ et deux réponses du quiz santé à confirmer ; 752 tests verts sur main à jour |
| U2 | fusionné | `lot-u2-branchement` | PR 17 : étape « Ton compagnon » à l’installation et dans les réglages (Mira, Rigel ou un simple cercle, nom de 20 caractères au plus), figure SVG par palier, ligne « Mira a changé : … » dans le bilan de compétence, vocabulaire de l’univers dans la carte et les bilans, nom choisi dans les phrases, compagnon dans la sauvegarde (ancienne sauvegarde → Mira) ; 775 tests verts, types et bundle Android OK ; choix à valider listés dans la PR ; non vu sur téléphone |
| I | fusionné | `lot-i-integration` | PR 18 : `docs/compte-rendu-i.md` (contrôles sur main : 775 tests, types, bundle Android, plans d’exemple en brouillon ; lecture du code contre spec-plan-importe 3 et 8 et spec-univers 6 ; 4 écarts restants ; liste à cocher sur le téléphone) ; champ « Son nom » prérempli à l’installation ; APK reconstruit depuis main |
| 3 (partiel) | fusionné | `lot-3-plan-ia` | PR 20 : plan sur mesure écrit par DeepSeek `deepseek-flash` derrière une fonction serveur (Supabase ou Cloudflare), écran `/creer-plan` caché tant que l’adresse du serveur n’est pas réglée ; 850 tests verts, types et bundle Android OK ; aucun appel réel à DeepSeek, rien déployé ; décisions IA-D1 à IA-D4 dans `docs/spec-plan-ia.md` ; non vu sur téléphone |
| 3 (en ligne) | fusionné | `lot-3-cloudflare`, `lot-3-lockfile`, `lot-3-adresse` | PR 21, 23 et 24 : fonction en ligne sur Cloudflare Workers (`shuhari-plan`), lock npm refait avec npm 10 pour la construction Cloudflare, adresse réglée dans `app/app.json` donc l’écran `/creer-plan` apparaît ; APK `apk-4e84ce0` ; 892 tests verts ; non vu sur téléphone |
| 3 (essais réels) | fusionné | `lot-3-diagnostic`, `lot-3-rythme` | 3 appels réels à DeepSeek le 17/12 : JSON illisible deux fois au premier (cause inconnue), puis plan valide en 10 s mais 12 séances pour 24 attendues ; PR 25 ajoute le lieu de la faute JSON au refus, PR 26 renvoie à l'IA un plan hors rythme ; dernier essai : 20 séances en 8 semaines, sans avertissement, en 37 s ; 899 tests verts |
| S | fusionné | `lot-s1-accueil` | PR 22 : simplification, la carte devient l’accueil sans onglets (zone du jour qui brille, feuille « C’est fait » / « Pas aujourd’hui », compteur unique, menu) ; lots S1 à S4 sur une seule branche ; 892 tests verts, types et bundle Android OK ; `docs/spec-simplification.md` ; non vu sur téléphone |
| S (correction) | fusionné | `lot-s-affichage` | PR 27 : après l’essai sur téléphone, phrase du compagnon et « Touche ta planète » dans un bandeau en bas (plus rien ne flotte sur la carte), soleils deux fois plus gros avec rayons et nom de la compétence, en-tête réaligné ; 904 tests verts, types et bundle Android OK ; non vu sur téléphone |
| iOS (AltStore) | fusionné | `lot-ios-ipa` | Workflow `.github/workflows/ipa.yml` (runner macOS, Xcode stable le plus récent, Xcode 26 minimum car expo-modules-jsi demande Swift 6.2) : `expo prebuild` iOS, construction Release sans signature, `.ipa` publié en pré-version `ipa-…` ; identifiant `app.shuhari`, iOS 16.4 minimum, arm64 ; réglages « Heure exacte » et « Batterie » masqués sur iPhone ; guide testeurs `docs/guide-altstore.md` ; 904 tests verts ; aucun essai sur un vrai iPhone |
| N | fusionné | `lot-n-rappels` | PR 31 : rappels légers d’après `docs/spec-notifications.md` (PR 28) : prénom (installation, Réglages, salutation), question du matin avec le mot du jour et question de l’après-midi trois heures avant la séance, réponses depuis la notification (Oui/Non, Oui/Bof/Non), score d’humeur de −3 à 3 qui allège ou raccourcit la séance du jour, séance rappelée à 18 h par défaut, deux à trois mots à placer par étape (`a_placer`, prompt et plan d’exemple) ; 930 tests verts, types et bundle Android OK ; non vu sur téléphone |
| N (Le saviez-vous) | fusionné | `lot-n-saviez-vous` | PR 32 : notification « 💡 Le saviez-vous ? » un jour sur deux, fait de l’étape en cours signé par le compagnon, sans bouton, canal Android à part et silencieux, couleur d’accent, interrupteur dans Réglages > Messages, hors du plafond de trois rappels ; champ facultatif `faits` (prompt règle 16, 2 ou 3 faits par étape dans le plan Python) ; 935 tests verts ; non vu sur téléphone |
| R | fusionné | `lot-r-spec`, `lot-r-code` | PR 29 et 33 : plus de lien de cours pendant la séance ; « Lectures conseillées » classées Shu, Ha, Ri, chaque titre retrouvé sur Open Library ou YouTube (serveur `/lectures`, liste du plan Python vérifiée par `lectures.yml`) ; deux parcours en cours au plus avec « Mes parcours », pastilles sur l’accueil, une notification commune les jours à deux séances, historique des parcours terminés ou arrêtés ; profil « Ce que Shuhari sait de toi » ; résumé des parcours cochés envoyé avec la demande de plan ; sauvegarde version 2 ; écarts en section 10 de la spec ; 985 tests verts, types et bundle Android OK ; aucun appel réel à DeepSeek ; non vu sur téléphone |
| M | fusionné | `lot-m-motif` | PR 35 : « Pourquoi ? » à la création du plan, avec quatre exemples (examen, travail, voyage, plaisir), date précise et niveau visé repliés ; `motivation` et `niveau_vise` envoyés à l’IA, règle 17 du prompt, phrase facultative `plan.adaptation` montrée « Selon ton but » ; le pourquoi devient la motivation du parcours ; « Mon but » dans Mes parcours, avec recalcul qui remplace le parcours ; `docs/spec-motif.md` ; 1001 tests verts, types OK ; aucun appel réel à DeepSeek ; non vu sur téléphone |
| Audit | fusionné | `correctifs-audit` | PR 36 : correctifs de l’audit externe du 17/12 vérifiés un à un : messages du compagnon programmés sur 30 jours (`JOURS_MESSAGES`, Réglages limités à 7 jours), autre parcours en cours actualisé et réécrit à chaque programmation, dates passées écartées de `fileCommune`, chaque notification programmée à part (un refus n’arrête ni les suivantes ni l’enregistrement), code d’invitation gardé dans le téléphone, clé par parcours sur la carte et la feuille du jour ; bug 3 (blocage Android 14) non reproduit dans expo-notifications ; 1008 tests verts, types et bundle Android OK ; non vu sur téléphone |
| Audit 2 | fusionné | `correctifs-audit-2` | PR 37 : correctifs du second audit externe du 17/12 vérifiés un à un : restauration (`remplacerTout`) qui écrit tout avant d’effacer les parcours absents de la sauvegarde, import qui rejoue les règles du moteur (épreuve de l’étape en cours, séances déclarées, pas de séance pendant l’épreuve) et `calculerEtat` qui compte les étapes validées à la suite, file de notifications relue champ par champ (`lireFileProgrammee`), index des parcours illisible reconstruit depuis les journaux présents, workflow « Vérification » sur chaque PR et sur main, contrôles ajoutés à `ipa.yml` ; 1019 tests verts, types et bundle Android OK, workflow vert sur GitHub ; non vu sur téléphone |
| J4 | fusionné | `lot-j4-memoire` | PR 38 : écran « Ma mémoire » (menu après Mon parcours) : notes typées « Je retiens », « Difficulté », « Réussite », « Astuce » (choix J4-a : les quatre gardés), ajout libre hors séance, chronologie par jour qui mêle notes, notes de séance, départ, jalons, bilans de compétence, changements de plan et évaluations, avec filtres ; « Noter cette difficulté » depuis Je bloque ; capacités en cours et « Tes notes » dans le bilan de compétence ; pas de bilan périodique en plus du soleil (choix J4-b) ; notes rangées à part du journal (`shuhari.p.<id>.memoire`, champ `memoire` de la sauvegarde, anciennes sauvegardes lues), jamais envoyées à l’IA ; modèle et fonctions pour J5 dans `docs/spec-memoire.md` ; 1043 tests verts, types et bundle Android OK ; non vu sur téléphone |
| J2 | fusionné | `lot-j2-declaration` | PR 39 : « J’en ai fait plusieurs » dans la feuille du jour, compteur pour noter 2 ou 3 séances d’un coup (tout ou rien, note sur la dernière, jamais au-delà de l’épreuve de l’étape, qui reste bloquante) ; `declarerSeances`, `seancesDeclarables`, `SEUILS.seancesParDeclarationMax` ; 7 messages d’absence réécrits en « pas de nouvelles » ; 1058 tests verts sur main avec J4, types OK, workflow « Vérification » vert ; non vu sur téléphone |
| Carte (séances) | fusionné | `correctif-carte-progression` | PR 41 : marquer « C’est fait » ne changeait que le compteur, la carte ne suivant que les jalons validés ; la planète en cours porte un anneau d’un segment par séance de l’étape (12 au plus, sinon un arc fait et un arc à faire), rempli en accent à chaque séance faite (`anneauProgression`, habillage `progression`) ; `tests/app-anneau.test.ts` ; 1065 tests verts, types et bundle Android OK ; non vu sur téléphone |
| J3 | fusionné | `lot-j3-reprise` | PR 40 : écran « On reprend » (`/reprise`) ouvert une fois par pause depuis l’accueil, après 4 jours sans activité (choix J3-a : seuil de l’absence, `SEUILS.joursAbsence`) : dernière séance, dernière note de Ma mémoire, prochaine séance ou épreuve, « Alléger le rythme » vers Revoir le plan (ou « Revoir le plan » sur une date fixe) ; rien dans le parcours ni la sauvegarde, pauses vues sous `shuhari.reprise` ; `docs/spec-reprise.md` ; 1090 tests verts sur main avec la PR 41, types OK, workflow « Vérification » vert ; non vu sur téléphone |
