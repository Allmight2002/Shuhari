# Compte rendu du lot A10 — intégration, APK et preuves

Date : 17 décembre 2026. Base : `main` après la vague 3 (lots A5 et A7 fusionnés).

## Contrôles exécutés

| Contrôle | Résultat |
|---|---|
| `npm run verifier` à la racine | Types verts ; 29 fichiers, 474 tests verts (dont les 13 du parcours complet ci-dessous) |
| `npx tsc --noEmit` dans `app/` | Vert |
| Bundle Android (`npx expo export:embed --platform android --dev false`) | Construit, 1407 modules |
| APK de release | Construit sur GitHub Actions (`.github/workflows/apk.yml`), publié en pré-version `apk-c513a6c` (la première, `apk-4a55d92`, a été refusée par le téléphone : voir plus bas) |
| Test sur téléphone | **Non fait** : il revient à l'utilisateur (liste de contrôle en fin de document) |

Environnement : Node 24 ; dépendances de `app/` installées avec `npm ci --legacy-peer-deps`
(un `npm ci` simple échoue sur un conflit de pairs entre `react` 19.3.0 et `react-dom`
19.3.1), sans modifier `package.json` ni les fichiers de verrouillage.

## APK

Le SDK Android ne se télécharge pas depuis l'environnement de l'agent (site de Google
refusé). L'APK est donc construit par GitHub Actions, sur le runner Ubuntu qui a le SDK :
`npm run verifier`, `tsc` d'`app/`, `expo prebuild --platform android`, puis
`./gradlew assembleRelease` (Java 17, arm64-v8a et armeabi-v7a), puis une nouvelle signature
v1, v2 et v3 avec `apksigner`. Le workflow se lance à chaque
push sur `lot-2-a10-integration`, ou à la main (workflow_dispatch), et publie l'APK dans
une pré-version du dépôt.

- Pré-version à utiliser : `apk-c513a6c`, fichier `shuhari-c513a6c.apk`, 42,4 Mo.
- SHA-256 : `9d5142162e2d1359384959d57d24c8294eaa22ce900aaa8fde383faff6736cf1`.
- Vérifié par la construction et à nouveau après téléchargement : `apksigner verify` réussit
  (v1, v2 et v3), un seul signataire ; `minSdkVersion` 24, `targetSdkVersion` 36 ;
  bibliothèques arm64-v8a et armeabi-v7a ; pas de `testOnly` ; `zipalign -c -P 16` réussi.

- Signé avec la clé de débogage du gabarit Expo : l'APK s'installe pour les tests ; une
  publication sur le Play Store demandera une clé de release (futur lot).
- Premier essai sur GitHub : échec transitoire de résolution du plugin Gradle
  `foojay-resolver-convention` ; la relance a réussi sans changement.

### Installation refusée sur le premier APK

Le 17 décembre, le Redmi 13C de l'utilisateur a refusé `shuhari-4a55d92.apk` avec
« L'application n'a pas été installée, car le package semble ne pas être valide ».
Pistes écartées sur ce fichier : téléchargement complet (taille identique à la release),
pas de `testOnly`, signature v2 valide, manifeste correct (`exported` partout où il le faut),
`resources.arsc` non compressé et aligné, bibliothèques alignées sur 16 Ko. Le Redmi 13C
est un téléphone 64 bits, donc l'absence de code 32 bits n'était pas la cause.

Deux changements sans coût ont été faits : ajout d'armeabi-v7a (pré-version `apk-e11dbf4`,
signée v2 seulement) puis signature v1 + v2 + v3 (`apk-c513a6c`). La cause exacte n'est pas
prouvée : il reste possible que l'installateur de HyperOS ait échoué pour une raison propre
au téléphone (autorisation « sources inconnues » accordée en cours d'installation,
installation lancée depuis la notification de Chrome). Si le nouvel APK est refusé aussi,
il faut la version d'Android et de HyperOS du téléphone, et un essai depuis le
Gestionnaire de fichiers.

## Parcours complet sur la logique pure

`tests/app-integration.test.ts` (groupes IN1 à IN8) déroule un parcours entier du plan
Python fictif en ne passant que par la logique de l'application (`app/src`), comme le font
les écrans et les notifications. Départ le 17 décembre 2026.

1. **Installation** : le plan est daté du jour ; l'évaluation de départ est proposée avant
   la première séance, passée avec toutes les réponses fausses.
2. **Séances** : la première depuis l'écran (avec une note), la deuxième depuis la
   notification du lendemain (« Séance notée. »).
3. **Retard et replanification** : douze jours sans rien ; le 30 décembre le moteur propose
   de replanifier. La carte « Retard » et l'écran « Je suis bloqué » proposent décaler et
   alléger. « Décaler » de 8 jours fait passer le premier jalon du 28 décembre au
   5 janvier et retire la proposition.
4. **Épreuve ratée puis réussie** : l'épreuve de l'étape 1 échoue (trois notions à revoir,
   nouvelle tentative), puis réussit et ouvre l'étape 2.
5. **Révisions** : les notions de l'étape 1 n'ont pas de question à boutons ; leurs
   notifications ouvrent l'application, où la révision est notée (4 fois). Ensuite une
   notification à boutons arrive ; la bonne réponse donnée depuis la notification est notée
   (« Bonne réponse : « 3 ». Révision notée. »).
6. **Toutes les étapes** : une séance par soir, l'épreuve dès qu'elle est disponible.
   Fin le 22 février 2027 : 43 séances, 12 jalons, 13 tentatives, compagnon au palier 5,
   galaxie entièrement acquise, carte « Soleil atteint » après la première compétence.
7. **Évaluation finale et bilans** : la finale est proposée le lendemain du dernier jalon
   et passée sans faute. Un bilan par compétence ; le bilan final donne 68 jours,
   1 replanification, 5 révisions, la régularité et « Tu as progressé depuis le départ.
   10 questions manquées au départ sont réussies à la fin. »
8. **Export puis import** : le journal exporté est importé sur un « nouveau téléphone »
   déjà installé ; journal, plan et réglages sont identiques. Un journal plus récent que
   l'heure du téléphone est refusé.

## Écarts relevés (non corrigés)

Chacun peut devenir un lot.

1. **File de révision qui grossit.** Le moteur n'envoie qu'un message par jour, et les
   jours d'épreuve le message d'épreuve passe avant la révision. Un utilisateur qui fait
   une séance par jour sans ouvrir l'écran de révision accumule les notions dues (39 à la
   fin du plan dans une simulation). L'écran de révision les montre toutes, mais la
   notification n'en propose qu'une.
2. **Notions sans question à boutons en tête de file.** Les révisions dues sont proposées
   de la plus en retard à la moins en retard. Tant que les notions de l'étape 1 (qui n'ont
   pas de question à 3 choix courts) ne sont pas révisées dans l'application, toutes les
   notifications de révision sont génériques et n'ont pas de boutons de réponse.
3. **Projection affichée dès le quatorzième jour.** Avec deux séances sur les quatorze
   premiers jours, la carte « Retard » annonce une arrivée le 13 octobre 2027 au lieu du
   30 mars : le chiffre est exact au sens de la règle E5, mais très alarmant pour un
   utilisateur qui vient de faire une pause.
4. **Thème système** : `expo prebuild` signale que `userInterfaceStyle` demande
   `expo-system-ui`, absent des dépendances. Le thème sombre de l'application ne dépend
   pas de ce réglage, mais la barre système peut rester claire. À vérifier sur le téléphone.
5. **Dépendances de `app/`** : `npm ci` échoue sans `--legacy-peer-deps` (react 19.3.0 et
   react-dom 19.3.1 dans le fichier de verrouillage). À aligner dans un lot qui a le droit
   de toucher `app/package.json`.

## Liste de contrôle sur le téléphone

À cocher par l'utilisateur sur l'APK.

- [ ] L'APK s'installe (autoriser l'installation depuis cette source si Android le demande).
- [ ] L'installation propose le ton, le registre et la plage horaire ; le parcours démarre.
- [ ] L'évaluation de départ est proposée avant la première séance, et refusée ensuite.
- [ ] « J'ai avancé » depuis l'écran Aujourd'hui note la séance, avec la note facultative.
- [ ] Les notifications arrivent dans la plage horaire choisie, y compris application fermée.
- [ ] Le bouton « J'ai fait » d'une notification note la séance sans ouvrir l'application,
      et la notification devient « Séance notée. ».
- [ ] Une notification de révision à boutons accepte une réponse, une seule fois.
- [ ] « Réviser » dans une notification ouvre l'écran de révision.
- [ ] Après quelques jours sans séance, la carte « Retard » apparaît et l'écran de
      replanification décale ou allège les dates.
- [ ] L'écran « Je suis bloqué » propose des ressources et renvoie vers la replanification.
- [ ] Une épreuve ratée donne les notions à revoir ; la suivante pose d'autres questions.
- [ ] La galaxie s'ouvre depuis le menu, se lit dans le thème sombre, et toucher une planète
      ou un soleil affiche son détail.
- [ ] Le compagnon change de palier au premier soleil.
- [ ] L'écran Bilans liste les compétences ; la carte « Soleil atteint » mène au bilan.
- [ ] L'export crée un fichier partageable ; l'import de ce fichier sur le même téléphone
      (ou un autre) restaure le parcours après confirmation.
- [ ] Les textes s'affichent sans coupure sur un petit écran, et le lecteur d'écran
      (TalkBack) lit les boutons.
- [ ] Après un redémarrage du téléphone, les notifications reviennent.

## Suivi des écarts (mis à jour le 17 décembre 2026)

- Écarts 1 et 2 : réglés par le lot C (PR 12), la notification de révision pose la première
  notion à boutons et rappelle les notions dues.
- Écarts 3 à 5 : ouverts (voir `feuille-de-route.md`, décisions ouvertes).
