# Feuille de route — tous les lots de Shuhari

- Mise à jour : 17 décembre 2026.
- Source : le cahier des charges (« Découpage en lots de développement », exigences F1 à
  F32, « Univers visuel », onglet « Personnages », « Hors périmètre de la V1 »), complété
  par les lots nés depuis : V (visuel), U (univers et personnages), P (plan importé) et C
  (corrections).

## Deux numérotations

- Les **grands lots** (0, 1, 1 bis, 2, 3, 4) sont les phases du cahier des charges. Chacun
  se ferme par une porte à franchir.
- À l'intérieur d'un grand lot, les **morceaux** confiés à des agents en parallèle portent
  une lettre : S1, A0 à A10 pour le lot 2 ([`lots-paralleles.md`](lots-paralleles.md)) ;
  V1 à V6, U1, U2, P1 à P3 et C pour finir la V1. « A10 » veut dire « le dixième morceau du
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
| 2 (S1, A0 à A10) | L'application Android avec le plan Python écrit à la main : galaxie, compagnon (apparence provisoire), épreuves, évaluations, révisions, replanification, bilans, notifications avec réponses, sauvegarde, « Je suis bloqué », APK |

### Pour finir la V1 et ouvrir la bêta

| Lot | Contenu | Spécification | Cahier |
|---|---|---|---|
| **C** | Corrections : décisions du document des choix à valider et 5 écarts relevés par A10 (`compte-rendu-a10.md`) | à écrire après vos décisions | revues |
| **V1 à V6** | Jeux de couleurs, polices, composants, icône, navigation à onglets, habillage des écrans, intégration | [`spec-visuel.md`](spec-visuel.md) | principes de légèreté, risque de surcharge visuelle |
| **U1, U2** | Univers galaxie en paquet de données ; Mira et Rigel, 10 croquis, choix et nom du compagnon | [`spec-univers.md`](spec-univers.md) | F5, F14, F22, onglet Personnages |
| **P1 à P3** | Plan généré hors de l'application et ouvert à l'installation, pour des objectifs autres que Python ; outil de vérification ; deux plans d'exemple | [`spec-plan-importe.md`](spec-plan-importe.md) | pont vers F3 (lot 3) |

### Ensuite, comme prévu dans le cahier

| Lot | Contenu | Porte |
|---|---|---|
| **3 · Plan généré par l'IA** | Choix du fournisseur (2 ou 3 comparés) ; diagnostic de 3 à 5 questions (F2) ; fonction serveur qui garde la clé ; génération dans l'application (F3) ; relecture et modification du plan par l'utilisateur (F4) ; messages personnels sur son « pourquoi » (F30) ; plans de référence ; banque de questions ; décision sur la seconde niche. Reprend le prompt, le format et l'outil du lot P | Les plans générés sont jugés réalistes sur une série d'objectifs tests |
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

## Ordre de lancement pour la bêta

Le critère est le fichier touché : deux lots qui modifient le même fichier ne tournent pas
en même temps.

| Vague | Lots | Pourquoi ainsi |
|---|---|---|
| **0, dès maintenant** | **P2** (outil), **U1** (croquis et paquet) ; **C** dès que les décisions sont prises | P2 et U1 ne créent que des fichiers nouveaux ; ils peuvent tourner pendant toutes les vagues suivantes |
| **1** | **V1** seul parmi les lots qui touchent l'application existante | fondations communes |
| **2** | **V3** seul (même remarque) ; **P3** dès que P2 est fusionné | navigation et Aujourd'hui, qui possèdent les fichiers partagés |
| **3** | **V2, V4a, V4b, V4d, P1** en parallèle | écrans différents ; P1 garde les signatures publiques de la logique |
| **4** | **V4c** | habille l'installation après que P1 y a ajouté le choix du parcours |
| *Porte* | Vous validez la planche des personnages (`docs/maquettes/personnages.png`, rendue par U1) | les croquis doivent vous plaire avant d'être branchés |
| **5** | **U2** | touche l'installation, les réglages, la galaxie et les bilans, déjà habillés |
| **6** | **V6** | intégration, nettoyage, APK et liste de contrôle sur le téléphone pour tout ce qui précède |
| **Bêta** | Vos testeurs, chacun avec son plan (P), sur le téléphone | — |

**Si les décisions du lot C tardent**, lancez les vagues 1 à 6 sans lui : C sera alors écrit
sur le code final et passera après V6.

Chaque lot a un prompt prêt à copier dans sa spécification. Les agents travaillent sur une
branche neuve créée depuis `main` à jour, ne poussent rien et rendent un compte rendu ; le
suivi est mis à jour après chaque fusion.

## Décisions ouvertes, toutes spécifications confondues

| Où | Décision |
|---|---|
| Document « choix à valider du lot 2 » | 47 choix et 5 écarts, colonne Décision à remplir (alimente C) |
| `spec-visuel.md` § 15 | D1 à D4 : jeu de couleurs par défaut, nombre de jeux, note dans un panneau du bas, « Je bloque » |
| `spec-univers.md` § 9 | U-D1 à U-D4 : croquis par l'agent pour la bêta, nom dans les phrases, Mira par défaut, étape « Ton compagnon » |
| `spec-plan-importe.md` § 13 | P-D1 à P-D4 : ressources non vérifiées refusées, parcours Python en exemple, objectifs des plans d'exemple, fournisseur d'IA de la bêta |
| Avant la bêta | Les 43 ressources du catalogue Python n'ont encore jamais été ouvertes par une personne (`verifie_le: null`) |

## Décisions prises

| Date | Décision |
|---|---|
| 17 décembre 2026 | La bêta s'ouvre à des objectifs autres que Python, par un plan généré hors de l'application et relu par l'animateur (lot P). Écart assumé avec « Python seul en V1 » du cahier, pour la bêta seulement. |
| 17 décembre 2026 | « Univers » pour la galaxie et les suivants, « jeu de couleurs » pour Aube, Nuit calme et Papier et encre. |
| 17 décembre 2026 | Le lot U remplace le lot V5 « réservé » : Mira et Rigel arrivent dans la bêta, en croquis. |
