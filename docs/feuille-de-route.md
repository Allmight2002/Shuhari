# Feuille de route — tous les lots de Shuhari

- Mise à jour : 17 décembre 2026, après la fusion des lots C, P1 à P3, U1, U2 et I.
- Source : le cahier des charges (« Découpage en lots de développement », exigences F1 à
  F32, « Univers visuel », onglet « Personnages », « Hors périmètre de la V1 »), complété
  par les lots nés depuis : V (visuel), U (univers et personnages), P (plan importé) et C
  (corrections).

## Deux numérotations

- Les **grands lots** (0, 1, 1 bis, 2, 3, 4) sont les phases du cahier des charges. Chacun
  se ferme par une porte à franchir.
- À l'intérieur d'un grand lot, les **morceaux** confiés à des agents en parallèle portent
  une lettre : S1, A0 à A10 pour le lot 2 ([`lots-paralleles.md`](lots-paralleles.md)) ;
  V1 à V6, U1, U2, P1 à P3, C et I pour finir la V1. « A10 » veut dire « le dixième morceau du
  lot 2 », pas « lot 10 ».

## Vocabulaire

- **Univers** : la galaxie (et plus tard l'archipel, la montagne…) ; il change le
  vocabulaire, la carte et les personnages. Le cahier l'appelle « thème ».
- **Jeu de couleurs** : Aube, Nuit calme, Papier et encre ; il ne change que les couleurs,
  les polices et les rayons. L'utilisateur le voit sous le mot « Couleurs ».

## La carte

### Fait

| Lot | Contenu |
|---|---|
| 0 | Cadrage : niche, nom, personnages, technologie, catalogue |
| 1 et 1 bis | Le moteur hors ligne et l'outil du test Magicien d'Oz (`npm run oz`) |
| 2 (S1, A0 à A10) | L'application Android avec le plan Python écrit à la main : galaxie, compagnon, épreuves, évaluations, révisions, replanification, bilans, notifications avec réponses, sauvegarde, « Je bloque », APK |
| V1 à V6 (lot 2 bis) | L'apparence : trois jeux de couleurs, polices, composants, icône, navigation à onglets (Aujourd'hui, Carte, Bilans), écrans habillés ; écarts dans [`compte-rendu-v6.md`](compte-rendu-v6.md) |
| C | Corrections : notification de révision qui pose la première notion et rappelle les notions dues, « Je bloque » partout, `EtatVide` réglage de `BlocCompagnon`, lien « J'ai déjà une sauvegarde » à l'installation (PR 12) |
| P1 à P3 | Plan importé : outil `npm run plan` et liste de relecture (P2, PR 13), plan ouvert à l'installation et « Changer de parcours » (P1, PR 15), deux plans d'exemple vente et santé (P3, PR 16) ; [`spec-plan-importe.md`](spec-plan-importe.md) |
| U1, U2 | Univers galaxie en paquet de données, croquis de Mira et Rigel par palier, planche validée par le propriétaire (U1, PR 14) ; étape « Ton compagnon », nom choisi, figure par palier, changement de palier au bilan, compagnon dans la sauvegarde (U2, PR 17) ; [`spec-univers.md`](spec-univers.md) |
| I | Intégration de la bêta : contrôles sur `main`, lecture du code contre les spécifications, liste de contrôle sur le téléphone ([`compte-rendu-i.md`](compte-rendu-i.md)) ; APK de test `apk-5464192` (PR 18) |
| S (simplification) | La carte devient l'accueil, sans onglets : la zone du jour brille, on la touche pour dire « C'est fait » ou « Pas aujourd'hui » ; un seul compteur « Séance x sur y » ; tout le reste dans un menu (Mon parcours, Je bloque, Comment lire la carte, Réglages, Sauvegarde, Changer de parcours) ; [`spec-simplification.md`](spec-simplification.md) |

Tous fusionnés dans `main` le 17 décembre 2026 : 44 fichiers de tests, 775 tests verts,
types de l'application et bundle Android vérifiés.

### Avant d'ouvrir la bêta

| Étape | Qui |
|---|---|
| Passer la liste de contrôle de [`compte-rendu-i.md`](compte-rendu-i.md) sur un téléphone, dans les trois jeux de couleurs | le propriétaire |
| Décider les choix à valider des PR 15 (plan importé) et 17 (compagnon), et les écarts restants du compte rendu I | le propriétaire |
| Ouvrir chaque lien des deux plans d'exemple puis `npm run plan -- marquer` ; confirmer les adresses OpenClassrooms `/fr/` et deux réponses du quiz santé | l'animateur |
| Ouvrir les 43 ressources du catalogue Python et les dater de même | l'animateur |
| Produire le plan de chaque testeur avec `npm run plan` et la relecture de [`relecture-plan.md`](relecture-plan.md) | l'animateur |

### Ensuite, comme prévu dans le cahier

| Lot | Contenu | Porte |
|---|---|---|
| **3 · Plan généré par l'IA** | **En cours** ([`spec-plan-ia.md`](spec-plan-ia.md)) : DeepSeek `deepseek-flash`, fonction serveur, diagnostic et génération dans l'application faits, mise en ligne sur Cloudflare Workers en cours. Reste : comparaison avec 1 ou 2 autres fournisseurs ; diagnostic de 3 à 5 questions (F2) ; fonction serveur qui garde la clé ; génération dans l'application (F3) ; relecture et modification du plan par l'utilisateur (F4) ; messages personnels sur son « pourquoi » (F30) ; plans de référence ; banque de questions ; décision sur la seconde niche. Reprend le prompt, le format et l'outil du lot P | Les plans générés sont jugés réalistes sur une série d'objectifs tests |
| **4 · Test réel** | 8 semaines avec un petit groupe ; indicateurs mesurés à partir des journaux exportés ; préparation de concours en parallèle si le lot 3 le décide ; devis d'illustrateurs | Élargir, corriger ou arrêter |

### Après la V1 (« Plus tard » dans le cahier)

| Sujet | Réf. |
|---|---|
| Autres univers : archipel, montagne (avec l'apprenti ninja), forêt, ville (l'univers sobre pour adultes) | F24 |
| Illustration professionnelle de Mira et Rigel, avec cession des droits, avant le lancement public | onglet Personnages |
| Expressions supplémentaires du personnage | onglet Personnages |
| Parcours web (HTML, CSS, JavaScript), puis iOS | hors périmètre V1 |
| Replanification, correction et bilan rédigés par l'IA | F15, F16, F25 |
| Plusieurs objectifs, binôme ou groupe, compte et synchronisation | F17, F18, F19 |
| Révision adaptative (FSRS) | F32 |
| Enjeu financier, parcours d'experts, import de données de sport | hors périmètre V1 |

## Comment les lots de la bêta ont été menés

Le critère était le fichier touché : deux lots qui modifient le même fichier ne tournent pas
en même temps. P2 et U1, qui ne créaient que des fichiers nouveaux, ont tourné en parallèle
de C ; P1 est passé avant U2, car tous deux touchent l'installation et la sauvegarde ; I a
fermé la série. Chaque fusion est notée dans la section Suivi de
[`lots-paralleles.md`](lots-paralleles.md). Le prompt de chaque lot reste dans sa
spécification, pour mémoire ; celui de I a laissé place à son compte rendu.

## Décisions ouvertes, toutes spécifications confondues

| Où | Décision |
|---|---|
| Document « choix à valider du lot 2 » | Les choix A7 non traités par le lot C |
| `spec-visuel.md` § 15 | D1 à D4 appliquées selon les recommandations (Aube par défaut, trois jeux, note dans un panneau du bas, « Je bloque ») ; à confirmer sur le téléphone |
| `compte-rendu-v6.md` | Agrandissement du texte plafonné à 1,3 et notes « choix à valider » des lots V ; les écarts « Je suis bloqué », titre « Carte » et deux composants proches sont réglés |
| `compte-rendu-a10.md` | Écarts 3 à 5 (projection dès le quatorzième jour, thème système, `--legacy-peer-deps`) ; les écarts 1 et 2 sont réglés par le lot C |
| PR 15 (lot P1) | 7 choix : catalogue rangé avec le parcours, clé toujours écrite, catégories de révision identifiées par la question, « Pas noté… » pour une catégorie inconnue, catalogue toujours exporté, « Commencer ce parcours » qui continue l'installation, lien de restauration à la première étape |
| PR 17 (lot U2) | 7 choix : compagnon rangé avec le parcours, `CarteOption` avec image plutôt que `CarteChoix`, « Ton soi idéal » en registre sobre dans la replanification, nom qui suit le personnage tant qu'il n'est pas personnalisé, compagnon gardé au changement de parcours, Mira pour une ancienne sauvegarde, « Ton soi idéal » sur l'écran de bienvenue |
| `compte-rendu-i.md` | 4 écarts restants (voir le compte rendu) |
| `spec-plan-ia.md` § 6 | IA-D2 à IA-D4 (IA-D1 décidée : Cloudflare Workers) : liens non ouverts acceptés avec une note, réflexion désactivée, codes d'invitation |
| Avant la bêta | Les ressources du catalogue Python et des deux plans d'exemple n'ont encore jamais été ouvertes par une personne (`verifie_le` vide) |

## Décisions prises

| Date | Décision |
|---|---|
| 17 décembre 2026 | Cahier des charges affiné (orienter, rappeler, mémoriser) : les jalons restent validés par une épreuve réussie et bloquante ; seule la déclaration plus légère est retenue (lot J2 : jusqu'à 3 séances d'un coup, messages d'absence sans reproche). |
| 17 décembre 2026 | Fournisseur d'IA : **DeepSeek, modèle `deepseek-flash`**, choisi par le propriétaire (P-D4 close). La clé reste sur un serveur, jamais dans l'application ([`spec-plan-ia.md`](spec-plan-ia.md)). |
| 17 décembre 2026 | La bêta s'ouvre à des objectifs autres que Python, par un plan généré hors de l'application et relu par l'animateur (lot P). Écart assumé avec « Python seul en V1 » du cahier, pour la bêta seulement. |
| 17 décembre 2026 | « Univers » pour la galaxie et les suivants, « jeu de couleurs » pour Aube, Nuit calme et Papier et encre. |
| 17 décembre 2026 | Le lot U remplace le lot V5 « réservé » : Mira et Rigel arrivent dans la bêta, en croquis. |
| 17 décembre 2026 | L'onglet de la carte s'appelle « Carte » ; le mot « Galaxie » n'est plus affiché (choix du propriétaire, lot V6). |
| 17 décembre 2026 | La planche des personnages (`docs/maquettes/personnages.png`) est validée : Mira et Rigel sont branchés dans l'application (lot U2). |
| 17 décembre 2026 | U-D1 à U-D4 et P-D1 à P-D3 appliquées selon les recommandations de leurs spécifications. |
