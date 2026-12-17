import type { Registre, Reglages } from '../../src/index.js';
import { type IdPersonnage, PERSONNAGE_PAR_DEFAUT, estIdPersonnage, majuscule, personnage } from './univers';

/**
 * Le compagnon choisi (lot U2, docs/spec-univers.md, sections 4 et 6) : le personnage et son
 * nom, rangés sous la clé AsyncStorage « shuhari.compagnon », à côté du journal (stockage.ts
 * l'écrit dans la même écriture). Logique pure, sans React Native.
 *
 * Valeur absente ou illisible : Mira et son nom par défaut, sans message d'erreur. Le repère
 * sobre n'est pas un personnage : c'est le registre « sobre » des réglages du moteur.
 */

export const CLE_COMPAGNON = 'shuhari.compagnon';
/** Longueur du nom après suppression des espaces autour (section 4). */
export const NOM_MAX = 20;

export interface CompagnonChoisi {
  personnage: IdPersonnage;
  nom: string;
}

export function compagnonParDefaut(id: IdPersonnage = PERSONNAGE_PAR_DEFAUT): CompagnonChoisi {
  return { personnage: id, nom: personnage(id).nomParDefaut };
}

/** Erreur à montrer sous le champ « Son nom », ou null si le nom convient (vide = nom par défaut). */
export function erreurNom(nom: string): string | null {
  return [...nom.trim()].length > NOM_MAX ? `Le nom tient en ${NOM_MAX} caractères au plus.` : null;
}

/** Le nom retenu : sans espaces autour ; vide ou trop long, le nom par défaut du personnage. */
export function nomRetenu(nom: unknown, id: IdPersonnage): string {
  if (typeof nom !== 'string') return personnage(id).nomParDefaut;
  const n = nom.trim();
  return n.length > 0 && [...n].length <= NOM_MAX ? n : personnage(id).nomParDefaut;
}

/** Choix lu dans une donnée quelconque (clé stockée ou champ d'une sauvegarde), ou null s'il est illisible. */
export function compagnonValide(donnees: unknown): CompagnonChoisi | null {
  if (typeof donnees !== 'object' || donnees === null || Array.isArray(donnees)) return null;
  const { personnage: id, nom } = donnees as Record<string, unknown>;
  if (!estIdPersonnage(id)) return null;
  return { personnage: id, nom: nomRetenu(nom, id) };
}

/** Valeur brute de la clé « shuhari.compagnon » : absente ou illisible, Mira. */
export function lireCompagnonStocke(brut: string | null): CompagnonChoisi {
  if (brut === null) return compagnonParDefaut();
  try {
    return compagnonValide(JSON.parse(brut)) ?? compagnonParDefaut();
  } catch {
    return compagnonParDefaut();
  }
}

/** Le compagnon d'un parcours : celui rangé avec lui, sinon Mira. */
export function compagnonDe(p: { compagnon?: CompagnonChoisi }): CompagnonChoisi {
  return p.compagnon ?? compagnonParDefaut();
}

/** Changer de personnage : le nom par défaut suit, sauf si l'utilisateur en avait donné un. */
export function changerPersonnage(actuel: CompagnonChoisi, id: IdPersonnage): CompagnonChoisi {
  const nomPropre = actuel.nom !== personnage(actuel.personnage).nomParDefaut;
  return { personnage: id, nom: nomPropre ? actuel.nom : personnage(id).nomParDefaut };
}

// ---------------------------------------------------------------------------
// Le choix à l'installation et dans les réglages (section 6.1 et 6.2)
// ---------------------------------------------------------------------------

/** Phrase d'explication de l'étape « Ton compagnon ». */
export const EXPLICATION_COMPAGNON =
  'Ton compagnon, c’est toi qui suis le plan à la lettre. Il avance au rythme prévu et t’attend à chaque jalon.';

export type ValeurChoixCompagnon = IdPersonnage | 'cercle';

export interface OptionCompagnon {
  valeur: ValeurChoixCompagnon;
  titre: string;
  effet: string;
}

/** Les trois choix : Mira, Rigel, puis le repère sobre. */
export function optionsCompagnon(): OptionCompagnon[] {
  return [
    ...(['mira', 'rigel'] as const).map((id) => ({ valeur: id, titre: personnage(id).nomParDefaut, effet: majuscule(personnage(id).titre) })),
    { valeur: 'cercle', titre: 'Un simple cercle', effet: 'Des messages factuels, sans personnage' },
  ];
}

/** Le choix affiché : le cercle en registre sobre, sinon le personnage choisi. */
export function choixActuel(registre: Registre | undefined, c: CompagnonChoisi): ValeurChoixCompagnon {
  return registre === 'sobre' ? 'cercle' : c.personnage;
}

/**
 * Applique un choix : le cercle met le registre à « sobre » et garde le personnage ; un
 * personnage remet le registre à « personnage ». Ni le journal ni le palier ne changent.
 */
export function appliquerChoix(
  reglages: Reglages,
  c: CompagnonChoisi,
  valeur: ValeurChoixCompagnon,
): { reglages: Reglages; compagnon: CompagnonChoisi } {
  if (valeur === 'cercle') return { reglages: { ...reglages, registre: 'sobre' }, compagnon: c };
  return { reglages: { ...reglages, registre: 'personnage' }, compagnon: changerPersonnage(c, valeur) };
}
