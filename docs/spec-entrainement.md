# Programmes d'entraînement

> Demande du 21 décembre 2026 : un objectif comme « renforcement musculaire sur 1 an » doit
> donner des exercices à répéter, pas un cours. Le programme vient de l'IA, rien n'est écrit
> en dur dans l'application.

## 1. Le type, deviné par l'IA

À la création, l'application envoie `type: "auto"`. La fonction serveur fait un premier petit
appel qui classe l'objectif (`apprentissage`, `entrainement` ou `mixte`), puis utilise le
prompt de ce type. L'aperçu affiche le type ; « Ce n'est pas ça » refait le plan avec le type
choisi. Une demande sans `type` (application plus ancienne) donne un plan d'apprentissage,
comme avant.

Un entraînement peut couvrir 52 semaines. Un plan d'apprentissage reste ramené à 26.

## 2. Ce que l'IA écrit

Un programme compact (`ia/prompt-entrainement.ts`) : des phases, pour chacune 1 à 4 séances
types avec leurs exercices (séries, quantité, unité, repos), les mesures du test, et la règle
de progression (ajout par semaine et par bloc, part du résultat du test, semaine allégée,
longueur des blocs).

## 3. Ce que le code fait

- `ia/entrainement.ts` vérifie la réponse (les erreurs repartent à l'IA une fois) et la
  déroule en un plan ordinaire : une compétence par phase, une étape par bloc, les séances
  types à tour de rôle, la première séance étant un test de départ.
- `src/entrainement.ts` calcule les séries du jour : la quantité de départ, puis la part du
  dernier test réussi, l'ajout de la semaine, l'allègement avant le test.
- Le test de fin de bloc demande un nombre par mesure. Le bloc est validé quand aucune mesure
  ne recule par rapport au dernier résultat retenu (sauf routine sans date de fin, section 4).

## 4. La routine sans date de fin

> Demande du 27 décembre 2026 (« Sans date de fin », puis « Oui, code ça ») : des séances types
> qui reviennent chaque semaine jusqu'à ce que la personne arrête.

- Sans date précise ni « date imposée », l'application envoie `sans_fin: true`. La durée choisie
  au formulaire ne compte alors pas pour un entraînement. Une date précise garde une fin.
- La fonction serveur écrit la première année (52 semaines) et marque le programme
  (`programme.sans_fin`). Les types « apprentissage » et « mixte » gardent leur date de fin.
- Le moteur garde toujours un bloc d'avance : quand le dernier bloc commence, il en ajoute un
  (`prolongerRoutine`), avec les séances types de la dernière phase. Les exercices sans mesure
  ne montent plus, les autres suivent les tests.
- Le test ne bloque pas : un résultat plus faible fait baisser les répétitions.
- L'application n'affiche ni total de séances ni date d'arrivée. La routine s'arrête depuis
  « Mes parcours ».
- Un programme créé avant cette version ne change pas.

## 5. Limites connues

- Recalculer un parcours repart d'un nouveau test de départ : les anciens résultats ne sont
  pas repris.
- Un objectif mixte donne un seul programme ; sa partie à apprendre n'a pas de quiz.
