# Lot J4 · Ma mémoire

- Établi le 2026-12-17, à partir de `propositions/avis-cahier-des-charges.md` (section 3, lot J4).
- Objet : garder la mémoire du parcours (difficultés, réussites, astuces, ce que je retiens) et
  la raconter dans un écran chronologique. Le lot J5 (rappels tirés de la mémoire) s'appuie sur
  le modèle décrit ici.

## Choix

- **J4-a, les genres :** les quatre sont gardés : `retiens` (Je retiens), `difficulte`
  (Difficulté), `reussite` (Réussite), `astuce` (Astuce).
- **J4-b, bilan périodique :** aucun en plus du bilan de compétence (le soleil). Pas de
  troisième mécanisme d'évaluation.
- **Confidentialité :** les notes restent sur le téléphone et dans la sauvegarde que la personne
  exporte elle-même. Elles ne sont **jamais envoyées à l'IA** : la demande de plan ne lit que
  l'historique mesuré (`logique/historique.ts`), qui n'en contient aucune
  (`tests/app-memoire.test.ts`, J4-6).

## Modèle de données

Le journal du moteur (`src/`) n'est pas modifié. Les notes libres sont rangées à part, comme les
lectures conseillées :

```ts
// app/src/logique/memoire.ts
type GenreNote = 'retiens' | 'difficulte' | 'reussite' | 'astuce';

interface NoteMemoire {
  id: string;            // stable dans le parcours, tiré de l'instant : « 202612172105a »
  quand: Instant;        // « AAAA-MM-JJTHH:MM », heure du téléphone
  genre: GenreNote;
  texte: string;         // 1 à 500 caractères, espaces de bord retirés
  etape: number | null;  // index global de l'étape en cours à l'écriture (comme EvenementEpreuve.etape), null si parcours terminé
}

// app/src/parcours.ts
interface Parcours { /* … */ memoire?: NoteMemoire[] }   // absent = aucune note
```

- **Stockage :** clé `shuhari.p.<id>.memoire` (JSON, liste), écrite avec les autres parties du
  parcours, effacée avec elles. Une valeur illisible donne une mémoire vide et n'empêche jamais
  d'ouvrir le parcours.
- **Sauvegarde :** champ `memoire` au niveau principal du fichier (parcours affiché) et dans
  chaque entrée de `autres[]` (version 2). Le format `shuhari-journal` et ses versions ne changent
  pas : une version plus ancienne de l'application ignore le champ ; une sauvegarde sans le champ
  se relit sans notes. Une note abîmée est écartée, jamais la sauvegarde.
- **Notes de séance :** les notes « Ce que je retiens » écrites en déclarant une séance restent
  dans le journal (`{ type: "seance", note }`). Elles ne sont pas recopiées : `toutesLesNotes(p)`
  les lit comme des notes de genre `retiens`, rattachées à l'étape de leur séance
  (`source: 'seance'`, non retirables depuis Ma mémoire).

## Fonctions pour la suite (J5)

Toutes dans `app/src/logique/memoire.ts`, pures, sans React Native :

| Fonction | Rend |
|---|---|
| `toutesLesNotes(p)` | toutes les notes (libres et de séance), chronologiques, avec `competence` et `source` |
| `notesDeCompetence(p, i)` | les notes d'une compétence |
| `jalonPasse(p, etape)` | l'instant de la première épreuve réussie de l'étape, ou null |
| `difficultesSurmontees(p)` | chaque difficulté dont le jalon de l'étape a été validé après elle, avec l'instant du jalon |
| `chronologie(p, filtre)` | les entrées de l'écran, la plus récente en premier |

Le lot J5 s'en sert dans `app/src/logique/souvenirs.ts` (voir `docs/spec-notifications.md`, section 6.5). Deux points à garder en tête : un texte de note peut être personnel (citer ou faire
allusion, décision J5-a) ; un plan modifié (J9) peut déplacer les index d'étape, `etape` est
l'index au moment de l'écriture.

## Écrans

- **Ma mémoire** (`/memoire`, entrée de menu après « Mon parcours ») : objectif, résumé
  (« 3 notes · 2 jalons validés »), filtres Tout / Je retiens / Difficulté / Réussite / Astuce,
  puis la chronologie groupée par jour : notes, départ, jalons validés, compétences acquises
  (lien vers le bilan), plans revus (décaler, alléger, intensifier) et évaluations. Les séances
  sans note, les révisions et les messages n'y figurent pas.
  Bouton principal « Ajouter une note » : genre, texte, enregistrement. Une note libre peut
  être retirée (confirmation). `?ajout=<genre>` ouvre le formulaire avec ce genre ;
  `?id=<parcours>` montre la mémoire d'un parcours terminé ou arrêté, en lecture seule.
- **Je bloque :** « Noter cette difficulté » ouvre Ma mémoire avec le genre Difficulté.
- **Mon parcours :** sous la liste des compétences, les capacités de la compétence en cours
  (« À la fin de … »). Le bilan de compétence montre déjà « Ce que tu sais faire » ; il ajoute
  « Tes notes » sur cette compétence.

## Vérifications

`tests/app-memoire.test.ts` : lecture tolérante, écriture et retrait, chronologie, filtres,
bilan, difficultés surmontées, sauvegardes (avec et sans champ, version 2, champ abîmé),
stockage simulé, rien dans la demande à l'IA. Rien n'est testé sur téléphone.
