# Spécification de simplification — lot S

- Établie le 17 décembre 2026, après l'essai de l'APK `apk-5464192` sur téléphone
- Demande du propriétaire : « une simplification globale, intuitive, pas trop chargée, avec
  les informations nécessaires ». L'application tourne autour de la carte : on touche la zone
  où l'on se trouve, elle brille, et on dit si la séance du jour est faite ou non.
- Maquettes : [`maquettes/simplification.png`](maquettes/simplification.png) (sources SVG dans
  [`maquettes/simplification/`](maquettes/simplification/), générées par
  `outils/maquettes/simplification.mjs`)
- Statut : **validée** par le propriétaire le 17 décembre 2026 (« Oui, code-la »), **livrée**
  (lots S1 à S4 en une branche, voir § 10)

Ce lot change l'organisation des écrans et quelques textes. Il ne change ni le moteur (`src/`),
ni les données (`data/`), ni les règles du parcours. Aucune fonction ne disparaît : chacune
garde un chemin, souvent plus court.

---

## 1. Ce qui ne va pas aujourd'hui

Relevé sur les captures du 17 décembre (onglets Aujourd'hui, Carte, Bilans) :

| Constat | Exemple |
|---|---|
| Trois onglets pour une seule question (« qu'est-ce que je fais aujourd'hui ? ») | Aujourd'hui, Carte et Bilans montrent chacun une partie de la réponse |
| La même étape porte deux noms selon l'écran | « Premiers pas dans le navigateur » (la séance) sur Aujourd'hui, « Installer Python et lancer un programme » (l'étape) sur Carte |
| Cinq compteurs différents | palier 1 sur 5, soleil 0 sur 5, étape 1 sur 12, séance 0 sur 43, jalon 0 sur 12 |
| Ton mélangé | « Vous avancez ensemble. » à côté du tutoiement ; message du compagnon sans majuscule |
| La carte n'est qu'une image | On ne peut rien y faire : l'action est sur un autre onglet |

## 2. Principes

1. **Un seul écran principal : la carte.** Plus de barre d'onglets.
2. **Une seule action du jour, sur la carte.** La zone où l'on se trouve brille. La toucher
   ouvre la séance du jour avec deux réponses : « C'est fait » et « Pas aujourd'hui ».
3. **Un seul compteur** sur l'écran principal : « Séance 3 sur 43 », avec sa barre. La carte
   montre le reste (étapes faites, compétences allumées) sans chiffre.
4. **Un seul nom par chose.** La planète, c'est l'étape. La feuille du jour parle de la
   séance, sous le surtitre « Séance du jour » : on ne voit jamais les deux titres côte à côte
   sans leur rôle.
5. **Le reste dans un menu.** Mon parcours (bilans), Je bloque, Réglages, Sauvegarde, Changer
   de parcours, Comment lire la carte.
6. **Tutoiement partout**, phrases commençant par une majuscule.

## 3. L'écran principal : la carte (maquette 1)

De haut en bas, rien d'autre :

- **En haut** : le compteur unique « Séance 3 sur 43 » et sa barre fine ; à droite, le
  bouton rond du menu.
- **La carte**, plein écran, ouverte sur la zone du jour (comme aujourd'hui au chargement).
- **La zone du jour brille** : halo `lueur` qui pulse doucement (respire en 2 s ; immobile si
  l'option système « Réduire les animations » est active). Sa zone à toucher est agrandie
  (64 × 64 au moins).
- **Le compagnon** se tient à côté, avec une bulle courte : la phrase de situation actuelle
  (« Mira et toi avancez ensemble. », « Mira a 2 séances d'avance sur toi. »…). En registre
  sobre, le cercle, et la phrase neutre.
- **Une étiquette « Touche ta planète »** sous la zone du jour, tant que la séance du jour
  n'est ni faite ni reportée. Ensuite elle disparaît et le halo cesse de pulser (il reste
  allumé, immobile).

Quelle zone brille (la première qui s'applique) :

| Situation | Zone du jour |
|---|---|
| Évaluation finale à passer, ou parcours terminé | Le dernier soleil (l'objectif) |
| Épreuve due | La planète en cours (l'étape dont le jalon attend) |
| Sinon | La planète en cours |

## 4. Toucher la zone du jour : la feuille du jour (maquette 2)

Une feuille monte du bas. Son contenu suit la même priorité que l'ancienne carte principale :

| Situation | Surtitre | Titre | Réponses |
|---|---|---|---|
| Évaluation finale disponible | « Évaluation finale » | nombre de questions | « Commencer » |
| Parcours terminé | « Parcours terminé » | l'objectif | « Voir mon bilan » |
| Épreuve due | « Épreuve · jalon 2 » | titre de l'épreuve, critère en une ligne | « Passer l'épreuve » (ou « Retenter ») |
| Sinon | « Séance du jour · 30 min » | titre de la séance | « C'est fait » · « Pas aujourd'hui » |

Pour une séance, sous le titre : le lien « Ouvrir la ressource ». Sous les deux boutons, deux
liens : « + Ce que je retiens » (déplie le champ de note facultatif, à remplir avant « C'est
fait ») et « Je bloque ».

- **« C'est fait »** déclare la séance (même action que « J'ai avancé »), ferme la feuille ; la
  planète se remplit sur la carte et la bulle du compagnon dit « Séance notée. ».
- **« Pas aujourd'hui »** n'écrit rien dans le parcours (comme le bouton « Demain » de la
  notification) : la feuille se ferme, la bulle dit « À demain. » et l'étiquette disparaît
  jusqu'au lendemain. Le jour reporté est gardé dans le stockage de l'application (une clé à
  part, hors du parcours et de la sauvegarde).

**Au plus deux lignes « à savoir »**, en bas de la feuille, chacune avec son lien :

1. Les révisions dues : « 2 notions à réviser » · « Réviser ».
2. Une seule des suivantes, dans cet ordre (règles inchangées, lots A4, A7, A2) : le plan qui
   glisse (« Revoir le plan »), un nouveau bilan de compétence (« Voir le bilan »),
   l'évaluation de départ facultative (« Faire l'évaluation »).

Ces lignes n'existent nulle part ailleurs sur l'écran principal : elles ne chargent pas la
carte. Exception : quand l'une d'elles existe et que la feuille est fermée, un point `lueur`
s'allume sur l'étiquette ou, une fois la séance faite, à côté de la zone du jour, pour dire
« il y a quelque chose ».

## 5. Toucher un autre astre (maquette 3)

Une feuille plus petite, en lecture seule :

| Astre | Surtitre | Titre | Lignes |
|---|---|---|---|
| Planète faite | « Étape 2 · faite » | titre de l'étape | « Jalon validé. » |
| Planète à venir | « Étape 4 · à venir » | titre de l'étape | « 5 séances. » |
| Soleil à venir ou en cours | « Compétence · à venir » | titre | « 3 étapes à parcourir. » ou « 1 étape validée sur 3. » |
| Soleil allumé | « Compétence acquise » | titre | bouton « Voir le bilan » |
| Objectif | « Ton objectif » | l'objectif | une ligne d'état |

La date des jalons ne s'affiche plus ici (elle reste dans Mon parcours).

## 6. Le menu (maquette 4)

Un écran empilé « Menu », ouvert par le bouton rond, avec une ligne par entrée :

1. **Mon parcours** — l'ancien onglet Bilans, allégé (section 7).
2. **Je bloque** — inchangé (Revoir, Essayer autre chose, Adapter le plan → Revoir le plan).
3. **Comment lire la carte** — la légende actuelle, dans une feuille du bas.
4. **Réglages** — Couleurs, Compagnon, Messages, Autorisations, Recommencer (l'écran actuel
   sans sa section « Plus »).
5. **Sauvegarde** — inchangée.
6. **Changer de parcours** — inchangé.

## 7. Mon parcours (ancien onglet Bilans)

- En tête : la figure du compagnon et **deux lignes au plus** : « 3 séances sur 43 » et
  « Arrivée prévue le 13 avril ». Le palier, le nombre de jalons et les séances du compagnon
  disparaissent de cet écran.
- Le message du jour du compagnon (moteur, A6), en citation, avec une majuscule.
- La liste des compétences, comme aujourd'hui ; une compétence acquise ouvre son bilan.
- Le bilan final et l'évaluation finale en tête quand le parcours est terminé, comme
  aujourd'hui.

## 8. Textes

| Avant | Après |
|---|---|
| « Vous avancez ensemble. » | « Mira et toi avancez ensemble. » (nom du compagnon ; en registre sobre : « Tu es dans le rythme prévu. ») |
| message du compagnon commençant par une minuscule | première lettre en majuscule à l'affichage (le texte du moteur ne change pas) |
| « J'ai avancé » | « C'est fait » |
| « 0 soleil allumé sur 5 · étape 1 sur 12 » | supprimé (la carte le montre) |
| « Palier 1 sur 5 », « 0 pour Rigel », « 0 jalon validé sur 12 » | supprimés de Mon parcours |

## 9. Ce qui ne change pas

Les routes `/revision`, `/replanifier?option=…`, `/epreuve`, `/evaluation`, `/bloque`,
`/sauvegarde`, `/reglages`, `/changer-parcours`, `/installation`, `/creer-plan` ; les
notifications et leurs boutons ; l'installation ; les trois jeux de couleurs ; les écrans
d'épreuve, d'évaluation, de révision et de revue du plan. `/galaxie` redirige vers `/` et
`/bilan` devient l'écran empilé « Mon parcours » (mêmes paramètres `?competence=` et
`?final=1`), pour que les liens existants continuent de marcher.

## 10. Lots

Le critère reste le fichier touché.

| Lot | Objet | Fichiers | Prérequis | En parallèle de |
|---|---|---|---|---|
| **S1** | Fondations : logique pure de l'accueil, navigation sans onglets, textes | nouveau `app/src/logique/accueil.ts` (zone du jour, contenu des feuilles, compteur, lignes « à savoir », jour reporté) ; `app/src/app/_layout.tsx`, `(onglets)/` supprimé, `index.tsx` (assemble la carte et la feuille, composants vides à remplir), `galaxie.tsx` (redirection), `bilan.tsx` déplacé, `menu.tsx` créé vide ; `parcours.ts` (phrase « ensemble ») ; tests qui imposaient les onglets | — | **seul** |
| **S2** | La carte qui brille : halo qui pulse, zone agrandie, bulle du compagnon, étiquette, point « à savoir » | `composants/Galaxie.tsx`, nouveau `composants/CarteAccueil.tsx`, `logique/carteEtBilans.ts` (habillage) | S1 | S3, S4 |
| **S3** | Les feuilles : feuille du jour (« C'est fait », « Pas aujourd'hui », note, lignes à savoir) et feuille d'un autre astre | nouveaux `composants/FeuilleDuJour.tsx`, `composants/FeuilleAstre.tsx` ; `app/src/cartes/` retiré à la fin | S1 | S2, S4 |
| **S4** | Menu et Mon parcours | `app/src/app/menu.tsx`, `app/src/app/bilan.tsx`, `app/src/app/reglages.tsx` (section « Plus » retirée), `menu.ts` | S1 | S2, S3 |
| **S5** | Intégration : nettoyage, documentation, APK de test | ce qui reste ; `docs/` | S2 à S4 | **seul** |

Ordre : **S1 → (S2, S3, S4 en parallèle) → S5.**

Règles communes : couleurs, tailles et espacements par le jeu de couleurs (`useTheme()`),
comme au lot V ; adapter les tests qui imposaient l'ancienne structure plutôt que garder
celle-ci pour eux ; « Terminé » = `npm run verifier` vert, `npx tsc --noEmit` vert dans `app/`,
bundle Android construit ; le rendu sur téléphone est vérifié par le propriétaire.

## 10 bis. Correction après l'essai sur téléphone (17 décembre 2026)

Capture du propriétaire sur un écran de 720 × 1600 (APK `apk-4e84ce0`) : la bulle du compagnon
passait sous l'en-tête quand la zone du jour est la première planète, l'étiquette « Touche ta
planète » tombait à côté de la planète suivante, et les soleils ressemblaient trop aux planètes.

- **Rien ne flotte plus sur la carte.** La phrase du compagnon, l'invitation « Touche ta
  planète » (tant que la séance attend) et le point « à savoir » sont dans un bandeau en bas de
  l'écran, avec la petite figure du compagnon (`composants/BandeauCompagnon.tsx`). Toucher le
  bandeau ouvre la feuille du jour, comme toucher la zone qui brille. Un essai de placement
  automatique de la bulle autour du compagnon a été écarté : sur les passages serrés (deux
  planètes, un soleil et son nom à moins de 100 points), aucune place ne restait libre.
- **Les soleils sont des compétences, et cela se voit.** Rayon 24 (30 pour l'objectif) contre 10
  pour une planète, douze rayons tout autour, contour `lueur` dans tous les états, et le nom de
  la compétence écrit à côté, sur deux lignes au plus, du côté où il y a le plus de place
  (`libellesSoleils` dans `logique/galaxie.ts`). Les planètes restent petites et sans nom.
  La carte se construit à partir du plan : nombre de compétences et d'étapes suivent le plan
  (Python, exemples, plan de l'IA) ; `tests/app-soleils.test.ts` vérifie les noms sur quatre
  formes de plan.
- **En-tête** : « Séance x sur y » au-dessus de la barre, aligné à gauche, en face du menu.

## 11. Décisions à valider

| N° | Question | Proposition |
|---|---|---|
| S-D1 | Le compteur unique compte-t-il les séances ou les étapes ? | Les séances (« Séance 3 sur 43 ») : il bouge à chaque « C'est fait » |
| S-D2 | « Pas aujourd'hui » écrit-il quelque chose dans le parcours ? | Non, comme « Demain » dans la notification ; seul l'écran s'en souvient jusqu'au lendemain |
| S-D3 | Le halo pulse-t-il ? | Oui, doucement, tant que la séance du jour attend ; immobile après |
| S-D4 | L'évaluation de départ facultative | Une ligne « à savoir » dans la feuille du jour, plus de carte sur l'écran principal |
