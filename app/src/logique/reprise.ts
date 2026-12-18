import { type DateJour, type Instant, SEUILS, calculerEtat, ecartJours, estActivite, indexerEtapes, jourDe, pluriel } from '../../../src/index.js';
import { jourEnClair } from '../horloge';
import { type Parcours, vueDuJour } from '../parcours';
import { profilDe } from '../profil';
import { recours } from './bloque';
import { LIBELLES_GENRE, toutesLesNotes } from './memoire';

/**
 * Lot J3 (docs/spec-reprise.md) : l'écran « On reprend », montré une fois à l'ouverture après
 * une pause. Il rappelle la dernière séance, la dernière note de Ma mémoire, la prochaine étape,
 * et propose d'alléger le rythme. Logique pure, sans React Native ; l'écran n'écrit rien dans le
 * parcours.
 *
 * Choix J3-a : le seuil est celui de l'absence du moteur (SEUILS.joursAbsence, 4 jours sans
 * séance, épreuve ni révision), pour que l'écran et les messages d'absence parlent du même
 * moment.
 */

/** Jours sans activité à partir desquels l'écran « On reprend » est proposé (choix J3-a). */
export const JOURS_REPRISE = SEUILS.joursAbsence;

/** Longueur maximale de la note citée sur l'écran (le reste est dans Ma mémoire). */
export const NOTE_MAX_REPRISE = 200;

export interface Reprise {
  /**
   * Identifiant de la pause : le parcours et le jour de la dernière activité (ou du départ).
   * L'écran est montré une fois par pause : une nouvelle activité ouvre une nouvelle pause.
   */
  cle: string;
  jours: number;
  /** « Content de te revoir, Bonheur. » */
  accueil: string;
  /** « Ta dernière activité date du jeu. 10 déc., il y a 6 jours. » */
  depuis: string;
  derniereSeance: { titre: string; detail: string } | null;
  derniereNote: { genre: string; texte: string; jour: string } | null;
  prochaine: { titre: string; detail: string } | null;
  /** Alléger le rythme, avec son effet par défaut et la route de Revoir le plan, quand c'est possible. */
  alleger: { titre: string; effet: string; route: string } | null;
  /** Date fixe : pas d'allègement, mais Revoir le plan reste ouvert (route), sinon null. */
  revoirLePlan: string | null;
}

/** Jour de la dernière activité (séance, épreuve ou révision), ou du départ s'il n'y en a pas. */
export function jourDerniereActivite(p: Parcours): DateJour {
  const derniere = [...p.suivi.journal].reverse().find(estActivite);
  return derniere ? jourDe(derniere.quand) : p.suivi.dateDebut;
}

/** Identifiant de la pause en cours (voir Reprise.cle). */
export function clePause(p: Parcours): string {
  return `${p.id ?? ''}:${jourDerniereActivite(p)}`;
}

/**
 * L'écran est-il à montrer ? Oui quand le parcours n'est pas terminé, que la dernière activité
 * remonte à JOURS_REPRISE jours ou plus, et que cette pause n'a pas déjà eu son écran (`vues`).
 * Une épreuve disponible n'empêche pas l'écran : on reprend aussi devant un jalon.
 */
export function repriseAMontrer(p: Parcours, aujourdhui: DateJour, vues: readonly string[]): boolean {
  const etat = calculerEtat(p.suivi, aujourdhui);
  if (etat.termine) return false;
  if (etat.joursSansActivite < JOURS_REPRISE) return false;
  return !vues.includes(clePause(p));
}

const couper = (texte: string, max: number) => (texte.length <= max ? texte : `${texte.slice(0, max - 1).trimEnd()}…`);

/** « aujourd'hui », « hier », « il y a 6 jours ». */
function ilYA(jour: DateJour, aujourdhui: DateJour): string {
  const n = ecartJours(jour, aujourdhui);
  if (n <= 0) return 'aujourd’hui';
  if (n === 1) return 'hier';
  return `il y a ${pluriel(n, 'jour')}`;
}

function derniereSeance(p: Parcours, aujourdhui: DateJour): Reprise['derniereSeance'] {
  const seances = p.suivi.journal.filter((e) => e.type === 'seance');
  const derniere = seances[seances.length - 1];
  if (!derniere) return null;
  const rang = seances.length - 1;
  const etape = indexerEtapes(p.suivi.plan).find((x) => rang >= x.debut && rang < x.fin);
  const seance = etape?.etape.seances[rang - etape.debut];
  const jour = jourDe(derniere.quand);
  const quand = `${jourEnClair(jour)}, ${ilYA(jour, aujourdhui)}`;
  if (!etape || !seance) return { titre: `Séance ${rang + 1}`, detail: quand };
  return {
    titre: seance.titre,
    detail: `Séance ${rang - etape.debut + 1} sur ${etape.fin - etape.debut} de « ${etape.etape.titre} », ${quand}`,
  };
}

function derniereNote(p: Parcours, aujourdhui: DateJour): Reprise['derniereNote'] {
  const notes = toutesLesNotes(p);
  const n = notes[notes.length - 1];
  if (!n) return null;
  const jour = jourDe(n.quand);
  return { genre: LIBELLES_GENRE[n.genre], texte: couper(n.texte, NOTE_MAX_REPRISE), jour: `${jourEnClair(jour)}, ${ilYA(jour, aujourdhui)}` };
}

function prochaine(p: Parcours, aujourdhui: DateJour): Reprise['prochaine'] {
  const vue = vueDuJour(p, aujourdhui);
  const { etat } = vue;
  const courante = etat.etapeCourante;
  if (!courante) return null;
  if (etat.epreuveDisponible) {
    return { titre: 'L’épreuve du jalon', detail: `Toutes les séances de « ${courante.etape.titre} » sont faites.` };
  }
  const s = vue.prochaineSeance;
  if (!s) return null;
  return {
    titre: s.titre,
    detail: `Séance ${s.numero} sur ${s.sur} de « ${courante.etape.titre} », ${pluriel(s.duree, 'minute')}`,
  };
}

/** Contenu de l'écran « On reprend » à l'instant `quand`, ou null si le parcours est terminé. */
export function repriseDuJour(p: Parcours, quand: Instant): Reprise | null {
  const aujourdhui = jourDe(quand);
  const etat = calculerEtat(p.suivi, aujourdhui);
  if (etat.termine) return null;
  const prenom = profilDe(p).prenom;
  const derniere = jourDerniereActivite(p);
  const aucuneActivite = !p.suivi.journal.some(estActivite);
  const r = recours(p.suivi, quand);
  const alleger = r.replanifier.find((o) => o.option === 'alleger');
  return {
    cle: clePause(p),
    jours: etat.joursSansActivite,
    accueil: prenom ? `Content de te revoir, ${prenom}.` : 'Content de te revoir.',
    depuis: aucuneActivite
      ? `Ton parcours a démarré le ${jourEnClair(derniere)} : la première séance t’attend.`
      : `Ta dernière activité date du ${jourEnClair(derniere)}, ${ilYA(derniere, aujourdhui)}. Voici où tu en étais.`,
    derniereSeance: derniereSeance(p, aujourdhui),
    derniereNote: derniereNote(p, aujourdhui),
    prochaine: prochaine(p, aujourdhui),
    alleger: alleger ? { titre: alleger.titre, effet: alleger.effet, route: alleger.route } : null,
    revoirLePlan: alleger ? null : r.revoirLePlan,
  };
}

/** Nombre de pauses gardées en mémoire par l'écran (les plus récentes). */
export const PAUSES_GARDEES = 20;

/** Ajoute une pause aux pauses déjà vues, sans doublon, en gardant les PAUSES_GARDEES dernières. */
export function noterPause(vues: readonly string[], cle: string): string[] {
  return [...vues.filter((v) => v !== cle), cle].slice(-PAUSES_GARDEES);
}

/** Relit la liste des pauses vues : tout ce qui n'est pas une liste de textes donne une liste vide. */
export function lirePauses(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-PAUSES_GARDEES) : [];
}
