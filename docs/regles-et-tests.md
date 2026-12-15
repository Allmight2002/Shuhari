# Règles de gestion et tests du moteur (lot 1)

Critère de sortie du lot 1 : chaque règle de gestion est couverte par un test automatisé.
Ce tableau relie chaque règle du cahier des charges au groupe de tests qui la vérifie.
Les identifiants (A3, E6…) sont les préfixes des blocs `describe` dans `tests/`.

Légende de la colonne « Origine » :

- **CdC** : règle écrite dans le cahier des charges ;
- **Interprétation** : le cahier des charges laisse un choix ; celui retenu est à valider ;
- **Ajout** : règle absente du cahier des charges, ajoutée pour un défaut constaté en test.

## Progression

| Règle | Origine | Tests |
|---|---|---|
| La progression se compte en séances ; une déclaration fait avancer l'utilisateur d'une séance. | CdC | A3 |
| Seule une épreuve réussie valide un jalon. | CdC | A4, E4 |
| Le compagnon suit la trajectoire prévue : les séances d'une étape sont réparties régulièrement jusqu'à son jalon, la dernière tombe le jour du jalon. | CdC (répartition : interprétation) | T1 |
| Position du compagnon = la plus petite de deux valeurs : séances prévues à la date du jour, ou séances menant au prochain jalon non validé. | CdC | E1, S2 |
| Écart = séances du compagnon moins séances de l'utilisateur ; le retard ne dépasse jamais une étape. | CdC | E2, S2 |
| États : ensemble (écart 0 ou 1), en avance, léger retard (≥ 2, compagnon pas au jalon), le compagnon attend, absence (4 jours), épreuve disponible, terminé ; dans cet ordre de priorité. | CdC (ordre : interprétation) | E2, E3 |
| L'absence se mesure sur toute activité : séance, épreuve ou révision. Un message ou un refus de replanification ne compte pas. | Interprétation (le CdC dit « déclaration ») | E3 |
| Une fois toutes les séances d'une étape déclarées, aucune autre séance n'est acceptée tant que l'épreuve n'est pas réussie. | Interprétation | A3, S2 |

## Épreuves

| Règle | Origine | Tests |
|---|---|---|
| Le critère de réussite est fixé dans le plan, avant le début. | CdC | V6 |
| Quiz : réussi si bonnes réponses ≥ seuil × questions, arrondi au supérieur ; seuil de 80 % par défaut, ou champ `seuil` du plan. | Ajout au format (`seuil`) | P1, V7 |
| Programme à sortie attendue : comparaison exacte après normalisation des fins de ligne, des espaces en fin de ligne et des lignes vides finales. | CdC (normalisation : interprétation) | P2 |
| Épreuves « mesure » et « production » : auto-évaluation face au critère en V1. | Interprétation | P3 |
| Échec : aucune pénalité, notions à revoir, nouvelle tentative possible. | CdC | A4, P1, P2 |

## Révisions

| Règle | Origine | Tests |
|---|---|---|
| Quand un jalon est validé, les notions de l'étape entrent dans la file de révision. | CdC | R1 |
| Intervalles croissants : une révision réussie allonge l'intervalle, une ratée le raccourcit (1, 3, 7, 14, 30, 60 jours). | CdC (boîtes de Leitner au lieu de FSRS : interprétation) | R2 |
| Les révisions dues sont proposées de la plus en retard à la moins en retard. | Interprétation | R3 |
| Une révision ne fait avancer ni l'utilisateur ni le compagnon. | CdC | A5 |
| Une révision reprend les questions des quiz du plan sur la notion. | CdC | R4 |

## Personnage

| Règle | Origine | Tests |
|---|---|---|
| Palier 1 au départ, 2 au premier soleil, 3 à la moitié, 4 aux trois quarts, 5 quand toutes les compétences sont acquises ; jamais de recul. | CdC (onglet Personnages) | C1, C2, E4, S1, S2 |

## Retard et replanification

| Règle | Origine | Tests |
|---|---|---|
| Date projetée = aujourd'hui + séances restantes ÷ rythme réel (moyenne des 14 derniers jours). | CdC | E5 |
| Pas de projection avant 14 jours de suivi : avant, une séance le 2e jour compterait comme une séance en 14 jours. | Ajout | E5 |
| Replanification proposée si le compagnon attend au jalon depuis 7 jours, ou si la date projetée dépasse la date visée de plus de 14 jours. | CdC | E6 |
| La règle de la date projetée ne joue que si l'utilisateur a au moins 2 séances de retard : sur 14 jours, la projection varie de ± 2 semaines d'un jour à l'autre, et un utilisateur à l'heure recevait des propositions. | Ajout | E6, S1 |
| Pas de nouvelle proposition dans les 7 jours qui suivent un refus ou une replanification acceptée. | Ajout | E6, RP4 |
| Décaler les dates : les jalons non validés et la date visée reculent d'autant ; les jalons validés ne bougent pas. | CdC | RP1 |
| Alléger le rythme : jalons recalculés à partir d'aujourd'hui (ou du dernier jalon validé s'il est plus tard), ceil(séances restantes × 7 ÷ rythme) jours par étape ; la date visée ne peut que reculer. | CdC (calcul : interprétation) | RP2 |
| Après une replanification, le compagnon repart de la position de l'utilisateur et suit le nouveau calendrier. | Ajout | T2, RP3 |
| Rien n'est automatique ; une action ne modifie jamais le suivi reçu, une action refusée n'écrit rien. | CdC | RP5, A2 |
| Le plan replanifié respecte toujours le format. | Ajout | RP1, RP2, S2 |

## Messages

| Règle | Origine | Tests |
|---|---|---|
| Un message par jour au plus, dans la plage horaire choisie (y compris une plage qui passe minuit). | CdC | M1, M2, S2 |
| Après 3 messages sans réaction, un message tous les 3 jours. Une réaction est une activité ou une réponse à une proposition de replanification. | CdC (réaction : interprétation) | M3 |
| Priorité : épreuve disponible, absence, replanification, le compagnon attend, retard, révision due, séance difficile, puis ensemble ou en avance. | CdC (ordre fin : interprétation) | M4 |
| Pas de relance « ensemble » ou « en avance » le jour où une séance est déjà déclarée. | Interprétation | M5 |
| Au plus une fois par étape, le compagnon raconte une séance difficile ; sa position ne change pas. | CdC | M6 |
| Plusieurs formulations par état, jamais la même deux fois de suite ; une formulation dont une variable manque est sautée. | CdC | M7 |
| Ton choisi par l'utilisateur ; après 14 jours d'absence, ton encourageant quel que soit le réglage. | CdC | M8, S2 |
| Réaction du compagnon après une épreuve, réussie ou échouée (avec la notion à revoir). | CdC | M9 |
| Banque de messages : registre familier, minuscule en tête, aucun point d'exclamation, pas de série perdue, d'urgence ni de culpabilisation, formulations neutres en genre, aucun mot propre à un thème, variables disponibles. | CdC (neutralité et thèmes : ajout) | M10, M11 |

## Données et format

| Règle | Origine | Tests |
|---|---|---|
| Tout plan qui ne respecte pas le format est refusé ; chaque erreur donne le chemin du champ. | CdC | V1 à V11 |
| Chaque séance pointe vers une ressource du catalogue ; une ressource n'est pas placée avant son prérequis. | CdC | V4, V9 |
| Catalogue : identifiants uniques, adresses https, prérequis existants, date de vérification. | CdC | V10 |
| Le plan Python et le catalogue du dépôt sont valides. | CdC | V1 |
| Journal chronologique, instants valides, rien avant le départ. | Ajout | A1, A2, S2 |
| Dates en jours calendaires de l'appareil, sans effet des changements d'heure. | Ajout | D1, D2 |
| Parcours complet du plan Python au rythme prévu : 43 séances, 12 jalons, fin à la date visée, sans retard ni absence. | CdC | S1 |
| Invariants sur 40 parcours aléatoires (assidu, irrégulier, décrocheur) : écart, plafond du compagnon, palier, un message par jour, ton après 14 jours, journal chronologique. | Ajout | S2 |

## Hors du lot 1

- Le bilan de compétence (texte affiché à chaque soleil) : lot 2, avec l'interface.
- La correction des épreuves « production » par l'IA : plus tard.
- FSRS à la place des boîtes de Leitner : le module `revisions.ts` peut être remplacé sans toucher au reste.
