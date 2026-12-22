# Lot 3 · Plan sur mesure écrit par l'IA dans l'application

> État au 17 décembre 2026 : fonction en ligne sur Cloudflare Workers
> (`https://shuhari-plan.raymondpenlap.workers.dev`), adresse réglée dans `app/app.json`,
> donc « Créer mon plan avec l'IA » apparaît dans l'APK. La clé DeepSeek est rangée par le
> propriétaire dans les secrets du Worker (section 4.5).

## 1. Ce que fait ce lot

L'utilisateur répond à quelques questions dans l'application, l'IA écrit son plan, il le
relit puis l'adopte. Le plan obtenu a exactement le format du plan importé
([`spec-plan-importe.md`](spec-plan-importe.md) § 3) : tout ce qui suit l'installation
(séances, épreuves, révisions, replanification) ne change pas.

Le prompt, l'assemblage et la vérification sont ceux du lot P (`outils/plan/`). Ce lot ajoute
la fonction serveur qui garde la clé, le client DeepSeek et l'écran de l'application.

**Fournisseur choisi par le propriétaire : DeepSeek, modèle `deepseek-flash`** (P-D4 close).
D'après la documentation officielle consultée le 17 décembre 2026
(api-docs.deepseek.com, pages *Models & Pricing*, *JSON Output*, *Thinking Mode*) :

- identifiant `deepseek-flash` (DeepSeek-V4.1-Flash ; l'ancien `deepseek-v4-flash` est
  encore accepté mais retiré) ;
- API au format OpenAI : `POST https://api.deepseek.com/chat/completions`, clé en
  `Authorization: Bearer` ;
- sortie JSON par `response_format: {"type": "json_object"}` (le mot « json » doit figurer
  dans le prompt ; la réponse peut revenir vide, on réessaie) ;
- réflexion active par défaut, désactivable par `"thinking": {"type": "disabled"}` ;
- prix par million de jetons : 0,15 $ en entrée (0,003 $ en cache), 0,60 $ en sortie,
  doublés aux heures de pointe (lundi à vendredi, 1 h à 4 h et 6 h à 10 h UTC). Un plan
  coûte de l'ordre d'un centime.

## 2. Le diagnostic (F2)

Une seule page, six réponses (`app/src/logique/plan-genere.ts`, `QUESTIONS_DIAGNOSTIC`) :

| Question | Réponses |
|---|---|
| Ton objectif | texte libre, 5 à 200 caractères |
| En combien de temps | 4, 6, 8 ou 12 semaines, ou « J'ai une date imposée » (échéance fixe) |
| Séances par semaine | 2 à 5 |
| Durée d'une séance | 15, 30, 45 ou 60 minutes |
| Ton niveau | débutant complet, quelques bases, déjà pratiqué |
| Contraintes | texte libre facultatif (300 caractères) |

Le plan commence le lendemain. Sous le bouton, une phrase de consentement dit que les
réponses partent chez DeepSeek et qu'il ne faut y mettre ni nom, ni santé, ni information
sur une autre personne (spec-plan-importe § 10).

## 3. L'application

### 3.1 Parcours

« Créer mon plan avec l'IA » apparaît à l'étape « Ton parcours » de l'installation et dans
« Changer de parcours ». L'écran `/creer-plan` enchaîne :

1. **Diagnostic** (section 2).
2. **Attente**, de l'ordre d'une à deux minutes.
3. **Aperçu** : l'aperçu habituel du plan importé, le détail (étapes, séances, épreuves),
   une note sur les liens et « Demander une autre version », avec un champ pour dire ce qui
   ne va pas (F4, sous forme de nouvelle demande plutôt que d'édition à la main).
4. **Utiliser ce plan** : retour à l'écran d'origine, qui l'adopte comme un plan importé.

### 3.2 Les liens

Un plan importé est refusé s'il cite une ressource jamais ouverte par une personne (P-D1).
Un plan écrit dans l'application ne peut pas l'être : personne ne relit entre l'IA et le
téléphone. **Choix retenu** : l'application l'accepte et affiche
« Ces liens ont été proposés par l'IA et personne ne les a encore ouverts… »
(`NOTE_LIENS_IA`). P-D1 reste en vigueur pour les fichiers importés. À valider (section 6).

### 3.3 Erreurs

Hors ligne, service non configuré, code refusé, quota, trop long, plan refusé deux fois,
réponse illisible : chaque cas a sa phrase (`MESSAGES_ECHEC`) et un bouton « Réessayer ».
L'application revérifie toujours le plan reçu avec les règles du plan importé.

### 3.4 Réglage

La fonction n'apparaît que si `app.json` contient
`expo.extra.generationPlan.url` en `https://`. Sans cette adresse, rien ne change pour
l'utilisateur. **La clé DeepSeek n'est jamais dans l'application.**

## 4. La fonction serveur

### 4.1 Contrat

`POST` avec un corps JSON de 8 Ko au plus (`ia/contrat.ts`) : `objectif`, `date_cible`,
`echeance` (`fixe` ou `souple`), `seances_par_semaine`, `duree_seance`, `depart`, et
facultatifs `niveau`, `contraintes`, `remarque`. L'application n'envoie jamais de prompt :
c'est le serveur qui le construit, ce qui empêche d'utiliser la clé pour autre chose.

Réponse : `{ "ok": true, "fichier": { … }, "avertissements": [ … ] }` ou
`{ "ok": false, "code": …, "message": … }` avec les codes `demande_invalide` (400),
`acces_refuse` (401), `service_indisponible` et `quota` (503), `trop_long` (504),
`plan_refuse` (502), `interne` (500).

### 4.2 Génération (`ia/generation.ts`)

1. Prompt du lot P rempli avec les réponses (la remarque rejoint les contraintes).
2. Appel à DeepSeek, réponse en JSON.
3. `assembler` puis `verifier` en brouillon ; l'absence de `verifie_le` n'est pas comptée.
4. S'il reste des erreurs, un second tour avec la liste des erreurs ; si la réponse est
   coupée, un second tour qui demande un plan plus court. Pas de second tour si plus de la
   moitié du temps est passée.
5. Deux échecs : `plan_refuse`, avec trois erreurs au plus.

### 4.3 Réglages du serveur (variables d'environnement)

| Variable | Rôle |
|---|---|
| `DEEPSEEK_API_KEY` | La clé. Rangée par le propriétaire dans les secrets de l'hébergeur, jamais dans le dépôt |
| `SHUHARI_CODES` | Facultatif : codes d'invitation séparés par des virgules. Si présent, l'application doit envoyer l'un d'eux dans l'en-tête `x-shuhari-code` |
| `SHUHARI_REFLEXION` | `1` pour activer la réflexion de DeepSeek (plus lent) ; désactivée par défaut |
| `SHUHARI_DUREE_MAX_S` | Durée maximale d'une génération, 140 s par défaut |
| `SHUHARI_MODELE` | Autre modèle DeepSeek ; `deepseek-flash` par défaut |
| `SHUHARI_LIMITE_JOUR` | Cloudflare : demandes envoyées à l'IA par jour, tout le monde réuni ; 100 par défaut |
| `SHUHARI_LIMITE_ADRESSE` | Cloudflare : la même chose pour une même adresse ; 40 par défaut |

Le serveur ne journalise jamais l'objectif ni la clé.

**Limite du jour (Cloudflare).** Un seul compteur (Durable Object, `serveur/compteur.ts`)
compte les demandes valables juste avant l'appel à l'IA : plan, lectures, faits et mots. La
journée est celle d'UTC. Au-delà : `quota` (429), que l'application montre comme « Le service
d'IA est en pause ». Compteur en panne : la demande est refusée. Les deux nombres se changent
dans `wrangler.jsonc` (`vars`) ; `0` ferme le service. La limite ne remplace pas les codes
d'invitation : sans eux, un inconnu peut atteindre le plafond et bloquer les autres jusqu'au
lendemain. Elle borne le nombre de demandes, pas une somme d'argent. L'entrée Deno n'a pas
cette limite.

### 4.4 Construire et essayer

```bash
npm run ia:construire        # dist-serveur/generer-plan.deno.js et .cloudflare.js
npm run ia:local -- --faux   # serveur local sur le port 8787, avec un faux fournisseur
```

Le même code tourne sur Supabase Edge Functions (Deno) et sur Cloudflare Workers.

### 4.5 Mise en ligne sur Cloudflare Workers (choix retenu)

`wrangler.jsonc`, à la racine, décrit le Worker `shuhari-plan` (point d'entrée
`serveur/cloudflare.ts`). Cloudflare le construit et le met en ligne lui-même depuis GitHub
à chaque fusion dans `main` (Workers Builds, commande par défaut `npx wrangler deploy`,
wrangler épinglé dans `package.json`). Le propriétaire :

1. crée son compte Cloudflare, puis **Workers & Pages** > **Create application** >
   **GitHub**, choisit le dépôt Shuhari et garde le nom `shuhari-plan` (il doit être
   identique à `name` dans `wrangler.jsonc`), puis **Save and Deploy** ;
2. dans le Worker, **Settings** > **Variables and Secrets** > **Add**, type **Secret**,
   nom `DEEPSEEK_API_KEY`, valeur : sa clé DeepSeek ; facultatif : `SHUHARI_CODES` ;
3. transmet l'adresse `https://shuhari-plan.<sous-domaine>.workers.dev`, qui est ensuite
   écrite dans `app.json` (`expo.extra.generationPlan.url`) avant de reconstruire l'APK.

Offre gratuite (developers.cloudflare.com, page *Limits*, lue le 17 décembre 2026) :
10 ms de calcul par requête, pas de limite de durée tant que le client attend,
100 000 requêtes par jour. La vérification d'un plan prend moins de 5 ms de calcul
(mesuré sur le plan d'exemple « vente » ; l'attente de DeepSeek ne compte pas).
`ia/modele-prompt.ts` est une copie de `outils/plan/prompt.md` produite par
`npm run ia:construire` ; un test vérifie qu'elles sont identiques.

## 5. Tests

`tests/ia-generation.test.ts` (contrat, client DeepSeek, génération, HTTP, prompt) et
`tests/app-plan-ia.test.ts` (diagnostic, appel depuis l'application, relecture), tous avec un
faux fournisseur : aucun appel réel à DeepSeek.

## 6. Décisions

| N° | Question | Recommandation |
|---|---|---|
| IA-D1 | Où héberger la fonction | **Décidé le 17 décembre 2026 : Cloudflare Workers** (section 4.5). Supabase, d'abord choisi, a refusé un troisième projet gratuit dans l'organisation, et un projet gratuit peu actif y est mis en pause après 7 jours. Pas dans un projet qui contient des données médicales |
| IA-D2 | Accepter les liens non ouverts d'un plan écrit dans l'application | **Oui, avec la note** (section 3.2) ; sinon aucun plan généré ne pourrait être adopté |
| IA-D3 | Réflexion de DeepSeek | **Désactivée** au départ pour rester sous la limite de temps ; à activer si les plans manquent de qualité |
| IA-D4 | Codes d'invitation | **Oui pendant la bêta** : sans eux, quiconque trouve l'adresse peut consommer le crédit DeepSeek |

## 7. Reste à faire dans le lot 3

Comparaison avec un ou deux autres fournisseurs, messages personnels sur le « pourquoi »
(F30), plans de référence, banque de questions, décision sur la seconde niche, et le
jugement de la porte : des plans générés jugés réalistes sur une série d'objectifs tests.
