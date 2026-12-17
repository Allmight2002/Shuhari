# Shu, Ha, Ri dans tout le parcours — proposition

> Statut : **proposée** le 17 décembre 2026, **non intégrée**. Le propriétaire a demandé une
> proposition avec maquettes, sans l'intégrer pour l'instant : rien n'est codé, rien n'est
> fusionné, aucun APK.
>
> Maquettes : [`docs/maquettes/shuhari.png`](maquettes/shuhari.png) (sources SVG dans
> [`maquettes/shuhari/`](maquettes/shuhari/), générées par `outils/maquettes/shuhari.mjs`).
>
> Cohérence : reste dans le cadre des lots S ([`spec-simplification.md`](spec-simplification.md) :
> une carte, une action du jour, un compteur), N ([`spec-notifications.md`](spec-notifications.md) :
> trois notifications au plus, le score adapte sans punir), R
> ([`spec-ressources-et-profil.md`](spec-ressources-et-profil.md) : deux parcours, profil mesuré)
> et U ([`spec-univers.md`](spec-univers.md) : paliers du compagnon). Le moteur (`src/`) et les
> données (`data/`) ne changent pas.

## 1. La demande

L'application s'appelle Shuhari, mais les trois mots n'apparaissent aujourd'hui que dans les
lectures conseillées. Le propriétaire veut que Shu, Ha, Ri structurent le fonctionnement de
l'application (fil du 17 décembre, 16:11).

Les trois temps viennent des arts martiaux japonais :

| Temps | Kanji | Sens | Dans Shuhari |
|---|---|---|---|
| **Shu** | 守 | protéger, obéir : suivre la forme telle qu'on l'enseigne | **Suivre** le plan, séance après séance |
| **Ha** | 破 | briser : comprendre assez pour s'écarter de la forme | **Adapter** les séances à soi |
| **Ri** | 離 | se détacher : la forme est devenue la sienne | **Créer** : choisir ce qu'on travaille, transmettre |

## 2. Ce qui existe

- **Lectures conseillées** (`app/src/logique/lectures.ts`, `niveauActuel`) : trois groupes
  « Shu · Pour commencer », « Ha · Pour approfondir », « Ri · Pour aller plus loin ». Le groupe
  de la personne porte « Ton niveau » : Shu tant que moins d'un tiers des compétences du
  parcours sont validées, Ha jusqu'aux deux tiers, Ri ensuite.
- **Compétences validées dans l'ordre** (`mesParcours.ts`, `competencesValidees`) : une
  compétence est validée quand les jalons de toutes ses étapes le sont, en cumulant depuis la
  première. On ne valide donc jamais la compétence 3 avant la 2.
- **Paliers du compagnon** (lot U) : 5 apparences selon la part des soleils atteints ; le
  nouveau palier apparaît dans le bilan de compétence.
- **Plan par l'IA** (Worker Cloudflare et DeepSeek, `ia/`, prompt `outils/plan/prompt.md`) :
  2 à 5 compétences, des séances au titre concret ; rien ne parle des trois temps.

## 3. Principes

1. **Les trois temps sont ceux d'un parcours, pas d'une personne.** On peut être Ri en Python
   et Shu en course à pied. Tout nouveau parcours commence en Shu.
2. **Un seul calcul**, déjà en place pour les lectures, sert partout : carte, en-tête, feuille
   du jour, Mon parcours, profil, rappels.
3. **Chaque temps change quelque chose de concret**, pas seulement une étiquette : ce qu'on
   peut faire de la séance du jour (section 6).
4. **Rien de plus à l'écran principal** : pas de nouveau bouton sur la carte, pas de nouveau
   compteur. Les zones sont un fond discret ; le temps s'ajoute en un mot au compteur existant.
5. **Le temps ne recule jamais**, comme le palier du compagnon.
6. **Le moteur ne change pas** : une séance « à ma façon » ou choisie en Ri se déclare comme
   aujourd'hui ; ce qui a changé est gardé par l'application, à côté.

## 4. Le découpage

### 4.1 La règle

Les compétences d'un parcours, dans l'ordre du plan, sont réparties en trois zones :

```
zone(i) = Shu si 3·i < n, Ha si 3·i < 2·n, sinon Ri      (i = 0 pour la première compétence)
```

C'est exactement la règle des lectures vue sous un autre angle : quand la personne a validé
`i` compétences, elle travaille sur la compétence `i`, et `zone(i)` donne le même résultat que
« moins d'un tiers validé → Shu, moins de deux tiers → Ha, sinon Ri ». Une fois toutes les
compétences validées (objectif atteint), le temps est Ri.

| Compétences | Shu | Ha | Ri |
|---|---|---|---|
| 3 | 1re | 2e | 3e |
| 4 (plan Python d'exemple) | 1re, 2e | 3e | 4e |
| 5 | 1re, 2e | 3e, 4e | 5e |
| 2 | 1re | 2e | seulement l'objectif atteint |
| 1 | la seule | — | seulement l'objectif atteint |

### 4.2 Pas de nouveau champ dans le plan

Le découpage se calcule ; le format « shuhari-plan » ne change pas. Pour que les plans courts
aient aussi leurs trois temps, le prompt de l'IA passe de « 2 à 5 compétences » à « 3 à 5 »
(SHR-D10). Un plan importé à une ou deux compétences reste valable : Ri n'y arrive qu'à la fin.

### 4.3 Le temps atteint

`tempsActuel(parcours)` remplace `niveauActuel` (même résultat) et devient la seule source.
Le temps le plus haut atteint est gardé avec le parcours (`tempsAtteint`) : si « Revoir le
plan » réécrit la suite avec un autre nombre de compétences, le temps affiché est le plus haut
des deux, jamais plus bas.

## 5. Ce qu'on voit

### 5.1 La carte (maquette 1)

- **Trois zones en fond**, dans le sens de la route (étape 1 en haut, objectif en bas) : un
  voile très léger sur chaque zone, une ligne pointillée entre deux zones, et à gauche, en haut
  de chaque zone, le kanji, le nom et le verbe : « 守 Shu · Suivre », « 破 Ha · Adapter »,
  « 離 Ri · Créer ». La zone en cours est un peu plus claire, les autres restent à demi éteintes.
- Rien d'autre ne change : planètes, soleils, halo du jour, bandeau du compagnon.
- **En-tête** : « Shu · Séance 3 sur 43 ». Avec deux parcours, chaque pastille porte le sien :
  « Ha · Séance 9/20 ».
- « Comment lire la carte » gagne une ligne : « Les trois zones sont les trois temps de ton
  parcours : Shu, suivre le plan ; Ha, l'adapter ; Ri, créer à ta façon. »

### 5.2 Le passage d'un temps à l'autre (maquette 2)

Le passage se fête **dans le bilan de compétence** qui le déclenche, pas sur un écran de plus :
c'est déjà là que le compagnon change de palier, et la personne vient de valider une
compétence. Trois célébrations à la suite (bilan, palier, temps) seraient trop.

Quand la compétence validée fait changer de temps, le haut du bilan devient :

- le kanji en grand dans un cercle `lueur`, puis « Tu entres dans Ha » ;
- deux lignes : ce que le temps veut dire pour la personne ;
- « Ce qui change », trois puces au plus (section 6) ;
- le changement de palier du compagnon, s'il y en a un, comme aujourd'hui ;
- « Continuer ».

Textes :

| Passage | Titre | Deux lignes |
|---|---|---|
| Shu → Ha | « Tu entres dans Ha » | « Tu as suivi les bases comme prévu. Maintenant, tu peux les adapter à toi. » |
| Ha → Ri | « Tu entres dans Ri » | « Tu sais faire. Le plan devient une idée : c'est toi qui choisis ce que tu travailles. » |
| Ri, objectif atteint | (bilan final, inchangé) + « 離 Ri atteint » | « Ce parcours est à toi. Tu peux le transmettre ou en commencer un autre. » |

Si les deux passages tombent sur la même compétence (plan à deux compétences, par exemple),
seul le plus haut est montré.

Le jour du passage, le bandeau du compagnon dit « Premier jour de Ha. » au lieu de la phrase de
situation.

### 5.3 Mon parcours (maquette 5)

- Sous l'en-tête (deux lignes, inchangé) : **« Les trois temps »**, trois segments de barre
  avec le kanji, le nom et l'état (« Fait », « Tu es ici », « À venir »).
- La liste des compétences est rangée en trois groupes, « Shu · Suivre », « Ha · Adapter »,
  « Ri · Créer ». Sous une compétence de Ha ou de Ri, une ligne discrète compte ce qui a été
  fait à sa façon (« 3 séances faites à ta façon »), sans jugement ni objectif à atteindre.
- Sous le dernier groupe : « Ton objectif : … ».

### 5.4 Ce que Shuhari sait de toi (maquette 6)

Une section **« Où tu en es, par parcours »** en tête : une ligne par parcours, en cours ou
terminé, avec le kanji de son temps et une date (« Ha depuis le 9 décembre · en cours »,
« Ri atteint · terminé en novembre 2026 »). Une phrase : « Chaque parcours a ses trois temps.
Commencer un nouvel art, c'est toujours repartir de Shu. » Le reste de l'écran (acquis, rythme,
parcours gardés) ne change pas.

Pas de niveau global « tu es Ha » pour la personne entière : ce serait une note sur elle, et le
principe 5 du lot R dit que le profil ne contient que ce qui a été mesuré, parcours par parcours.

## 6. Ce que chaque temps change

| | Shu · Suivre | Ha · Adapter | Ri · Créer |
|---|---|---|---|
| **Feuille du jour** | « C'est fait » · « Pas aujourd'hui » (inchangé) | « C'est fait », puis « À ma façon » · « Pas aujourd'hui » (maquette 3) | Le titre de la séance devient une **idée du plan** ; un champ « Ce que je fais aujourd'hui » (maquette 4) |
| **Surtitre** | « Séance du jour · 30 min » | « Ha · Séance du jour · 30 min » | « Ri · Ta séance · 30 min » |
| **Rappel du soir** (titre seulement) | « Ta séance de 18 h · 30 min » (inchangé) | « Ta séance de 18 h, comme prévu ou à ta façon » | « 18 h : qu'est-ce que tu travailles ce soir ? » |
| **Bandeau du compagnon** | phrases de situation actuelles | idem | « Tu ouvres la voie, Mira suit. » quand tu es dans le rythme |
| **Je bloque** | Alléger, revoir le plan, une lecture | idem | idem, plus « Reprendre l'idée du plan » si le champ est vide |
| **Lectures** | « Ton niveau » sur Shu | sur Ha | sur Ri (même règle qu'aujourd'hui) |

### 6.1 Ha : « À ma façon » (maquette 3)

Un troisième choix dans la feuille du jour, qui déplie un petit cadre :

- « Comment l'as-tu faite ? » : **Plus courte** (la moitié de la durée, arrondie à 5 min) ou
  **Autrement** ;
- un champ facultatif « Ce que j'ai changé » ;
- « Compte comme une séance faite. » puis le bouton de validation.

Pour le moteur, c'est la même déclaration que « C'est fait ». L'application garde à côté,
avec le parcours : le numéro de la séance, la façon (`courte` ou `autrement`) et le texte
éventuel. Ce texte reste sur le téléphone, comme « Ce que je retiens », et ne part jamais chez
l'IA. Le lot N fait déjà la même chose quand le score d'humeur raccourcit une séance : les deux
se rejoignent (une séance raccourcie par le score est notée `courte`).

« À ma façon » n'existe pas en Shu : en Shu, on apprend la forme telle qu'elle est donnée.
« Pas aujourd'hui » et « Je bloque » restent disponibles dans les trois temps.

### 6.2 Ri : la séance devient une idée (maquette 4)

- Le titre devient « Aujourd'hui, tu choisis ce que tu travailles. » ; la séance du plan
  s'affiche en dessous dans un cadre « Idée du plan ».
- Un champ « Ce que je fais aujourd'hui… » (une ligne, facultatif). Vide, « C'est fait » vaut
  pour l'idée du plan.
- Pour le moteur, rien ne change : la séance du plan est déclarée, le compteur avance, les
  épreuves et les dates restent celles du plan. La personne garde le cadre ; elle choisit le
  contenu.

### 6.3 Transmettre, en Ri

« Transmettre » n'est pas un bouton : c'est le contenu des dernières séances et épreuves, écrit
par l'IA (section 7). Exemple : une épreuve « production » de la dernière étape, « Explique à
quelqu'un comment écrire une boucle, et fais-lui en écrire une ». La personne la juge elle-même
face au critère, comme les autres épreuves « production » et « mesure ».

## 7. Les plans écrits par l'IA

Le Worker et le format de réponse ne changent pas ; seul le prompt (`outils/plan/prompt.md`,
régénéré dans `ia/modele-prompt.ts`) gagne une règle et en modifie une :

- Règle 1 : « 3 à 5 compétences » au lieu de « 2 à 5 ».
- Nouvelle règle 17, **les trois temps** : « Les compétences sont rangées en trois temps,
  dans l'ordre : le premier tiers est **Shu** (suivre : séances guidées, une seule façon de
  faire, consignes précises), le deuxième **Ha** (adapter : séances qui proposent une variante
  ou demandent de comparer deux façons), le dernier **Ri** (créer : séances ouvertes, dont le
  titre est une idée que la personne peut remplacer, et une épreuve finale où elle produit
  quelque chose à elle ou explique ce qu'elle sait à quelqu'un). »

Historique (lot R) : les compétences déjà validées dans un autre parcours **raccourcissent le
Shu** du nouveau plan (moins d'étapes sur ce qui est su), mais ne le suppriment pas : le
nouveau parcours commence en Shu (SHR-D9). Rien de ce qui part chez l'IA ne change : pas de
temps, pas de texte « à ma façon ».

Lectures : la recherche `/lectures` classe déjà par `shu`, `ha`, `ri` ; rien ne change.

## 8. Deux parcours en parallèle

- Chaque parcours a son temps, calculé sur ses propres compétences.
- Les pastilles de la carte portent chacune le leur (« Shu · Algèbre », « Ha · Courir 5 km »).
- Les rappels du soir prennent le ton du temps de leur parcours.
- Le compagnon reste unique (R-D8) ; son palier suit le parcours affiché, comme aujourd'hui.
  Le temps ne change ni son apparence ni son palier : ce sont deux échelles distinctes (le
  palier suit les soleils, le temps suit les tiers).

## 9. Ce qui ne change pas

Le moteur, le format du plan, les données, le compteur de séances, les épreuves, la
révision, les notifications du matin et de l'après-midi, le plafond de trois notifications,
la sauvegarde (elle gagne seulement `tempsAtteint` et la liste « à ma façon », champs
facultatifs ; un fichier ancien reste lisible).

## 10. Lots, pour plus tard

À ne lancer qu'après accord du propriétaire. Le critère reste le fichier touché.

| Lot | Objet | Fichiers principaux | Prérequis |
|---|---|---|---|
| **SH1** | Logique : `tempsActuel`, `zone(i)`, `tempsAtteint`, séances « à ma façon », textes | nouveau `app/src/logique/temps.ts` ; `lectures.ts` (appelle `tempsActuel`) ; `parcours.ts`, `stockage.ts`, sauvegarde ; tests | — |
| **SH2** | Carte : zones, en-tête, pastilles, ligne de légende | `composants/Galaxie.tsx`, `CarteAccueil.tsx`, `logique/carteEtBilans.ts`, `logique/galaxie.ts` | SH1 |
| **SH3** | Feuille du jour Ha et Ri, bandeau | `composants/FeuilleDuJour.tsx`, `BandeauCompagnon.tsx`, `logique/accueil.ts` | SH1 |
| **SH4** | Bilan (passage), Mon parcours, profil | `app/bilan.tsx`, `app/profil.tsx`, `logique/bilan.ts`, `logique/mesParcours.ts` | SH1 |
| **SH5** | Rappels du soir selon le temps | `notifications.ts` (titres seulement) | SH1 |
| **SH6** | Prompt de l'IA (règles 1 et 17), régénération du modèle | `outils/plan/prompt.md`, `ia/modele-prompt.ts`, tests du prompt | — |
| **SH7** | Intégration, contrôles, APK de test | `docs/` | SH2 à SH6 |

Ordre : SH1, puis SH2 à SH5 en parallèle, SH6 à tout moment, SH7 seul.

## 11. Décisions à trancher

| N° | Question | Proposition |
|---|---|---|
| SHR-D1 | Comment découper un parcours en trois temps ? | **Par tiers des compétences, calculé** (même règle que les lectures), sans nouveau champ dans le plan |
| SHR-D2 | Le temps peut-il reculer (plan revu, épreuve ratée) ? | **Non**, le plus haut atteint est gardé |
| SHR-D3 | Où fêter le passage ? | **Dans le bilan de compétence** qui le déclenche, pas sur un écran de plus |
| SHR-D4 | Ce que Ha débloque | **« À ma façon »** dans la feuille du jour (plus courte ou autrement), qui compte comme séance faite |
| SHR-D5 | Ce que Ri change | **La séance du plan devient une idée**, la personne écrit ce qu'elle fait ; le moteur, le compteur et les épreuves restent ceux du plan |
| SHR-D6 | Afficher les kanji 守 破 離 ? | **Oui**, discrets sur la carte, en grand au passage, dans le profil ; jamais seuls, toujours avec le nom et le verbe |
| SHR-D7 | Le ton des rappels change-t-il selon le temps ? | **Oui, le titre du rappel du soir seulement** ; corps, boutons et autres notifications inchangés |
| SHR-D8 | Le temps dans l'en-tête ? | **Oui**, un mot devant le compteur : « Shu · Séance 3 sur 43 » |
| SHR-D9 | Un nouveau parcours peut-il commencer en Ha s'il prolonge un parcours terminé ? | **Non, toujours Shu** ; l'historique raccourcit le Shu du plan, sans le supprimer |
| SHR-D10 | Plans de l'IA | **3 à 5 compétences** (au lieu de 2 à 5) et règle 17 sur les trois temps dans le prompt |
