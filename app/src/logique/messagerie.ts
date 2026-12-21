import { type CompagnonChoisi, compagnonDe } from '../compagnon-choisi';

/**
 * Les rappels affichés comme les messages d'une personne (docs/spec-notifications.md,
 * section 14) : qui écrit, avec quelle photo, et le texte en un seul message. Logique pure,
 * sans React Native ; le module app/modules/rappels-conversation dessine la conversation.
 */

/** Photo de profil : un fichier du module Android par valeur. */
export type Portrait = 'mira' | 'rigel' | 'cercle';

export interface Expediteur {
  nom: string;
  portrait: Portrait;
}

type AvecCompagnon = { reglages: { registre?: 'personnage' | 'sobre' }; compagnon?: CompagnonChoisi };

/** Le compagnon choisi, sous le nom que la personne lui a donné ; en registre sobre, Shuhari. */
export function expediteur(p: AvecCompagnon): Expediteur {
  if ((p.reglages.registre ?? 'personnage') === 'sobre') return { nom: 'Shuhari', portrait: 'cercle' };
  const c = compagnonDe(p);
  return { nom: c.nom, portrait: c.personnage };
}

/** Les lignes d'un même message ; les vides disparaissent. */
export function enMessage(...lignes: (string | null | undefined)[]): string {
  return lignes
    .map((l) => l?.trim())
    .filter((l): l is string => !!l)
    .join('\n');
}

/**
 * L'auteur d'une notification affichée, pour que la réponse vienne de la même personne ;
 * null pour une notification programmée avant cette version.
 */
export function auteurDe(titre: string | null | undefined, donnees: Readonly<Record<string, unknown>>): Expediteur | null {
  const p = donnees.portrait;
  return titre && (p === 'mira' || p === 'rigel' || p === 'cercle') ? { nom: titre, portrait: p } : null;
}
