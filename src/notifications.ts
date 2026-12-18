import { type DateJour, type Instant, ajouterJours, estHeureValide, jourDe } from "./dates.js";
import { ajouter } from "./journal.js";
import { type FiltreMessage, type MessageChoisi, type TextesMessages, choisirMessageDuJour, estDansPlage } from "./messages.js";
import type { Reglages, Suivi } from "./types.js";

/**
 * File de notifications.
 *
 * L'application n'a pas de serveur : elle programme à l'avance les messages des
 * prochains jours dans le système du téléphone. La file est calculée en
 * supposant que l'utilisateur ne fait rien d'ici là (c'est justement le cas où
 * les messages servent), puis recalculée à chaque ouverture de l'application :
 * toute action de l'utilisateur remplace donc les messages encore à venir.
 */

/** Jours couverts par défaut : une semaine. */
export const JOURS_FILE = 7;

export interface NotificationProgrammee extends MessageChoisi {
  quand: Instant;
}

/** Heure d'envoi : celle des réglages si elle est dans la plage, sinon le début de la plage. */
export function heureEnvoi(reglages: Reglages): string {
  const h = reglages.heureEnvoi;
  if (h !== undefined && estHeureValide(h) && estDansPlage(`2000-01-01T${h}`, reglages.plage)) return h;
  return reglages.plage.debut;
}

/**
 * Messages des `jours` prochains jours, un au plus par jour, à l'heure d'envoi.
 * Aujourd'hui compte seulement si l'heure d'envoi n'est pas passée. Chaque
 * message programmé est compté comme envoyé pour les suivants : rotation des
 * formulations et ralentissement après 3 messages sans réaction s'appliquent.
 * `filtre` (lot J6) : les messages refusés par les réglages de l'utilisateur sont passés.
 */
export function fileDeNotifications(
  suivi: Suivi,
  reglages: Reglages,
  maintenant: Instant,
  textes: TextesMessages,
  jours: number = JOURS_FILE,
  filtre?: FiltreMessage,
): NotificationProgrammee[] {
  const heure = heureEnvoi(reglages);
  const aujourdhui: DateJour = jourDe(maintenant);
  const file: NotificationProgrammee[] = [];
  let simule = suivi;
  for (let i = 0; i < jours; i += 1) {
    const quand: Instant = `${ajouterJours(aujourdhui, i)}T${heure}`;
    if (quand <= maintenant) continue;
    const message = choisirMessageDuJour(simule, reglages, quand, textes, filtre);
    if (!message) continue;
    file.push({ ...message, quand });
    simule = ajouter(simule, { type: "message", quand, cle: message.cle, variante: message.variante });
  }
  return file;
}

/**
 * À l'ouverture, avant de recalculer la file : note dans le journal les
 * notifications déjà parties depuis la dernière ouverture. Une notification
 * antérieure au dernier événement du journal avait été annulée par le recalcul
 * fait à ce moment-là ; elle n'est pas notée.
 */
export function noterNotificationsPassees(
  suivi: Suivi,
  file: readonly NotificationProgrammee[],
  maintenant: Instant,
): Suivi {
  let resultat = suivi;
  for (const n of [...file].sort((a, b) => (a.quand < b.quand ? -1 : a.quand > b.quand ? 1 : 0))) {
    if (n.quand > maintenant || jourDe(n.quand) < suivi.dateDebut) continue;
    const dernier = resultat.journal[resultat.journal.length - 1];
    if (dernier && n.quand < dernier.quand) continue;
    const dejaCeJour = resultat.journal.some((e) => e.type === "message" && jourDe(e.quand) === jourDe(n.quand));
    if (dejaCeJour) continue;
    resultat = ajouter(resultat, { type: "message", quand: n.quand, cle: n.cle, variante: n.variante });
  }
  return resultat;
}
