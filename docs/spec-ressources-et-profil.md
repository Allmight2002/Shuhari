# Lectures conseillées et profil entre parcours — lot R

> Statut : **proposée** le 17 décembre 2026, en attente de la validation du propriétaire
> (décisions R-D1 à R-D10, section 9). Rien n'est codé.
>
> Maquettes : [`docs/maquettes/ressources-et-profil.png`](maquettes/ressources-et-profil.png)
> (outil `outils/maquettes/ressources-et-profil.mjs`).
>
> Cohérence : le lot N ([`spec-notifications.md`](spec-notifications.md), PR 28, non fusionnée)
> ajoute le prénom (`shuhari.profil`) et un plafond de trois notifications par jour. Ce lot ne
> modifie pas ses règles ; la section 6.6 dit seulement comment elles s'appliquent à deux
> parcours.

## 1. Ce que le propriétaire demande

Deux changements, dans ses mots (fil du 17 décembre, 15:14 et 15:15) :

1. **Ressources.** Le lien « Ouvrir la ressource » de la feuille du jour fait de Shuhari une
   formation, alors que Shuhari construit des habitudes. À la place : une liste à part de
   livres, vidéos et documentaires conseillés, classés selon la maîtrise et la difficulté. La
   personne y prend un titre pour ses lectures, et l'application ne suit pas ce qu'elle en fait.
2. **Plusieurs parcours.** Une personne peut tenir **deux parcours au plus en même temps**.
   Quand un parcours se termine, un autre peut commencer. Ce que la personne a déjà fait sert à
   préparer le parcours suivant, pour éviter de refaire ce qu'elle sait et pour personnaliser.

Contrainte ajoutée : **aucun titre inventé**. Un livre ou une vidéo n'apparaît que si une
source extérieure a confirmé qu'il existe.

## 2. Ce qui existe aujourd'hui

- **Feuille du jour** (`app/src/composants/FeuilleDuJour.tsx`, ligne 69) : sous le titre de la
  séance, « Ouvrir la ressource » ouvre l'adresse de l'entrée du catalogue citée par la séance
  (`parcours.ts`, `prochaineSeance.url`).
- **« Je bloque »** (`app/src/logique/bloque.ts`, `app/src/app/bloque.tsx`) : propose de revoir
  la ressource de la séance et d'autres ressources du catalogue sur les mêmes notions.
- **Le moteur exige un catalogue** : chaque séance cite l'identifiant d'une entrée du catalogue
  (`src/types.ts`, `Seance.ressource` ; contrôlé par `src/validation.ts`). Le moteur est gelé
  (`spec-plan-importe.md` § 9).
- **Plan écrit par l'IA** : DeepSeek écrit le plan **et** le catalogue, avec des adresses que
  personne n'ouvre ; l'aperçu l'annonce (`NOTE_LIENS_IA`, `plan-genere.ts`).
- **Un seul parcours** : le stockage tient un journal, un catalogue et une file de
  notifications (`app/src/stockage.ts`). « Changer de parcours » **remplace** le parcours en
  cours (`changer-parcours.tsx`) ; l'ancien est perdu, sauf sauvegarde exportée.
- **Rien n'est transmis d'un parcours à l'autre** : la demande envoyée au serveur
  (`ia/contrat.ts`, `DemandePlan`) ne contient que les réponses du diagnostic.

## 3. Principes

1. **La séance est une habitude, pas un cours.** La feuille du jour dit quoi faire et
   combien de temps ; elle n'envoie nulle part.
2. **Les lectures sont un conseil, pas une tâche.** Elles ne comptent dans rien : ni séance,
   ni progression, ni rappel, ni case « lu ».
3. **Un titre affiché a été trouvé ailleurs que dans la réponse de l'IA.** Le titre, l'auteur
   et l'année montrés viennent de la source qui l'a confirmé, pas du texte de l'IA.
4. **Deux parcours au plus**, chacun avec sa carte. Le second est un choix, pas une incitation.
5. **Le profil ne contient que ce que l'application a mesuré** (compétences validées, rythme
   tenu). Rien de ce que la personne a écrit pour elle (notes « Ce que je retiens ») ni son
   humeur (lot N) ne part chez l'IA. Elle voit ce qui part et peut le retirer.

## 4. Les ressources hors de la séance

### 4.1 Feuille du jour (maquette 1)

- « Ouvrir la ressource » est retiré. La feuille montre le surtitre (« Séance du jour · 30 min »),
  le titre de la séance, puis « C'est fait », « Pas aujourd'hui », « + Ce que je retiens » et
  « Je bloque », comme aujourd'hui.
- Le titre de la séance doit se suffire : « Faire 10 exercices de factorisation », pas
  « Chapitre 3 ». Pour les plans écrits par l'IA, le prompt le demande (section 7.3). Pour les
  plans importés, `docs/relecture-plan.md` gagne une ligne de relecture sur ce point.
- L'aperçu d'un plan généré perd sa note sur les liens (`NOTE_LIENS_IA`), devenue sans objet.

### 4.2 Le catalogue reste, invisible

Le format du plan et le moteur ne changent pas dans ce lot : chaque séance cite encore une
entrée du catalogue, mais **l'application n'affiche plus jamais le catalogue** (ni feuille du
jour, ni « Je bloque », ni aperçu). Pour un plan généré, les adresses que l'IA y met ne sont
donc plus montrées à personne.

Plus tard (hors de ce lot, touche au moteur) : rendre `Seance.ressource` facultatif, pour ne
plus demander à l'IA un catalogue qui ne sert à rien (R-D2).

### 4.3 « Je bloque »

Les sections « Revoir la ressource » et « Essayer une autre ressource » sont retirées. À leur
place, une ligne : **« Une lecture sur ce sujet »**, qui ouvre les lectures conseillées
filtrées sur la compétence en cours (section 5.3). Elle n'apparaît que si au moins une lecture
vérifiée touche cette compétence. « Alléger » et « Revoir le plan » ne changent pas. Le
détail du menu devient « Alléger, revoir le plan, une lecture ».

## 5. Les lectures conseillées

### 5.1 Où (maquette 2)

Une entrée de menu **« Lectures conseillées »**, placée après « Mon parcours », avec le détail
« Livres et vidéos, par niveau ». Pas d'onglet : le lot S a retiré les onglets et la carte
reste le seul écran principal (R-D3). Avec deux parcours, l'écran montre la liste du parcours
affiché sur la carte, avec un sélecteur en haut.

### 5.2 Ce qu'on voit

L'écran est une liste en trois groupes, du plus accessible au plus exigeant, avec les mots de
Shuhari :

| Groupe | Libellé | Pour qui |
|---|---|---|
| `shu` | **Shu · Pour commencer** | Débutant : premières bases, vulgarisation |
| `ha` | **Ha · Pour approfondir** | A déjà les bases, veut comprendre plus finement |
| `ri` | **Ri · Pour aller plus loin** | Référence, ouvrage difficile, sujet élargi |

Une ligne explique en haut : « Des titres pour tes lectures, à ton rythme. Shuhari ne suit pas
ce que tu lis. » Le groupe qui correspond au niveau actuel de la personne porte « Ton niveau »
(Shu tant que moins d'un tiers des compétences du parcours sont validées, Ha jusqu'aux deux
tiers, Ri ensuite ; R-D4). Les autres groupes restent visibles.

Chaque lecture occupe une carte :

- une étiquette de format : **Livre**, **Vidéo** ou **Documentaire** ;
- le titre, puis l'auteur (ou la chaîne) et l'année, tels que la source les donne ;
- une phrase « pourquoi » (au plus 120 caractères), marquée comme un conseil ;
- la compétence qu'elle accompagne, quand il y en a une (« Pour : Résoudre une équation ») ;
- une action :
  - Livre : **« Copier le titre »** (titre et auteur dans le presse-papier, pour une
    librairie ou une bibliothèque). Pas de lien d'achat ;
  - Vidéo ou documentaire : **« Regarder »**, qui ouvre la vidéo sur YouTube.

Rien d'autre : pas de case « lu », pas de note, pas de compteur (principe 2).

Liste vide : « Pas encore de lecture vérifiée pour ce parcours. » et, pour un plan généré dont
la recherche a échoué, un bouton « Chercher des lectures » (section 7.2).

### 5.3 Données

Les lectures sont rangées **à côté du plan**, pas dans le format du moteur : une liste
`lectures` dans le fichier de plan (format « shuhari-plan », champ facultatif, ignoré par le
moteur) et stockée avec le parcours (section 6.3).

```ts
type FormatLecture = 'livre' | 'video' | 'documentaire';
type Niveau = 'shu' | 'ha' | 'ri';

interface Lecture {
  id: string;
  format: FormatLecture;
  titre: string;            // celui de la source
  auteurs: string[];        // celui de la source (auteur, ou nom de la chaîne)
  annee: number | null;     // première publication (livre) ; null pour une vidéo
  niveau: Niveau;
  competence: number | null; // index de la compétence du plan, si la lecture l'accompagne
  pourquoi: string;          // 120 caractères au plus ; écrit par l'IA ou par une personne
  reference:
    | { type: 'openlibrary'; oeuvre: string }   // clé d'œuvre, par exemple « OL27448W »
    | { type: 'youtube'; video: string };       // identifiant de la vidéo (11 caractères)
  verifie: { par: 'openlibrary' | 'youtube' | 'personne'; le: DateJour };
}
```

Règle de l'application à la lecture : une entrée sans `verifie`, mal formée ou d'un autre
format est **écartée sans refuser le plan** (un plan reste utilisable sans lectures). Au plus
12 lectures par parcours, 4 par niveau.

### 5.4 D'où viennent les lectures et comment elles sont vérifiées

| Origine du plan | Qui propose | Qui vérifie |
|---|---|---|
| Plan importé (fichier) | La personne qui écrit le plan | Une personne : `verifie.par = 'personne'`, comme `verifie_le` des ressources (P-D1). L'outil `npm run plan` gagne `lectures` dans `marquer` |
| Plan d'exemple Python | Liste écrite à la main dans `app/src/moteur.ts` | Vérifiée avec l'outil de la section 7.4 avant fusion |
| Plan écrit par l'IA | DeepSeek | Le serveur, par Open Library et YouTube (section 7) |

## 6. Plusieurs parcours

### 6.1 Les états d'un parcours

| État | Sens | Compte dans les deux places ? |
|---|---|---|
| **En cours** | Séances, rappels, carte | Oui |
| **Terminé** | Évaluation finale passée, ou dernière épreuve validée | Non |
| **Arrêté** | La personne l'a arrêté avant la fin | Non |

Deux parcours **en cours** au plus. Terminés et arrêtés sont gardés dans l'historique, avec ce
qui a été validé. Pas d'état « en pause » dans ce lot (R-D6) : reprendre un parcours arrêté,
c'est en recommencer un nouveau à partir de l'historique, qui sait déjà ce qui est acquis.

### 6.2 Mes parcours (maquette 3)

« Changer de parcours », dernière entrée du menu, devient **« Mes parcours »** (détail :
« En cours, terminés, en commencer un »). L'écran montre :

- **En cours** (1 ou 2 cartes) : objectif, « Séance 12 sur 43 », compétences validées, et
  « Arrêter ce parcours » en lien discret, avec une confirmation qui dit ce qui est gardé
  (« Tes 2 compétences validées restent dans ton profil. Les séances à venir sont retirées. »).
- **Commencer un parcours** : les choix actuels (créer avec l'IA, importer un fichier). Avec
  deux parcours en cours, le bouton est remplacé par « Tu suis déjà deux parcours. Termine ou
  arrête l'un d'eux pour en commencer un autre. »
- **Terminés et arrêtés** : objectif, dates, compétences validées, « Voir le bilan ».
- **Ce que Shuhari sait de toi** : lien vers le profil (section 6.5).

Le remplacement direct d'aujourd'hui disparaît : commencer un parcours n'efface plus jamais
l'autre.

### 6.3 Stockage

Chaque parcours a son identifiant (`p` + date de début + nombre, par exemple `p20261218a`) et
ses propres clés :

| Clé | Contenu |
|---|---|
| `shuhari.parcours` | Index : `[{ id, etat, objectif, debut, fin }]`, et `affiche` (id du parcours montré sur la carte) |
| `shuhari.p.<id>.journal` | Journal du moteur, comme `shuhari.journal` aujourd'hui |
| `shuhari.p.<id>.catalogue` | Catalogue, comme `shuhari.catalogue` |
| `shuhari.p.<id>.lectures` | Lectures vérifiées (section 5.3) |
| `shuhari.historique` | Résumés des parcours terminés ou arrêtés (section 6.4) |
| `shuhari.file`, `shuhari.repondues`, `shuhari.compagnon` | Inchangés, communs aux deux parcours (un seul compagnon) |

**Migration** à la première ouverture après la mise à jour : l'ancien journal et l'ancien
catalogue deviennent le parcours `p…a` en cours ; les anciennes clés sont effacées une fois les
nouvelles écrites et relues. Le journal d'un parcours terminé ou arrêté est gardé (pour « Voir
le bilan ») ; R-D7 dit si on le garde indéfiniment.

**Sauvegarde** : le fichier exporté passe en version 2 : tous les parcours (journaux,
catalogues, lectures), l'historique, le compagnon et le profil du lot N. Un fichier de
version 1 reste lisible : il est restauré comme un parcours en cours unique.

### 6.4 Le profil, mesuré par l'application

Quand un parcours se termine ou est arrêté, l'application écrit son résumé dans
`shuhari.historique`. Pour un parcours encore en cours, le même résumé est calculé à la
demande, sans être stocké :

```ts
interface ResumeParcours {
  id: string;
  objectif: string;                 // tel que la personne l'a écrit, déjà envoyé à l'IA à la création
  issue: 'en_cours' | 'termine' | 'arrete';
  debut: DateJour; fin: DateJour | null;
  niveauDeclare: string | null;     // réponse « Ton niveau » du diagnostic, si plan généré
  competences: { titre: string; notions: string[]; validee: boolean }[];
  seancesFaites: number;
  rythmeDemande: number;            // séances par semaine prévues
  rythmeTenu: number;               // séances faites / semaines écoulées, arrondi au dixième
  dureeSeance: number;              // minutes, moyenne du plan
  evaluationFinale: number | null;  // score de 0 à 1, si passée
}
```

Ce qui n'y entre **jamais** : les notes « Ce que je retiens », les réponses et le score
d'humeur du lot N, le prénom, les heures de rappel.

### 6.5 « Ce que Shuhari sait de toi » (maquette 4)

Un écran lisible, ouvert depuis « Mes parcours » :

- **Acquis** : les compétences validées, groupées par parcours, en cours compris.
- **Rythme** : « Tu as tenu 2,4 séances par semaine sur 3 prévues (Algèbre, terminé). »
- **Parcours** : la liste de l'historique.
- **« Retirer ce parcours du profil »** sur chaque ligne : le résumé est effacé (le bilan
  aussi). Pas de retour en arrière, avec confirmation.

### 6.6 Deux parcours au quotidien

- **Carte** (maquette 5) : une carte à la fois, celle du parcours affiché. En haut, à la place
  du compteur seul, une pastille par parcours en cours (objectif raccourci à 18 caractères,
  « Séance 12/43 ») ; toucher l'autre pastille change de carte. Un point lumineux sur une
  pastille signale une séance qui attend aujourd'hui dans ce parcours-là. Avec un seul
  parcours, rien ne change à l'écran d'aujourd'hui.
- **Feuille du jour** : celle du parcours affiché.
- **Mon parcours, Je bloque, Lectures conseillées** : pour le parcours affiché.
- **Notifications (lot N)** : le plafond de trois par jour est **commun**. Les deux séances du
  même jour tiennent dans **une** notification de séance (« Deux séances ce soir : Algèbre et
  Courir 5 km »), et ses boutons « J'ai fait » / « Demain » ouvrent l'application au lieu d'agir
  directement, puisqu'on ne sait pas laquelle est faite. Le mot du jour alterne entre les deux
  parcours. Le score d'humeur reste unique (c'est la personne, pas le parcours).
- **Compagnon** : un seul ; son palier suit le parcours affiché (R-D8).
- **Charge** : au moment de commencer un second parcours, le diagnostic affiche
  « Avec Algèbre (3 par semaine), cela fera 6 séances par semaine. » et propose par défaut un
  rythme qui garde le total à 5 au plus. La personne peut passer outre.

## 7. Le serveur

### 7.1 L'historique dans la demande de plan

`DemandePlan` (`ia/contrat.ts`) gagne un champ facultatif :

```ts
historique?: {
  objectif: string;
  issue: 'en_cours' | 'termine' | 'arrete';
  niveau_declare?: string;
  competences_validees: string[];   // titres
  notions_validees: string[];       // 40 au plus au total
  competences_non_validees: string[];
  rythme_demande: number;
  rythme_tenu: number;
}[];                                // 3 parcours au plus, les plus récents, l'autre parcours en cours compris
```

Limites : 3 parcours, 40 notions, chaque texte de 200 caractères au plus ; le corps de la
requête passe de 8 à 16 Ko. Le serveur ajoute au prompt une section « Ce que la personne a
déjà fait », avec trois règles :

1. Ne pas refaire une compétence validée : au plus une séance de rappel au début de l'étape
   qui s'en sert.
2. Partir du niveau prouvé plutôt que du niveau déclaré quand les deux diffèrent.
3. Une compétence non validée d'un parcours arrêté peut être reprise, autrement.

Le rythme n'est **pas** décidé par l'IA : l'application préremplit « Séances par semaine » avec
le rythme tenu arrondi (« Sur ton dernier parcours, tu as tenu 2,4 séances par semaine »), et
la personne choisit.

**Ce que la personne voit avant l'envoi** (maquette 6) : sous le diagnostic, un bloc
« Ce que j'envoie aussi » liste les parcours retenus (objectif, compétences validées, rythme
tenu), chacun avec une case cochée par défaut. La phrase de consentement existante est
complétée : « … et le résumé des parcours cochés. »

Pour un **plan importé**, rien n'est envoyé ; l'aperçu signale seulement les compétences du
nouveau plan dont le titre ou les notions recoupent un acquis (« Tu as déjà validé :
Résoudre une équation »), par comparaison de mots, sans IA.

### 7.2 Une seconde fonction : les lectures

La recherche des lectures est **un second appel**, `POST /lectures`, fait par l'application
juste après « Utiliser ce plan ». Raisons : la vérification ajoute de 5 à 15 secondes, et la
création du plan est déjà longue ; si elle échoue, le plan reste adopté et l'écran des lectures
propose « Chercher des lectures ».

Demande : objectif, titres et notions des compétences, niveau déclaré, langue (`fr`). Réponse :
`{ ok: true, lectures: Lecture[], ecartees: number }`.

Étapes :

1. DeepSeek propose **au plus 12 candidats** : pour un livre, titre et auteur ; pour une vidéo
   ou un documentaire, l'adresse YouTube ; pour chacun, niveau, compétence et « pourquoi ».
   Le prompt demande des œuvres connues, en français de préférence.
2. Le serveur vérifie chaque candidat (section 7.3). Un candidat non confirmé est **écarté**,
   jamais corrigé à la main ni remplacé par une supposition.
3. Le serveur renvoie les lectures confirmées, avec le titre, l'auteur et l'année **de la
   source**.

Une seule demande à DeepSeek, pas de second tour : mieux vaut 5 lectures sûres que 12 douteuses.

### 7.3 Les vérifications

| Format | Source consultée | Retenu si |
|---|---|---|
| Livre | Open Library, `https://openlibrary.org/search.json?title=…&author=…&fields=key,title,author_name,first_publish_year&limit=3` | Un résultat a un titre proche (mots significatifs en commun, après retrait des accents et des articles, 80 % au moins) **et** le nom de famille de l'auteur demandé |
| Vidéo, documentaire | YouTube oEmbed, `https://www.youtube.com/oembed?url=<adresse>&format=json` | Réponse 200 (la vidéo existe et est publique) **et** au moins un mot significatif du sujet (objectif ou compétence) dans le titre renvoyé |

Ce qui a été lu le 17 décembre 2026 :

- Open Library (`openlibrary.org/developers/api`, `…/dev/docs/api/search`) : `search.json`
  accepte `title`, `author`, `fields`, `limit` ; sans identification, 1 requête par seconde ;
  avec un en-tête `User-Agent` qui donne le nom de l'application **et un contact** (adresse ou
  téléphone), 3 par seconde. Le schéma n'est « pas garanti stable », mais les champs courants
  le sont.
- YouTube oEmbed : point d'accès `https://www.youtube.com/oembed`, donné en exemple sur
  oembed.com ; pas de clé. Le comportement sur une vidéo absente (404 ou 401) n'est pas décrit
  sur cette page : à confirmer par un essai réel au moment du code.
- Cloudflare Workers, offre gratuite (changelog du 11 février 2026) : **50 sous-requêtes
  externes** par appel. Ici : 1 appel DeepSeek + 12 vérifications au plus, donc 13.

Le serveur fait les vérifications Open Library l'une après l'autre, à 1 par seconde (ou 3 si
R-D10 donne un contact), et celles de YouTube en parallèle. Délai maximal de l'appel : 60 s ;
au-delà, il renvoie ce qui est déjà confirmé.

### 7.4 Outil de vérification local

`npm run lectures:verifier -- <fichier>` fait les mêmes contrôles sur la liste `lectures` d'un
fichier de plan et marque `verifie` (par `openlibrary` ou `youtube`). Il sert pour le plan
d'exemple et pour les plans importés écrits avec l'IA hors de l'application.

## 8. Lots

| Lot | Contenu | Fichiers principaux |
|---|---|---|
| **R1** | Ressources hors de la séance : feuille du jour sans lien, « Je bloque » sans ressources, note de l'aperçu retirée, prompt (titres de séance concrets), relecture | `FeuilleDuJour.tsx`, `logique/accueil.ts`, `logique/bloque.ts`, `app/bloque.tsx`, `logique/plan-genere.ts`, `outils/plan/prompt.md`, `ia/modele-prompt.ts`, `docs/relecture-plan.md`, `menu.ts` ; tests |
| **R2** | Lectures : type, lecture tolérante, écran, entrée de menu, liste du plan d'exemple ; serveur `/lectures` et vérifications ; outil local | nouveaux `app/src/logique/lectures.ts`, `app/src/app/lectures.tsx`, `ia/lectures.ts`, `ia/verifier-lectures.ts`, `outils/lectures/` ; `serveur/*.ts`, `planIA.ts`, `creer-plan.tsx` ; tests |
| **R3** | Plusieurs parcours : stockage par parcours et migration, index, historique, sauvegarde v2, Mes parcours, arrêter, pastilles de la carte | `stockage.ts`, `parcours.ts`, `actions.ts`, nouveaux `logique/mesParcours.ts`, `logique/historique.ts`, `app/mes-parcours.tsx` ; `changer-parcours.tsx` (remplacé), `index.tsx`, `logique/sauvegarde.ts` ; tests |
| **R4** | Profil : écran « Ce que Shuhari sait de toi », historique dans la demande, bloc « Ce que j'envoie aussi », rythme prérempli, recoupement pour les plans importés | `ia/contrat.ts`, `ia/generation.ts`, prompt, `logique/plan-genere.ts`, `creer-plan.tsx`, nouveau `app/profil.tsx` ; tests |
| **R5** | Intégration avec le lot N (notifications à deux parcours) s'il est fusionné, contrôles, APK de test | `notifications.ts` et fichiers du lot N ; `docs/lots-paralleles.md` (Suivi) |

Ordre : R1, puis R2 et R3 en parallèle (fichiers distincts, sauf `menu.ts` : ajouts
séparés), puis R4 (a besoin de l'historique de R3), puis R5. R3 touche au stockage : il passe
après le lot N si celui-ci est fusionné d'abord, pour reprendre sa clé `shuhari.profil`.

## 9. Décisions à valider

| N° | Question | Recommandation |
|---|---|---|
| R-D1 | Retirer « Ouvrir la ressource » de la feuille du jour et les ressources de « Je bloque » | **Oui**, remplacées par les lectures conseillées (section 4) |
| R-D2 | Le catalogue exigé par le moteur | **Le garder invisible** dans ce lot ; rendre `Seance.ressource` facultatif plus tard (touche au moteur gelé) |
| R-D3 | Où mettre les lectures | **Une entrée de menu « Lectures conseillées »**, pas d'onglet (le lot S les a retirés) |
| R-D4 | Le classement | **Shu / Ha / Ri** (pour commencer, approfondir, aller plus loin), avec « Ton niveau » d'après les compétences validées |
| R-D5 | Vérifier les titres | **Open Library pour les livres, YouTube pour les vidéos et documentaires** ; un titre non confirmé est écarté ; le titre affiché est celui de la source |
| R-D6 | « En pause » | **Non** dans ce lot : en cours, terminé ou arrêté ; deux en cours au plus |
| R-D7 | Garder le journal d'un parcours terminé ou arrêté | **Oui**, tant que la personne ne le retire pas du profil (quelques dizaines de Ko par parcours) |
| R-D8 | Le compagnon avec deux parcours | **Un seul compagnon**, dont le palier suit le parcours affiché |
| R-D9 | Ce que l'historique envoie à l'IA | **Objectif, compétences et notions validées ou non, niveau déclaré, rythme demandé et tenu**, 3 parcours au plus, visible et décochable avant l'envoi ; jamais les notes, l'humeur ni le prénom |
| R-D10 | Contact dans l'en-tête Open Library | **Sans contact** (1 requête par seconde suffit pour 12 lectures) ; avec une adresse de contact que vous choisiriez, 3 par seconde |

## 10. Ce qui a été codé autrement (lot R, décembre 2026)

Décisions R-D1 à R-D10 validées telles que recommandées. Écarts avec le texte ci-dessus :

1. **Liste du plan d'exemple** : un fichier `data/lectures-python-fr.json`, vérifié par
   `outils/lectures/verifier.ts` (workflow `lectures.yml`), plutôt qu'une liste dans
   `moteur.ts`. Deux titres proposés (Swinnen, Briggs) ont été écartés : Open Library ne
   les confirmait pas avec l'auteur attendu. Dix lectures sont gardées.
2. **File de notifications** : une clé par parcours (`shuhari.p.<id>.file`), pas une clé
   commune ; la notification unique des jours à deux séances est calculée à la
   programmation (`logique/deuxParcours.ts`).
3. **Rappels du lot N** (questions, mot du jour, « Le saviez-vous ? ») : calculés pour le
   parcours affiché seulement ; ils n'alternent pas entre les deux parcours.
4. **Parcours terminé** : sans parcours en cours, la carte garde le dernier parcours
   terminé (son bilan reste visible). Après un arrêt, l'accueil mène à « Mes parcours ».
5. **Sauvegarde** : un fichier de version 2 remplace tous les parcours et l'historique ;
   un fichier plus ancien ne remplace que le parcours affiché, comme avant. La sauvegarde
   ne s'exporte que s'il y a un parcours affiché.
6. **Bilan d'un parcours passé** : en lecture seule (`/bilan?id=…`), sans l'évaluation finale.
