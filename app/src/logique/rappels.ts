import {
  type CleMessage,
  type DateJour,
  type Instant,
  type MotAPlacer,
  type NotificationProgrammee,
  type Reglages,
  ajouterJours,
  calculerEtat,
  ecartJours,
  heureDe,
  heureEnvoi,
  indexerEtapes,
  jourDe,
  faitsDeLEtape,
  motsAPlacer,
} from '../../../src/index.js';
import { type Parcours, vueDuJour } from '../parcours';
import type { LigneASavoir } from './accueil';
import { enMessage } from './messagerie';
import { routeReplanifier } from './replanification';
import { ROUTE_ESPACER, ecartDe, jourPermis, phraseEspacer, propositionEspacer } from './categoriesRappels';
import { type Profil, profilDe } from '../profil';
import {
  type Humeur,
  type Moment,
  type Niveau,
  type ReponseHumeur,
  LIBELLES_REPONSES,
  JOURS_DIFFICILES_MAX,
  dureeAdaptee,
  joursDifficiles,
  moteurRalenti,
  question,
  questionsEnSilence,
  reponseDu,
  reponsesPossibles,
  scoreDuJour,
} from './humeur';

/**
 * Les rappels légers (lot N, docs/spec-notifications.md, sections 3, 5, 6 et 8) : le rythme
 * d'une journée (matin, après-midi, soir ; 3 notifications au plus), le mot du jour, les titres
 * et les textes. Logique pure, sans React Native, testée par tests/app-rappels.test.ts ;
 * notifications.ts programme ce que ce fichier calcule.
 */

/** Messages du moteur qui rappellent la séance du jour : la question de l'après-midi les accompagne. */
export const CLES_RAPPEL_SEANCE: readonly CleMessage[] = ['ensemble', 'en_avance', 'retard', 'seance_difficile'];
/** Heure de séance proposée à l'installation et donnée aux parcours déjà installés (N-D6). */
export const HEURE_SEANCE_PAR_DEFAUT = '18:00';
/** Écart minimal entre deux notifications légères et la séance, en minutes (section 3.1). */
const ECART_MIN = 120;
/** La question de l'après-midi arrive 3 h avant la séance. */
const AVANCE_APRES_MIDI = 180;

export const CATEGORIE_MATIN = 'matin';
export const CATEGORIE_APRES_MIDI = 'apresmidi';
export const PREFIXES_LEGERS: Readonly<Record<Moment, string>> = { matin: 'mat-', apresmidi: 'apm-' };
/** Identifiants des « Le saviez-vous ? » (section 6.4). */
export const PREFIXE_SAVOIR = 'sav-';
export const TITRE_SAVOIR = 'Le saviez-vous ?';

/** Catégories des petites questions : leurs boutons répondent sans ouvrir l'application. */
export const CATEGORIES_LEGERES: readonly { id: string; boutons: { id: ReponseHumeur; titre: string }[] }[] = (
  ['matin', 'apresmidi'] as const
).map((m) => ({
  id: m === 'matin' ? CATEGORIE_MATIN : CATEGORIE_APRES_MIDI,
  boutons: reponsesPossibles(m).map((r) => ({ id: r, titre: LIBELLES_REPONSES[r] })),
}));

export function momentDeCategorie(id: string | null | undefined): Moment | null {
  return id === CATEGORIE_MATIN ? 'matin' : id === CATEGORIE_APRES_MIDI ? 'apresmidi' : null;
}

// ---------------------------------------------------------------------------
// Heures
// ---------------------------------------------------------------------------

export function minutes(h: string): number {
  const [hh, mm] = h.split(':').map(Number);
  return (hh ?? 0) * 60 + (mm ?? 0);
}

function enHHMM(m: number): string {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
}

/** « 18 h », « 18 h 30 ». */
export function enHeures(h: string): string {
  const [hh, mm] = h.split(':');
  return mm === '00' ? `${Number(hh)} h` : `${Number(hh)} h ${mm}`;
}

/** « ce soir » pour une séance à 17:00 ou plus tard, sinon « aujourd'hui ». */
export function ceSoir(heure: string): string {
  return minutes(heure) >= 17 * 60 ? 'ce soir' : 'aujourd’hui';
}

/** L'heure de la séance : l'heure d'envoi du moteur (début de la plage si elle n'est pas dedans). */
export function heureSeance(r: Reglages): string {
  return heureEnvoi(r);
}

export interface Moments {
  seance: string;
  /** Null : la séance tombe moins de 2 h après le début de la plage. */
  matin: string | null;
  /** Null : elle tomberait moins de 2 h après le matin. */
  apresmidi: string | null;
}

/** Les heures de la journée (section 3.1). */
export function momentsDuJour(r: Reglages): Moments {
  const seance = heureSeance(r);
  const depuisDebut = (((minutes(seance) - minutes(r.plage.debut)) % 1440) + 1440) % 1440;
  return {
    seance,
    matin: depuisDebut >= ECART_MIN ? r.plage.debut : null,
    apresmidi: depuisDebut - AVANCE_APRES_MIDI >= ECART_MIN ? enHHMM(minutes(seance) - AVANCE_APRES_MIDI) : null,
  };
}

/** Phrase sous l'heure de la séance, dans Réglages, quand le mot du jour ne peut pas arriver. */
export function avisHeureSeance(r: Reglages): string | null {
  return momentsDuJour(r).matin === null ? 'Choisis une heure plus tard pour recevoir le mot du jour.' : null;
}

// ---------------------------------------------------------------------------
// Le mot du jour (section 6)
// ---------------------------------------------------------------------------

const PHRASES_NOTION = [
  (n: string) => `Glisse « ${n} » dans une conversation aujourd’hui, même pour plaisanter.`,
  (n: string) => `Explique « ${n} » en une phrase à quelqu’un, ou à voix haute.`,
  (n: string) => `Cherche un exemple de « ${n} » autour de toi aujourd’hui.`,
];

/** Le mot n'apparaît pas deux fois en 5 jours (quand l'étape en a assez). */
const JOURS_SANS_REPETITION = 5;
/** Au-delà, l'historique simulé commence plus tard (parcours très longs). */
const HISTORIQUE_MAX = 365;

interface Candidat {
  mot: string;
  /** Null : une notion, avec une phrase type qui tourne. */
  idee: string | null;
}

function candidats(e: Parameters<typeof motsAPlacer>[0]): Candidat[] {
  const a = motsAPlacer(e);
  if (a.length > 0) return a;
  return e.notions.map((n) => ({ mot: n, idee: null }));
}

/**
 * Le mot du jour : deux jours sur trois un mot de l'étape en cours, un jour sur trois un mot
 * d'une étape déjà validée. Il ne dépend que du parcours et de la date ; null en fin de parcours.
 */
export function motDuJour(p: Parcours, jour: DateJour, aujourdhui: DateJour = jour): MotAPlacer | null {
  const etat = calculerEtat(p.suivi, aujourdhui);
  if (etat.termine || !etat.etapeCourante) return null;
  const etapes = indexerEtapes(p.suivi.plan);
  const courante = etat.etapeCourante.index;
  const enCours = candidats(etapes[courante]!.etape);
  const validees = etapes.slice(0, courante).flatMap((x) => candidats(x.etape));
  if (enCours.length === 0 && validees.length === 0) return null;

  const depart = p.suivi.dateDebut > jour ? jour : p.suivi.dateDebut;
  const debut = ecartJours(depart, jour) > HISTORIQUE_MAX ? ajouterJours(jour, -HISTORIQUE_MAX) : depart;
  const derniers: string[] = [];
  let choisi: Candidat | null = null;
  for (let d = debut; d <= jour; d = ajouterJours(d, 1)) {
    const rang = ecartJours(debut, d);
    const ancien = validees.length > 0 && (rang % 3 === 2 || enCours.length === 0);
    const reserve = ancien ? validees : enCours;
    const base = ecartJours('2000-01-01', d);
    choisi = reserve[base % reserve.length]!;
    for (let k = 0; k < reserve.length; k += 1) {
      const c = reserve[(base + k) % reserve.length]!;
      if (!derniers.includes(c.mot)) {
        choisi = c;
        break;
      }
    }
    derniers.push(choisi.mot);
    if (derniers.length > JOURS_SANS_REPETITION - 1) derniers.shift();
  }
  if (!choisi) return null;
  return { mot: choisi.mot, idee: choisi.idee ?? PHRASES_NOTION[ecartJours('2000-01-01', jour) % PHRASES_NOTION.length]!(choisi.mot) };
}

// ---------------------------------------------------------------------------
// La file des notifications légères (sections 3 et 8)
// ---------------------------------------------------------------------------

export interface NotificationLegere {
  identifiant: string;
  moment: Moment;
  quand: Instant;
  titre: string;
  corps: string;
  /** Null : pas de bouton (petites questions coupées). */
  categorie: string | null;
  donnees: Record<string, string>;
}

export interface ContexteRappels {
  parcours: Parcours;
  humeur: Humeur;
  /** Dernier jour où l'utilisateur a répondu « Pas aujourd'hui ». */
  reporte: DateJour | null;
  maintenant: Instant;
}

/**
 * Les notifications du matin et de l'après-midi des 7 prochains jours. À programmer après le
 * calcul de la file du moteur (`parcours.file`) : la question de l'après-midi n'existe que les
 * jours où le moteur rappelle la séance.
 */
export function fileLegere(c: ContexteRappels, jours = 7): NotificationLegere[] {
  const p = c.parcours;
  const profil = profilDe(p);
  const aujourdhui = jourDe(c.maintenant);
  if (calculerEtat(p.suivi, aujourdhui).termine) return [];
  const m = momentsDuJour(p.reglages);
  const silence = questionsEnSilence(c.humeur, p.suivi);
  const ralenti = moteurRalenti(p.suivi);
  const file: NotificationLegere[] = [];
  for (let i = 0; i < jours; i += 1) {
    const jour = ajouterJours(aujourdhui, i);
    if (jour < p.suivi.dateDebut) continue;

    // Lot J6 : mot du jour et petites questions espacés partent un jour sur deux ou sur sept.
    const duJour: Profil = {
      ...profil,
      motDuJour: jourPermis(profil, 'motDuJour', p.suivi.dateDebut, jour),
      questions: jourPermis(profil, 'questions', p.suivi.dateDebut, jour),
    };
    if (m.matin && (duJour.motDuJour || duJour.questions) && calculerEtat(p.suivi, jour).situation !== 'absence') {
      const quand: Instant = `${jour}T${m.matin}`;
      if (quand > c.maintenant && reponseDu(c.humeur, jour, 'matin') === null) {
        const mot = duJour.motDuJour ? motDuJour(p, jour, aujourdhui) : null;
        file.push(notificationMatin(jour, quand, duJour, mot));
      }
    }

    const rappel = p.file.some((n) => jourDe(n.quand) === jour && CLES_RAPPEL_SEANCE.includes(n.cle));
    if (m.apresmidi && duJour.questions && !silence && !ralenti && rappel) {
      const quand: Instant = `${jour}T${m.apresmidi}`;
      if (quand > c.maintenant && reponseDu(c.humeur, jour, 'apresmidi') === null) {
        file.push({
          identifiant: `${PREFIXES_LEGERS.apresmidi}${jour}`,
          moment: 'apresmidi',
          quand,
          titre: question('apresmidi', jour),
          corps: `Ta séance est prévue à ${enHeures(m.seance)}.`,
          categorie: CATEGORIE_APRES_MIDI,
          donnees: { moment: 'apresmidi', jour },
        });
      }
    }
  }
  return file;
}

function notificationMatin(jour: DateJour, quand: Instant, profil: Profil, mot: MotAPlacer | null): NotificationLegere {
  const base = { identifiant: `${PREFIXES_LEGERS.matin}${jour}`, moment: 'matin' as const, quand };
  const donnees: Record<string, string> = { moment: 'matin', jour, ...(mot ? { mot: mot.mot } : {}) };
  if (!profil.questions) {
    // Mot du jour seul, sans bouton.
    return { ...base, titre: `Mot du jour : « ${mot?.mot ?? ''} »`, corps: mot?.idee ?? '', categorie: null, donnees };
  }
  return {
    ...base,
    titre: question('matin', jour, profil.prenom),
    corps: mot ? `Mot du jour : « ${mot.mot} ». ${mot.idee}` : '',
    categorie: CATEGORIE_MATIN,
    donnees,
  };
}

// ---------------------------------------------------------------------------
// Le rappel du soir et la séance adaptée (sections 4.4, 4.7 et 5)
// ---------------------------------------------------------------------------

export type Version = 'normale' | 'allegee' | 'courte';

export function versionDe(niveau: Niveau, duree: number): Version {
  const d = dureeAdaptee(duree, niveau);
  if (d >= duree) return 'normale';
  return niveau === 'difficile' ? 'courte' : 'allegee';
}

/** Le niveau du jour pour un parcours (normal quand les petites questions sont coupées). */
export function niveauDuJour(c: Omit<ContexteRappels, 'maintenant'>, jour: DateJour): Niveau {
  return scoreDuJour(c.humeur, c.parcours.suivi, jour, c.reporte, profilDe(c.parcours).questions).niveau;
}

/** Le « pourquoi » de la personne : sa motivation, sinon son objectif (rappels allégés, lot J5). */
export function pourquoi(p: Parcours): string {
  const m = p.reglages.motivation?.trim();
  if (m) return `Tu fais ça pour ${m.replace(/[.!]+$/, '')}.`;
  const o = p.suivi.plan.objectif.trim().replace(/[.!]+$/, '');
  return `Ton objectif : ${o.charAt(0).toLocaleLowerCase('fr')}${o.slice(1)}.`;
}

/** Ce que le texte du moteur ne dit pas toujours : le jalon dont il parle. */
function precisionDuMessage(n: NotificationProgrammee, texte: string, p: Parcours): string | null {
  if (/jalon/i.test(texte)) return null;
  if (n.cle === 'epreuve_reussie') return 'Jalon validé.';
  if (n.cle !== 'epreuve_disponible') return null;
  const e = calculerEtat(p.suivi, jourDe(n.quand)).etapeCourante;
  return e ? `Épreuve du jalon ${e.index + 1}.` : null;
}

/**
 * Le message d'une notification du moteur. Le rappel de séance ajoute l'heure et la durée
 * (« Ta séance de 18 h, 30 min. ») ; aux niveaux Fatigue et Journée difficile du jour, il
 * propose la version raccourcie. Ailleurs, il reste celui du moteur.
 */
export function habillerMessage(
  n: NotificationProgrammee,
  texte: string,
  c: Omit<ContexteRappels, 'maintenant'>,
  aujourdhui: DateJour,
): string {
  const p = c.parcours;
  if (!CLES_RAPPEL_SEANCE.includes(n.cle)) return enMessage(texte, precisionDuMessage(n, texte, p));
  const jour = jourDe(n.quand);
  const seance = vueDuJour(p, jour).prochaineSeance;
  const heure = heureDe(n.quand);
  if (!seance) return enMessage(texte, `Ta séance de ${enHeures(heure)}.`);
  const niveau = jour === aujourdhui ? niveauDuJour(c, jour) : 'normal';
  const version = versionDe(niveau, seance.duree);
  const d = dureeAdaptee(seance.duree, niveau);
  if (version === 'allegee') return `${pourquoi(p)} ${d} minutes suffisent ${ceSoir(heure)}.`;
  if (version === 'courte') return `Journée chargée. ${d} minutes de « ${seance.titre} » comptent plus qu’une séance sautée.`;
  return enMessage(texte, `Ta séance de ${enHeures(heure)}, ${seance.duree} min.`);
}

// ---------------------------------------------------------------------------
// Les confirmations « Noté » (section 4.5)
// ---------------------------------------------------------------------------

export function confirmationMatin(reponse: ReponseHumeur, mot: string | null): string {
  const debut = reponse === 'oui' ? 'Tant mieux.' : 'Repose-toi quand tu peux.';
  return mot ? `${debut} Pense à « ${mot} » aujourd’hui.` : debut;
}

/** Confirmation de l'après-midi, d'après le niveau du jour après la réponse. */
export function confirmationApresMidi(c: Omit<ContexteRappels, 'maintenant'>, jour: DateJour): string {
  const p = c.parcours;
  const heure = heureSeance(p.reglages);
  const seance = vueDuJour(p, jour).prochaineSeance;
  const niveau = niveauDuJour(c, jour);
  if (seance && versionDe(niveau, seance.duree) !== 'normale') {
    return `On allège ${ceSoir(heure)} : ${dureeAdaptee(seance.duree, niveau)} minutes suffisent.`;
  }
  return seance ? `Rendez-vous à ${enHeures(heure)} pour « ${seance.titre} ».` : `Rendez-vous à ${enHeures(heure)}.`;
}

// ---------------------------------------------------------------------------
// Dans l'application (section 4.7)
// ---------------------------------------------------------------------------

export interface SeanceAdaptee {
  version: Version;
  /** Durée proposée aujourd'hui. */
  duree: number;
  /** Durée prévue par le plan. */
  prevue: number;
  surtitre: string;
  /** Ligne sous le titre ; null pour la version normale sans révision à proposer. */
  ligne: string | null;
  /** Lien pour revenir à la durée prévue ; null pour la version normale. */
  lienNormale: string | null;
}

/**
 * La séance du jour dans la feuille du jour, selon le niveau. `normaleChoisie` : l'utilisateur
 * a touché « Séance normale ». `revisionsDues` : au niveau Élan, propose 5 minutes de révision.
 */
export function seanceAdaptee(duree: number, niveau: Niveau, normaleChoisie: boolean, revisionsDues: boolean): SeanceAdaptee {
  const version = normaleChoisie ? 'normale' : versionDe(niveau, duree);
  const d = version === 'normale' ? duree : dureeAdaptee(duree, niveau);
  if (version === 'courte') {
    return { version, duree: d, prevue: duree, surtitre: `Séance du jour · version courte · ${d} min`, ligne: 'Fais seulement le début. Ça compte comme une séance.', lienNormale: `Séance normale (${duree} min)` };
  }
  if (version === 'allegee') {
    return { version, duree: d, prevue: duree, surtitre: `Séance du jour · version allégée · ${d} min`, ligne: `Arrête-toi au bout de ${d} minutes. Ça compte comme une séance.`, lienNormale: `Séance normale (${duree} min)` };
  }
  return {
    version,
    duree,
    prevue: duree,
    surtitre: `Séance du jour · ${duree} min`,
    ligne: niveau === 'elan' && revisionsDues ? 'Tu es en forme : ajoute 5 min de révision si tu veux.' : null,
    lienNormale: null,
  };
}

/** Note d'une séance raccourcie : « (version courte) » ou « (version allégée) » en tête. */
export function noteDeSeance(note: string, version: Version): string {
  const t = note.trim();
  if (version === 'normale') return t;
  const prefixe = version === 'courte' ? '(version courte)' : '(version allégée)';
  return t ? `${prefixe} ${t}` : prefixe;
}

/** Une question du jour dont l'heure est passée sans réponse, à poser dans la feuille du jour. */
export interface QuestionOuverte {
  moment: Moment;
  jour: DateJour;
  texte: string;
  reponses: { id: ReponseHumeur; titre: string }[];
}

export function questionOuverte(c: ContexteRappels): QuestionOuverte | null {
  const p = c.parcours;
  const profil = profilDe(p);
  if (!profil.questions) return null;
  const jour = jourDe(c.maintenant);
  const posees = [...c.humeur.posees, ...c.humeur.programmees.filter((q) => q.quand <= c.maintenant)].filter((q) => q.jour === jour);
  // La plus récente d'abord : celle de l'après-midi compte pour le soir.
  for (const moment of ['apresmidi', 'matin'] as const) {
    if (!posees.some((q) => q.moment === moment) || reponseDu(c.humeur, jour, moment) !== null) continue;
    return {
      moment,
      jour,
      texte: question(moment, jour, profil.prenom),
      reponses: reponsesPossibles(moment).map((r) => ({ id: r, titre: LIBELLES_REPONSES[r] })),
    };
  }
  return null;
}

/** Identifiants des lignes « une fois » (stockage « shuhari.vues »). */
export const VUES_UNE_FOIS = { heure: 'heure-seance', prenom: 'prenom' } as const;

/**
 * Lignes « à savoir » du lot N, à la suite de celles de lignesASavoir : proposer d'alléger le
 * plan après 3 journées difficiles en 7 jours ; puis, une fois chacune, l'heure de séance
 * passée à 18 h (N-D6) et le prénom d'un parcours déjà installé (section 7). `vues` : les
 * lignes déjà montrées ; `heureAnnoncee` : la séance d'un ancien parcours vient de passer à 18 h.
 * Lot J6 : après « Alléger », la proposition d'espacer une catégorie souvent sans réponse.
 */
export function lignesRappels(c: Omit<ContexteRappels, 'maintenant'>, aujourdhui: DateJour, vues: readonly string[], heureAnnoncee: boolean): LigneASavoir[] {
  const p = c.parcours;
  const profil = profilDe(p);
  const lignes: LigneASavoir[] = [];
  if (profil.questions && joursDifficiles(c.humeur, p.suivi, aujourdhui, c.reporte) >= JOURS_DIFFICILES_MAX) {
    lignes.push({ id: 'alleger', phrase: 'Tes journées sont chargées. Alléger le plan ?', lien: 'Revoir le plan', route: routeReplanifier({ option: 'alleger' }), puce: 'alerte' });
  }
  // Lot J6 : une catégorie de rappels souvent laissée sans réponse, proposée à l'espacement.
  const espacer = propositionEspacer(p, c.humeur, aujourdhui);
  if (espacer) {
    lignes.push({ id: 'espacer', phrase: phraseEspacer(espacer), lien: 'Régler', route: `${ROUTE_ESPACER}?categorie=${espacer.categorie}`, puce: 'lueur' });
  }
  if (heureAnnoncee && !vues.includes(VUES_UNE_FOIS.heure)) {
    lignes.push({
      id: 'heure-seance',
      phrase: `Ta séance est rappelée à ${enHeures(heureSeance(p.reglages))}. Change l’heure dans Réglages.`,
      lien: 'Réglages',
      route: '/reglages',
      puce: 'lueur',
    });
  }
  if (!profil.prenom && !vues.includes(VUES_UNE_FOIS.prenom)) {
    lignes.push({ id: 'prenom', phrase: 'Comment veux-tu que je t’appelle ?', lien: 'Ajouter', route: '/reglages', puce: 'lueur' });
  }
  return lignes;
}

// ---------------------------------------------------------------------------
// « Le saviez-vous ? » (section 6.4)
// ---------------------------------------------------------------------------

/** Écart minimal avec les autres notifications du jour, de chaque côté. */
const ECART_SAVOIR = 60;

/**
 * L'heure du « Le saviez-vous ? » : le milieu du plus grand creux de la plage entre les autres
 * notifications du jour (mot du matin, question de l'après-midi, rappel de séance), arrondi à
 * 5 minutes. Null si aucun creux ne laisse une heure de chaque côté.
 */
export function heureSavoir(r: Reglages): string | null {
  const m = momentsDuJour(r);
  const debut = minutes(r.plage.debut);
  const fin = minutes(r.plage.fin);
  const pris = [m.matin, m.apresmidi, m.seance].filter((h): h is string => h !== null).map(minutes);
  const bornes = [...new Set([debut, ...pris.filter((x) => x > debut && x < fin), fin])].sort((a, b) => a - b);
  let meilleur: number | null = null;
  let ecart = 0;
  for (let i = 0; i + 1 < bornes.length; i += 1) {
    const a = bornes[i]!;
    const b = bornes[i + 1]!;
    // Une borne de la plage qui n'est pas une notification ne demande pas d'écart.
    const libreA = pris.includes(a) ? ECART_SAVOIR : 0;
    const libreB = pris.includes(b) ? ECART_SAVOIR : 0;
    if (b - a - libreA - libreB < 0 || b - a <= ecart) continue;
    const milieu = Math.round((a + libreA + (b - libreB)) / 2 / 5) * 5;
    if (milieu - a < libreA || b - milieu < libreB) continue;
    ecart = b - a;
    meilleur = milieu;
  }
  return meilleur === null ? null : enHHMM(meilleur);
}

/** Clé des faits déjà envoyés, hors du parcours et de la sauvegarde. */
export const CLE_FAITS = 'shuhari.faits';

/** Les faits déjà partis et ceux qui sont programmés : un fait n’est envoyé qu’une fois. */
export interface SuiviFaits {
  envoyes: string[];
  programmes: { quand: Instant; fait: string }[];
}

export function lireFaitsStockes(brut: string | null): SuiviFaits {
  const vide: SuiviFaits = { envoyes: [], programmes: [] };
  try {
    const x: unknown = JSON.parse(brut ?? 'null');
    if (typeof x !== 'object' || x === null) return vide;
    const { envoyes, programmes } = x as Record<string, unknown>;
    return {
      envoyes: Array.isArray(envoyes) ? envoyes.filter((f): f is string => typeof f === 'string') : [],
      programmes: Array.isArray(programmes)
        ? programmes.filter((q): q is SuiviFaits['programmes'][number] => typeof q?.quand === 'string' && typeof q?.fait === 'string')
        : [],
    };
  } catch {
    return vide;
  }
}

/** Un fait programmé dont l’heure est passée est envoyé ; les autres restent à recalculer. */
export function noterFaitsPasses(s: SuiviFaits, maintenant: Instant): SuiviFaits {
  const passes = s.programmes.filter((x) => x.quand <= maintenant).map((x) => x.fait);
  return { envoyes: [...new Set([...s.envoyes, ...passes])], programmes: s.programmes.filter((x) => x.quand > maintenant) };
}

/** Un jour sur deux au plus ; lot J6 : `ecart` espace les faits, un jour sur quatre ou sur sept. */
export function jourDeFait(p: Parcours, jour: DateJour, ecart = 2): boolean {
  const n = ecartJours(p.suivi.dateDebut, jour);
  return n >= 0 && n % ecart === 1 % ecart;
}

/**
 * Le premier fait jamais envoyé : ceux de l’étape en cours, puis ceux restés des étapes déjà
 * validées, la plus récente d’abord. Null quand tout a été dit (mieux vaut le silence qu’une
 * redite), en fin de parcours, ou sans champ « faits » dans le plan.
 */
export function prochainFait(p: Parcours, aujourdhui: DateJour, exclus: ReadonlySet<string>): string | null {
  const etat = calculerEtat(p.suivi, aujourdhui);
  if (etat.termine || !etat.etapeCourante) return null;
  const etapes = indexerEtapes(p.suivi.plan);
  for (let i = etat.etapeCourante.index; i >= 0; i -= 1) {
    const fait = faitsDeLEtape(etapes[i]!.etape).find((f) => !exclus.has(f));
    if (fait) return fait;
  }
  return null;
}

export interface NotificationSavoir {
  identifiant: string;
  quand: Instant;
  titre: string;
  /** Le fait. */
  corps: string;
}

/**
 * Les « Le saviez-vous ? » des 7 prochains jours : sans bouton, hors du plafond de trois
 * rappels. Rien pendant une absence, ni quand l'interrupteur est coupé. `envoyes` : les faits
 * à ne pas redire ; `joursPris` : les jours où un autre rappel occupe la place.
 */
export function fileSavoir(
  p: Parcours,
  maintenant: Instant,
  jours = 7,
  { envoyes = [], joursPris = new Set<DateJour>() }: { envoyes?: readonly string[]; joursPris?: ReadonlySet<DateJour> } = {},
): NotificationSavoir[] {
  const profil = profilDe(p);
  if (!profil.saviezVous) return [];
  const ecart = ecartDe(profil, 'saviezVous');
  const heure = heureSavoir(p.reglages);
  if (!heure) return [];
  const aujourdhui = jourDe(maintenant);
  const exclus = new Set(envoyes);
  const file: NotificationSavoir[] = [];
  for (let i = 0; i < jours; i += 1) {
    const jour = ajouterJours(aujourdhui, i);
    const quand: Instant = `${jour}T${heure}`;
    if (quand <= maintenant || joursPris.has(jour) || !jourDeFait(p, jour, ecart)) continue;
    if (calculerEtat(p.suivi, jour).situation === 'absence') continue;
    const fait = prochainFait(p, aujourdhui, exclus);
    if (!fait) break;
    exclus.add(fait);
    file.push({ identifiant: `${PREFIXE_SAVOIR}${jour}`, quand, titre: TITRE_SAVOIR, corps: fait });
  }
  return file;
}
