# Lot J8 · Mes ressources

- Établi le 2026-12-18, à partir de `propositions/avis-cahier-des-charges.md` (section 3, lot J8).
- Objet : Shuhari n'est pas une plateforme de cours. La ressource de séance devient facultative,
  et la personne range ses propres ressources (cours, vidéos, livres, exercices) par compétence.
- Hors de ce lot : la proposition Shu, Ha, Ri (PR 34, décision J8-a). Elle n'est ni fusionnée ni
  intégrée ici ; la section « Avec Shu, Ha, Ri » dit comment les deux s'assembleraient.

## 1. La ressource de séance est facultative

- **Format du plan :** `Seance.ressource` devient `ressource?: string` (`src/types.ts`). Le moteur
  (`validerPlan`) accepte une séance sans ressource ; une ressource présente doit toujours être
  au catalogue (l'IA n'invente pas de lien), et une valeur vide ou d'un autre type reste refusée.
- **Catalogue :** `validerCatalogue` accepte une liste vide (plan dont aucune séance ne cite de
  ressource). Ce qui n'est pas une liste reste refusé.
- **Plans importés :** la règle « chaque ressource citée a été vérifiée par une personne » ne
  porte que sur les ressources citées ; un plan sans ressource s'ouvre.
- **IA :** la règle 6 du prompt (`outils/plan/prompt.md`, copié dans `ia/modele-prompt.ts`) dit
  que la ressource est facultative : l'IA n'en cite une que si elle est sûre que la page existe,
  et le catalogue ne contient que les ressources citées (vide si aucune). L'exemple du prompt
  garde ses ressources : il reste valide.
- **Outils :** `npm run plan` et `npm run oz` écrivent « sans ressource » pour une telle séance.
- L'application ne montrait déjà plus la ressource pendant la séance (lot R) : rien ne change à
  l'écran pour un plan qui en a.

## 2. Mes ressources

### Modèle

```ts
// app/src/logique/ressources.ts
type GenreRessource = 'cours' | 'video' | 'livre' | 'exercices' | 'autre';

interface RessourcePerso {
  id: string;                 // « r202612180930a », stable dans le parcours
  quand: Instant;             // ajout, heure du téléphone
  competence: number | null;  // index de la compétence du plan ; null : tout le parcours
  genre: GenreRessource;
  titre: string;              // 1 à 120 caractères, sur une ligne
  lien?: string;              // http ou https seulement, 500 caractères au plus
  note?: string;              // 300 caractères au plus
}

// app/src/parcours.ts
interface Parcours { /* … */ ressources?: RessourcePerso[] }  // absent = aucune
```

- **Adresse :** « https:// » est ajouté devant une adresse saisie sans schéma
  (« fr.wikipedia.org/… »). Tout autre schéma (javascript:, file:, intent:, tel:…), une adresse
  avec des espaces ou sans domaine est refusée. L'écran n'ouvre que ce qui repasse ce contrôle.
- **Stockage :** clé `shuhari.p.<id>.ressources` (liste JSON), écrite avec les autres parties
  du parcours, effacée avec elles. Une valeur illisible donne une liste vide et n'empêche jamais
  d'ouvrir le parcours.
- **Sauvegarde :** champ `ressources` au niveau principal du fichier et dans chaque entrée de
  `autres[]` (version 2). Le format `shuhari-journal` et ses versions ne changent pas : une
  version plus ancienne de l'application ignore le champ ; une sauvegarde sans le champ se relit
  sans ressources ; une entrée abîmée est écartée, jamais la sauvegarde.
- **Compatibilité dans l'autre sens :** une sauvegarde d'un parcours dont le plan n'a aucune
  ressource de séance (catalogue vide) ne s'ouvre pas dans une version d'avant J8, qui exige un
  catalogue non vide. Les parcours existants, qui ont tous des ressources, ne sont pas concernés.
- **Plan modifié (J9) :** une ressource garde l'index de sa compétence. Un index qui ne
  correspond plus à une compétence est relu comme « Tout le parcours » : rien n'est perdu. Si J9
  renumérote les compétences, il pourra remapper `competence` comme il remappe les étapes.
- **Confidentialité :** jamais envoyé à l'IA. La demande de plan ne lit que l'historique mesuré,
  qui ne contient aucune ressource (`tests/app-ressources.test.ts`, J8-6). Le profil le dit.

### Écrans

- **Mes ressources** (`/ressources`, au menu après « Ma mémoire ») : une phrase d'intro, un
  résumé (« 3 ressources sur 2 compétences »), puis un groupe par compétence dans l'ordre du plan
  et « Tout le parcours ». La compétence en cours est toujours montrée (même vide) ; les autres
  groupes vides sont omis. Chaque ressource : nom, genre et note, « Ouvrir » (si adresse),
  « Retirer » (confirmation). Bouton principal « Ajouter une ressource » : nom, adresse et note
  facultatives, genre, compétence (celle en cours par défaut, ou « Tout le parcours »).
  `?competence=<i>` montre une seule compétence ; `?ajout=1` ouvre le formulaire ;
  `?id=<parcours>` montre les ressources d'un parcours terminé ou arrêté, en lecture seule.
- **Mon parcours :** lien « Mes ressources » sous « Ma mémoire du parcours ». Le bilan d'une
  compétence ajoute « Tes ressources » quand il y en a, avec un lien vers ce groupe.
- **Feuille du jour :** inchangée dans ce lot, pour ne pas croiser la PR 34 qui la modifie en Ha
  et en Ri.

## 3. Avec Shu, Ha, Ri (PR 34), si elle est retenue

La PR 34 propose qu'en Ri « la séance devient une idée » et que la personne écrive ce qu'elle
fait, et qu'en Ha « À ma façon » compte comme séance faite. Mes ressources s'y branchent sans
rien défaire :

- **Ri :** sous le champ « Ce que je fais aujourd'hui », la feuille du jour peut proposer les
  ressources de la compétence en cours (`ressourcesDeCompetence(p, competenceEnCours(p, quand))`),
  un toucher pour en citer une. C'est le seul endroit de la feuille du jour à modifier.
- **Ha :** « À ma façon » peut de même proposer « avec une de mes ressources ».
- **Lectures conseillées :** elles gardent leur rangement Shu, Ha, Ri ; Mes ressources restent
  rangées par compétence (une compétence appartient à un seul temps dans la règle « par tiers »
  de la PR 34, donc le temps d'une ressource se déduit de sa compétence sans nouveau champ).
- Aucun champ de ce lot n'est à renommer : la PR 34 ajoute `tempsAtteint` et la liste « à ma
  façon » à côté de `ressources`, dans la sauvegarde comme dans le stockage.

## Vérifications

`tests/app-ressources.test.ts` (39 tests) : plan sans ressource (moteur, plan importé, parcours
démarré, sauvegarde, stockage), prompt, adresses acceptées et refusées, ajout, retrait, lecture
tolérante, groupes, bilan, sauvegardes (avec et sans champ, version 2, champ abîmé), stockage
simulé, rien dans la demande à l'IA. `tests/validation.test.ts` : catalogue vide, séance sans
ressource, ressource vide refusée. Rien n'est testé sur téléphone.
