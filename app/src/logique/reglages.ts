import type { DateJour, Plan, Registre, Reglages, Ton } from '../../../src/index.js';
import { NOMS_THEMES, type NomTheme, THEMES } from '../theme/themes';
import { jourEnLong } from './aujourdhui';

/**
 * Installation, Réglages et Sauvegarde (lot V4c, docs/spec-visuel.md, sections 10.8 et
 * 10.9) : textes et choix de présentation. Logique pure, sans React Native, testée par
 * tests/app-v4c.test.ts. Aucune règle du parcours ici : les réglages restent validés par
 * erreursReglages (parcours.ts) et le parcours créé par nouveauParcours.
 */

// ---------------------------------------------------------------------------
// Installation : cinq étapes, une par écran (lot P1 : « Ton parcours » en tête ; lot U2 : « Ton compagnon »)
// ---------------------------------------------------------------------------

export const ETAPES_INSTALLATION = ['parcours', 'bienvenue', 'compagnon', 'ton', 'moments'] as const;
export type EtapeInstallation = (typeof ETAPES_INSTALLATION)[number];

/** « Étape 2 sur 3 » : la légende obligatoire du composant Etapes. `index` part de 0. */
export function legendeEtape(index: number): string {
  return `Étape ${index + 1} sur ${ETAPES_INSTALLATION.length}`;
}

/** Index de l'étape suivante, borné à la dernière. */
export function etapeSuivante(index: number): number {
  return Math.min(index + 1, ETAPES_INSTALLATION.length - 1);
}

/** Index de l'étape précédente, ou null à la première (le retour Android quitte alors l'écran). */
export function etapePrecedente(index: number): number | null {
  return index > 0 ? index - 1 : null;
}

/**
 * Le bouton du bas : « Continuer », sauf à la dernière étape où il lance le parcours. À
 * l'étape « Ton parcours », une fois un plan importé lu, « Commencer ce parcours »
 * (spec-plan-importe, section 8.3).
 */
export function libelleBoutonEtape(index: number, planImporte = false): string {
  if (index >= ETAPES_INSTALLATION.length - 1) return 'Commencer';
  if (ETAPES_INSTALLATION[index] === 'parcours' && planImporte) return 'Commencer ce parcours';
  return 'Continuer';
}

/** Les deux choix de l'étape « Ton parcours ». */
export const CHOIX_PARCOURS = {
  importer: { titre: 'Ouvrir mon plan', effet: 'Le fichier .shuhari.json que l’on t’a envoyé.' },
  exemple: { titre: 'Essayer le parcours d’exemple' },
  autreFichier: 'Choisir un autre fichier',
  /** Lot 3 : seulement quand l'application connaît l'adresse de la fonction serveur. */
  creer: { titre: 'Créer mon plan avec l’IA', effet: 'Réponds à quelques questions, l’IA écrit ton plan.' },
  autrePlanIA: 'Créer un autre plan',
} as const;

function accorder(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? 's' : ''}`;
}

/** Nombre de séances du plan. */
export function nombreSeances(plan: Plan): number {
  return plan.competences.reduce((n, c) => n + c.etapes.reduce((m, e) => m + e.seances.length, 0), 0);
}

/** Durée moyenne d'une séance, arrondie à 5 minutes (au moins 5). */
export function dureeMoyenne(plan: Plan): number {
  const durees = plan.competences.flatMap((c) => c.etapes.flatMap((e) => e.seances.map((s) => s.duree_min)));
  if (durees.length === 0) return 0;
  const moyenne = durees.reduce((a, b) => a + b, 0) / durees.length;
  return Math.max(5, Math.round(moyenne / 5) * 5);
}

/**
 * Phrases de l'étape Bienvenue, une idée chacune (section 2, règle 3) :
 * « 48 séances d'environ 30 minutes, 3 par semaine. » puis l'arrivée visée, si le plan a pu
 * être daté.
 */
export function phrasesBienvenue(plan: Plan, cible: DateJour | null, aujourdhui: DateJour): string[] {
  const rythme = plan.rythme.seances_par_semaine;
  if (plan.programme?.sans_fin) {
    return [
      `Des séances d’environ ${dureeMoyenne(plan)} minutes, ${rythme} par semaine.`,
      'Pas de date de fin : ta routine continue aussi longtemps que tu veux.',
    ];
  }
  const phrases = [`${accorder(nombreSeances(plan), 'séance')} d’environ ${dureeMoyenne(plan)} minutes, ${rythme} par semaine.`];
  if (cible) phrases.push(`Arrivée visée le ${jourEnLong(cible, aujourdhui)}.`);
  return phrases;
}

export interface OptionReglage<T> {
  valeur: T;
  titre: string;
  /** Ligne d'effet de la CarteOption. */
  effet: string;
}

/** Le ton des messages, avec un exemple de message chacun (maquette Installation.png). */
export const OPTIONS_TON: readonly OptionReglage<Ton>[] = [
  { valeur: 'encourageant', titre: 'Encourageant', effet: '« Belle séance. Demain, on continue ? »' },
  { valeur: 'exigeant', titre: 'Exigeant', effet: '« Tu avais dit trois séances. Il en manque une. »' },
];

/** Le registre du compagnon (règle d'A6) : personnage ou repère sobre. */
export const OPTIONS_REGISTRE: readonly OptionReglage<Registre>[] = [
  { valeur: 'personnage', titre: 'Un personnage', effet: 'Il te parle et grandit avec toi.' },
  { valeur: 'sobre', titre: 'Un repère sobre', effet: 'Des chiffres et des phrases neutres.' },
];

/** Registre effectif : « personnage » quand il n'est pas précisé (règle du moteur). */
export function registreDe(r: Reglages): Registre {
  return r.registre ?? 'personnage';
}

/**
 * Nouvelle plage horaire. Lot N : l'heure de la séance est gardée ; erreursReglages signale
 * une heure sortie de la plage.
 */
export function avecPlage(r: Reglages, debut: string, fin: string): Reglages {
  return { ...r, plage: { debut, fin } };
}

/** Nouvelle heure de séance (heure d'envoi du moteur). */
export function avecHeureSeance(r: Reglages, heure: string): Reglages {
  return { ...r, heureEnvoi: heure };
}

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------

/** Les sections de Réglages, dans l'ordre (section 10.9 ; lot N : « Toi » en tête). */
export const SECTIONS_REGLAGES = ['Toi', 'Apparence', 'Compagnon', 'Messages', 'Autorisations', 'Plus', 'Parcours'] as const;

export interface OptionTheme {
  nom: NomTheme;
  titre: string;
  /** Les deux pastilles de l'aperçu : fond et accent du thème (section 4.1). */
  apercu: readonly [string, string];
}

/** Les trois thèmes, avec leur aperçu, dans l'ordre de la spécification. */
export const OPTIONS_THEME: readonly OptionTheme[] = NOMS_THEMES.map((nom) => ({
  nom,
  titre: THEMES[nom].libelle,
  apercu: [THEMES[nom].couleurs.fond, THEMES[nom].couleurs.accent] as const,
}));

/**
 * Les réglages diffèrent-ils de ceux enregistrés ? Le bouton « Enregistrer » ne s'affiche
 * que dans ce cas. Une motivation vide vaut une motivation absente.
 */
export function reglagesModifies(enregistres: Reglages, courants: Reglages): boolean {
  const cle = (r: Reglages) =>
    JSON.stringify([r.ton, registreDe(r), r.plage.debut, r.plage.fin, r.heureEnvoi ?? null, (r.motivation ?? '').trim()]);
  return cle(enregistres) !== cle(courants);
}

/** Lien qui déplie ou replie les messages à venir. */
export function libelleMessagesAVenir(nombre: number, deplie: boolean): string {
  if (nombre === 0) return 'Aucun message prévu';
  return deplie ? 'Masquer les messages à venir' : `Voir les messages à venir (${nombre})`;
}

/** Phrase de confirmation après l'enregistrement des réglages. */
export const NOTE_ENREGISTRE = 'Réglages enregistrés. Les prochains messages sont recalculés.';

// ---------------------------------------------------------------------------
// Sauvegarde
// ---------------------------------------------------------------------------

/** Les deux actions de l'écran Sauvegarde, avec leur ligne d'explication (section 10.9). */
export const ACTIONS_SAUVEGARDE = {
  exporter: { titre: 'Exporter', effet: 'Enregistre ton parcours dans un fichier à ranger ailleurs.' },
  importer: { titre: 'Importer', effet: 'Remplace ce parcours par celui d’un fichier exporté.' },
  /** Lot C (choix A8 n° 1) : sans parcours, depuis l'installation. */
  restaurer: { titre: 'Restaurer une sauvegarde', effet: 'Reprend un parcours exporté depuis un autre téléphone.' },
} as const;

/** Lien discret de la première étape de l'installation, vers la restauration (lot C, choix A8 n° 1). */
export const LIEN_RESTAURER_INSTALLATION = 'J’ai déjà une sauvegarde';

