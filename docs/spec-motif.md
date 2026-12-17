# Lot M : le but d'un parcours

État : codé (demande du 17/12/2026, « Code-le directement »).

## 1. Pourquoi

Le même objectif ne donne pas le même plan selon le but. Préparer un examen de B2 en juin et
apprendre une langue pour le plaisir ne gardent pas les mêmes étapes. Le but décide de ce
qu'il est important de sauter et de ce qu'il ne faut pas rater.

## 2. À la création du plan (« Créer mon plan »)

- **Pourquoi ? (facultatif)** juste sous « Que veux-tu apprendre ? » : un champ libre qui se
  lit après « pour », avec quatre exemples à toucher : « Un examen » (réussir un examen),
  « Le travail » (mon travail), « Un voyage » (un voyage), « Pour le plaisir » (le plaisir).
  Toucher un exemple remplit un champ vide ; un texte déjà écrit est gardé derrière l'exemple
  (« réussir un examen : le DELF en mars ») ; retoucher l'exemple choisi le retire.
- **Repliés derrière « Ajouter une date précise ou un niveau visé »** :
  - une date précise « JJ/MM/AAAA » (examen, concours), entre 2 et 26 semaines après demain ;
    elle remplace « En combien de temps ? » et rend l'échéance fixe ;
  - le niveau visé (« B2 », « tenir une conversation de 10 minutes »).
- Une seule question est donc ajoutée en avant ; créer un plan reste rapide.

## 3. Ce qui part chez l'IA

- La demande (`ia/contrat.ts`) porte deux champs facultatifs de 300 caractères au plus :
  `motivation` et `niveau_vise`. La date précise part comme `date_cible` avec
  `echeance: "fixe"`.
- Le prompt (`outils/plan/prompt.md`) avait déjà une entrée « Motivation » que l'application
  ne remplissait pas ; elle est remplie, et une entrée « Niveau visé à l'arrivée » s'ajoute.
- **Règle 17** : la motivation et le niveau visé décident de ce que le plan garde et saute
  (examen : couvrir ce que l'épreuve évalue, s'entraîner sur son format, mesurer le niveau visé
  à la dernière épreuve ; travail : situations du métier ; voyage : oral et quotidien ;
  plaisir : pratique, sans exhaustivité).
- Le plan rend une phrase facultative `plan.adaptation` (200 caractères demandés, 240
  acceptés) qui dit ce qu'il a gardé ou sauté à cause du but. Elle n'est jamais exigée : mal
  formée, elle est retirée avec un avertissement (`nettoyerAdaptation`, `src/validation.ts`).
- L'écran de relecture la montre dans une carte « Selon ton but ».
- Le résumé des parcours cochés (lot R4) part toujours avec la demande.

## 4. Ce qui est gardé, et où

- Le pourquoi devient `reglages.motivation` du parcours : c'est déjà le champ « Pourquoi tu
  veux apprendre » des Réglages, que le compagnon cite (« tu m'as dit que c'était pour… »).
  Un nouveau parcours ne reprend plus la motivation de l'autre parcours.
- Le niveau visé et la date précise vont dans l'entrée du parcours (`niveauVise`, `echeance`
  dans `shuhari.parcours`), à côté du niveau de départ.

## 5. Modifier son but (« Mes parcours » > « Mon but »)

- Chaque parcours en cours montre sa ligne de but (« Pour réussir le DELF · niveau visé : B2 ·
  date : lundi 1 mars ») et un lien « Mon but » (ou « Dire pourquoi tu apprends »).
- L'écran « Mon but » change le pourquoi, la date et le niveau visé sans toucher au plan.
- « Enregistrer et recalculer mon plan » ouvre « Créer mon plan » prérempli (objectif, rythme,
  durée moyenne, niveau, but, durée restante arrondie). « Utiliser ce plan » demande une
  confirmation, puis le nouveau plan remplace l'ancien : l'ancien passe à « arrêté » (ce qu'il
  a validé reste dans le profil et est proposé à l'IA), le nouveau commence aujourd'hui avec
  les mêmes réglages, compagnon et profil, et prend sa place sur la carte.

## 6. Non vérifié

- Aucun appel réel à DeepSeek avec ces champs : la règle 17 et la phrase d'adaptation sont
  testées avec le faux fournisseur seulement.
- Pas vu sur téléphone.
