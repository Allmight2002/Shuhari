# Compte rendu du lot V6 : intégration du lot visuel

Lots fusionnés dans `main` le 17 décembre 2026, dans cet ordre : V1, V3, V4c, V4b, V4a, V2,
V4d, puis V6. Le lot V5 (rhabillage après le test Magicien d'Oz) reste réservé.

## Ce que V6 a changé

- `app/src/theme.ts` ne garde que la réexportation de `theme/` : les constantes de
  compatibilité `COULEURS` et `s` sont retirées (plus aucun écran ne s'en servait).
- `app/src/composants/Bouton.tsx` est supprimé (plus utilisé). Le dépôt n'a pas de
  composant `Choix` à retirer.
- Le registre `menu.ts` nomme l'entrée `/galaxie` « Carte », comme l'onglet (demande du
  propriétaire). Elle ne s'affiche pas dans « Plus », car l'onglet la couvre.
- Nouveau test `tests/app-v6.test.ts` : échoue si une couleur hexadécimale, `rgb()`,
  `hsl()` ou nommée apparaît dans `app/src` hors de `app/src/theme/`, si `COULEURS`, `s` ou
  l'ancien `Bouton` reviennent, ou si un texte affiché dit encore « Galaxie ».
- Composants créés par la vague hors de `ui/` : **non promus**. `BlocCompagnon` (V4a) et
  `EtatVide` (V4b) dépendent du parcours et de `FigureCompagnon` ; `ui/` ne contient que des
  composants sans logique du domaine. Ils restent dans `composants/`.

## Contrôles exécutés

| Contrôle | Résultat |
|---|---|
| `npm run verifier` à la racine | vert : 37 fichiers, 626 tests |
| `npx tsc --noEmit` dans `app/` | vert |
| Bundle Android (`expo export:embed`) | construit, 1463 modules |
| Arbre des routes expo-router | `/`, `/galaxie`, `/bilan`, `/revision`, `/replanifier`, `/installation`, `/reglages` résolus |
| Lecture du code, écran par écran, contre les sections 2 et 10 | voir les écarts ci-dessous |
| APK de release | construit sur GitHub Actions (workflow « APK Android ») depuis `main` après fusion ; signatures v1, v2 et v3 ; ABI `armeabi-v7a` et `arm64-v8a` |

Non vérifié : le rendu sur téléphone, les contrastes réels à l'écran, le comportement avec
une grande taille de police du système. C'est l'objet de la liste de contrôle ci-dessous.

## Lecture du code contre les règles

- **Un bouton principal par écran** : respecté. Les écrans à plusieurs états (épreuve,
  évaluation, révision, revoir le plan, installation) n'en montrent qu'un par état. Je
  bloque n'en a aucun, comme prévu.
- **Au plus une carte de contexte sur Aujourd'hui** : garanti par `choisirCartes` et testé.
- **Zones de 44** : les composants de `ui/` utilisent `MESURES.toucher` ; les astres de la
  Carte ont une zone d'au moins 44 ; les lignes de compétences de Bilans aussi.
- **Texte agrandi** : `Texte` et `ChampTexte` plafonnent l'agrandissement à 1,3.

## Écarts trouvés (non corrigés, chacun peut devenir un lot)

1. **« Je suis bloqué » / « Je bloque »** : l'écran et la carte de séance disent « Je
   bloque », la section « Plus » des Réglages dit « Je suis bloqué », car un test d'A9 fige
   le libellé du registre.
2. **Titre de la Carte** : la section 10.2 prévoit le titre « Galaxie » ; l'onglet et l'écran
   disent « Carte », à la demande du propriétaire. La spécification est à mettre à jour.
3. **Deux composants proches** : `BlocCompagnon` et `EtatVide` font presque la même chose
   (figure, titre, phrase, suite) avec deux tailles de figure (96 et 80) et deux règles sans
   parcours (figure au palier 1, ou pas de figure). Un lot pourrait les fusionner.
4. **Agrandissement plafonné à 1,3** : au maximum de la taille de police du téléphone, les
   textes ne grossissent pas au-delà. C'est voulu (mise en page), mais à confirmer avec un
   utilisateur qui en a besoin.
5. **Notes « choix à valider » des lots** : V3 (en-tête natif masqué, libellé du registre),
   V4b (`EtatVide`), V4a (`BlocCompagnon`), V4c (pas de « Restaurer une sauvegarde » tant que
   le choix A8 n° 1 n'est pas validé) restent ouverts.

## Liste de contrôle sur le téléphone

À faire dans chacun des trois thèmes (Aube, Nuit, Encre ; Réglages › Apparence), puis une
fois de plus en Aube avec la taille de police du téléphone au maximum.

### Démarrage et installation
- [ ] L'icône de l'application, l'écran de démarrage et l'icône de notification sont ceux du lot V2.
- [ ] L'écran de démarrage reste affiché jusqu'au premier écran, sans flash blanc.
- [ ] Installation : trois étapes, une par écran, `Etapes` en haut, « Continuer » en bas, « Commencer » à la dernière.
- [ ] Étape Ton : deux choix de ton avec exemple, deux choix de registre, « Ajouter une motivation » replié.
- [ ] Étape Moments : plage horaire, puis les trois autorisations avec un bouton chacune.

### Aujourd'hui
- [ ] En haut, la date en clair à gauche et le bouton Réglages à droite.
- [ ] Sans carte de contexte : compagnon centré, grande phrase, barre « Séance x sur y ».
- [ ] Avec une carte de contexte (premier jour : « Facultatif ») : compagnon compact à gauche.
- [ ] Une seule carte principale ; « J'ai avancé » ouvre une feuille du bas avec la note.
- [ ] La feuille se ferme en glissant vers le bas, en touchant le fond et avec le retour Android.
- [ ] « Ouvrir la ressource » et « Je bloque » côte à côte sous la carte de séance.
- [ ] La pastille « n notions à réviser » ouvre la révision ; une notification de révision aussi.
- [ ] La barre d'onglets : Aujourd'hui, Carte, Bilans ; l'onglet actif est bien visible.

### Carte et Bilans
- [ ] Carte : titre « Carte », une ligne de résumé, le dessin, puis la carte de l'astre choisi.
- [ ] Toucher une planète ou un soleil change la carte du dessous.
- [ ] « Comment lire la carte » ouvre la légende.
- [ ] Bilans : « Où tu en es » en tête (trois lignes au plus, palier en registre personnage).
- [ ] Toucher une compétence acquise ouvre son bilan.

### Épreuve, évaluation, révision
- [ ] Une question par écran, « Question 2 sur 5 », « Question suivante » puis « Valider ».
- [ ] Épreuve « sortie » : champ en police à chasse fixe ; auto-évaluation : deux options.
- [ ] Résultat : le compagnon, une phrase, le score, un seul bouton.
- [ ] Rien à réviser : le compagnon, « Rien à réviser aujourd'hui », les prochaines révisions.

### Revoir le plan et Je bloque
- [ ] Options avec une ligne d'effet, « Garder le plan » en dernier, compteur sous l'option choisie.
- [ ] « Appliquer » en bas, « Plus tard » dessous.
- [ ] Je bloque : trois sections (Revoir, Essayer autre chose, Adapter le plan), sans bouton principal.

### Réglages et Sauvegarde
- [ ] Six sections : Apparence, Compagnon, Messages, Autorisations, Plus, Parcours.
- [ ] Changer de thème s'applique tout de suite, barre d'état et barre de navigation comprises.
- [ ] Le thème choisi est toujours là après avoir fermé et rouvert l'application.
- [ ] « Messages à venir » se déplie et se replie.
- [ ] « Enregistrer » n'apparaît qu'après un changement.
- [ ] Sauvegarde : « Exporter » et « Importer », chacun avec une ligne d'explication.

### Partout
- [ ] Chaque écran empilé a son en-tête avec retour ; le retour Android fonctionne aussi.
- [ ] Aucun texte coupé ni chevauché avec la police au maximum.
- [ ] Aucun texte difficile à lire (contraste) dans aucun des trois thèmes.

## Suivi des écarts (mis à jour le 17 décembre 2026)

- Écart 1 : réglé par le lot C (PR 12), « Je bloque » partout.
- Écart 2 : réglé, « Carte » est le choix du propriétaire et `spec-visuel.md` le dit.
- Écart 3 : réglé par le lot C, `EtatVide` est devenu un réglage de `BlocCompagnon`.
- Écarts 4 et 5 : ouverts (voir `feuille-de-route.md`, décisions ouvertes).
