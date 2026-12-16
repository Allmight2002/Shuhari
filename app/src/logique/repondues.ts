/**
 * Une notification ne prend qu'une réponse : la même réponse peut arriver deux
 * fois (tâche en arrière-plan et écran ouvert). Logique pure, sans stockage.
 */

/** Nombre de notifications répondues dont on garde la trace. */
export const REPONDUES_GARDEES = 50;

/**
 * Ajoute une notification à la liste des notifications répondues ; renvoie
 * `null` si elle y figurait déjà (la deuxième réponse est alors refusée).
 */
export function ajouterRepondue(liste: readonly string[], identifiant: string): string[] | null {
  if (liste.includes(identifiant)) return null;
  return [...liste, identifiant].slice(-REPONDUES_GARDEES);
}
