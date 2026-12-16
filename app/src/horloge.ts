import type { Instant } from '../../src/index.js';

/** Instant local de l'appareil, au format du moteur « AAAA-MM-JJTHH:MM ». */
export function instantDe(d: Date): Instant {
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

export function maintenant(): Instant {
  return instantDe(new Date());
}

/** Date locale d'un instant du moteur. */
export function dateDe(instant: Instant): Date {
  const [jour, heure] = instant.split('T');
  const [a, m, j] = (jour ?? '').split('-').map(Number);
  const [h, mi] = (heure ?? '00:00').split(':').map(Number);
  return new Date(a ?? 1970, (m ?? 1) - 1, j ?? 1, h ?? 0, mi ?? 0);
}

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

/** « mer. 16 déc. » ; ne dépend pas des données de langue du téléphone. */
export function jourEnClair(jour: string): string {
  const d = dateDe(`${jour}T00:00`);
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;
}
