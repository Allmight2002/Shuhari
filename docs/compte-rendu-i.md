# Compte rendu du lot I : intégration de la bêta

Lots fusionnés dans `main` le 17 décembre 2026, dans cet ordre : 0 (PR 11), C (PR 12),
P2 (PR 13), U1 (PR 14), P1 (PR 15), P3 (PR 16), U2 (PR 17), puis I. Chaque fusion a été
vérifiée sur `main` à jour avant d'être faite ; le détail est dans
[`lots-paralleles.md`](lots-paralleles.md).

## Ce que I a changé

- Installation, étape « Ton compagnon » : le champ « Son nom » est maintenant prérempli avec
  le nom par défaut du personnage (section 6.1 de `spec-univers.md`), et il suit le
  personnage choisi tant que l'utilisateur n'a pas tapé un autre nom, comme dans les
  réglages. C'est le seul écart corrigé ici, car il était petit et sûr ; les autres sont
  listés plus bas.
- Ce compte rendu.

## Contrôles exécutés

| Contrôle | Résultat |
|---|---|
| `npm run verifier` à la racine | vert : 44 fichiers, 775 tests |
| `npx tsc --noEmit` dans `app/` | vert |
| Bundle Android (`expo export:embed`, Node 24) | construit, 1476 modules ; `SvgXml`, la clé `shuhari.compagnon` et les textes du compagnon sont dans le bundle |
| `npm run plan -- verifier <fichier> --brouillon` sur les deux plans de `data/exemples/` | aucune erreur bloquante ; seul avertissement : les liens n'ont pas encore été ouverts par une personne |
| Lecture du code contre les sections 3 et 8 de `spec-plan-importe.md` | voir ci-dessous |
| Lecture du code contre la section 6 de `spec-univers.md` | voir ci-dessous |
| APK de release | construit sur GitHub Actions (workflow « APK Android ») depuis `main` après fusion de I ; voir la release de test |

Non vérifié : tout ce qui demande un téléphone (rendu des images, sélecteur de fichier,
notifications à boutons, restauration sur un téléphone vierge). C'est l'objet de la liste
de contrôle ci-dessous.

## Lecture du code contre les règles

### Plan importé (`spec-plan-importe.md`)

- **Section 3, ordre d'ouverture** : `lirePlanImporte` vérifie le JSON, `format` et
  `version`, puis `validerCatalogue` et `validerPlanAvecCatalogue`, puis la date
  `verifie_le` de chaque ressource citée. Un refus ne touche à rien et montre trois erreurs
  au plus, puis « et n autres », et la phrase « Redemande le fichier à la personne qui te
  l'a envoyé. Rien n'a été changé. ».
- **Section 3, décalage** : les dates du plan sont décalées pour que `depart` devienne le
  jour de l'ouverture (`decalerPlan`).
- **8.1** : le catalogue est rangé sous `shuhari.catalogue`, écrit avec le parcours en un
  seul `multiSet`, sous le verrou `enSerie`. Clé absente : catalogue du parcours d'exemple.
  `PLAN_EXEMPLE`, `CATALOGUE_EXEMPLE` et `DEPART_EXEMPLE` sont dans `moteur.ts` ; aucun écran
  ne lit plus `PLAN` ni `CATALOGUE`. « Je bloque » propose les ressources du catalogue actif.
- **8.2** : les catégories de révision viennent du plan du parcours (`preparerCategories`,
  appelée avant chaque programmation : ouverture, tâche en arrière-plan, changement de
  parcours, restauration). Leur identifiant est tiré du contenu de la question. Une réponse
  pour une catégorie inconnue ou une question changée ne change pas le journal.
- **8.3** : étape « Ton parcours » avec « Ouvrir mon plan » (aperçu : objectif, compétences,
  séances, rythme, durée moyenne calculée, date d'arrivée) et « Essayer le parcours
  d'exemple ». Le lien vers la restauration reste à part.
- **8.4** : « Changer de parcours » est la dernière entrée du menu ; l'écran propose d'abord
  une sauvegarde, montre le même aperçu, demande une confirmation, garde les réglages et
  reprogramme les notifications.
- **8.5** : l'export ajoute `catalogue` ; un test vérifie que `importerJournal` du moteur
  l'ignore ; une sauvegarde du lot 2 se restaure avec le catalogue d'exemple.
- **8.6** : plus aucun texte visible ne suppose Python, sauf le nom du parcours d'exemple
  (« Python pour débutant complet ») et l'épreuve « sortie », comme prévu.

### Univers (`spec-univers.md`, section 6)

- **6.1** : l'étape « Ton compagnon » vient après « Bienvenue » et avant « Ton » ; le bloc du
  registre a quitté l'étape « Ton » ; phrase d'explication, trois choix, champ « Son nom »
  masqué pour le cercle (prérempli depuis ce lot).
- **6.2** : section « Compagnon » des réglages avec les mêmes choix ; changer de personnage
  ne touche ni le journal ni le palier (testé).
- **6.3** : `FigureCompagnon` dessine l'image du personnage au palier courant dans son
  médaillon (registre personnage) ou le cercle (registre sobre), aux tailles du lot V,
  partout où elle était déjà.
- **6.4** : le bilan de compétence montre la nouvelle image et « Mira a changé : … » quand
  le palier monte, rien sinon.
- **6.5** : les textes de la carte, de la galaxie et des bilans passent par le vocabulaire
  du paquet ; les noms internes du code n'ont pas changé.
- **6.6** : les phrases à la troisième personne utilisent le nom choisi en registre
  personnage ; la banque de messages n'a pas changé.
- **6.7** : l'export ajoute `compagnon` ; un champ absent ou illisible donne Mira.

## Écarts trouvés (non corrigés, chacun peut devenir un lot)

1. **`CarteOption` au lieu de `CarteChoix`** à l'étape « Ton compagnon » et dans les
   réglages : `CarteChoix` n'a pas de place pour une image, la figure est donc à droite d'une
   `CarteOption`. À valider à l'écran.
2. **Registre sobre et replanification** : les phrases de replanification disent « Ton soi
   idéal » en registre sobre. Ce n'est pas un nom, mais la section 6.6 dit que le registre
   sobre ne nomme personne : à confirmer.
3. **Plans d'exemple refusés par l'application** : les deux plans de `data/exemples/` n'ont
   aucun lien ouvert par une personne (`verifie_le` vide). L'application les refuse tant
   que quelqu'un n'a pas ouvert chaque lien puis lancé `npm run plan -- marquer`. Les
   adresses OpenClassrooms en `/fr/` et deux réponses du quiz santé (« Le témoin » pour le C
   de PICO, « Mesure » pour le biais limité par le double aveugle) sont à confirmer.
4. **Choix à valider des lots** : P1 (7 choix, dans la PR 15), U2 (7 choix, dans la PR 17)
   et les écarts restants de C (choix A7) restent ouverts.

## Liste de contrôle sur le téléphone

Données fictives seulement. À faire dans chacun des trois jeux de couleurs quand la ligne le
dit.

- [ ] Installer l'APK de la release de test et l'ouvrir.
- [ ] Ouvrir un plan importé (un plan fictif dont tous les liens sont marqués) : l'aperçu
      montre l'objectif, les compétences, les séances, le rythme, la durée et l'arrivée.
- [ ] Ouvrir un fichier abîmé : le refus dit ce qui ne va pas, sans trace technique, et
      rien n'est enregistré.
- [ ] Recommencer l'installation avec « Essayer le parcours d'exemple ».
- [ ] « Changer de parcours » depuis le menu : la sauvegarde est proposée, puis l'aperçu,
      puis la confirmation ; les réglages sont gardés.
- [ ] Choisir Mira, puis Rigel, puis le cercle, à l'installation et dans les réglages :
      la figure change, le palier reste le même.
- [ ] Renommer le compagnon (20 caractères au plus) : le nom apparaît dans Aujourd'hui, la
      légende de la Carte et les bilans.
- [ ] Valider une compétence qui fait changer de palier : le bilan montre la nouvelle image
      et la ligne « … a changé : … ».
- [ ] Répondre à une révision depuis une notification à boutons, avec un plan importé.
- [ ] Sauvegarder, désinstaller, réinstaller, restaurer : le parcours, le catalogue et le
      compagnon reviennent.
- [ ] Refaire l'installation, la figure du compagnon et la Carte dans les trois jeux de
      couleurs.
