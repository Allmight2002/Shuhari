# Plans d'exemple hors programmation (lot P3)

Deux plans écrits avec l'outil `npm run plan` (lot P2), pour montrer que la chaîne
fonctionne hors programmation et servir de référence de qualité au lot 3. Ils ne sont pas
intégrés à l'application : ils s'envoient comme le plan d'un testeur.
Spécification : [`docs/spec-plan-importe.md`](../../docs/spec-plan-importe.md), section 9.

| Fichier | Objectif | Épreuves |
|---|---|---|
| `vente-entretien-decouverte.shuhari.json` (+ fiche `.md`) | Mener un entretien de découverte client structuré | 2 quiz, 1 production (trame), 2 mesures (jeux de rôle, 3 entretiens) |
| `sante-lecture-critique.shuhari.json` (+ fiche `.md`) | Lire et critiquer un article scientifique en santé | 4 quiz, 1 production (fiche de lecture critique) |

Entrées fictives communes : départ le 2027-01-04, date visée le 2027-02-15 (6 semaines,
échéance souple), 3 séances de 30 minutes par semaine, niveau débutant.

## Comment ils ont été produits

```sh
npm run plan -- prompt --objectif "Mener un entretien de découverte client structuré" \
  --date 2027-02-15 --echeance souple --rythme 3 --duree 30 --niveau "débutant" \
  --depart 2027-01-04 --sortie /tmp/prompt.txt
# réponse rédigée en suivant ce prompt, enregistrée dans /tmp/reponse.txt
npm run plan -- assembler /tmp/reponse.txt --depart 2027-01-04 \
  --sortie data/exemples/vente-entretien-decouverte.shuhari.json
npm run plan -- verifier data/exemples/vente-entretien-decouverte.shuhari.json --brouillon
npm run plan -- fiche data/exemples/vente-entretien-decouverte.shuhari.json \
  --sortie data/exemples/vente-entretien-decouverte.md
```

Même chose pour le plan santé, avec l'objectif « Lire et critiquer un article scientifique
en santé ».

## Avant de les envoyer à quelqu'un

Les ressources ont `verifie_le: null` : personne ne les a encore ouvertes. Le propriétaire du
projet ouvre chaque lien (`npm run plan -- liens <fichier>`), relit la fiche avec la liste de
[`docs/relecture-plan.md`](../../docs/relecture-plan.md), puis :

```sh
npm run plan -- marquer data/exemples/<plan>.shuhari.json --tout   # ou --ids a,b,c
npm run plan -- verifier data/exemples/<plan>.shuhari.json
npm run plan -- fiche data/exemples/<plan>.shuhari.json --sortie data/exemples/<plan>.md
```

Le test `tests/plan-exemples.test.ts` vérifie que les deux fichiers passent `verifier
--brouillon` sans erreur bloquante et que chaque fiche est à jour : après un `marquer`,
régénérez la fiche.
