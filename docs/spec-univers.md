# Lot U — L'univers galaxie et ses personnages, Mira et Rigel

- Statut : **réalisée**. U1 (PR 14) et U2 (PR 17) sont fusionnés dans `main` le 17 décembre
  2026, après validation de la planche par le propriétaire ; contrôles et écarts restants
  dans [`compte-rendu-i.md`](compte-rendu-i.md).
- Rédigée le 17 décembre 2026, à partir du cahier des charges (sections « Univers visuel »
  et « Le compagnon : ton et personnage », onglet « Personnages », exigences F5, F14, F22,
  F24).
- Remplace le lot V5 « réservé » de [`spec-visuel.md`](spec-visuel.md) ; s'appuie sur
  l'apparence du lot V, déjà fusionnée. Place dans la feuille de route :
  [`feuille-de-route.md`](feuille-de-route.md).

## 1. Pourquoi ce lot

Le cahier des charges valide deux personnages pour la V1, Mira et Rigel, avec cinq
apparences chacun, choisis au démarrage et renommables. L'application du lot 2 n'en a
rien : elle affiche une silhouette provisoire (un disque qui grossit, des points en orbite,
un halo au palier 5). Le vocabulaire de la galaxie (planète, soleil, dernier soleil) est
écrit en dur dans plusieurs fichiers.

Ce lot :

1. dessine les **10 croquis** des personnages (2 personnages × 5 paliers), pour les tests ;
2. range l'univers galaxie dans un **paquet de données** (vocabulaire, personnages), pour
   qu'un autre univers se branche plus tard sans toucher au moteur ni aux écrans ;
3. ajoute le **choix du compagnon** (Mira, Rigel ou un simple cercle) et son **nom**, à
   l'installation et dans les réglages ;
4. affiche le personnage choisi partout où la figure du compagnon apparaît, et son nouveau
   palier dans le bilan de compétence.

## 2. Vocabulaire

- Un **univers** change le vocabulaire, la carte et les personnages. La V1 n'en a qu'un : la
  galaxie. Le cahier des charges l'appelle « thème ». À l'écran, l'onglet de la carte
  s'appelle « Carte » (choix du propriétaire, lot V6) : le mot « Galaxie » n'est affiché
  nulle part, et le test `tests/app-v6.test.ts` le vérifie.
- Un **jeu de couleurs** (Aube, Nuit calme, Papier et encre, lot V) ne change que les
  couleurs, les polices et les rayons.
- Les deux se combinent : la galaxie s'affiche dans n'importe quel jeu de couleurs.

## 3. Ce que dit le cahier des charges (rappel)

| Sujet | Décision |
|---|---|
| Univers de la V1 | La galaxie seule : une planète par étape, un soleil par compétence, le dernier soleil est l'objectif |
| Personnages | **Mira**, apprentie mage des étoiles (accent violet, plume de lumière, carnet d'étoiles) ; **Rigel**, apprenti chevalier des étoiles (accent ambre, astrolabe) |
| Repère sobre | À la place d'un personnage, un simple cercle ; les messages passent au registre factuel |
| Paliers | 5 apparences, selon la part des compétences acquises (`palierPersonnage` du moteur) ; chaque palier garde les éléments du précédent et en ajoute un ; le personnage ne recule jamais |
| Moment du changement | Le nouveau palier apparaît avec le bilan de compétence du soleil atteint |
| Nom | Mira et Rigel par défaut, modifiable dans les réglages |
| Ton | Se règle à part ; il ne dépend pas du personnage |
| Images | Fixes, sans animation ; aplats et formes simples, contour net, trois couleurs plus l'accent ; la même image sert en petit (galaxie, environ 48 px) et en grand (bilan) ; 20 Ko au plus par image, livrées avec l'application |
| Fabrication | Croquis simples pendant les tests ; illustration professionnelle avant le lancement public, avec cession des droits |

### Les paliers

| Palier | Atteint quand | Mira | Rigel |
|---|---|---|---|
| 1 | Au départ | Tunique simple, plume de lumière | Tenue de voyage, sac à dos |
| 2 | Premier soleil atteint | + carnet d'étoiles | + astrolabe |
| 3 | La moitié des soleils atteints | + capuche semée d'étoiles | + cape courte |
| 4 | Les trois quarts des soleils atteints | + petites étoiles qui flottent autour d'elle | + longue-vue à la ceinture |
| 5 | Dernier soleil : l'objectif est atteint | Long manteau couleur de nuit | Cape longue et insigne de chevalier |

### Garde-fous de propriété intellectuelle (cahier, onglet Personnages)

- Aucun nom, objet, symbole ni tenue repris d'une œuvre existante (Star Wars, Harry Potter,
  Naruto, Les Chevaliers du Zodiaque ou autre).
- Mira n'a ni baguette, ni robe d'école de sorciers, ni lunettes rondes, ni cicatrice, ni
  blason de maison.
- Rigel n'a ni sabre lumineux, ni robe de moine, ni tresse d'apprenti, ni pouvoir mystique,
  ni armure inspirée d'une constellation.
- Pas de logo Python ni d'aucune marque sur les personnages.

## 4. Le paquet d'univers

Dossier `app/src/univers/`, sans React Native sauf les images :

```ts
interface Univers {
  id: 'galaxie';                     // jamais affiché (voir section 2)
  vocabulaire: {
    etape: Mot;                      // planète
    competence: Mot;                 // soleil
    objectif: Mot;                   // dernier soleil
  };
  personnages: Personnage[];         // Mira, Rigel
}

interface Mot {
  singulier: string;                 // « planète »
  pluriel: string;                   // « planètes »
  genre: 'f' | 'm';                  // pour les accords (« allumée », « atteint »)
  elision: boolean;                  // « l’objectif » / « la planète »
}

interface Personnage {
  id: 'mira' | 'rigel';
  nomParDefaut: string;              // « Mira »
  titre: string;                     // « apprentie mage des étoiles »
  genre: 'f' | 'm';
  paliers: [Palier1, Palier2, Palier3, Palier4, Palier5];  // une image et une ligne chacun
}
```

- Chaque palier a une **image** et une **ligne** qui dit ce qui change (« + carnet
  d'étoiles »), utilisée par le bilan et par la description accessible.
- Le choix de l'utilisateur est enregistré sous la clé AsyncStorage `shuhari.compagnon` :
  `{ "personnage": "mira" | "rigel", "nom": "…" }`. Valeur absente ou illisible : Mira, nom
  par défaut, sans message d'erreur. Le **repère sobre** reste le registre `sobre` des
  réglages du moteur : choisir « Un simple cercle » met le registre à `sobre`, choisir un
  personnage le remet à `personnage`.
- Le nom : 1 à 20 caractères après suppression des espaces autour ; vide = nom par défaut.

## 5. Les images

- Format : composants `react-native-svg`, ou chaînes SVG rendues par `SvgXml`, au choix de
  U1 ; **20 Ko au plus par image** (test).
- Boîte de 120 × 120, la même que la figure actuelle du compagnon, pour qu'une image
  remplace l'autre sans changer les mises en page.
- Couleurs : les palettes des personnages vivent dans `app/src/theme/personnages.ts`, seul
  endroit où le test `tests/app-v6.test.ts` admet des couleurs écrites en dur ; les images de
  `app/src/univers/` les importent. L'**accent du personnage** (violet pour Mira, ambre pour Rigel) et au plus trois
  autres couleurs propres au personnage (peau, cheveux, tenue), **plus** deux couleurs lues
  dans le jeu de couleurs courant : le contour (`texte`) et le fond du médaillon
  (`surfaceAlt`). Ainsi le contour reste net dans les trois jeux de couleurs, y compris le
  jeu clair « Papier et encre ».
- Lisible à 48 px : silhouette reconnaissable, l'accessoire du palier visible ; pas de
  détail sous 3 px à cette taille.
- Accessibilité : description « Mira, apprentie mage des étoiles, palier 2 sur 5 : carnet
  d'étoiles » (le nom choisi remplace « Mira »).
- **Croquis de test.** Ces images sont des croquis pour la bêta, dessinés en SVG par l'agent
  du lot U1. Le cahier des charges exclut les images générées par IA de la version
  **finale** : avant le lancement public, un illustrateur ou une illustratrice les
  remplacera, dans le même format et la même boîte, sans changer le code.

## 6. Dans l'application

### 6.1 Installation

Une étape **« Ton compagnon »** s'insère après « Bienvenue » (ou « Ton parcours », lot P) et
avant « Ton » ; elle remplace le bloc « Ton compagnon » (personnage ou sobre) que l'étape
« Ton » contient aujourd'hui, et `ETAPES_INSTALLATION` (`app/src/logique/reglages.ts`)
gagne une étape :

- Phrase d'explication : « Ton compagnon, c'est toi qui suis le plan à la lettre. Il avance
  au rythme prévu et t'attend à chaque jalon. »
- Trois `CarteChoix` : Mira (image palier 1, titre), Rigel (image palier 1, titre), « Un
  simple cercle » (le repère sobre, « Des messages factuels, sans personnage »).
  *Dans `main` : des `CarteOption` avec la figure à droite, car `CarteChoix` n'a pas de
  place pour une image (choix à valider de la PR 17).*
- Champ facultatif « Son nom » (20 caractères au plus), prérempli avec le nom par défaut,
  masqué pour le cercle.

### 6.2 Réglages

Une section **« Compagnon »** : les trois mêmes choix et le nom. Changer de personnage ne
change ni la progression ni le palier ; l'image du nouveau personnage s'affiche au palier
déjà atteint.

### 6.3 Figure du compagnon

`FigureCompagnon` (dans `composants/Compagnon.tsx`) affiche :

- registre `personnage` : l'image du personnage choisi au palier courant, dans son
  médaillon ;
- registre `sobre` : le cercle actuel, inchangé.

Elle est utilisée partout où elle l'est déjà (Aujourd'hui, Carte, épreuve, bilans,
installation, et à travers `BlocCompagnon` et `EtatVide`) ; sa taille reste celle fixée par
le lot V.

### 6.4 Bilan de compétence

Quand un soleil fait changer de palier, l'écran du bilan montre la nouvelle image en grand
et la ligne du palier : « Mira a changé : + carnet d'étoiles. » Pas de changement de palier :
rien de plus. Le personnage ne recule jamais (règle du moteur).

### 6.5 Vocabulaire

Les mots « planète », « soleil » et « dernier soleil » écrits en dur sont remplacés par le
vocabulaire du paquet, avec les accords :

| Fichier | Exemples de textes concernés |
|---|---|
| `app/src/logique/galaxie.ts` | « Planète, étape 2 : … », « Soleil de l'objectif », « toutes les planètes sont allumées et tous les soleils brillent » |
| `app/src/logique/bilan.ts` | « Un soleil de plus : … », « Dernier soleil atteint : … » |
| `app/src/cartes/` (carte de bilan) | « Soleil atteint », « Dernier soleil atteint » |
| `app/src/app/(onglets)/galaxie.tsx` | La légende « Planète : une étape… Soleil : une compétence… » (le titre « Carte » ne change pas) |

Les noms internes du code (`Planete`, `soleils`, `pasSoleil`…) ne changent pas : seuls les
textes visibles passent par le paquet.

### 6.6 Le nom dans les phrases

Les phrases qui parlent du compagnon à la troisième personne utilisent son nom en registre
personnage : « Mira t'attend au jalon depuis 2 jours » au lieu de « Ton soi idéal t'attend
au jalon depuis 2 jours » (`app/src/logique/compagnon.ts`). « Soi idéal » reste dans
l'explication de l'installation. Les messages de la banque (`data/messages-fr.json`), écrits
à la première personne, ne changent pas. Le registre sobre ne nomme personne.

### 6.7 Sauvegarde

L'export ajoute un champ facultatif `compagnon` (`{ personnage, nom }`) au fichier, comme le
champ `catalogue` du lot P1 ; l'import le lit s'il est valide et l'ignore sinon. Les
sauvegardes plus anciennes se restaurent toujours, avec Mira par défaut.

## 7. Hors périmètre

- D'autres univers (archipel, montagne avec le ninja, forêt, ville) : après la V1 (F24). Le
  paquet les rend possibles ; aucun écran de choix d'univers en V1.
- Des expressions selon la situation (le compagnon attend, retard…) : elles passent par le
  message, pas par une image (cahier).
- Les animations.
- L'illustration professionnelle : avant le lancement public, devis au lot 4.

## 8. Lots

| Lot | Objet | Fichiers | Prérequis | En parallèle de |
|---|---|---|---|---|
| **U1** | Paquet d'univers et 10 croquis | `app/src/univers/` (nouveau), `app/src/theme/personnages.ts` (nouveau), `tests/app-univers.test.ts`, `docs/maquettes/personnages.png` (planche de revue) | — (peut démarrer tout de suite) | tout |
| **U2** | Branchement dans l'application | `composants/Compagnon.tsx`, `app/installation.tsx`, `app/reglages.tsx`, `composants/FormulaireReglages.tsx`, `app/(onglets)/galaxie.tsx`, `app/(onglets)/bilan.tsx`, la carte de bilan dans `app/src/cartes/`, `logique/galaxie.ts`, `logique/bilan.ts`, `logique/compagnon.ts`, `logique/sauvegarde.ts`, `app/src/compagnon-choisi.ts` (nouveau), tests | U1 fusionné **et planche validée par le propriétaire du projet** ; P1 fusionné | P2, P3 |

**Porte entre U1 et U2.** U1 rend une planche `docs/maquettes/personnages.png` : les 10
images à 160 px et à 48 px, sur le fond des trois jeux de couleurs. Le propriétaire du
projet la regarde et valide les croquis (ou demande des retouches) avant de lancer U2.

### Règles communes aux lots U

1. Lire cette spécification, la section de son lot, puis le code réel des fichiers touchés.
2. Ne modifier ni `src/` (le moteur) ni `data/` : le palier vient de `palierPersonnage`
   (par `apparenceCompagnon` de `logique/compagnon.ts`), les messages de la banque restent
   tels quels.
3. Les tests existants passent ; seuls les tests des textes changés par la section 6.5 et
   6.6 peuvent voir leurs attentes mises à jour, et chaque changement d'attente est listé
   dans le compte rendu.
4. Couleurs : celles du jeu de couleurs (`useTheme()`), sauf les palettes des personnages,
   dans `app/src/theme/personnages.ts`. Aucune autre couleur en dur (`tests/app-v6.test.ts`).
5. Données fictives seulement.
6. « Terminé » = `npm run verifier` vert à la racine, `npx tsc --noEmit` vert dans `app/`,
   bundle Android construit, compte rendu (fichiers touchés, écarts, choix à valider,
   contrôles exécutés, ce qui n'a pas été vérifié).
7. Ne pas pousser, fusionner ni déployer sans demande explicite.

### Prompts

Chaque prompt est autonome : le copier dans une session ouverte sur le dépôt Shuhari, sur une
branche neuve `lot-u<n>-<sujet>` créée depuis `main` à jour.

#### Clause commune (à coller en fin de chaque prompt)

```text
Lis docs/spec-univers.md en entier (en particulier la section 3, rappel du cahier des
charges, et ses garde-fous de propriété intellectuelle), puis le code réel des fichiers
que tu vas toucher. Ne modifie ni src/ ni data/. Couleurs : celles du jeu de couleurs
(useTheme()), sauf les palettes des personnages, rangées dans app/src/theme/personnages.ts ;
le mot « Galaxie » n'est jamais affiché (tests/app-v6.test.ts).
Données fictives seulement. Si un point est ambigu, choisis l'interprétation la plus
simple et liste-la comme « choix à valider ».

Terminé = npm run verifier vert à la racine ; npx tsc --noEmit vert dans app/ ; bundle
Android construit (cd app && npx expo export:embed --platform android --dev false
--entry-file index.ts --bundle-output /tmp/bundle.js ; la CLI Expo demande Node 24).
Compte rendu : fichiers touchés, écarts avec la spécification, choix à valider, contrôles
exécutés et leurs résultats, ce qui n'a pas pu être vérifié.
Ne pousse, ne fusionne et ne déploie rien sans demande explicite.
```

#### U1 — Paquet d'univers et croquis (peut démarrer tout de suite)

```text
Tu reprends le lot U1 du projet Shuhari : le paquet de l'univers galaxie et les 10 croquis
de Mira et Rigel (sections 3 à 5 de docs/spec-univers.md).

Crée app/src/univers/ et app/src/theme/personnages.ts : les types de la section 4,
l'univers galaxie (vocabulaire avec
genre, pluriel et élision ; Mira et Rigel avec titre, genre, nom par défaut), et pour
chaque personnage 5 images de palier, chacune avec sa ligne (« + carnet d'étoiles »)
d'après le tableau des paliers. Chaque palier garde les éléments du précédent et en ajoute
un. Style : aplats et formes simples, contour net, boîte de 120 × 120, accent violet pour
Mira et ambre pour Rigel, au plus trois autres couleurs par personnage ; contour et fond du
médaillon passés en paramètre (couleurs « texte » et « surfaceAlt » du jeu de couleurs).
Respecte à la lettre les garde-fous de propriété intellectuelle de la section 3.

N'utilise ces fichiers dans aucun écran : U2 s'en chargera. Ajoute
tests/app-univers.test.ts : 2 personnages × 5 paliers, une ligne non vide par palier,
chaque image fait 20 Ko au plus, le vocabulaire a toutes ses formes ; tests/app-v6.test.ts
reste vert (aucune couleur hors de app/src/theme/, aucun « Galaxie » affiché).

Rends la planche docs/maquettes/personnages.png (Chromium et Playwright sont installés) :
les 10 images à 160 px et à 48 px, sur le fond de chacun des trois jeux de couleurs
(section 4.2 de docs/spec-visuel.md), avec le nom et le palier sous chaque image. Le
propriétaire du projet la validera avant U2.
```
(+ clause commune)

#### U2 — Branchement dans l'application (après U1 validé et P1)

```text
Tu reprends le lot U2 du projet Shuhari : brancher l'univers galaxie et les personnages
dans l'application (section 6 de docs/spec-univers.md). Les lots V, U1 et P1 sont
fusionnés dans main.

Crée app/src/compagnon-choisi.ts : lecture et écriture de la clé « shuhari.compagnon »
(section 4), valeur absente ou illisible = Mira et son nom par défaut, nom validé (1 à 20
caractères, vide = défaut). Installation : étape « Ton compagnon » (6.1), avec les
composants du lot V ; elle remplace le bloc « Ton compagnon » de l'étape « Ton ». Réglages : section
« Compagnon » (6.2). FigureCompagnon : l'image du personnage au palier, le cercle en
registre sobre (6.3). Bilan : nouvelle image et ligne du palier quand il change (6.4).
Vocabulaire : les textes visibles de la section 6.5 passent par le paquet, avec les accords.
Nom dans les phrases à la troisième personne (6.6). Sauvegarde : champ « compagnon »
facultatif (6.7), les anciennes sauvegardes se restaurent toujours.

Tests : préférences absentes, illisibles, valides ; changer de personnage ne change ni le
journal ni le palier ; la description accessible contient le nom choisi et le palier ; les
textes de la galaxie et des bilans viennent du vocabulaire ; une sauvegarde sans champ
compagnon se restaure. Liste dans le compte rendu chaque test dont l'attente a changé et
pourquoi (seulement pour les textes des sections 6.5 et 6.6).
```
(+ clause commune)

## 9. Décisions ouvertes

| N° | Question | Recommandation |
|---|---|---|
| U-D1 | Croquis de test dessinés par l'agent U1 en SVG | **Oui pour la bêta** ; ils sont remplacés par une illustration professionnelle avant le lancement public, comme le prévoit le cahier. |
| U-D2 | Le nom du compagnon dans les phrases à la troisième personne | **Oui** (« Mira t'attend au jalon ») ; « soi idéal » reste dans l'explication. |
| U-D3 | Personnage par défaut quand rien n'est choisi | **Mira**. |
| U-D4 | Choix du compagnon à l'installation (une étape de plus) | **Oui**, comme le prévoit le cahier ; l'étape « Ton » perd en échange le choix personnage/sobre. |
