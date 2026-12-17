import { type DateJour, type Suivi, fileDeRevision } from '../../../src/index.js';
import { capitale, jourEnLong } from './aujourdhui';

/**
 * Présentation de l'écran de révision (lot V4b, section 10.5), sans React Native. Les
 * révisions elles-mêmes restent celles d'A3 (logique/revision.ts).
 */

/**
 * Où en est la séance de révision : « Notion 2 sur 3 ». `faites` compte les notions notées
 * depuis l'ouverture de l'écran, `restantes` celles encore dues. Avec `resultat`, l'écran
 * montre la notion qui vient d'être notée. `null` quand une seule notion est en jeu : pas
 * d'étapes (section 10.5).
 */
export function avancementRevision(
  faites: number,
  restantes: number,
  resultat: boolean,
): { courante: number; total: number; legende: string } | null {
  const total = faites + restantes;
  if (total <= 1) return null;
  const courante = resultat ? faites : faites + 1;
  if (courante < 1 || courante > total) return null;
  return { courante, total, legende: `Notion ${courante} sur ${total}` };
}

/** Consigne d'une notion sans question dans le plan, en deux phrases courtes. */
export function consigneSansQuestion(etape: string | null): string[] {
  return [
    'Pas de question dans le plan pour cette notion.',
    etape
      ? `Repense à l’étape « ${etape} », puis dis si tu t’en souviens.`
      : 'Repense à ce que tu as fait, puis dis si tu t’en souviens.',
  ];
}

/** Phrase affichée une fois l'auto-évaluation notée (texte d'A3 inchangé). */
export function phraseSouvenir(reussie: boolean): string {
  return reussie ? 'Révision notée.' : 'Révision notée, la notion revient bientôt.';
}

/** Les cinq prochaines révisions, « Jeudi 17 décembre · « variables » », les plus proches d'abord. */
export function prochainesRevisions(suivi: Suivi, aujourdhui: DateJour, nombre = 5): string[] {
  return fileDeRevision(suivi)
    .filter((c) => c.echeance > aujourdhui)
    .sort((a, b) => (a.echeance < b.echeance ? -1 : a.echeance > b.echeance ? 1 : a.notion.localeCompare(b.notion)))
    .slice(0, nombre)
    .map((c) => `${capitale(jourEnLong(c.echeance, aujourdhui))} · « ${c.notion} »`);
}

/** Bouton après une réponse : la notion suivante, ou la fin. */
export function boutonApresReponse(restantes: number): string {
  return restantes > 0 ? 'Notion suivante' : 'Terminer';
}
