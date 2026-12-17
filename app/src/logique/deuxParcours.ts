import { type Instant, type NotificationProgrammee, jourDe } from '../../../src/index.js';
import type { Parcours } from '../parcours';
import { raccourcir } from './mesParcours';

/**
 * Notifications de deux parcours en cours (lot R3, docs/spec-ressources-et-profil.md,
 * section 6.6). Logique pure, testée sans React Native.
 *
 * Chaque parcours garde sa file du moteur (au plus un message par jour). Un jour où les deux
 * en ont un, une seule notification part, à l'heure du premier, au lieu de deux : le plafond
 * de notifications par jour du lot N reste celui d'un seul parcours.
 */

export type MessageCommun =
  | { type: 'un'; n: NotificationProgrammee; parcours: Parcours }
  | { type: 'deux'; quand: Instant; objectifs: string[] };

/**
 * `apres` : seules les notifications postérieures à cet instant comptent. Une file relue du
 * stockage peut garder des dates passées ; programmées, elles seraient ignorées par Android
 * (et la notification commune d'un jour prendrait l'heure passée, emportant l'autre message)
 * ou refusées par iOS.
 */
export function fileCommune(liste: readonly Parcours[], apres?: Instant): MessageCommun[] {
  const parJour = new Map<string, { n: NotificationProgrammee; parcours: Parcours }[]>();
  for (const parcours of liste) {
    for (const n of parcours.file) {
      if (apres !== undefined && n.quand <= apres) continue;
      const jour = jourDe(n.quand);
      parJour.set(jour, [...(parJour.get(jour) ?? []), { n, parcours }]);
    }
  }
  const r: MessageCommun[] = [];
  for (const jour of [...parJour.keys()].sort()) {
    const du = parJour.get(jour)!;
    const parcoursDuJour = [...new Set(du.map((x) => x.parcours))];
    if (parcoursDuJour.length < 2) {
      for (const x of du) r.push({ type: 'un', ...x });
      continue;
    }
    const premier = du.reduce((a, b) => (b.n.quand < a.n.quand ? b : a));
    r.push({ type: 'deux', quand: premier.n.quand, objectifs: parcoursDuJour.map((p) => raccourcir(p.suivi.plan.objectif, 30)) });
  }
  return r;
}
