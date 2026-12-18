/**
 * Seuils des règles de gestion. Ce sont les valeurs de départ du cahier des
 * charges, à ajuster après le lot 4 : les changer ici suffit.
 */
export const SEUILS = {
  /** Écart (séances) à partir duquel l'utilisateur est en léger retard. */
  ecartRetard: 2,
  /** Jours sans activité à partir desquels l'utilisateur est absent. */
  joursAbsence: 4,
  /** Jours d'absence après lesquels le ton redevient encourageant, quel que soit le réglage. */
  joursAbsenceTonEncourageant: 14,
  /** Jours d'attente du compagnon au jalon avant de proposer une replanification. */
  joursAttenteReplanification: 7,
  /** Dépassement de la date visée (jours) au-delà duquel on propose une replanification. */
  margeDateCibleJours: 14,
  /** Fenêtre (jours) du rythme réel utilisé pour la date projetée. */
  fenetreRythmeJours: 14,
  /** Après une replanification refusée ou acceptée, délai (jours) avant d'en reproposer une. */
  delaiApresReponseJours: 7,
  /** Messages sans réaction avant de ralentir. */
  messagesSansReaction: 3,
  /** Intervalle (jours) entre deux messages une fois ralenti. */
  intervalleApresSilenceJours: 3,
  /** Séances qu'on peut déclarer d'un coup (« J'en ai fait plusieurs », lot J2). */
  seancesParDeclarationMax: 3,
  /** Part de bonnes réponses exigée à un quiz quand le plan ne la précise pas. */
  seuilQuizParDefaut: 0.8,
  /** Intervalles de révision (jours), du niveau 0 au niveau le plus haut. */
  intervallesRevision: [1, 3, 7, 14, 30, 60],
} as const;
