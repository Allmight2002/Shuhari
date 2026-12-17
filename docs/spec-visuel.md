# Spécification visuelle — lot V

- Établie le 2026-12-17, après le premier essai de l'application sur téléphone
- Objet : rendre Shuhari légère à lire et agréable à utiliser, au point que les bêta-testeurs
  aient envie d'y revenir
- Maquettes : images dans [`docs/maquettes/`](maquettes/) (référence pour les agents) ;
  planche éditable pour le propriétaire du projet :
  [Shuhari — pistes d'identité visuelle](https://claude.ai/artifact/DeUom2DrPE5S2F1uxSXjRC)
- Découpage en lots et prompts : section 14 de ce document
- Statut : **réalisée** (V1 à V6 fusionnés le 17 décembre 2026, [`compte-rendu-v6.md`](compte-rendu-v6.md)).
  Depuis : « Je bloque » partout (lot C), étapes « Ton parcours » (P1) et « Ton compagnon »
  (U2) à l'installation, « Changer de parcours » dans « Plus » (P1), choix du compagnon dans
  les réglages (U2). Les sections 8 et 10 ci-dessous en tiennent compte.

Ce document décrit **l'apparence et l'organisation des écrans**. Il ne change ni le moteur
(`src/`), ni les données (`data/`), ni les règles du parcours. Chaque comportement existant
est conservé ; seul ce que l'utilisateur voit et l'endroit où il le trouve changent.

---

## 1. Le problème à résoudre

Retour du premier essai : trop de texte, tout est aligné au même niveau, certaines parties
ne se voient pas. L'application devait alléger la charge mentale ; elle l'alourdit.

Causes relevées dans le code (`app/src/app/index.tsx`, `app/src/theme.ts`) :

| Cause | Constat dans le code | Effet |
|---|---|---|
| Tout est empilé sur un seul écran | Aujourd'hui affiche le compagnon, jusqu'à 6 cartes (séance, épreuve, révisions, retard, évaluation, bilan), la liste des 7 prochains messages en entier, puis le menu en liens texte | L'œil ne sait pas où commencer |
| Aucune hiérarchie | Une seule carte possible (`s.carte`), trois tailles de texte entre 13 et 15 px, aucune icône | Tout a le même poids |
| Contrastes et tailles limites | Texte secondaire #8b8fb0 en 13 px ; liens #5b6cff sur #0f1226 à 4,4:1, sous le seuil de 4,5:1 ; boutons au fond #232859 presque confondu avec les cartes | Des parties « ne se voient pas » |
| Pas de navigation | Galaxie, Bilans, Sauvegarde, « Je suis bloqué » sont des liens texte en bas de page | On ne trouve pas les écrans |
| Personne n'arbitre | Le registre `CARTES` (lot A0) permet d'ajouter une carte, jamais d'en choisir une | Chaque lot a ajouté sa carte |

## 2. Principes

Cinq règles, vérifiables écran par écran. En cas de doute, elles tranchent.

1. **Un écran, une action.** Chaque écran a un seul bouton principal. Tout le reste est
   secondaire et se voit comme tel.
2. **Trois informations au plus** au-dessus de la ligne de flottaison d'Aujourd'hui : où j'en
   suis (le compagnon), ce que je fais maintenant (la séance), et au plus une chose à savoir
   (la carte de contexte).
3. **Une idée par phrase.** Phrases de 15 mots au plus sur les écrans principaux. Les
   chiffres disent une chose (« Séance 12 sur 48 »), pas trois.
4. **Lisible partout.** Texte à 4,5:1 de contraste au moins, 15 px au minimum, zones à
   toucher de 44 × 44 px au moins.
5. **Le compagnon au centre.** C'est lui qui porte l'émotion : il est le premier élément
   visible d'Aujourd'hui et d'Installation.

## 3. Identité

### 3.1 Le logo

Le logo dessine les trois temps de 守破離 : un cercle presque fermé (**shu**, la règle), sa
brèche (**ha**, s'en écarter), un point qui s'en échappe (**ri**, s'en libérer). Il est le
même dans les trois jeux de couleurs ; seules ses couleurs changent.

Géométrie, dans une boîte de 120 × 120 :

| Élément | Tracé | Couleur (jeton) |
|---|---|---|
| Fond (icône seulement) | carré de 120, coins arrondis de 28 | `fond` |
| Cercle ouvert | `M77 30.6 A34 34 0 1 0 94 60`, trait de 12, bouts arrondis | `accent` |
| Point | cercle de centre (99, 37), rayon 8 | `lueur` |

Fichiers sources : [`maquettes/icone/logo.svg`](maquettes/icone/logo.svg) (icône complète,
jeu de couleurs Aube), [`android-premier-plan.svg`](maquettes/icone/android-premier-plan.svg) et
[`android-monochrome.svg`](maquettes/icone/android-monochrome.svg) (calques de l'icône
adaptative, logo réduit pour tenir dans la zone sûre de 66 dp).

### 3.2 Icône de l'application, démarrage et notifications

- **Icône adaptative Android** : fond uni `#1f1424` (jeton `fond` d'Aube), premier plan et
  calque monochrome tirés des SVG ci-dessus. L'icône reste celle du jeu de couleurs par défaut, quel
  que soit le jeu de couleurs choisi par l'utilisateur.
- **Écran de démarrage** : fond `#1f1424`, logo sans son carré au centre, 160 px de large.
- **Petite icône de notification** : le calque monochrome (blanc sur transparent) ; couleur
  de notification `#ffa577`.
- Le nom affiché reste « Shuhari ».

### 3.3 Les maquettes

| Image | Contenu |
|---|---|
| [`Main.png`](maquettes/Main.png) | Les trois jeux de couleurs côte à côte : icône, palette, typographie |
| [`Composants.png`](maquettes/Composants.png) | Jetons de couleur des trois jeux de couleurs, échelle typographique, boutons, surfaces |
| [`Aube.png`](maquettes/Aube.png), [`Nuit.png`](maquettes/Nuit.png), [`Encre.png`](maquettes/Encre.png) | Aujourd'hui, sans carte de contexte, dans chaque jeu de couleurs |
| [`AujourdhuiContexte.png`](maquettes/AujourdhuiContexte.png) | Aujourd'hui avec une carte de contexte (plan qui glisse) |
| [`Epreuve.png`](maquettes/Epreuve.png) | Épreuve, question à choix |
| [`Replanifier.png`](maquettes/Replanifier.png) | Revoir le plan |
| [`Galaxie.png`](maquettes/Galaxie.png) | Galaxie, onglet du même nom |
| [`Installation.png`](maquettes/Installation.png) | Installation, étape du ton |

Les écrans sans maquette (Révision, Évaluation, « Je suis bloqué », Sauvegarde, Bilans,
Réglages) se construisent avec les mêmes composants et les règles de la section 10.
Les maquettes sont en Aube ; dans un autre jeu de couleurs, seuls les jetons changent.

## 4. Jeux de couleurs

> **Vocabulaire.** Un **jeu de couleurs** (Aube, Nuit calme, Papier et encre) ne change que
> les couleurs, les polices et les rayons ; il se choisit dans Réglages, section « Apparence ».
> Un **univers** (la galaxie, plus tard l'archipel, la montagne…) change le vocabulaire, la
> carte et les personnages : c'est le « thème » du cahier des charges, traité par le lot U
> ([`spec-univers.md`](spec-univers.md)). Les deux se combinent librement. Dans le code, le
> dossier `app/src/theme/` et le hook `useTheme()` gardent ce nom technique.

### 4.1 Trois jeux de couleurs, un choix de l'utilisateur

| Jeu de couleurs | Caractère | Polices |
|---|---|---|
| **Aube** (par défaut) | Sombre et chaleureux : prune profonde, abricot | Outfit |
| **Nuit calme** | Sombre et apaisé : ciel profond, une étoile chaude | Space Grotesk (titres), Inter (texte) |
| **Papier et encre** | Clair : papier, encre noire, sceau vermillon | Fraunces (titres), Inter (texte) |

- Le jeu de couleurs se choisit dans Réglages, section « Apparence », avec un aperçu de chaque jeu de couleurs
  (pastille de fond et d'accent). Le changement s'applique **tout de suite**, sans
  redémarrer.
- Il est enregistré à part, dans `AsyncStorage` sous la clé `shuhari.theme`
  (`"aube" | "nuit" | "encre"`). Il n'entre **pas** dans `Reglages` (type du moteur, gelé) ni
  dans le journal exporté : c'est une préférence de ce téléphone.
- Valeur absente ou illisible : jeu de couleurs par défaut, sans message d'erreur.
- L'installation ne demande pas le jeu de couleurs : on démarre en Aube.

### 4.2 Les jetons de couleur

Dix jetons, mêmes noms dans les trois jeux de couleurs. **Aucune couleur écrite en dur ailleurs que
dans `app/src/theme/`.**

| Jeton | Rôle | Aube | Nuit calme | Papier et encre |
|---|---|---|---|---|
| `fond` | Fond des écrans | `#1f1424` | `#0f1226` | `#f6f1e7` |
| `surface` | Carte principale, choix non sélectionné | `#2e1f35` | `#1a1e3f` | `#fffdf8` |
| `surfaceAlt` | Carte de contexte, pastille, choix sélectionné | `#3a2742` | `#232859` | `#efe7d6` |
| `bord` | Contours, séparateurs, piste de progression | `#47304f` | `#2c3163` | `#e2d9c6` |
| `texte` | Texte principal | `#fff4ec` | `#eef0fb` | `#1c1a17` |
| `texteDoux` | Texte secondaire, surtitres, onglets inactifs | `#d6bfca` | `#a9aed0` | `#5c574e` |
| `accent` | Bouton principal, liens, progression, onglet actif | `#ffa577` | `#8b93ff` | `#1c1a17` |
| `surAccent` | Texte posé sur `accent` | `#1f1424` | `#0f1226` | `#f6f1e7` |
| `lueur` | Point du logo, étoiles, soleils allumés, puces de pastille | `#ffd9b8` | `#ffd27a` | `#c8402a` |
| `alerte` | Puce d'une carte de contexte qui demande attention | `#ffcf6e` | `#ffcf6e` | `#875000` |

Contrastes calculés (WCAG 2.1), tous au-dessus de 4,5:1 pour le texte :

| Paire | Aube | Nuit calme | Papier et encre |
|---|---|---|---|
| `texte` sur `fond` | 16,4 | 16,3 | 15,4 |
| `texteDoux` sur `surfaceAlt` (cas le plus faible) | 7,9 | 6,4 | 5,8 |
| `accent` sur `surface` (lien) | 8,0 | 5,9 | 17,1 |
| `surAccent` sur `accent` (bouton) | 9,2 | 6,8 | 15,4 |
| `alerte` sur `surfaceAlt` | 9,3 | 9,5 | 5,4 |

`bord` est décoratif (1,2 à 1,5:1) : il ne porte jamais seul une information. Un choix
sélectionné se reconnaît à son contour `accent` de 2 px **et** à son fond `surfaceAlt`.

### 4.3 Barre d'état et barre de navigation du système

- Jeux de couleurs sombres : icônes de la barre d'état claires ; jeu de couleurs clair : icônes sombres.
- Fond de la barre de navigation Android = `fond` du jeu de couleurs (dépendance `expo-system-ui`,
  absente aujourd'hui : écart n° 4 du lot A10).
- `app.json` : `userInterfaceStyle` passe à `"automatic"` ; l'application impose son jeu de couleurs
  elle-même et ne suit **pas** le mode sombre du téléphone.

## 5. Typographie

Polices chargées avec `expo-font` et les paquets `@expo-google-fonts/*`, en n'incluant que
les graisses listées (taille de l'APK). Tant qu'elles ne sont pas chargées, l'écran de
démarrage reste affiché.

| Style | Taille / interligne | Graisse | Police (Aube · Nuit · Encre) | Usage |
|---|---|---|---|---|
| `titreEcran` | 28 / 34 | 600 | Outfit · Space Grotesk · Fraunces | Titre d'un écran secondaire, phrase du compagnon en grand |
| `titreCarte` | 22 / 29 | 600 | Outfit · Space Grotesk · Fraunces | Titre de la carte principale, question d'épreuve |
| `corps` | 17 / 25 | 400 | Outfit · Inter · Inter | Texte courant, choix de réponse |
| `secondaire` | 15 / 21 | 400 | Outfit · Inter · Inter | Durée, date, précisions |
| `surtitre` | 13 / 18, capitales, espacement 0,08 em | 600 | Outfit · Inter · Inter | « PROCHAINE SÉANCE », « LE PLAN GLISSE » |
| `bouton` | 17 / 22 | 600 | Outfit · Inter · Inter | Texte des boutons |
| `onglet` | 12 / 16 | 400, 600 actif | Outfit · Inter · Inter | Libellés de la barre d'onglets |

Graisses à charger : Outfit 400, 600 ; Space Grotesk 600 ; Fraunces 600 ; Inter 400, 600.

- La phrase du compagnon sur Aujourd'hui fait 26 / 33 en disposition large, 22 / 29 en
  disposition compacte (section 10.1).
- Le texte suit la taille de police du téléphone, plafonnée à 1,3 fois
  (`maxFontSizeMultiplier={1.3}`). À 1,3, aucun texte ne doit être coupé : les blocs
  passent à la ligne, rien n'a de hauteur fixe.
- Le surtitre est le seul texte en capitales. Pas d'italique, pas de souligné hors liens.

## 6. Espaces, formes et icônes

- **Échelle d'espacement** : 4, 8, 12, 16, 20, 24, 28, 40. Rien d'autre.
- **Marges d'écran** : 24 à gauche et à droite ; 20 sous l'en-tête ; 24 entre blocs.
- **Rayons** par jeu de couleurs :

  | Élément | Aube | Nuit calme | Papier et encre |
  |---|---|---|---|
  | Carte principale, carte de contexte | 28 | 20 | 14 |
  | Carte de choix | 20 | 16 | 12 |
  | Bouton, pastille | pilule (moitié de la hauteur) | pilule | pilule |

- **Pas d'ombre, pas de dégradé, pas de flou.** La profondeur vient de la couleur de surface.
- **Icônes** : tracées au trait de 1,8 px, bouts arrondis, dans une boîte de 24 × 24, couleur
  héritée du texte. Un seul fichier `app/src/composants/ui/Icones.tsx`, dessiné avec
  `react-native-svg`. Icônes nécessaires : `aujourdhui`, `galaxie`, `bilans`, `reglages`,
  `retour`, `plus`, `moins`, `ressource` (flèche sortante), `bloque`, `sauvegarde`,
  `valide`, `fermer`. Leurs tracés de référence sont dans les maquettes.
- **Pas d'emoji, pas d'animation** (inchangé : la progression se voit aux changements d'état).

## 7. Composants

Tous dans `app/src/composants/ui/`, tous lisent le jeu de couleurs courant. Les anciens composants
(`Bouton`, `Choix`, `s.carte`…) restent compilables jusqu'au lot V6, qui les retire.

| Composant | Anatomie | États | Accessibilité |
|---|---|---|---|
| `BoutonPrincipal` | Pilule de 52 de haut, fond `accent`, texte `bouton` en `surAccent`, pleine largeur par défaut | pressé (opacité 0,85), indisponible (opacité 0,4), occupé (indicateur à la place du texte, largeur inchangée) | `accessibilityRole="button"`, état `disabled`/`busy` |
| `BoutonSecondaire` | Pilule de 52, contour 2 px `bord`, texte `texte` | pressé, indisponible | idem |
| `LienAction` | Texte `bouton` en `accent`, zone de 44 de haut, sans soulignement | pressé (opacité 0,7) | `accessibilityRole="link"` si navigation, `button` sinon |
| `BoutonRond` | Cercle de 44, contour 1 px `bord`, icône 20 en `texteDoux` | pressé | `accessibilityLabel` obligatoire |
| `CartePrincipale` | Fond `surface`, contour 1 px `bord`, rayon du jeu de couleurs, marge interne 22, espacement 16 | — | — |
| `CarteContexte` | Fond `surfaceAlt`, sans contour, marge 20 ; puce 10 px (`alerte` ou `lueur`) + `surtitre`, une phrase `corps`, un `LienAction` | — | La carte entière n'est pas cliquable : seul le lien l'est |
| `Pastille` | Pilule de 44 de haut, fond `surfaceAlt`, puce 8 px `lueur`, texte `secondaire` | pressée | `accessibilityRole="button"` |
| `Progression` | Piste de 8, rayon 4, fond `bord`, remplissage `accent` ; légende `secondaire` centrée dessous | — | `accessibilityRole="progressbar"` avec `accessibilityValue` |
| `Etapes` | Segments de 6 de haut séparés de 6 (épreuve, installation) | — | Légende textuelle obligatoire (« Question 2 sur 5 ») |
| `CarteChoix` | Fond `surface`, contour 2 px `bord`, rayon « choix », marge 16 × 18, hauteur ≥ 64 ; rond de 22 à gauche ; sélectionnée : contour et rond `accent`, fond `surfaceAlt` | normale, sélectionnée, juste, fausse (après validation : puce `valide` ou `fermer`, jamais la couleur seule) | `accessibilityRole="radio"`, `accessibilityState.checked` |
| `CarteOption` | Comme `CarteChoix` sans rond : titre 18 / 600, une ligne `secondaire` d'effet | idem | idem |
| `Compteur` | `BoutonRond` −, valeur 18 / 600 centrée (largeur fixe 80), `BoutonRond` + | bornes atteintes : bouton indisponible | Libellés « Moins 7 jours », « Plus 7 jours » ; `accessibilityRole="adjustable"` sur la valeur |
| `Entete` | Hauteur 64 : `BoutonRond` sans contour (icône `retour`) + titre 17 / 600 | — | « Retour » annoncé |
| `BarreOnglets` | Trois onglets, séparateur 1 px `bord` en haut ; icône 24 + libellé `onglet` ; actif : icône `accent`, libellé `texte` 600 ; inactif : `texteDoux` | — | `accessibilityRole="tab"`, `selected` |
| `ChampTexte` | Fond `surface`, contour 1 px `bord` (2 px `accent` au focus), rayon 16, marge 14, texte `corps` | focus, erreur (message `secondaire` en `alerte` dessous, jamais le contour seul) | Libellé visible au-dessus, lié au champ |
| `FeuilleBas` | Panneau qui monte du bas, fond `surface`, coins hauts arrondis du rayon de carte, poignée 36 × 4 `bord`, marge 24 ; fond d'écran assombri derrière | ouverte, fermée (glisser vers le bas, toucher le fond ou retour Android) | Focus placé dans la feuille à l'ouverture, rendu à l'appelant à la fermeture |
| `FigureCompagnon` | Disque `accent` de rayon 36 sur 120, deux yeux `surAccent`, orbite 2 px `bord`, point `lueur` ; paliers d'A6 conservés (taille du disque, points en orbite, halo au palier 5) | registre sobre : repère sans yeux, sans palier (règle d'A6 conservée) | `accessibilityLabel` « Ton soi idéal, palier n » |

## 8. Navigation

> **Remplacée par le lot S** ([`spec-simplification.md`](spec-simplification.md)) : plus
> d'onglets, la carte est l'accueil (`app/src/app/index.tsx`), le reste passe par le menu.
> Les sections 8, 10.1 et 10.2 ci-dessous décrivent l'état d'avant, gardé pour l'historique.

```
Onglets (BarreOnglets)
├── Aujourd'hui            app/src/app/(onglets)/index.tsx
├── Carte                  app/src/app/(onglets)/galaxie.tsx (route /galaxie)
└── Bilans                 app/src/app/(onglets)/bilan.tsx
Écrans empilés, avec Entete et retour
├── Réglages               (depuis le bouton rond d'Aujourd'hui)
│   ├── Sauvegarde
│   ├── Je bloque          (aussi depuis la carte de séance)
│   └── Changer de parcours
├── Épreuve, Évaluation, Révision, Revoir le plan
└── Installation           (sans onglets ni retour ; Ton parcours, Bienvenue, Ton compagnon, Ton, Moments)
```

- Groupe `expo-router` `(onglets)` avec `Tabs` et une barre dessinée par `BarreOnglets`
  (option `tabBar`), pour un rendu identique dans les trois jeux de couleurs. Les routes publiques ne
  changent pas : `/`, `/galaxie`, `/bilan` restent valides, ce qui préserve les liens des
  lots A3 (ouverture de `/revision`) et A4 (`/replanifier?option=…`).
- L'en-tête natif de `Stack` est masqué partout ; chaque écran empilé affiche `Entete`.
- Le registre `MENU` (lot A0) ne s'affiche plus sur Aujourd'hui. Ses entrées non couvertes
  par les onglets (Sauvegarde, Je bloque, Changer de parcours) s'affichent dans Réglages,
  section « Plus ».
- La liste « Prochains messages » quitte Aujourd'hui pour Réglages, section « Messages »,
  repliée par défaut.

## 9. Rédaction

- Tutoiement partout, comme les textes du moteur.
- Les textes du moteur (`data/messages-fr.json`) ne sont pas modifiés par ce lot.
- Accorder les nombres : « 0 séance », « 1 séance », « 2 séances » (défaut relevé en A6).
- Dates en clair : « jeudi 17 décembre », « le 13 avril ». Pas d'année si c'est l'année en cours.
- Un bouton dit ce qu'il fait, à l'infinitif ou au passé composé de l'utilisateur :
  « J'ai avancé », « Appliquer », « Continuer ». Jamais « OK ».
- Les messages d'erreur disent quoi faire, en une phrase, sans code ni terme technique.

## 10. Écran par écran

### 10.1 Aujourd'hui — maquettes `Aube.png`, `AujourdhuiContexte.png`

De haut en bas, rien d'autre :

1. **En-tête** : la date en `secondaire` à gauche, `BoutonRond` Réglages à droite.
2. **Compagnon** : `FigureCompagnon` et la phrase de situation de `vueDuJour`.
   - Sans carte de contexte : **disposition large**, figure de 132 centrée, phrase 26 / 33
     centrée, puis `Progression` (« Séance 12 sur 48 »).
   - Avec une carte de contexte : **disposition compacte**, figure de 80 à gauche, phrase
     22 / 29 à droite, sans barre de progression.
3. **Carte de contexte** : une seule au plus (règle ci-dessous).
4. **Carte principale** : une seule, toujours présente (règle ci-dessous).
5. **Pastilles** : au plus deux, sous la carte principale.

Le message du compagnon de la carte actuelle (A6) et ses lignes de chiffres (séances du soi
idéal, jalons, date projetée, palier) quittent Aujourd'hui : ils vont dans l'onglet Bilans,
en tête (section 10.3).

**Carte principale, par ordre de priorité** (la première qui s'applique) :

| Situation | Contenu | Action principale | Action secondaire |
|---|---|---|---|
| Parcours terminé, évaluation finale disponible | « Évaluation finale », nombre de questions | « Commencer » | — |
| Parcours terminé, évaluation passée | « Parcours terminé » | « Voir le bilan » | — |
| Épreuve due | « Épreuve · jalon n », forme et critère en une ligne | « Passer l'épreuve » (ou « Retenter ») | — |
| Sinon | « Prochaine séance », titre, « 25 min · étape 3 sur 12 » | « J'ai avancé » | Liens « Ouvrir la ressource » et « Je bloque » côte à côte |

La note « Ce que je retiens » n'est plus un champ affiché d'office : « J'ai avancé » ouvre une
feuille du bas avec le champ facultatif et « Enregistrer ». La déclaration sans note reste
possible en un geste depuis la notification.

**Carte de contexte, par ordre de priorité** (une seule) :

| Situation (règle inchangée, lot d'origine) | Surtitre et puce | Phrase | Lien |
|---|---|---|---|
| Replanification proposée (A4) | « Le plan glisse », `alerte` | En rythme, pas en date lointaine : « 3 séances par semaine suffisent pour arriver en mars. » Date fixe intenable : « La date fixée ne peut plus être tenue. » | « Revoir le plan » |
| Nouveau bilan de compétence (A7) | « Soleil atteint », `lueur` | « Tu maîtrises : <compétence>. » | « Voir le bilan » |
| Évaluation de départ disponible (A2) | « Facultatif », `lueur` | « Un point de départ en <n> questions. » (<n> lu dans le plan) | « Faire l'évaluation » |

La phrase du plan qui glisse corrige l'écart n° 3 du lot A10 (projection décourageante) :
elle ne change pas la règle d'affichage, seulement sa formulation.

**Pastilles** : « n notions à réviser » (A3) quand des révisions sont dues. Une seule autre
pastille possible plus tard ; aucune pour l'instant.

### 10.2 Carte — maquette `Galaxie.png`

- Onglet « Carte » (choix du propriétaire, lot V6 ; la route reste `/galaxie` et le mot
  « Galaxie » n'est affiché nulle part). Titre « Carte » en `titreEcran`, une ligne `secondaire` : « 1 soleil allumé sur 3 ·
  étape 5 sur 9 ».
- La carte (logique et disposition d'A5 inchangées) occupe la largeur ; ses couleurs passent
  par les jetons : planète acquise `accent` pleine, en cours `surfaceAlt` contour `accent`
  avec anneau `texte`, à venir `surface` contour `bord` ; soleil allumé `lueur` avec halo
  (opacité 0,22), à venir `surface` contour `bord` ; objectif en pointillés `lueur` ; route
  parcourue `accent`, à venir `bord` en pointillés ; étoiles de fond `texteDoux` de rayon 1,6.
- Sous la carte, une `CartePrincipale` décrit l'astre sélectionné (par défaut, l'étape en
  cours) : surtitre « Étape 5 · en cours », titre, compétence.
- L'objet `HABILLAGE` de `Galaxie.tsx` lit le jeu de couleurs au lieu de `COULEURS`.

### 10.3 Bilans

- Onglet. Titre « Bilans ». En tête, une `CartePrincipale` « Où tu en es » : les chiffres
  retirés d'Aujourd'hui, en trois lignes au plus (séances faites et prévues, jalons, date
  d'arrivée projetée) et, en registre personnage, le palier.
- Puis la liste des compétences (A7) : une ligne par compétence, puce `lueur` si acquise,
  `bord` sinon ; toucher une compétence acquise ouvre son bilan.
- Bilan final et comparaison des évaluations (A2, A7) : même écran, en tête quand le
  parcours est terminé.

### 10.4 Épreuve et évaluations — maquette `Epreuve.png`

- `Entete` « Épreuve » (ou « Évaluation »), surtitre « Épreuve · jalon 3 », `Etapes` et
  « Question 2 sur 5 ».
- **Une question par écran** (aujourd'hui toutes les questions sont empilées) : question en
  `titreCarte`, choix en `CarteChoix`, bouton « Question suivante », puis « Valider » à la
  dernière. Le composant `Quiz` garde son contrat (`onValider(reponses)`) : la pagination est
  interne.
- Épreuve « sortie » : `ChampTexte` multiligne en police à chasse fixe du système.
  Auto-évaluation : deux `CarteOption` (« Critère atteint », « Pas encore atteint »).
- Résultat : la `FigureCompagnon`, une phrase, le score s'il y a lieu, les notions à revoir
  en liste courte, un seul bouton (« Continuer » ou « Nouvelle tentative »).

### 10.5 Révision

- Même gabarit que l'épreuve, sans `Etapes` quand une seule notion est due ; sinon
  « Notion 1 sur 3 ».
- Auto-évaluation des notions sans question (A3) : deux `CarteOption`, « Je m'en souviens »
  et « À revoir ».
- Rien à revoir : la figure, « Rien à réviser aujourd'hui », et les cinq prochaines
  révisions en `secondaire`.

### 10.6 Revoir le plan — maquette `Replanifier.png`

- `Entete` « Revoir le plan », question en `titreEcran`, une phrase de raison en `corps`.
- Options en `CarteOption` : titre et une ligne d'effet calculée par A4 (« Arrivée le 13 avril
  · rythme inchangé »). « Garder le plan » est la dernière option.
- `Compteur` sous les options, pour l'option sélectionnée seulement.
- `BoutonPrincipal` « Appliquer » en bas, `LienAction` « Plus tard » en `texteDoux` dessous.

### 10.7 Je bloque

- `Entete` « Je bloque ». Trois sections, chacune un surtitre et des `CarteOption` :
  « Revoir » (ressource de la séance), « Essayer autre chose » (jusqu'à 3 ressources),
  « Adapter le plan » (alléger, décaler : ouvrent Revoir le plan, inchangé).
- Pas de bouton principal : chaque option est une action.

### 10.8 Installation — maquette `Installation.png`

Trois étapes, une par écran, avec `Etapes` en haut et « Continuer » en bas :

1. **Bienvenue** : la figure, l'objectif du plan en `titreEcran`, une phrase de durée.
2. **Ton** : « Comment veux-tu que je te parle ? », deux `CarteOption` avec un exemple de
   message chacune ; registre personnage ou sobre en dessous, deux `CarteOption` plus
   petites ; « Tu pourras changer dans les réglages. »
3. **Moments** : plage horaire (deux `ChampTexte` heure), puis les autorisations
   (notifications, alarmes exactes, batterie) en une liste de trois lignes avec un bouton
   chacune ; « Commencer ».

La motivation reste facultative, à l'étape 2, repliée derrière « Ajouter une motivation ».
Lien discret « Restaurer une sauvegarde » à l'étape 1 si le choix A8 n° 1 est validé
(document des choix à valider) ; sinon, rien.

**Dans `main` (lots C, P1 et U2)**, l'installation compte cinq étapes : « Ton parcours »
(« Ouvrir mon plan » avec son aperçu, « Essayer le parcours d'exemple », et le lien « J'ai
déjà une sauvegarde »), « Bienvenue », « Ton compagnon » (Mira, Rigel ou un simple cercle,
et son nom), « Ton » (sans le choix personnage ou sobre, passé à l'étape précédente) et
« Moments ». Voir [`spec-plan-importe.md`](spec-plan-importe.md) et
[`spec-univers.md`](spec-univers.md).

### 10.9 Réglages et Sauvegarde

Réglages : `Entete` « Réglages », sections séparées par un surtitre :

1. **Apparence** : trois `CarteOption` de jeu de couleurs, chacune avec deux pastilles de couleur.
2. **Compagnon** : ton, Mira, Rigel ou un simple cercle et son nom (lot U2), motivation.
3. **Messages** : plage horaire ; « Messages à venir » repliable.
4. **Autorisations** : le composant actuel, restylé.
5. **Plus** : entrées du registre `MENU` hors onglets (Sauvegarde, Je bloque, Changer de parcours).
6. **Recommencer le parcours** : `BoutonSecondaire` en bas, confirmation inchangée.

Sauvegarde : `Entete` « Sauvegarde », deux `CarteOption` (« Exporter », « Importer ») avec
une ligne d'explication chacune ; confirmations d'A8 inchangées.

## 11. États communs

- **Chargement** : fond du jeu de couleurs et indicateur `accent` centré, rien d'autre.
- **Erreur** : une `CarteContexte` à puce `alerte`, la phrase lisible déjà produite par la
  logique, un lien « Réessayer » quand c'est possible.
- **Vide** : la figure, une phrase, au plus un lien.

## 12. Accessibilité

- Contrastes : section 4.2, vérifiés par un test automatique (lot V1).
- Toute zone à toucher fait 44 × 44 au moins, y compris les astres de la galaxie (déjà le cas).
- Tout bouton sans texte a un `accessibilityLabel` ; toute image porteuse de sens aussi
  (figure du compagnon, carte de la galaxie).
- Rien ne se distingue par la couleur seule : sélection = contour + fond + rond plein ;
  juste / faux = icône + mot.
- Ordre de lecture TalkBack = ordre visuel.
- Taille de police du téléphone respectée jusqu'à 1,3 fois (section 5).

## 13. Hors périmètre

- Le moteur, les données, les textes de la banque de messages, les règles des lots A0 à A10.
- Les animations et transitions personnalisées.
- iOS, tablette, paysage.
- Le contenu des notifications (seules leur couleur et leur petite icône changent).
- Les retours du test Magicien d'Oz, qui pourront rhabiller le compagnon et la galaxie plus
  tard : ce lot les rend rhabillables par jetons.

## 14. Lots

Même méthode que [`lots-paralleles.md`](lots-paralleles.md) : le critère de découpage est le
fichier touché. **V1 et V3 touchent les fichiers communs : ils tournent seuls.**

| Lot | Objet | Fichiers | Prérequis | En parallèle de |
|---|---|---|---|---|
| **V1** | Fondations : jeux de couleurs, polices, composants, icônes | `app/src/theme/` (nouveau, remplace `theme.ts`), `app/src/composants/ui/`, `app/package.json`, `app/app.json`, `app/src/app/_layout.tsx` (fournisseur de jeu de couleurs seulement), tests | — | **seul** |
| **V2** | Icône, démarrage, notifications | `app/assets/`, `app/app.json` (icônes, démarrage, couleur de notification) | V1 | V4a à V4d |
| **V3** | Navigation et Aujourd'hui | `app/src/app/_layout.tsx`, `app/src/app/(onglets)/`, `index.tsx`, `cartes.ts`, `app/src/cartes/*.tsx`, `composants/Compagnon.tsx`, `composants/Menu.tsx` | V1 | **seul** |
| **V4a** | Épreuve, évaluations, quiz | `epreuve.tsx`, `evaluation.tsx`, `composants/Quiz.tsx` | V3 | V2, V4b, V4c, V4d |
| **V4b** | Révision, Revoir le plan, Je bloque | `revision.tsx`, `replanifier.tsx`, `bloque.tsx` | V3 | V2, V4a, V4c, V4d |
| **V4c** | Installation, Réglages, Sauvegarde | `installation.tsx`, `reglages.tsx`, `sauvegarde.tsx`, `composants/FormulaireReglages.tsx`, `composants/Autorisations.tsx` | V3 | V2, V4a, V4b, V4d |
| **V4d** | Galaxie et Bilans | `(onglets)/galaxie.tsx`, `(onglets)/bilan.tsx`, `composants/Galaxie.tsx` | V3 | V2, V4a, V4b, V4c |
| **V5** | Remplacé par le lot U (univers et personnages, [`spec-univers.md`](spec-univers.md)) | — | — | — |
| **V6** | Intégration, nettoyage et preuves | anciens composants et `COULEURS` retirés, test « aucune couleur en dur », APK, liste de contrôle | V1 à V4d | **seul, validation** |

Ordre : **V1 → V3 → (V2, V4a, V4b, V4c, V4d en parallèle) → V6.** Le chemin critique est
de quatre étapes, dont une vague de cinq agents.

> **Fait.** Les lots V1 à V6 sont fusionnés dans `main` le 17 décembre 2026 ; compte rendu
> et écarts dans [`compte-rendu-v6.md`](compte-rendu-v6.md). La suite (lots C, P, U) est dans
> [`feuille-de-route.md`](feuille-de-route.md).

### Collisions à connaître

- **V3 possède toutes les cartes** (`app/src/cartes/`) : c'est lui qui décide de la priorité,
  donc il restyle aussi les cartes d'épreuve, de révision, de retard, d'évaluation et de
  bilan. Les lots V4 ne touchent aucune carte.
- **V3 déplace `galaxie.tsx` et `bilan.tsx`** dans `(onglets)/` sans les restyler ; V4d les
  restyle ensuite.
- **`app.json`** : V1 y ajoute les plugins (`expo-font`, `expo-system-ui`) ; V2 y change
  icônes et démarrage. V2 démarre après la fusion de V1.
- **`app/src/composants/ui/`** est gelé après V1. Un lot V4 qui a besoin d'un composant
  manquant le crée dans son propre fichier et le signale ; V6 décide de le promouvoir.
- **Lien avec les choix à valider** : V4c ajoute « Restaurer une sauvegarde » à
  l'installation seulement si le choix A8 n° 1 a été validé ; les autres choix ne changent
  pas ce lot.

### Règles communes à tous les lots V

1. Lire cette spécification, la section de son lot, et regarder les maquettes citées
   (`docs/maquettes/*.png`) avant d'écrire.
2. **Aucune couleur, taille de police, rayon ou espacement en dur** : tout passe par le jeu de couleurs
   (`useTheme()`). Exception : V1, qui les définit.
3. Ne modifier ni `src/` (moteur), ni `data/`, ni les fichiers existants de
   `app/src/logique/`, ni les registres de réponses aux notifications (`reponses.ts`) : ce
   lot est visuel. Un lot peut **créer** un fichier de logique de présentation pure (par
   exemple `app/src/logique/aujourdhui.ts` pour V3), testé sans React Native. Si un
   changement de logique existante semble nécessaire, s'arrêter et le signaler.
4. Conserver chaque comportement : les tests existants passent sans changer leurs attentes.
5. Données fictives seulement.
6. « Terminé » = `npm run verifier` vert à la racine, `npx tsc --noEmit` vert dans `app/`,
   bundle Android construit, et un compte rendu qui dit ce qui a été vérifié et ce qui ne
   l'a pas été (le rendu sur téléphone est vérifié par le propriétaire du projet).
7. Ne pas pousser, fusionner ni déployer sans demande explicite. Le suivi est mis à jour
   après fusion, dans un commit séparé.

### Prompts

Chaque prompt est autonome : le copier dans une session ouverte sur le dépôt Shuhari, sur
une branche neuve `lot-v<n>-<sujet>` créée depuis `main` à jour.

#### Clause commune (à coller en fin de chaque prompt)

```text
Lis docs/spec-visuel.md en entier, en particulier les sections 2 (principes), 4 à 7
(jeux de couleurs, typographie, espaces, composants), la section de ton lot et ses « Règles
communes à tous les lots V ». Regarde les maquettes citées dans docs/maquettes/ avant de
coder : ce sont les références visuelles. Lis ensuite le code réel des fichiers que tu
vas toucher.

Ce lot est visuel : ne modifie ni src/, ni data/, ni les fichiers existants de
app/src/logique/, ni app/src/reponses.ts (tu peux créer un fichier de logique de
présentation pure dans app/src/logique/, testé sans React Native). Aucune couleur, taille, rayon ou espacement en dur : tout vient du
jeu de couleurs. Les tests existants doivent passer sans changer leurs attentes. Si un point de la
spécification est ambigu, choisis l'interprétation la plus proche des maquettes et liste-la
comme « choix à valider » dans ton compte rendu.

Terminé = npm run verifier vert à la racine ; npx tsc --noEmit vert dans app/ ; bundle
Android construit (cd app && npx expo export:embed --platform android --dev false
--entry-file index.ts --bundle-output /tmp/bundle.js ; la CLI Expo demande Node 24).
Compte rendu : fichiers touchés, écarts avec la spécification, choix à valider, contrôles
exécutés et leurs résultats, ce qui n'a pas pu être vérifié (le rendu sur téléphone).
Ne pousse, ne fusionne et ne déploie rien sans demande explicite.
```

#### V1 — Fondations (à lancer SEUL)

```text
Tu reprends le lot V1 du projet Shuhari : les fondations visuelles.

Crée app/src/theme/ : les trois jeux de couleurs de la section 4.2 (jetons exacts), la typographie
de la section 5, les espaces et rayons de la section 6 ; un fournisseur de jeu de couleurs et un
hook useTheme() ; l'enregistrement du choix sous la clé AsyncStorage « shuhari.theme »
(section 4.1), lu au démarrage, défaut Aube, valeur illisible ignorée. Branche le
fournisseur dans app/src/app/_layout.tsx sans rien changer d'autre à la navigation
(c'est le lot V3). Barre d'état et barre de navigation du système selon la section 4.3
(ajoute expo-system-ui).

Charge les polices de la section 5 avec expo-font et les paquets @expo-google-fonts
correspondants, seulement les graisses listées ; l'écran de démarrage reste affiché tant
qu'elles ne sont pas prêtes. Installe les dépendances avec « npx expo install » ; si le
conflit react 19.3.0 / react-dom 19.3.1 bloque l'installation, aligne react-dom sur la
version de react attendue par Expo et dis-le (écart n° 5 du lot A10).

Crée app/src/composants/ui/ : tous les composants du tableau de la section 7 (sauf
FigureCompagnon, qui reste dans Compagnon.tsx et sera habillé par V3) et Icones.tsx
(section 6). Ils lisent le jeu de couleurs courant ; aucun écran ne les utilise encore.

Garde app/src/theme.ts compilable pour les écrans pas encore convertis : ses exports
COULEURS et s pointent sur les valeurs d'Aube. V6 les retirera.

Ajoute tests/app-theme.test.ts : les trois jeux de couleurs ont les mêmes dix jetons ; chaque paire
texte/fond du tableau des contrastes de la section 4.2 dépasse 4,5:1 (calcul WCAG 2.1 dans
le test) ; la lecture de la préférence retombe sur Aube pour toute valeur inconnue. Garde
la logique testée sans React Native.
```
(+ clause commune)

#### V2 — Icône, démarrage, notifications

```text
Tu reprends le lot V2 du projet Shuhari : l'icône, l'écran de démarrage et la petite icône
de notification (section 3.2).

À partir de docs/maquettes/icone/logo.svg, android-premier-plan.svg et
android-monochrome.svg, produis les PNG attendus par app.json (icône, calques de l'icône
adaptative Android, image de démarrage, petite icône de notification en blanc sur
transparent, 96 × 96). Écris le script de conversion dans outils/ pour qu'on puisse les
régénérer, et commite les PNG produits. Mets à jour app/app.json : fond de l'icône
adaptative #1f1424, démarrage (fond #1f1424, logo de 160), couleur de notification
#ffa577 et petite icône du plugin expo-notifications. Vérifie la configuration du
démarrage dans la documentation de la version installée d'Expo avant de l'écrire.

Ne touche aucun fichier de app/src/.
```
(+ clause commune)

#### V3 — Navigation et Aujourd'hui (à lancer SEUL)

```text
Tu reprends le lot V3 du projet Shuhari : la navigation et l'écran Aujourd'hui.

Navigation (section 8) : groupe (onglets) avec Tabs et une barre dessinée par
BarreOnglets ; déplace index.tsx, galaxie.tsx et bilan.tsx dans (onglets)/ sans restyler
galaxie et bilan (lot V4d) ; masque l'en-tête natif de Stack et vérifie que les routes
/, /galaxie, /bilan, /revision et /replanifier?option=… fonctionnent toujours. Le menu
texte quitte Aujourd'hui ; Menu.tsx devient la section « Plus » qu'utilisera Réglages.

Aujourd'hui (section 10.1, maquettes Aube.png et AujourdhuiContexte.png) : dispositions
large et compacte du compagnon, une carte principale choisie par priorité, au plus une
carte de contexte choisie par priorité, au plus deux pastilles ; la liste des prochains
messages quitte l'écran. Fais évoluer le registre cartes.ts pour exprimer ces priorités
(chaque entrée dit sa place — principale, contexte ou pastille —, son rang, et un
prédicat de visibilité pur) au lieu de rendre toutes les cartes ; mets la sélection dans
un nouveau fichier pur app/src/logique/aujourdhui.ts et teste-la
(tests/app-aujourdhui.test.ts) qui couvre chaque ligne des deux tableaux de
priorité. Restyle toutes les cartes de app/src/cartes/ avec les composants de V1. « J'ai
avancé » ouvre une feuille du bas avec la note facultative.

Habille la figure du compagnon (FigureCompagnon dans Compagnon.tsx, section 7) sans changer
ses paliers ni ses règles de registre. Les chiffres retirés d'Aujourd'hui iront dans
l'onglet Bilans (V4d) : expose-les depuis app/src/logique/aujourdhui.ts (fonction pure
qui s'appuie sur logique/compagnon.ts), sans l'écran.
```
(+ clause commune)

#### V4a — Épreuve, évaluations, quiz

```text
Tu reprends le lot V4a du projet Shuhari : écrans d'épreuve et d'évaluation (section
10.4, maquette Epreuve.png).

Restyle epreuve.tsx, evaluation.tsx et composants/Quiz.tsx avec les composants de V1 :
Entete, Etapes, une question par écran avec CarteChoix, « Question suivante » puis
« Valider ». Garde le contrat de Quiz (onValider reçoit toutes les réponses d'un coup) :
la pagination est interne au composant. Épreuve « sortie » en ChampTexte multiligne à
chasse fixe, auto-évaluation en deux CarteOption. Écran de résultat : figure, une phrase,
score, notions à revoir, un seul bouton. Ne touche aucune carte de app/src/cartes/ (V3).
```
(+ clause commune)

#### V4b — Révision, Revoir le plan, Je bloque

```text
Tu reprends le lot V4b du projet Shuhari : écrans de révision, de replanification et
« Je suis bloqué » (sections 10.5 à 10.7, maquette Replanifier.png).

Restyle revision.tsx, replanifier.tsx et bloque.tsx avec les composants de V1 (Entete,
CarteChoix, CarteOption, Compteur, BoutonPrincipal, LienAction). Revoir le plan : options
en CarteOption avec leur ligne d'effet, Compteur sous l'option sélectionnée seulement,
« Appliquer » puis « Plus tard ». Je bloque : trois sections sans bouton principal.
Conserve les paramètres de route de /replanifier (option, valeur) et l'ouverture de
/revision depuis une notification. Ne touche aucune carte de app/src/cartes/ (V3).
```
(+ clause commune)

#### V4c — Installation, Réglages, Sauvegarde

```text
Tu reprends le lot V4c du projet Shuhari : installation, réglages et sauvegarde
(sections 10.8 et 10.9, maquette Installation.png).

Installation en trois étapes, une par écran (Bienvenue, Ton, Moments), avec Etapes et
« Continuer ». Réglages en six sections, dont « Apparence » qui change le jeu de couleurs tout de
suite via useTheme() (V1), « Messages » avec les messages à venir repliables, et « Plus »
qui affiche Menu.tsx (V3). Sauvegarde en deux CarteOption. N'ajoute « Restaurer une
sauvegarde » à l'installation que si le prompt de lancement te dit que le choix A8 n° 1 est
validé. Restyle FormulaireReglages.tsx et Autorisations.tsx. Ne touche aucune carte de
app/src/cartes/ (V3).
```
(+ clause commune)

#### V4d — Galaxie et Bilans

```text
Tu reprends le lot V4d du projet Shuhari : les onglets Galaxie et Bilans (sections 10.2
et 10.3, maquette Galaxie.png).

Galaxie : fais lire le jeu de couleurs à l'objet HABILLAGE de composants/Galaxie.tsx (couleurs de la
section 10.2), sans changer la logique ni la disposition d'A5 ; titre, ligne de résumé et
carte de l'astre sélectionné (par défaut l'étape en cours). Bilans : carte « Où tu en es »
avec les chiffres exposés par V3, puis la liste des compétences, puis le bilan final quand
le parcours est terminé. Ne touche aucune carte de app/src/cartes/ (V3).
```
(+ clause commune)

#### V6 — Intégration, nettoyage et preuves (validation)

```text
Tu reprends le lot V6 du projet Shuhari : intégration du lot visuel.

Tous les lots V1 à V4d sont fusionnés dans main. Retire les anciens exports COULEURS et s
de app/src/theme.ts et les anciens composants Bouton et Choix s'ils ne sont plus utilisés.
Ajoute un test qui échoue si une couleur hexadécimale apparaît dans app/src en dehors de
app/src/theme/. Vérifie chaque écran contre la section 10 et les règles de la section 2
(un bouton principal par écran, au plus une carte de contexte, zones de 44), en lisant le
code. Construis l'APK de release et écris docs/compte-rendu-v6.md : contrôles exécutés,
écarts trouvés (sans les corriger : chacun deviendra un lot), et une liste de contrôle à
cocher sur le téléphone, écran par écran et jeu de couleurs par jeu de couleurs, y compris avec la taille de
police du téléphone au maximum.
```
(+ clause commune)

## 15. Décisions ouvertes

| N° | Question | Recommandation |
|---|---|---|
| D1 | Jeu de couleurs par défaut | **Aube** : le plus chaleureux et le plus engageant pour des bêta-testeurs. Les maquettes et l'icône sont faites dans ce jeu de couleurs. |
| D2 | Proposer les trois jeux de couleurs dès la bêta, ou un seul | Les trois : le coût est porté par V1 (jetons), et le jeu de couleurs clair répond à l'usage en plein jour. |
| D3 | Note « Ce que je retiens » derrière une feuille du bas | Oui : elle sort de l'écran principal, sans disparaître. |
| D4 | Libellé « Je bloque » plutôt que « Je suis bloqué » | Oui sur la carte de séance (place) ; titre d'écran identique. |
