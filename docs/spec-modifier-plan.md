# Lot J9 · Modifier son plan

- Établi le 2026-12-18, à partir de `propositions/avis-cahier-des-charges.md` (section 3, lot J9,
  fonction F4).
- Objet : renommer, retirer ou ajouter une étape ou une capacité, avant l'adoption du plan (dans
  l'aperçu) et après (écran « Modifier mon plan »).

## Choix

- **J9-a, ce qui reste figé une fois commencé :** une étape est figée quand elle est validée, ou
  quand elle est l'étape en cours et qu'une séance y est déclarée ou son épreuve tentée (même
  ratée). Parcours terminé : tout est figé. Une étape figée **se renomme** mais **ne se retire
  pas**, et aucune étape ne s'insère avant elle. Les jalons passés et le journal ne sont jamais
  réécrits. Une compétence acquise ne reçoit plus d'étape. Les capacités restent modifiables
  partout (elles ne portent ni séance ni épreuve).
- **Journal :** après l'adoption, chaque modification ajoute un événement `modification`
  (réaction, comme une révision). Avant l'adoption, rien n'est noté : c'est encore un aperçu.
- **Étape ajoutée :** la personne donne un titre, une à huit notions et un nombre de séances
  (1 à 20). Les séances prennent la durée moyenne du plan et la ressource de la séance qui
  précède, ou aucune si elle n'en a pas (lot J8) ; en tête du plan, celle de la première séance. L'épreuve est une production auto-évaluée (« Montre ce
  que tu sais faire sur : … »), seul type qui ne demande pas de questions écrites à la main.
- **Dates :** l'étape ajoutée dure `ceil(séances × 7 ÷ rythme)` jours depuis le jalon précédent
  (le départ en tête du plan ; après l'adoption, pas avant aujourd'hui). Les jalons suivants
  reculent d'autant et une date visée souple recule si elle est dépassée ; une date **fixe**
  dépassée fait refuser l'ajout. Une étape retirée rend sa durée : les jalons suivants avancent,
  la date visée ne bouge pas.
- **Évaluations de départ et finale :** avant toute évaluation passée, les questions d'une notion
  qui quitte le plan sont retirées (les évaluations disparaissent si un côté se vide). Après une
  évaluation passée, retirer une étape qui porte une notion évaluée est refusé, pour que les
  résultats déjà notés gardent leur sens.
- **Ma mémoire :** une note désigne l'étape par sa position ; une insertion ou un retrait avant
  elle la recale. La chronologie montre « Plan modifié » avec le titre concerné.

## Modèle

```ts
// src/modification.ts
type ModificationPlan =
  | { action: "renommer_etape"; competence; etape; titre }
  | { action: "retirer_etape"; competence; etape }
  | { action: "ajouter_etape"; competence; position; titre; notions; seances; duree_min? }
  | { action: "renommer_capacite"; competence; capacite; texte }
  | { action: "retirer_capacite"; competence; capacite }
  | { action: "ajouter_capacite"; competence; texte };

// src/types.ts, nouvel événement du journal
{ type: "modification"; quand; action; competence; etape?; capacite?; texte }
```

- `modifierPlanAvantAdoption(plan, depart, m)` et `modifierSuivi(suivi, quand, m)` renvoient le
  plan ou le suivi modifié, ou une erreur (`etape_figee`, `competence_acquise`,
  `competence_vide`, `capacite_unique`, `notion_evaluee`, `date_fixe_depassee`…). Le plan
  modifié repasse toujours `validerPlan`.
- `texte` garde le nouveau titre, ou le titre retiré, pour que la chronologie reste lisible
  après d'autres modifications.

## Sauvegarde

- L'import accepte l'événement `modification` (action connue, indices entiers, texte). Le
  journal se relit à l'identique : séances, épreuves et révisions ne touchent que des étapes
  qu'une modification ne déplace pas (une étape figée ne bouge pas, rien ne s'insère avant).
- Une sauvegarde d'avant le lot se relit sans changement. Une sauvegarde qui contient une
  modification n'est pas lisible par une version de l'app d'avant le lot.

## Tests

`tests/modification.test.ts` (moteur, sauvegarde) et `tests/app-modifier-plan.test.ts` (écran,
Ma mémoire, menu).
