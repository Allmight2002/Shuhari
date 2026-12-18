# Lot J3 · Reprendre après une pause

- Établi le 2026-12-18, à partir de `propositions/avis-cahier-des-charges.md` (section 3, lot J3).
- Objet : après une pause, rappeler où on en était, sans reproche, et proposer d'alléger.

## Choix

- **J3-a, le seuil :** celui de l'absence du moteur, `SEUILS.joursAbsence` (4 jours sans séance,
  épreuve ni révision). L'écran et les messages d'absence parlent donc du même moment. Une
  replanification, un message ou un refus ne comptent pas comme activité, comme pour l'absence.
  Passer à 7 jours revient à changer `JOURS_REPRISE` dans `app/src/logique/reprise.ts`.
- **Une fois par pause :** la pause est identifiée par le parcours et le jour de la dernière
  activité (ou du départ). L'écran ne revient pas tant qu'aucune activité n'a eu lieu, même après
  un plan allégé ; une nouvelle activité suivie d'une nouvelle pause le fait revenir.
- **Devant une épreuve :** l'écran est montré aussi, avec « L'épreuve du jalon » comme suite.
- **Parcours terminé :** jamais d'écran.

## Écran « On reprend » (`/reprise`)

Ouvert par l'accueil, à l'ouverture de l'application, pour le parcours affiché :

- « Content de te revoir » (avec le prénom s'il est connu), le jour de la dernière activité ;
- **Ta dernière séance** : titre, place dans l'étape, jour ;
- **Ta dernière note** : la plus récente de Ma mémoire (note libre ou note de séance), coupée à
  200 caractères, avec un lien vers Ma mémoire ; absente s'il n'y a pas de note ;
- **Ce qui vient ensuite** : la prochaine séance et sa durée, ou l'épreuve du jalon ;
- **Si le rythme était trop serré** : « Alléger le rythme » ouvre Revoir le plan avec l'option
  présélectionnée (même règle que Je bloque : rien au rythme minimal) ; sur une date fixe,
  « Revoir le plan » ; « Rien ne change tant que tu ne valides pas ton choix. »
- Bouton principal « Reprendre », qui revient à la carte.

## Données

Rien n'est écrit dans le parcours ni dans la sauvegarde. Les pauses déjà vues sont gardées sous
`shuhari.reprise` (liste des 20 dernières clés) ; une valeur illisible donne une liste vide
(l'écran reviendrait une fois au plus).

## Vérifications

`tests/app-reprise.test.ts` (25 tests) : seuil, une fois par pause, nouvelle pause, plan allégé,
épreuve, parcours terminé, deux parcours, contenu de l'écran, note coupée, alléger et date fixe,
rien d'écrit dans le parcours, stockage simulé. Rien n'est testé sur téléphone.
