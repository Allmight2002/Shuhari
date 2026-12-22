# Spécification des rappels légers — lot N

- Établie le 17 décembre 2026, à la demande du propriétaire (messages du 17 décembre, 15:07 et
  15:09)
- Demande : pas de notifications agressives « à la Duolingo », mais de petits rappels légers
  au fil de la journée, qui font vivre ce qu'on apprend hors de l'application (glisser
  « radius », « ulna » ou « substance grise » dans une conversation ou une blague) ; rappeler
  la séance prévue (« tu as dit que tu ferais ça ce soir ») ; le prénom de l'utilisateur ; un
  point d'humeur **algorithmique** : des questions courtes en oui / non au fil de la journée
  (« As-tu bien dormi ? »), des points qui s'additionnent, et un score du jour qui adapte la
  séance (durée, ton du rappel, encouragement). On répond depuis la notification, sans ouvrir
  l'application.
- Maquettes : [`maquettes/notifications.png`](maquettes/notifications.png) (sources SVG dans
  [`maquettes/notifications/`](maquettes/notifications/), générées par
  `outils/maquettes/notifications.mjs`)
- Statut : **validée** le 17 décembre 2026 avec les choix proposés pour les décisions N-D1 à
  N-D9 (section 12), séance rappelée à 18 h par défaut ; codée dans le lot N

Aucune IA ne tourne sur le téléphone : le rythme, les questions, les points et les seuils sont
des règles fixes, écrites ci-dessous. L'IA (Worker DeepSeek) ne sert qu'à écrire, une fois, les
« mots à placer » d'un plan généré (section 6.3).

---

## 1. Ce qui existe aujourd'hui

- Le moteur (`src/notifications.ts`, `src/messages.ts`) programme **un message par jour au
  plus**, pour les 7 prochains jours, à l'heure d'envoi des réglages. L'écran Réglages ne
  montre pas cette heure : elle vaut le début de la plage, **08:00** par défaut. Le rappel de
  séance arrive donc le matin.
- Après 3 messages sans réaction, le moteur n'en envoie plus qu'un tous les 3 jours.
- Les boutons « J'ai fait », « Je retiens », « Demain » et les questions de révision répondent
  sans ouvrir l'application : sur Android, la tâche `shuhari-reponses` (`app/src/tache.ts`)
  traite la réponse, application fermée, puis remplace la notification par « Noté ».
- Aucun prénom n'est demandé. Le titre de toutes les notifications est « Shuhari ».

## 2. Principes

1. **Trois notifications par jour au plus**, toutes dans la plage horaire. Les « Noté » qui
   remplacent une notification après une réponse ne comptent pas : ils prennent sa place.
2. **Une réponse = une touche.** Oui / non (ou oui / bof / non), jamais de texte à écrire.
3. **Le silence ne coûte rien.** Une question sans réponse vaut 0 point, n'entraîne aucun
   reproche, et les questions se taisent si personne n'y répond (section 4.6).
4. **Le contenu vient du parcours** : le mot du jour sort de l'étape en cours, le rappel du
   soir nomme la séance.
5. **Le score adapte, il ne punit pas.** Il raccourcit la séance ou change le ton. Il ne
   change jamais le plan tout seul ; une séance raccourcie compte comme une séance.
6. **Chaque type se coupe** dans Réglages (mot du jour, petites questions), et les deux types
   nouveaux arrivent sans son ni vibration.

## 3. Le rythme d'une journée (maquette 1)

| Moment | Heure | Contenu | Boutons | Quand |
|---|---|---|---|---|
| **Matin** | début de la plage (08:00 par défaut) | Titre : la question du matin, avec le prénom (« Bien dormi, Bonheur ? »). Corps : le mot du jour (section 6) | Oui · Non | Chaque jour du parcours, sauf absence (section 3.2) |
| **Après-midi** | 3 h avant l'heure de la séance | Titre : la question de l'après-midi (« Ta journée se passe bien ? »). Corps : « Ta séance est prévue à 18 h. » | Oui · Bof · Non | Seulement les jours où le rappel du soir est programmé |
| **Soir** | heure de la séance (18:00 par défaut, section 7) | Titre : « Ta séance de 18 h · 30 min », ou la version adaptée au score (section 5). Corps : le message du compagnon choisi par le moteur, inchangé | J'ai fait · Je retiens · Demain (inchangés) | Quand le moteur programme un message ce jour-là |

### 3.1 Règles de placement

- Le moment de l'après-midi n'existe que s'il tombe **au moins 2 h après le matin** ; sinon il
  saute ce jour-là. Exemple : séance à 10:00, matin à 08:00 → pas de question l'après-midi.
- Si la séance tombe **moins de 2 h après le début de la plage**, le matin saute aussi (le
  rappel de séance arrive presque en même temps) ; Réglages le dit sous l'heure : « Choisis
  une heure plus tard pour recevoir le mot du jour. »
- Le moteur choisit toujours son message comme aujourd'hui (même priorité : épreuve, absence,
  replanification, révision, séance…). Le plafond de 3 se lit donc : 1 message du moteur + au
  plus 2 petites notifications.
- Si la séance du jour est déjà déclarée, le moteur ne programme plus de rappel (règle
  actuelle) et la question de l'après-midi disparaît avec lui. Le mot du jour reste.

### 3.2 Jours particuliers

| Situation | Matin | Après-midi | Soir |
|---|---|---|---|
| Jour de séance ordinaire | oui | oui | oui |
| Séance déjà faite aujourd'hui | oui (déjà parti) | non | non (règle du moteur) |
| Épreuve, révision, « je t'attends » (pas de rappel de séance) | oui | non | message du moteur |
| **Absence** (situation « absence » du moteur) | non | non | message du moteur seul, déjà espacé |
| Moteur ralenti (3 messages sans réaction) | oui | non | un jour sur 3 |
| Parcours terminé | non | non | rien |

### 3.3 Programmation

La file est recalculée comme aujourd'hui, à chaque ouverture et après chaque réponse, pour 7
jours : 21 notifications au plus. Les nouvelles notifications ont leurs propres identifiants
(`mat-AAAA-MM-JJ`, `apm-AAAA-MM-JJ`), à côté des `msg-…` du moteur.

## 4. Le score d'humeur du jour

Tout est calculé sur le téléphone, par une fonction pure (`logique/humeur.ts`).

### 4.1 Les questions

Une question par moment. Le texte tourne d'un jour à l'autre (dans l'ordre de la liste) pour
ne pas lasser ; les points sont les mêmes.

**Matin** (Oui · Non)

| Question | Oui | Non |
|---|---|---|
| « Bien dormi{, prénom} ? » | +1 | −1 |
| « Réveil en forme{, prénom} ? » | +1 | −1 |
| « Bonne nuit de sommeil{, prénom} ? » | +1 | −1 |

**Après-midi** (Oui · Bof · Non)

| Question | Oui | Bof | Non |
|---|---|---|---|
| « Ta journée se passe bien ? » | +1 | 0 | −1 |
| « Encore de l'énergie pour ce soir ? » | +1 | 0 | −1 |
| « Journée plutôt calme ? » | +1 | 0 | −1 |

### 4.2 Les signaux de l'activité (sans question)

Ajoutés automatiquement au score du jour, à partir du journal du parcours :

| Signal | Points |
|---|---|
| Séance déclarée hier | +1 |
| « Pas aujourd'hui » hier, ou 3 jours ou plus sans séance (hors absence) | −1 |

Les deux ne peuvent pas jouer le même jour (hier, soit on a fait la séance, soit non).

### 4.3 Le calcul

`score = réponse du matin + réponse de l'après-midi + signal d'activité`, borné entre −3 et +3.
Une question sans réponse vaut 0. Le score repart de 0 chaque jour.

### 4.4 Les seuils et ce qu'ils changent

| Score | Niveau | Séance du jour | Rappel du soir (titre · ton) | Indicateur dans l'app |
|---|---|---|---|---|
| +2 ou +3 | **Élan** | Normale | « Ta séance de 18 h · 30 min » ; corps du moteur ; s'il y a des révisions dues, la feuille du jour propose « + 5 min de révision » | ●●● « en forme » |
| 0 ou +1 | **Normal** | Normale | « Ta séance de 18 h · 30 min » ; corps du moteur | ●●○ « normale » |
| −1 | **Fatigue** | **Allégée** : 2/3 de la durée, arrondie à 5 min, 10 min au moins (30 → 20 min) | « Séance allégée ce soir · 20 min » ; corps : le pourquoi (« Tu fais ça pour {motivation}. 20 minutes suffisent ce soir. », ou l'objectif du plan s'il n'y a pas de motivation) | ●○○ « un peu basse » |
| −2 ou −3 | **Journée difficile** | **Version courte** : 10 min (ou la durée prévue si elle est plus courte) | « Version courte ce soir · 10 min » ; corps : « Journée chargée. 10 minutes de « {séance} » comptent plus qu'une séance sautée. » | ●○○ « basse » |

Le rappel du soir est **reprogrammé dès la réponse** de l'après-midi (dans la tâche en
arrière-plan), donc il porte toujours le dernier score. Le corps du moteur n'est remplacé
qu'aux niveaux Fatigue et Journée difficile ; ailleurs, le compagnon garde sa voix.

### 4.5 Les confirmations « Noté »

La notification à laquelle on répond est remplacée, sans son, par une phrase qui dépend de la
réponse et du score à cet instant :

| Moment, réponse | Confirmation |
|---|---|
| Matin, Oui | « Tant mieux. Pense à « {mot} » aujourd'hui. » |
| Matin, Non | « Repose-toi quand tu peux. Pense à « {mot} » aujourd'hui. » |
| Après-midi, niveau Élan ou Normal | « Rendez-vous à 18 h pour « {séance} ». » |
| Après-midi, niveau Fatigue | « On allège ce soir : 20 minutes suffisent. » |
| Après-midi, niveau Journée difficile | « On allège ce soir : 10 minutes suffisent. » |

### 4.6 Quand les questions se taisent

- **3 questions de suite sans réponse** : plus de question l'après-midi ; le matin garde son
  mot du jour, ses boutons restent. Une réponse (dans la notification ou dans l'application)
  ou une séance déclarée relance les questions.
- **3 jours « Journée difficile » sur les 7 derniers** : la feuille du jour ajoute une ligne
  « à savoir » : « Tes journées sont chargées. Alléger le plan ? » · « Revoir le plan »
  (l'écran existant). Rien ne change sans l'accord de l'utilisateur.

### 4.7 Dans l'application (maquette 4)

- **Indicateur d'énergie** en haut de l'écran principal, à droite de la salutation : trois
  points et un mot (« en forme », « normale », « un peu basse », « basse »). Sans réponse ni
  signal, il n'apparaît pas.
- Une question du jour **restée sans réponse** s'affiche en tête de la feuille du jour, avec
  ses boutons en pastilles ; y répondre compte comme dans la notification.
- **Feuille du jour** : le surtitre dit la version (« Séance du jour · version courte ·
  10 min »), une ligne dit quoi faire (« Fais seulement le début. Ça compte comme une
  séance. »), et un lien « Séance normale (30 min) » permet de revenir à la durée prévue.
- « C'est fait » déclare la séance comme aujourd'hui. Pour une version allégée ou courte, la
  note de la séance commence par « (version courte) » ou « (version allégée) », pour que
  l'historique le garde ; le moteur la compte comme une séance entière.

### 4.8 Stockage

Une clé à part, `shuhari.humeur` : les réponses des 14 derniers jours (jour, moment, question,
réponse). Hors du parcours, hors de la sauvegarde, comme le jour reporté. Rien ne quitte le
téléphone.

## 5. Le rappel du soir : « tu as dit que tu le ferais ce soir »

- L'installation demande l'heure de la séance (maquette 3, étape « Tes moments ») :
  « À quelle heure fais-tu ta séance ? », 18:00 par défaut, dans la plage. C'est l'heure
  d'envoi du moteur (`reglages.heureEnvoi`), qui existe déjà mais n'était pas montrée.
- Réglages > Messages montre le même champ, « Heure de ta séance ».
- Le titre de la notification du soir rappelle cet engagement : « Ta séance de 18 h · 30 min »
  au lieu de « Shuhari ». Les autres messages du moteur (épreuve, révision…) gardent un titre
  court qui dit leur sujet : « Épreuve du jalon 2 », « Révision », etc.
- Parcours déjà installés (aujourd'hui, heure 08:00 implicite) : voir N-D6.

## 6. Le mot du jour : ce qu'on apprend, dans la vie de tous les jours

### 6.1 Où il apparaît

Dans le corps de la notification du matin, sous la question : « Mot du jour : « ulna ».
Montre-le sur l'avant-bras d'un ami : côté petit doigt. » On le lit sans rien toucher ; la
question est facultative. La confirmation le rappelle une fois (« Pense à « ulna »
aujourd'hui. »).

### 6.2 D'où il vient

Par ordre de priorité, pour chaque étape :

1. **Les « mots à placer » de l'étape** (nouveau champ facultatif `a_placer`, section 6.3) :
   un mot et une idée concrète pour l'utiliser.
2. **Sinon, les notions de l'étape** (`notions`, présentes dans tous les plans), avec une
   phrase type qui tourne :
   - « Glisse « {notion} » dans une conversation aujourd'hui, même pour plaisanter. »
   - « Explique « {notion} » en une phrase à quelqu'un, ou à voix haute. »
   - « Cherche un exemple de « {notion} » autour de toi aujourd'hui. »

Choix du jour : deux jours sur trois, un mot de **l'étape en cours** ; un jour sur trois, un
mot d'une **étape déjà validée** (rappel espacé, pour que les anciens mots ne s'effacent pas).
Jamais le même mot deux fois en 5 jours. Le choix ne dépend que du parcours et de la date :
la même journée donne toujours le même mot.

| Plan | Source |
|---|---|
| Python débutant (intégré) | `a_placer` écrits à la main dans `data/plan-python-debutant.json` (2 à 3 par étape) |
| Plan généré par l'IA (Worker DeepSeek) | `a_placer` écrits par l'IA avec le plan (section 6.3), puis complétés à 5 (section 15) |
| Exemples (`data/exemples/`), plan importé, plan IA déjà généré | les notions, avec les phrases types |

Exemples pour le plan Python : « Mot du jour : « boucle ». Raconte une journée qui
recommence pareil : « je suis dans une boucle. » », « Mot du jour : « variable ». Ton
humeur aujourd'hui est une variable : quelle est sa valeur ? »

Exemple pour un plan d'anatomie généré : `{ "mot": "ulna", "idee": "Montre-le sur l'avant-bras
d'un ami : côté petit doigt." }`, `{ "mot": "substance grise", "idee": "Quand quelqu'un réfléchit
fort, dis-lui qu'il fait chauffer sa substance grise." }`.

### 6.3 Plans générés par l'IA

- Format du plan (`src/types.ts`, `Etape`) : champ facultatif
  `a_placer?: { mot: string; idee: string }[]`, 0 à 5 éléments, `mot` de 40 caractères au
  plus, `idee` de 140 caractères au plus. Les anciens plans restent valides.
- Prompt du Worker (`ia/modele-prompt.ts`) : demander 2 à 3 mots à placer par étape, pris dans
  le vocabulaire de l'étape, avec pour chacun une idée **concrète, légère et faisable en
  public** pour l'utiliser dans la journée (une phrase à glisser, une blague, un objet à
  repérer), en tutoiement, sans jargon dans l'idée.
- Contrôle : un élément mal formé est **retiré avec un avertissement**, il ne fait pas refuser
  le plan (ce champ ne doit jamais coûter une génération). Une étape sans `a_placer` retombe
  sur ses notions.
- Déploiement : le Worker `shuhari-plan` se reconstruit tout seul sur Cloudflare après la
  fusion dans `main` (construction de production, comme pour le lot 3). Aucun secret ni
  réglage à changer.
- `outils/plan/prompt.md` (outil `npm run plan`) et `docs/spec-plan-importe.md` mentionnent
  le champ, facultatif.

### 6.4 « Le saviez-vous ? » (ajouté le 17 décembre 2026)

Pour casser la monotonie, une notification d'une autre forme : un fait court et surprenant sur
l'étape en cours, à lire sans rien toucher.

- **Forme** : un message du compagnon (section 14), « Le saviez-vous ? » puis le fait en une
  ou deux phrases. Aucun bouton ; Android déplie le texte. Couleur d'accent propre
  (`COULEUR_SAVOIR`, ambre), que certaines surcouches Android, dont HyperOS sur Xiaomi,
  ignorent.
- **Canal** : `shuhari-saviez-vous` (« Le saviez-vous ? »), importance par défaut, sans son ni
  vibration ; l'utilisateur peut le couper seul dans les réglages Android, ou avec
  l'interrupteur « Le saviez-vous ? » de Réglages > Messages (activé par défaut, champ
  `saviezVous` du profil).
- **Rythme** : un jour sur deux au plus (les jours impairs depuis le début du parcours), jamais
  pendant une absence ni en fin de parcours. Il ne compte pas dans le plafond de trois rappels.
- **Heure** : le milieu du plus grand creux de la plage entre les autres notifications du jour
  (matin, après-midi, séance), à une heure au moins de chacune, arrondi à 5 minutes : 11:30
  avec les réglages par défaut. Pas de creux assez grand : pas de « Le saviez-vous ? ».
- **Source** : champ facultatif `faits?: string[]` de l'étape (0 à 12 faits de 200 caractères au
  plus ; un élément mal formé est retiré avec un avertissement, jamais refusé).
  - Plan Python intégré : 2 ou 3 faits par étape, écrits à la main et vérifiables.
  - Plan généré par l'IA : 2 ou 3 faits par étape, tous différents, écrits par le Worker avec les
    mots à placer (règle 16 du prompt), exacts, sans source inventée ; dans le doute, aucun.
    Puis complétés à 10 par un appel à part (section 15).
  - Autres plans (exemples, plan importé) : rien n'est inventé à partir des notions ; sans
    champ `faits`, pas de « Le saviez-vous ? ».
- **Jamais deux fois (21 décembre 2026)** : un fait envoyé ne revient pas. Les faits programmés
  dont l'heure est passée sont retenus sous la clé « shuhari.faits », hors du parcours et de la
  sauvegarde. Viennent d'abord ceux de l'étape en cours, dans l'ordre, puis ceux restés des
  étapes validées. Quand tout a été dit, rien ne part jusqu'à l'étape suivante.

### 6.5 Rappels qui se souviennent (lot J5, 18 décembre 2026)

Des notifications relationnelles tirées de Ma mémoire (`docs/spec-memoire.md`) et du journal,
dans `app/src/logique/souvenirs.ts`.

- **Quatre sortes** :
  - **difficulté surmontée** : une difficulté notée sur une étape dont le jalon a été validé
    ensuite (« Ce qui résistait est passé » : « Tu avais noté une difficulté pendant « Les
    boucles ». Le jalon est validé depuis le 22 décembre. Tu as tenu bon. »). Une seule par étape ;
  - **astuce** : une astuce notée sur une étape qui a une suivante dans la même compétence,
    rappelée 3 jours après le jalon de cette étape (« Une astuce à toi … elle t'attend dans Ma
    mémoire ») ;
  - **chemin parcouru** : séances déclarées et jalons validés depuis le départ, à partir de
    3 séances ;
  - **pourquoi** : la motivation, sinon l'objectif, avec la phrase des rappels allégés.
- **Allusion, pas citation (choix J5-a)** : aucun texte de note n'apparaît dans une notification,
  qui se lit sur l'écran verrouillé. Seuls le titre de l'étape (contenu du plan), une date et des
  nombres y figurent. La motivation du « pourquoi » n'est pas une note de Ma mémoire ; elle
  apparaissait déjà dans les rappels allégés.
- **Rythme (choix J5-b)** : deux par semaine au plus. Les jours possibles sont les jours 1, 5, 9,
  13… depuis le départ (4 jours d'écart, donc jamais plus de deux sur sept jours glissants), tous
  des jours de « Le saviez-vous ? ». Ce jour-là, le rappel prend la place du « Le saviez-vous ? »,
  à la même heure (§ 6.4) : il n'ajoute rien au plafond de trois rappels.
  - Une difficulté surmontée ou une astuce prend le premier jour possible libre après son
    événement, dans l'ordre des événements, et n'est rappelée qu'une fois ; sans jour libre dans
    les 21 jours, elle n'est plus rappelée. Le calcul repart toujours du début du parcours : une
    reprogrammation donne les mêmes jours.
  - Un jour possible sur deux sans événement porte un rappel général, à partir du 7e jour :
    chemin parcouru, puis pourquoi, en alternance (un tous les 8 jours environ).
- **Silence** : rien pendant une absence, en fin de parcours, sans creux dans la plage, ni quand
  l'interrupteur « Rappels de ton parcours » est coupé (Réglages > Messages, champ facultatif
  `souvenirs` du profil, seul `false` le coupe). Après 3 messages sans réaction, plus de rappel
  général ; les difficultés surmontées et les astuces restent.
- **Forme** : un message du compagnon (section 14), sans titre ni signature, aucun
  bouton, canal `shuhari-souvenirs` (« Rappels de ton parcours »), sans son ni vibration.
  Toucher une difficulté, une astuce ou le chemin ouvre Ma mémoire ; le pourquoi ouvre l'accueil.
- **IA** : rien n'est envoyé ; le module ne produit que des notifications locales.

## 7. Le prénom

- **Installation, étape « Bienvenue »** (maquette 3) : champ « Comment t'appelles-tu ? »,
  facultatif, 24 caractères au plus, aide « Facultatif. Je l'utilise pour te saluer. »
- **Réglages**, nouvelle section « Toi » : « Ton prénom ».
- **Où il apparaît** :
  - la salutation en haut de l'écran principal : « Bonjour, Bonheur » avant 18:00,
    « Bonsoir, Bonheur » ensuite (sans prénom : « Bonjour », « Bonsoir ») ;
  - la question du matin (« Bien dormi, Bonheur ? ») ;
  - jamais dans les messages du compagnon, dont les textes (`data/messages-fr.json`) ne
    changent pas.
- **Stockage** : clé `shuhari.profil` (`{ prenom }`), à côté du compagnon ; incluse dans la
  sauvegarde, comme le compagnon (champ `profil`), et restaurée avec elle.
- **Parcours déjà installé** : la feuille du jour propose une fois « Comment veux-tu que je
  t'appelle ? » · « Ajouter », jusqu'à ce que le prénom soit donné ou la ligne fermée.

## 8. Réglages > Messages (maquette 5)

- Heure de ta séance (champ heure, dans la plage ; erreur sinon).
- **Mot du jour** (interrupteur, activé) : coupé, la notification du matin garde sa question
  sans le mot ; si les questions sont coupées aussi, le matin n'existe plus.
- **Petites questions** (interrupteur, activé) : coupé, plus de questions ni de score ; la
  séance garde sa durée prévue ; le matin garde le mot du jour, sans boutons.
- **Le saviez-vous ?** (interrupteur, activé) : coupé, plus de fait un jour sur deux
  (section 6.4).
- Texte d'aide : « Trois rappels par jour au plus, entre 08:00 et 21:00, et parfois un « Le
  saviez-vous ? ». Tout arrive sans son ni vibration, sauf le rappel de séance. »

Sur Android, trois canaux (le troisième, « Le saviez-vous ? », est décrit en section 6.4) : « Rappels de séance » (canal actuel `shuhari-messages`, importance
haute) et « Petites questions et mot du jour » (nouveau `shuhari-legers`, importance par
défaut, sans son ni vibration, pas d'affichage en surimpression). L'utilisateur peut aussi
couper un canal dans les réglages Android.

## 9. Ce que permet vraiment `expo-notifications` (SDK 58)

Vérifié dans la documentation d'Expo SDK 58 (`docs.expo.dev/versions/v58.0.0/sdk/notifications`,
lue le 17 décembre 2026) et dans le code actuel de Shuhari.

| Besoin | Android | iOS |
|---|---|---|
| Boutons sur la notification (catégories) | Oui ; 3 boutons visibles, libellés coupés au-delà de 10 caractères avec 3 boutons (constaté sur Xiaomi, `LIBELLE_MAX`) | Oui (catégories supportées sur les deux plateformes) |
| **Répondre sans ouvrir l'application** | **Oui, vérifié** : la documentation dit que la tâche enregistrée par `registerTaskAsync` « s'exécute aussi quand on touche un bouton d'action, application en arrière-plan ou fermée » (« Only on Android »). Shuhari s'en sert déjà pour « J'ai fait » et les révisions | **Non vérifié.** iOS sait traiter un bouton sans ouvrir l'application (action sans l'option « ouvrir au premier plan »), mais la documentation d'Expo ne décrit ce passage par la tâche que pour Android. Aucune version iOS de Shuhari n'existe ; à tester quand elle viendra. Repli : la réponse est traitée à l'ouverture suivante (`useLastNotificationResponse`), et la question reste posée dans l'application |
| Champ de texte dans la notification | Oui (`textInput`, déjà utilisé par « Je retiens ») | Oui |
| Remplacer une notification après la réponse (« Noté ») | Oui (déjà fait par `confirmer`) | Oui |
| Recalculer et reprogrammer depuis la tâche | Oui (déjà fait après chaque réponse) | Lié à la ligne « répondre sans ouvrir » |
| Heure exacte | Avec `SCHEDULE_EXACT_ALARM` (déclarée). Android 14 et plus la refusent par défaut aux nouvelles installations : la notification arrive alors « à une heure approchée ». Sans gravité pour une question ou un mot du jour | Heure demandée |
| Nombre de notifications programmées | Pas de limite gênante | Apple garde 64 notifications locales en attente : 21 au plus ici (7 jours × 3) |
| Notification sans son | Par canal (`sound: null`, vibration coupée) | Contenu sans `sound` |

## 10. Ce qui ne change pas

Le choix du message du moteur et ses règles (priorités, ralentissement, absence) ; les textes du
compagnon (`data/messages-fr.json`) ; les boutons de séance et de révision ; la carte et les
feuilles du lot S, sauf les ajouts de la section 4.7 ; la sauvegarde, sauf le champ `profil`.
Le moteur (`src/`) ne gagne que le champ facultatif `a_placer` et son contrôle.

## 11. Lots

Le critère reste le fichier touché. Une seule branche, comme pour le lot S.

| Lot | Objet | Fichiers |
|---|---|---|
| **N1** | Logique pure : rythme du jour et plafond, choix du mot, questions, barème, seuils, durée adaptée, textes ; stockage humeur et profil | nouveaux `app/src/logique/rappels.ts`, `app/src/logique/humeur.ts`, `app/src/profil.ts` ; `app/src/stockage.ts` ; tests |
| **N2** | Notifications : canal léger, programmation des trois moments, catégories `matin` et `apresmidi`, effet d'une réponse (score, reprogrammation du soir), titres | `app/src/notifications.ts`, `app/src/reponses.ts`, `app/src/actions.ts` ; tests |
| **N3** | Écrans : prénom et heure à l'installation, Réglages (Toi, Messages), salutation, indicateur, questions et version courte dans la feuille du jour | `installation.tsx`, `logique/reglages.ts`, `FormulaireReglages.tsx`, `reglages.tsx`, `index.tsx`, `CarteAccueil.tsx`, `FeuilleDuJour.tsx`, `logique/accueil.ts`, `logique/sauvegarde.ts` ; tests |
| **N4** | Contenu : champ `a_placer` (format, contrôle), prompt et contrôle du Worker, mots du plan Python, documentation des formats | `src/types.ts`, `src/validation.ts`, `ia/modele-prompt.ts`, `ia/generation.ts`, `data/plan-python-debutant.json`, `outils/plan/prompt.md`, `docs/spec-plan-importe.md` ; tests |
| **N5** | Intégration, Suivi, APK de test | `docs/` |

« Terminé » = `npm run verifier` vert, `npx tsc --noEmit` vert dans `app/`, bundle Android
construit ; le rendu et l'arrivée des notifications sur téléphone sont vérifiés par le
propriétaire.

## 12. Décisions à valider

| N° | Question | Proposition |
|---|---|---|
| N-D1 | Plafond par jour | 3 notifications au plus (matin, après-midi, soir) ; les « Noté » ne comptent pas |
| N-D2 | Les questions et le barème | Matin oui / non (±1), après-midi oui / bof / non (+1 / 0 / −1), séance d'hier +1, « pas aujourd'hui » ou 3 jours sans séance −1 ; silence = 0 ; score de −3 à +3 |
| N-D3 | Les seuils | +2 et plus : élan ; 0 à +1 : normal ; −1 : séance allégée (2/3) ; −2 et moins : version courte de 10 min |
| N-D4 | Une séance raccourcie compte-t-elle comme une séance ? | Oui, entière, avec « (version courte) » dans sa note |
| N-D5 | Le score peut-il changer le plan ? | Non. Après 3 journées difficiles en 7 jours, une ligne propose « Revoir le plan » ; l'utilisateur décide |
| N-D6 | Heure de la séance pour un parcours déjà installé (08:00 implicite aujourd'hui) | Passer à 18:00 à la mise à jour, avec une ligne une fois dans la feuille du jour : « Ta séance est rappelée à 18 h. Change l'heure dans Réglages. » |
| N-D7 | Le mot du jour | Dans la notification du matin, sans bouton à lui ; 2 jours sur 3 l'étape en cours, 1 sur 3 une étape validée |
| N-D8 | Mots à placer de l'IA | 2 à 3 par étape, écrits avec le plan ; un mot mal formé est retiré sans refuser le plan |
| N-D9 | Son | Questions et mot du jour sans son ni vibration ; le rappel de séance garde son son |

## 13. Lots J6 et J7 : réglages et habillage des rappels (18 décembre 2026)

Issus de l'avis sur le cahier des charges affiné (`propositions/avis-cahier-des-charges.md`,
section 3, § 7.3 et 7.4). Logique dans `app/src/logique/categoriesRappels.ts`, testée par
`tests/app-j6-j7.test.ts`.

### 13.1 Les catégories (J6-a)

| Catégorie | Messages | Canal Android |
|---|---|---|
| Rappels de séance | `ensemble`, `en_avance`, `retard`, `seance_difficile` | `shuhari-seance` (importance haute) |
| Épreuves | `epreuve_disponible`, `attend` | `shuhari-epreuve` |
| Révisions | `revision` | `shuhari-revision` |
| Ton plan | `replanification`, `replanification_date_fixe` | `shuhari-plan` |
| Messages du compagnon | `absence` | `shuhari-compagnon` |
| Mot du jour | matin sans bouton | `shuhari-legers` (sans son) |
| Petites questions | matin et après-midi avec boutons | `shuhari-legers` (sans son) |
| Le saviez-vous ? | fait un jour sur deux | `shuhari-saviez-vous` (sans son) |
| Rappels de ton parcours | rappels qui se souviennent (lot J5, section 6.5) | `shuhari-souvenirs` (sans son) |

Mot du jour et petites questions partagent un canal parce qu'ils partagent la notification du
matin. L'ancien canal `shuhari-messages` ne garde que les réponses notées. Les couleurs sont
dans `COULEURS_RAPPELS` (`theme/themes.ts`) : couleur d'accent de la notification et lumière du
canal.

### 13.2 Interrupteur et fréquence (J6)

Réglages > Messages : un interrupteur par catégorie et, quand elle est active, trois
fréquences. Messages du moteur : « Quand il faut », « Un jour sur deux », « Chaque semaine »
(écart minimal depuis le dernier message de la catégorie, parti ou programmé ; le moteur passe
alors au message suivant de ses priorités). Mot du jour et questions : chaque jour, un jour sur
deux, une fois par semaine, comptés depuis le début du parcours. « Le saviez-vous ? » : un jour
sur deux, sur quatre, sur sept. Rappels de ton parcours : deux fois par semaine au plus, une
fois par semaine au plus, deux fois par mois au plus (un jour possible sur un, deux ou quatre,
au sens de la section 6.5 ; les rappels généraux restent sur un jour gardé sur deux).
Réglages par défaut : la file est identique à celle d'avant.

### 13.3 « On espace ? » (J6)

Quand 4 des 5 derniers rappels d'une catégorie active sont restés sans réponse (message du
moteur sans séance, épreuve, révision ni réponse au plan le jour même ou le lendemain ; petite
question sans réponse), une ligne « à savoir » propose : « Les rappels de révision restent
souvent sans réponse. On les espace ? ». L'écran « On espace ? » offre le cran suivant, le plus
espacé, « Ne plus les recevoir » ou « Garder comme ça ». Toute réponse est notée : seuls les
rappels suivants comptent. Mot du jour, « Le saviez-vous ? » et rappels de ton parcours n'ont pas de bouton : leur
silence ne se mesure pas, ils ne sont jamais proposés.

## 14. Les rappels comme des messages (21 décembre 2026)

Demande de l'utilisateur : des rappels comme les messages d'une messagerie, avec la photo de
profil, le nom de la personne et son message dessous ; aucun emoji. Ce qui remplace les titres
d'application et les icônes du lot J7.

### 14.1 Forme

- **Nom** : le compagnon, sous le nom choisi ; en registre sobre, « Shuhari ».
- **Photo** : le portrait de Mira ou de Rigel (dessin du palier 1 cadré sur le visage), ou un
  cercle en registre sobre. Fichiers produits par `outils/avatars-notification.ts`.
- **Message** : ce que le titre disait descend dans le texte quand il apporte quelque chose
  (l'heure et la durée de la séance, le numéro du jalon, « Le saviez-vous ? »).
- **Réponses** : les boutons ne changent pas ; la confirmation vient de la même personne.
- **Aucun emoji** dans les notifications ni dans les Réglages ; le prompt du plan les interdit.

La logique est dans `app/src/logique/messagerie.ts`, testée par `tests/app-conversation.test.ts`.

### 14.2 Android

`expo-notifications` n'offre pas le style conversation. Le module local
`app/modules/rappels-conversation` hérite de son service de notifications, avec une priorité
plus haute que la sienne (0 contre -1), et change seulement l'affichage : `MessagingStyle`,
personne avec photo, grande icône, et un raccourci durable (Android 11 et suivants), sans
lequel le système ne traite pas la notification comme une conversation. La programmation, les
boutons et les réponses en arrière-plan restent ceux de la bibliothèque. Sans la donnée
`portrait`, la notification s'affiche comme avant. Effet de bord : un appui long sur l'icône de
l'application propose un raccourci au nom du compagnon.

Ce module se vérifie à la construction de l'APK et sur un téléphone : les tests n'exécutent pas
Android. Le rendu exact dépend de la surcouche (HyperOS de Xiaomi a le sien). L'icône de la
barre d'état reste celle de l'application.

### 14.3 iPhone

Non fait : la photo demanderait une extension de service de notification. Le nom et le message
s'affichent.

## 15. Dix faits et cinq mots par étape (22 décembre 2026)

Demande : moins de répétition dans « Le saviez-vous ? » et dans le mot du jour. Chaque étape
vise **10 faits** et **5 mots**.

- **Pourquoi un appel à part** : écrire tout cela avec le plan allongerait une génération déjà
  proche de sa limite de temps. Le plan reste léger (2 ou 3 de chaque), puis la fonction serveur
  « POST /savoirs » (`ia/savoirs.ts`) complète **3 étapes par appel**.
- **Ce qui part** : l'objectif, le niveau déclaré, les titres et les notions des étapes, les
  faits et les mots déjà écrits (pour ne pas les redire). Même code d'invitation que le plan.
- **Ce qui est gardé** : au plus ce qui manque à l'étape ; les redites (à la casse, aux accents
  et à la ponctuation près), les textes trop longs ou avec un emoji sont écartés, côté serveur
  puis sur le téléphone. L'IA peut en rendre moins : « dans le doute, n'en mets pas ».
- **Quand** : en arrière-plan après l'adoption d'un plan écrit par l'IA. Pour un plan déjà en
  cours, le bouton « Ajouter des faits et des mots » de Réglages > Messages. Chaque lot est rangé
  dès qu'il arrive ; après un échec, le bouton reprend les étapes qui restent.
- **Déploiement** : « /savoirs » n'existe qu'après la fusion dans `main` (Worker reconstruit) ;
  l'application doit aussi être réinstallée.
- **Limite** : plus il y a de faits écrits par l'IA, plus l'un d'eux peut être inexact.
