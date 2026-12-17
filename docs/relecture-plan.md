# Relecture d'un plan avant l'envoi

- Pour : l'animateur de la bêta, avant d'envoyer `plan.shuhari.json` à un testeur.
- Source : [`spec-plan-importe.md`](spec-plan-importe.md), sections 2, 4 et 5. La commande
  `npm run plan -- fiche` reprend la liste ci-dessous en cases à cocher, en tête de chaque fiche.

## Liste de relecture

- [ ] L'objectif est celui du testeur, dans ses mots.
- [ ] La date d'arrivée et le rythme sont tenables pour sa semaine.
- [ ] Chaque lien s'ouvre, est gratuit, et correspond au titre de la séance.
- [ ] Chaque titre de séance dit l'action concrète à faire, sans avoir à ouvrir de lien.
- [ ] Chaque question a une seule bonne réponse, et je saurais la justifier.
- [ ] Les épreuves « mesure » et « production » ont un critère que le testeur peut juger seul.
- [ ] Rien ne ressemble à un conseil professionnel sur un cas réel.
- [ ] La première semaine est facile : le testeur doit réussir sa première séance.

## Le circuit, commande par commande

Les fichiers d'un vrai testeur restent dans `plans-testeurs/<id>/`, ignoré par Git. `<id>`
est un code (par exemple `t07`), jamais un nom.

```sh
mkdir -p plans-testeurs/t07

# 1. Le prompt, à coller dans l'IA de votre choix (départ : demain par défaut)
npm run plan -- prompt --objectif "Mener un entretien de découverte client" \
  --date 2027-02-15 --echeance souple --rythme 3 --duree 30 \
  --niveau "débutant" --depart 2027-01-04 --sortie plans-testeurs/t07/prompt.txt

# 2. La réponse de l'IA, enregistrée telle quelle dans plans-testeurs/t07/reponse.txt,
#    puis le fichier de plan (même départ que le prompt)
npm run plan -- assembler plans-testeurs/t07/reponse.txt --depart 2027-01-04 \
  --sortie plans-testeurs/t07/plan.shuhari.json

# 3. Vérification ; tant qu'il reste des erreurs bloquantes, on les renvoie à l'IA
#    dans la même conversation et on recommence l'étape 2
npm run plan -- verifier plans-testeurs/t07/plan.shuhari.json --brouillon

# 4. La fiche à relire avec la liste ci-dessus, et les liens à ouvrir un à un
npm run plan -- fiche plans-testeurs/t07/plan.shuhari.json --sortie plans-testeurs/t07/fiche.md
npm run plan -- liens plans-testeurs/t07/plan.shuhari.json

# 5. Une fois chaque lien ouvert : on date les ressources, puis vérification finale
npm run plan -- marquer plans-testeurs/t07/plan.shuhari.json --tout
npm run plan -- verifier plans-testeurs/t07/plan.shuhari.json
```

Un lien mort ou payant : on demande à l'IA une autre ressource pour cette séance, on refait
l'étape 2, puis on ne date que les ressources ouvertes (`marquer … --ids a,b,c`).

## Ce que l'outil vérifie, et ce qui reste à vous

| Règle | Outil | Vous |
|---|---|---|
| Format, catalogue, dates des jalons, questions et évaluations | refus (comme l'application) | — |
| Jalons après le départ, date visée après le départ | refus | — |
| Ressource citée jamais ouverte (`verifie_le` à `null`) | refus, avertissement avec `--brouillon` | ouvrir chaque lien |
| 4 à 12 semaines, 2 à 5 compétences, 1 à 4 étapes par compétence | avertissement | juger si l'écart se justifie |
| Séances de 10 à 90 minutes, proches de la durée moyenne ; séances par semaine proches du rythme | avertissement | — |
| Épreuve finale « production » ou « mesure » | avertissement | — |
| Questions qui se répondent depuis une notification (choix de 10 caractères au plus) | avertissement | — |
| Une seule bonne réponse, critère jugeable seul, pas de cas réel, français et tutoiement, première semaine facile | — | liste de relecture |

## Données des testeurs

- Pas de nom, pas de donnée de santé, pas d'information sur une autre personne dans les
  entrées du prompt.
- L'objectif du testeur part chez le fournisseur d'IA que vous choisissez : le testeur en est
  informé et donne son accord avant de remplir le questionnaire.
- Rien de `plans-testeurs/` ne va dans le dépôt.
