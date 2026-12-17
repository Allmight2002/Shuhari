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
| 2 (S1, A0 à A10) | L'application Android avec le plan Python écrit à la main : galaxie, compagnon (apparence provisoire), épreuves, évaluations, révisions, replanification, bilans, notifications avec réponses, sauvegarde, « Je suis bloqué », APK |
| V1 à V6 (lot 2 bis) | L'apparence : trois jeux de couleurs, polices, composants, icône, navigation à onglets (Aujourd'hui, Carte, Bilans), écrans habillés ; fusionné le 17 décembre 2026, 626 tests ; écarts dans [`compte-rendu-v6.md`](compte-rendu-v6.md) |

### Pour finir la V1 et ouvrir la bêta

| Lot | Contenu | Spécification | Cahier |
|---|---|---|---|
| **C** | Corrections : décisions du document des choix à valider, 5 écarts relevés par A10 (`compte-rendu-a10.md`) et 5 écarts relevés par V6 (`compte-rendu-v6.md`) | à écrire après vos décisions | revues |
| **U1, U2** | Univers galaxie en paquet de données ; Mira et Rigel, 10 croquis, choix et nom du compagnon | [`spec-univers.md`](spec-univers.md) | F5, F14, F22, onglet Personnages |
| **P1 à P3** | Plan généré hors de l'application et ouvert à l'installation, pour des objectifs autres que Python ; outil de vérification ; deux plans d'exemple | [`spec-plan-importe.md`](spec-plan-importe.md) | pont vers F3 (lot 3) |
| **I** | Intégration de la bêta : APK, liste de contrôle sur le téléphone pour P et U, compte rendu | ci-dessous | porte du lot 2 bis |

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

Le lot visuel V est fait. Le critère reste le fichier touché : deux lots qui modifient le
même fichier ne tournent pas en même temps.

| Vague | Lots | Pourquoi ainsi |
|---|---|---|
| **1, dès maintenant** | **P2** (outil), **U1** (croquis et paquet), et **C** si vos décisions sont prises | P2 et U1 ne créent que des fichiers nouveaux ; C touche des écrans et la sauvegarde, que personne d'autre ne touche à ce moment-là |
| **2** | **P1** ; **P3** dès que P2 est fusionné | P1 touche l'installation, la sauvegarde et les notifications |
| *Porte* | Vous validez la planche des personnages (`docs/maquettes/personnages.png`, rendue par U1) | les croquis doivent vous plaire avant d'être branchés |
| **3** | **U2** | touche l'installation, les réglages et la sauvegarde après P1 |
| **4** | **I** | intégration, APK et liste de contrôle sur le téléphone |
| **Bêta** | Vos testeurs, chacun avec son plan (P), sur le téléphone | — |

**Si les décisions du lot C tardent**, lancez sans lui : C sera écrit sur le code final et
passera après I.

Chaque lot a un prompt prêt à copier dans sa spécification (celui de I est ci-dessous). Les
agents travaillent sur une branche neuve créée depuis `main` à jour, ne poussent rien et
rendent un compte rendu ; le suivi est mis à jour après chaque fusion.

### Prompt du lot I — Intégration de la bêta (après P1, P3 et U2)

```text
Tu reprends le lot I du projet Shuhari : l'intégration de la bêta. Les lots V, P1, P2, P3,
U1 et U2 sont fusionnés dans main (docs/feuille-de-route.md).

Lis docs/feuille-de-route.md, docs/spec-plan-importe.md et docs/spec-univers.md, puis
docs/compte-rendu-v6.md (modèle de compte rendu). Ne modifie ni src/ ni data/. Vérifie en
lisant le code que chaque exigence des sections 3 et 8 de spec-plan-importe.md et de la
section 6 de spec-univers.md est tenue ; ne corrige rien toi-même : chaque écart devient
une ligne du compte rendu. Fais tourner npm run verifier à la racine, npx tsc --noEmit dans
app/, construis le bundle Android (cd app && npx expo export:embed --platform android --dev
false --entry-file index.ts --bundle-output /tmp/bundle.js ; la CLI Expo demande Node 24),
et vérifie que les deux plans d'exemple de data/exemples/ passent npm run plan -- verifier
--brouillon.

Écris docs/compte-rendu-i.md : contrôles exécutés et résultats, écarts trouvés, et une
liste à cocher sur le téléphone : installer, ouvrir un plan importé, refuser un fichier
abîmé, essayer le parcours d'exemple, changer de parcours, choisir Mira, Rigel ou le
cercle, renommer le compagnon, voir un changement de palier au bilan, répondre à une
révision depuis une notification avec un plan importé, sauvegarder puis restaurer sur un
téléphone vierge, dans chaque jeu de couleurs. Données fictives seulement. Ne pousse, ne
fusionne et ne déploie rien sans demande explicite.
```

## Décisions ouvertes, toutes spécifications confondues

| Où | Décision |
|---|---|
| Document « choix à valider du lot 2 » | 47 choix et 5 écarts, colonne Décision à remplir (alimente C) |
| `spec-visuel.md` § 15 | D1 à D4 appliquées selon les recommandations par le lot V (Aube par défaut, trois jeux, note dans un panneau du bas, « Je bloque ») ; à confirmer sur le téléphone |
| `compte-rendu-v6.md` | 5 écarts (libellé « Je suis bloqué » dans Plus, titre « Carte », deux composants proches, agrandissement plafonné à 1,3, choix à valider des lots V) |
| `spec-univers.md` § 9 | U-D1 à U-D4 : croquis par l'agent pour la bêta, nom dans les phrases, Mira par défaut, étape « Ton compagnon » |
| `spec-plan-importe.md` § 13 | P-D1 à P-D4 : ressources non vérifiées refusées, parcours Python en exemple, objectifs des plans d'exemple, fournisseur d'IA de la bêta |
| Avant la bêta | Les 43 ressources du catalogue Python n'ont encore jamais été ouvertes par une personne (`verifie_le: null`) |

## Décisions prises

| Date | Décision |
|---|---|
| 17 décembre 2026 | La bêta s'ouvre à des objectifs autres que Python, par un plan généré hors de l'application et relu par l'animateur (lot P). Écart assumé avec « Python seul en V1 » du cahier, pour la bêta seulement. |
| 17 décembre 2026 | « Univers » pour la galaxie et les suivants, « jeu de couleurs » pour Aube, Nuit calme et Papier et encre. |
| 17 décembre 2026 | Le lot U remplace le lot V5 « réservé » : Mira et Rigel arrivent dans la bêta, en croquis. |
| 17 décembre 2026 | L'onglet de la carte s'appelle « Carte » ; le mot « Galaxie » n'est plus affiché (choix du propriétaire, lot V6). |
