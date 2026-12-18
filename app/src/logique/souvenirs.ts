import {
  type DateJour,
  type Instant,
  ajouterJours,
  calculerEtat,
  ecartJours,
  indexerEtapes,
  jourDe,
  pluriel,
} from '../../../src/index.js';
import { compagnonDe } from '../compagnon-choisi';
import type { Parcours } from '../parcours';
import { profilDe } from '../profil';
import { definition, ecartDe, reglageDe } from './categoriesRappels';
import { jourCourt } from './carteEtBilans';
import { moteurRalenti } from './humeur';
import { jalonPasse, difficultesSurmontees, memoireDe } from './memoire';
import { ACTION_TOUCHER } from './revision';
import { type NotificationSavoir, fileSavoir, heureSavoir, pourquoi } from './rappels';

/**
 * Rappels qui se souviennent (lot J5, docs/spec-notifications.md, section 6.5) : des
 * notifications relationnelles tirées de Ma mémoire et du journal. Une difficulté notée puis
 * surmontée, une astuce notée sur l'étape d'avant, le chemin parcouru depuis le départ, le
 * « pourquoi » de la personne.
 *
 * Choix J5-a : allusion, jamais citation. Aucun texte de note n'apparaît dans une notification
 * (elle se lit sur l'écran verrouillé) ; seuls le titre de l'étape, une date et des nombres y
 * figurent. Le « pourquoi » reprend la motivation comme les rappels allégés le font déjà : ce
 * n'est pas une note de Ma mémoire.
 *
 * Choix J5-b : deux par semaine au plus. Ils prennent la place du « Le saviez-vous ? » ces
 * jours-là (même heure, même creux de la plage), donc n'ajoutent rien au plafond de trois
 * rappels par jour.
 *
 * Rien de ce module n'est envoyé à l'IA : il ne produit que des notifications locales.
 */

/** Identifiants des rappels qui se souviennent. */
export const PREFIXE_SOUVENIR = 'svn-';

export type GenreSouvenir = 'difficulte' | 'astuce' | 'chemin' | 'pourquoi';

/**
 * Les jours possibles : un jour de « Le saviez-vous ? » sur deux, soit les jours 1, 5, 9, 13…
 * depuis le départ. Quatre jours d'écart : jamais plus de deux sur sept jours glissants.
 */
export const ECART_SOUVENIRS = 4;
/** Les rappels généraux (chemin, pourquoi) ne prennent qu'un jour possible sur deux, et pas avant le 7e jour. */
const DEPART_GENERAUX = 7;
/** Le chemin parcouru n'est rappelé qu'à partir de 3 séances déclarées. */
const SEANCES_CHEMIN = 3;
/** Une difficulté surmontée ou une astuce qui n'a pas trouvé de jour dans ce délai n'est plus rappelée. */
const DELAI_MAX = 21;
/** L'astuce est rappelée quelques jours après le jalon de son étape, pendant l'étape suivante. */
const DELAI_ASTUCE = 3;

/** Rang du jour possible (0, 1, 2…), ou null si `jour` n'en est pas un. */
export function rangSouvenir(dateDebut: DateJour, jour: DateJour): number | null {
  const n = ecartJours(dateDebut, jour);
  if (n < 1 || (n - 1) % ECART_SOUVENIRS !== 0) return null;
  return (n - 1) / ECART_SOUVENIRS;
}

/** Le jour possible de rang `rang`. */
function jourDuRang(dateDebut: DateJour, rang: number): DateJour {
  return ajouterJours(dateDebut, 1 + rang * ECART_SOUVENIRS);
}

/** Le premier rang dont le jour est au plus tôt `jour`. */
function premierRangDes(dateDebut: DateJour, jour: DateJour): number {
  const n = ecartJours(dateDebut, jour);
  return Math.max(0, Math.ceil((n - 1) / ECART_SOUVENIRS));
}

/** Un souvenir lié à un événement : à rappeler une fois, au premier jour possible libre après `des`. */
interface Evenementiel {
  genre: 'difficulte' | 'astuce';
  /** Étape concernée (index global). */
  etape: number;
  /** Premier jour où le rappeler. */
  des: DateJour;
  /** Instant du jalon de l'étape, pour le texte. */
  jalon: Instant;
}

/**
 * Les souvenirs liés à un événement, dans l'ordre où ils deviennent possibles. Une seule
 * difficulté surmontée par étape (la plupart des gens en notent plusieurs sur la même), une
 * seule astuce par étape, et seulement si la compétence a encore une étape après (sinon,
 * l'astuce ne servirait plus).
 */
function evenementiels(p: Parcours): Evenementiel[] {
  const etapes = indexerEtapes(p.suivi.plan);
  const liste: Evenementiel[] = [];
  const vues = new Set<string>();
  for (const { note, jalon } of difficultesSurmontees(p)) {
    const cle = `difficulte-${note.etape}`;
    if (note.etape === null || vues.has(cle)) continue;
    vues.add(cle);
    liste.push({ genre: 'difficulte', etape: note.etape, des: ajouterJours(jourDe(jalon), 1), jalon });
  }
  for (const n of memoireDe(p)) {
    if (n.genre !== 'astuce' || n.etape === null) continue;
    const x = etapes[n.etape];
    const cle = `astuce-${n.etape}`;
    if (!x || vues.has(cle)) continue;
    const suivante = etapes[n.etape + 1];
    if (!suivante || suivante.competence !== x.competence) continue;
    const jalon = jalonPasse(p, n.etape);
    if (!jalon || jalon < n.quand) continue;
    vues.add(cle);
    liste.push({ genre: 'astuce', etape: n.etape, des: ajouterJours(jourDe(jalon), DELAI_ASTUCE), jalon });
  }
  return liste.sort((a, b) => (a.des < b.des ? -1 : a.des > b.des ? 1 : a.etape - b.etape));
}

/**
 * Chaque souvenir lié à un événement reçoit le premier jour possible libre à partir de son jour
 * de départ, dans l'ordre. Le calcul part toujours du début du parcours : un même journal donne
 * toujours les mêmes jours, d'une programmation à l'autre, et un souvenir dont le jour est passé
 * ne revient pas.
 */
function attribuer(p: Parcours, pas: number): Map<number, Evenementiel> {
  const pris = new Map<number, Evenementiel>();
  for (const e of evenementiels(p)) {
    let rang = premierRangDes(p.suivi.dateDebut, e.des);
    while (rang % pas !== 0 || pris.has(rang)) rang += 1;
    if (ecartJours(e.des, jourDuRang(p.suivi.dateDebut, rang)) > DELAI_MAX) continue;
    pris.set(rang, e);
  }
  return pris;
}

export interface NotificationSouvenir {
  identifiant: string;
  quand: Instant;
  genre: GenreSouvenir;
  titre: string;
  /** Le texte, puis la signature du compagnon sur une ligne à part. */
  corps: string;
  /** Écran ouvert quand on touche la notification ; null : l'accueil. */
  route: string | null;
}

/** Séances déclarées et jalons validés jusqu'à `jour` compris. */
function cheminJusquA(p: Parcours, jour: DateJour): { seances: number; jalons: number } {
  const avant = p.suivi.journal.filter((e) => jourDe(e.quand) <= jour);
  return {
    seances: avant.filter((e) => e.type === 'seance').length,
    jalons: new Set(avant.flatMap((e) => (e.type === 'epreuve' && e.reussie ? [e.etape] : []))).size,
  };
}

function texteEvenementiel(p: Parcours, e: Evenementiel, aujourdhui: DateJour): { genre: GenreSouvenir; titre: string; texte: string } {
  const titre = indexerEtapes(p.suivi.plan)[e.etape]?.etape.titre ?? 'cette étape';
  if (e.genre === 'difficulte') {
    return {
      genre: 'difficulte',
      titre: 'Ce qui résistait est passé',
      texte: `Tu avais noté une difficulté pendant « ${titre} ». Le jalon est validé depuis le ${jourCourt(jourDe(e.jalon), aujourdhui)}. Tu as tenu bon.`,
    };
  }
  return {
    genre: 'astuce',
    titre: 'Une astuce à toi',
    texte: `Pendant « ${titre} », tu avais noté une astuce. Elle peut encore servir : elle t’attend dans Ma mémoire.`,
  };
}

function texteGeneral(p: Parcours, general: number, aujourdhui: DateJour): { genre: GenreSouvenir; titre: string; texte: string } {
  const { seances, jalons } = cheminJusquA(p, aujourdhui);
  const chemin = general % 2 === 1;
  if (chemin && seances >= SEANCES_CHEMIN) {
    const valides = jalons > 0 ? ` et ${pluriel(jalons, 'jalon')} validé${jalons > 1 ? 's' : ''}` : '';
    return {
      genre: 'chemin',
      titre: 'Le chemin parcouru',
      texte: `Depuis le ${jourCourt(p.suivi.dateDebut, aujourdhui)} : ${pluriel(seances, 'séance')}${valides}. Pas à pas, ça s’additionne.`,
    };
  }
  return { genre: 'pourquoi', titre: 'Pourquoi tu as commencé', texte: pourquoi(p) };
}

/**
 * Les rappels qui se souviennent des `jours` prochains jours. Rien quand l'interrupteur est
 * coupé, sans creux dans la plage, pendant une absence ou en fin de parcours. Un jour possible
 * sans souvenir lié à un événement porte un rappel général un jour possible sur deux (chemin
 * parcouru, puis pourquoi, en alternance), sauf quand les messages restent sans réaction.
 */
export function fileSouvenirs(p: Parcours, maintenant: Instant, jours = 7): NotificationSouvenir[] {
  const profil = profilDe(p);
  if (!reglageDe(profil, 'souvenirs').actif) return [];
  // Lot J6 : espacés, ils ne prennent qu'un jour possible sur 2 ou sur 4.
  const pas = Math.max(1, Math.round(ecartDe(profil, 'souvenirs') / definition('souvenirs').ecarts.normale));
  const heure = heureSavoir(p.reglages);
  if (!heure) return [];
  const aujourdhui = jourDe(maintenant);
  const debut = p.suivi.dateDebut;
  const nom = compagnonDe(p).nom;
  const attribues = attribuer(p, pas);
  const ralenti = moteurRalenti(p.suivi);
  const file: NotificationSouvenir[] = [];
  for (let i = 0; i < jours; i += 1) {
    const jour = ajouterJours(aujourdhui, i);
    const rang = rangSouvenir(debut, jour);
    if (rang === null || rang % pas !== 0) continue;
    const quand: Instant = `${jour}T${heure}`;
    if (quand <= maintenant) continue;
    const etat = calculerEtat(p.suivi, jour);
    if (etat.termine || etat.situation === 'absence') continue;
    const evenement = attribues.get(rang);
    let contenu: { genre: GenreSouvenir; titre: string; texte: string } | null = null;
    if (evenement) contenu = texteEvenementiel(p, evenement, aujourdhui);
    else if ((rang / pas) % 2 === 0 && !ralenti && ecartJours(debut, jour) >= DEPART_GENERAUX) {
      // Un rappel général un jour gardé sur deux (lot J6 : espacés, les jours gardés le sont aussi).
      contenu = texteGeneral(p, rang / (2 * pas), aujourdhui);
    }
    if (!contenu) continue;
    file.push({
      identifiant: `${PREFIXE_SOUVENIR}${jour}`,
      quand,
      genre: contenu.genre,
      titre: contenu.titre,
      corps: `${contenu.texte}\n— ${nom}`,
      route: contenu.genre === 'pourquoi' ? null : '/memoire',
    });
  }
  return file;
}

/**
 * Le creux de la journée : les rappels qui se souviennent, et les « Le saviez-vous ? » des
 * autres jours. Un jour qui a un souvenir n'a pas de « Le saviez-vous ? » (choix J5-b).
 */
export function fileCreux(p: Parcours, maintenant: Instant, jours = 7): { souvenirs: NotificationSouvenir[]; savoirs: NotificationSavoir[] } {
  const souvenirs = fileSouvenirs(p, maintenant, jours);
  const pris = new Set(souvenirs.map((s) => jourDe(s.quand)));
  return { souvenirs, savoirs: fileSavoir(p, maintenant, jours).filter((n) => !pris.has(jourDe(n.quand))) };
}

/** L'écran à ouvrir quand on touche un rappel qui se souvient, ou null. */
export function routeSouvenir(donnees: Record<string, unknown> | undefined, action: string): string | null {
  if (!donnees || action !== ACTION_TOUCHER || typeof donnees.souvenir !== 'string') return null;
  return donnees.route === '/memoire' ? '/memoire' : null;
}
