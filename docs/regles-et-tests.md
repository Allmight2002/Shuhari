# Règles de gestion et tests du moteur (lots 1 et 1 bis)

Critère de sortie des lots 1 et 1 bis : chaque règle de gestion est couverte par un test automatisé.
Les règles du lot 1 bis viennent des revues critiques (onglet « Revue critique » du cahier des charges, décisions 1 à 25).
Ce tableau relie chaque règle du cahier des charges au groupe de tests qui la vérifie.
Les identifiants (A3, E6…) sont les préfixes des blocs `describe` dans `tests/`.

Légende de la colonne « Origine » :

- **CdC** : règle écrite dans le cahier des charges ;
- **Interprétation** : le cahier des charges laisse un choix ; celui retenu est à valider ;
- **validé** : choix d'interprétation validé le 16 décembre 2026 ;
- **Ajout** : règle absente du cahier des charges, ajoutée pour un défaut constaté en test ;
- **Revue n** : décision n de l'onglet « Revue critique ».

## Progression

| Règle | Origine | Tests |
|---|---|---|
| La progression se compte en séances ; une déclaration fait avancer l'utilisateur d'une séance. | CdC | A3 |
| Seule une épreuve réussie valide un jalon. | CdC | A4, E4 |
| Le compagnon suit la trajectoire prévue : les séances d'une étape sont réparties régulièrement jusqu'à son jalon, la dernière tombe le jour du jalon. | CdC (répartition : interprétation) | T1 |
| Position du compagnon = la plus petite de deux valeurs : séances prévues à la date du jour, ou séances menant au prochain jalon non validé. | CdC | E1, S2 |
| Écart = séances du compagnon moins séances de l'utilisateur ; le retard ne dépasse jamais une étape. | CdC | E2, S2 |
| États : ensemble (écart 0 ou 1), en avance, léger retard (≥ 2, compagnon pas au jalon), le compagnon attend, absence (4 jours), épreuve disponible, terminé ; dans cet ordre de priorité. | CdC (ordre : interprétation) | E2, E3 |
| L'absence se mesure sur toute activité : séance, épreuve ou révision. Un message ou un refus de replanification ne compte pas. | Interprétation (le CdC dit « déclaration »), validé | E3 |
| Une fois toutes les séances d'une étape déclarées, aucune autre séance n'est acceptée tant que l'épreuve n'est pas réussie. | Interprétation, validé | A3, S2 |
| Jusqu'à 3 séances peuvent être déclarées d'un coup, au même instant, la note sur la dernière ; tout ou rien, sans jamais dépasser l'épreuve de l'étape. | Lot J2 (décision du propriétaire, 17 décembre 2026) | J2-1, J2-2 |

## Épreuves

| Règle | Origine | Tests |
|---|---|---|
| Le critère de réussite est fixé dans le plan, avant le début. | CdC | V6 |
| Quiz : réussi si bonnes réponses ≥ seuil × questions posées, arrondi au supérieur ; seuil de 80 % par défaut, ou champ `seuil` du plan. | Ajout au format (`seuil`) | P1, V7 |
| Chaque tentative de quiz pose une question par notion de l'étape ; la tentative k pose la question k modulo n de la notion. Avec 2 questions par notion au moins, deux tentatives successives n'ont aucune question en commun. | Revue 16 (une question par notion : interprétation) | P1, A4, OZ2 |
| Avec une question par notion et 3 ou 4 notions, le seuil de 80 % exige toutes les bonnes réponses : chaque notion doit être sue. | Interprétation, validé | P1 |
| La réponse doit avoir le type de l'épreuve et une réponse par question posée ; sinon refus sans rien écrire. | Ajout | A4 |
| Programme à sortie attendue : comparaison exacte après normalisation des fins de ligne, des espaces en fin de ligne et des lignes vides finales. | CdC (normalisation : interprétation) | P2 |
| Épreuves « mesure » et « production » : auto-évaluation face au critère en V1. | Interprétation, validé | P3 |
| Échec : aucune pénalité, notions à revoir, nouvelle tentative possible, avec d'autres questions. | CdC, revue 16 | A4, P1, P2 |

## Évaluations de départ et finale

| Règle | Origine | Tests |
|---|---|---|
| Évaluation de départ facultative, une seule fois, avant la première séance déclarée. | Revue 18 (moment : interprétation, validé) | EV1 |
| Évaluation finale, une seule fois, quand tous les jalons sont validés. | Revue 19 | EV2 |
| Une évaluation ne valide aucun jalon, ne déplace personne et ne compte pas comme activité ; c'est une réaction (elle remet à zéro le compteur de messages sans réponse). | Interprétation | EV1 |
| Bilan : scores de départ et de fin, et comparaison notion par notion, les questions d'une même notion appariées dans l'ordre. | Revue 19 | EV3, OZ2 |

## Révisions

| Règle | Origine | Tests |
|---|---|---|
| Quand un jalon est validé, les notions de l'étape entrent dans la file de révision. | CdC | R1 |
| Intervalles croissants : une révision réussie allonge l'intervalle, une ratée le raccourcit (1, 3, 7, 14, 30, 60 jours). | CdC (boîtes de Leitner au lieu de FSRS : interprétation, validé) | R2 |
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
| Alléger le rythme : jalons recalculés à partir d'aujourd'hui (ou du dernier jalon validé s'il est plus tard), ceil(séances restantes × 7 ÷ rythme) jours par étape ; la date visée ne peut que reculer. | CdC (calcul : interprétation, validé) | RP2 |
| Après une replanification, le compagnon repart de la position de l'utilisateur et suit le nouveau calendrier. | Ajout | T2, RP3 |
| Rien n'est automatique ; une action ne modifie jamais le suivi reçu, une action refusée n'écrit rien. | CdC | RP5, A2 |
| Le plan replanifié respecte toujours le format. | Ajout | RP1, RP2, S2 |

| Les options dépendent de l'échéance : date souple (ou non précisée) → décaler ou alléger ; date fixe → intensifier. Une autre option est refusée. | Revue 6 | RP5 |
| Rythme nécessaire pour tenir la date = ceil(séances restantes × 7 ÷ jours restants), au moins un jour ; intenable au-delà de 14 séances par semaine. | Revue 6 | RP6 |
| Intensifier : au moins le rythme nécessaire et au plus 14 ; la date visée ne bouge pas ; le jalon d'une étape tombe floor(restantes cumulées × 7 ÷ rythme) jours après aujourd'hui, au moins un jour après le précédent. Le compagnon repart de la position de l'utilisateur. | Revue 6 (répartition : interprétation) | RP7 |

## Messages

| Règle | Origine | Tests |
|---|---|---|
| Un message par jour au plus, dans la plage horaire choisie (y compris une plage qui passe minuit). | CdC | M1, M2, S2 |
| Après 3 messages sans réaction, un message tous les 3 jours. Une réaction est une activité ou une réponse à une proposition de replanification. | CdC (réaction : interprétation, validé) | M3 |
| Priorité : épreuve disponible, absence, replanification, le compagnon attend, retard, révision due, séance difficile, puis ensemble ou en avance. | CdC (ordre fin : interprétation, validé) | M4 |
| Pas de relance « ensemble » ou « en avance » le jour où une séance est déjà déclarée. | Interprétation, validé | M5 |
| Au plus une fois par étape, le compagnon signale qu'une séance est souvent difficile, sans prétendre l'avoir vécue ; sa position ne change pas. | CdC, revue 21 | M6 |
| Le compagnon ne prétend jamais avoir vécu une expérience ou une difficulté (« moi aussi j'ai buté »…). | Revue 21 | M11 |
| Registre sobre : une série unique de formulations factuelles, sans première personne ; même choix de clé que le personnage. | Revue 5 (une seule série : interprétation, validé) | M11, M13, OZ3 |
| Date fixe : la proposition de replanification annonce le rythme nécessaire pour tenir la date. | Revue 6 | M12, OZ3 |
| Plusieurs formulations par état, jamais la même deux fois de suite ; une formulation dont une variable manque est sautée. | CdC | M7 |
| Ton choisi par l'utilisateur ; après 14 jours d'absence, ton encourageant quel que soit le réglage. | CdC | M8, S2 |
| Réaction du compagnon après une épreuve, réussie ou échouée (avec la notion à revoir). | CdC | M9 |
| Banque de messages : registre familier, minuscule en tête, aucun point d'exclamation, pas de série perdue, d'urgence ni de culpabilisation, formulations neutres en genre, aucun mot propre à un thème, variables disponibles. | CdC (neutralité et thèmes : ajout) | M10, M11 |
| Messages d'absence : « pas de nouvelles » plutôt qu'un reproche ; chaque registre rappelle que des séances faites sans être notées peuvent l'être. | Lot J2 | J2-4 |

## File de notifications

| Règle | Origine | Tests |
|---|---|---|
| Les messages des 7 prochains jours sont calculés à l'avance, en supposant que l'utilisateur ne fait rien d'ici là, et recalculés à chaque ouverture. | Revue 7 | NT1, NT2 |
| La file applique les règles des messages : un par jour au plus, ralentissement après 3 messages sans réaction, rotation des formulations ; elle donne les mêmes messages qu'un envoi jour par jour. | Revue 7 | NT1 |
| Heure d'envoi choisie dans les réglages si elle est dans la plage, sinon le début de la plage. Aujourd'hui compte seulement si l'heure d'envoi n'est pas passée et qu'aucun message n'est déjà parti. | Interprétation | NT2 |
| À l'ouverture, les notifications parties depuis la dernière ouverture sont notées dans le journal, une seule fois, dans l'ordre ; celles antérieures au dernier événement avaient été annulées et ne sont pas notées. | Interprétation | NT3 |

## Export et import du journal

| Règle | Origine | Tests |
|---|---|---|
| L'export contient le plan en cours (replanifications appliquées), la date de départ, le journal et les réglages, avec un format et une version. | Revue 14, 20 | IM1 |
| L'import restitue exactement le suivi et les réglages ; l'état recalculé est le même. | Revue 20 | IM1 |
| Un fichier illisible, d'un autre format ou d'une autre version, un plan invalide pour le catalogue, un événement mal formé, hors d'ordre ou avant le départ, des réglages invalides : refusés, avec la liste des erreurs ; rien n'est remplacé. | Revue 20 | IM2 |

## Données et format

| Règle | Origine | Tests |
|---|---|---|
| Tout plan qui ne respecte pas le format est refusé ; chaque erreur donne le chemin du champ. | CdC | V1 à V14 |
| Chaque question indique son niveau (compréhension, prédiction, application) et a 2 ou 3 choix ; chaque notion d'une étape à quiz a au moins 2 questions. | Revues 8, 16, 17 | V11 |
| Échéance « fixe » ou « souple », facultative. Évaluations : 1 à 10 questions de chaque côté, mêmes notions, aucune question de départ reprise à la fin. | Revues 6, 18, 19 | V12, V13 |
| Plan Python : 62 questions (2 par notion au moins), trois niveaux, bonne réponse répartie sur les trois positions, 10 + 10 questions d'évaluation ; réponses vérifiées en exécutant le code. | Revues 16 à 18 | V1, V14 |
| Chaque séance pointe vers une ressource du catalogue ; une ressource n'est pas placée avant son prérequis. | CdC | V4, V9 |
| Catalogue : identifiants uniques, adresses https, prérequis existants, date de vérification. | CdC | V10 |
| Le plan Python et le catalogue du dépôt sont valides. | CdC | V1 |
| Journal chronologique, instants valides, rien avant le départ. | Ajout | A1, A2, S2 |
| Dates en jours calendaires de l'appareil, sans effet des changements d'heure. | Ajout | D1, D2 |
| Parcours complet du plan Python au rythme prévu : 43 séances, 12 jalons, fin à la date visée, sans retard ni absence. | CdC | S1 |
| Invariants sur 40 parcours aléatoires (assidu, irrégulier, décrocheur) : écart, plafond du compagnon, palier, un message par jour, ton après 14 jours, journal chronologique. | Ajout | S2 |

## Outil du test Magicien d'Oz

| Règle | Origine | Tests |
|---|---|---|
| Un testeur reçoit le plan Python décalé à sa date de départ. | Revue 15 | OZ1 |
| Les saisies de l'animateur passent par les actions du moteur ; un refus est expliqué en clair et n'écrit rien. | Revue 15 | OZ2 |
| Le rapport du jour donne le message à envoyer, les questions d'épreuve de la tentative en cours, les évaluations disponibles, une question de révision et la replanification proposée ; le message n'est noté qu'avec `--noter`. | Revue 15 | OZ3 |
| Le plan daté du testeur liste les étapes, les jalons et les séances numérotées. | Revue 15 | OZ4 |

## Hors du lot 1 bis

- La programmation réelle des notifications sur le téléphone et le bouton d'import : lot 2, avec l'interface.
- Le bilan de compétence (texte affiché à chaque soleil) : lot 2, avec l'interface.
- La correction des épreuves « production » par l'IA : plus tard.
- FSRS à la place des intervalles fixes (F32, plus tard) : le module `revisions.ts` peut être remplacé sans toucher au reste.
