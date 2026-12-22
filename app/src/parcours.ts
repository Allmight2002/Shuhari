import {
  type DateJour,
  type EntreeCatalogue,
  type ErreurAction,
  type Etat,
  type Instant,
  type NotificationProgrammee,
  type Plan,
  type Reglages,
  type Resultat,
  type Situation,
  type Suivi,
  calculerEtat,
  estDansPlage,
  decalerPlan,
  declarerSeance,
  declarerSeances,
  demarrerSuivi,
  ecartJours,
  estHeureValide,
  fileDeNotifications,
  jourDe,
  noterNotificationsPassees,
  pluriel,
  type ResultatsMesures,
} from '../../src/index.js';
import { type CompagnonChoisi, compagnonDe } from './compagnon-choisi';
import { type Profil, profilDe } from './profil';
import { filtreMoteur } from './logique/categoriesRappels';
import type { Lecture as LectureConseillee } from '../../ia/lectures.js';
import type { NoteMemoire } from './logique/memoire';
import type { RessourcePerso } from './logique/ressources';
import { CATALOGUE_EXEMPLE, DEPART_EXEMPLE, PLAN_EXEMPLE, TEXTES } from './moteur';

/**
 * Logique de l'application, sans React Native : elle se teste avec le moteur.
 * Tout passe par les actions du moteur ; une action refusée ne change rien.
 */

export interface Parcours {
  /**
   * Identifiant dans l'index des parcours (lot R3, « p20261218a »), posé à la lecture.
   * Absent : un parcours pas encore enregistré, ou celui qu'il remplace (restauration).
   */
  id?: string;
  suivi: Suivi;
  reglages: Reglages;
  /** Notifications programmées sur le téléphone lors du dernier calcul. */
  file: NotificationProgrammee[];
  /**
   * Catalogue des ressources du parcours (lot P1) : celui du plan importé. Absent : le
   * catalogue du parcours d'exemple (parcours du lot 2, parcours d'exemple).
   */
  catalogue?: EntreeCatalogue[];
  /**
   * Compagnon choisi (lot U2) : personnage et nom, rangé sous « shuhari.compagnon ». Absent :
   * Mira et son nom par défaut (voir compagnonDe).
   */
  compagnon?: CompagnonChoisi;
  /**
   * Profil (lot N) : prénom et interrupteurs des petits rappels, rangé sous « shuhari.profil ».
   * Absent : pas de prénom, rappels activés (voir profilDe).
   */
  profil?: Profil;
  /** Lectures conseillées vérifiées (lot R2), rangées sous « shuhari.p.<id>.lectures ». */
  lectures?: LectureConseillee[];
  /**
   * Ma mémoire (lot J4) : les notes libres, rangées sous « shuhari.p.<id>.memoire ». Absent :
   * aucune note (parcours d'avant le lot J4). Jamais envoyé à l'IA.
   */
  memoire?: NoteMemoire[];
  /**
   * Mes ressources (lot J8) : les ressources choisies par la personne, par compétence, rangées
   * sous « shuhari.p.<id>.ressources ». Absent : aucune. Jamais envoyé à l'IA.
   */
  ressources?: RessourcePerso[];
}

/** Catalogue actif du parcours : le sien, sinon celui du parcours d'exemple. */
export function catalogueDe(p: Pick<Parcours, 'catalogue'>): EntreeCatalogue[] {
  return p.catalogue ?? CATALOGUE_EXEMPLE;
}

/** Ce qu'il faut pour démarrer un parcours : un plan, le jour pour lequel ses dates sont écrites, son catalogue. */
export interface SourcePlan {
  plan: Plan;
  depart: DateJour;
  /** Absent : parcours d'exemple, avec son catalogue intégré. */
  catalogue?: EntreeCatalogue[];
  /** Lectures vérifiées arrivées avec le plan (fichier importé, lot R2). */
  lectures?: LectureConseillee[];
}

/** Une source avec son propre catalogue (plan importé ou écrit par l'IA). */
export type SourceComplete = SourcePlan & { catalogue: EntreeCatalogue[] };

/** Le parcours d'exemple (plan Python du lot 2). */
export const SOURCE_EXEMPLE: SourcePlan = { plan: PLAN_EXEMPLE, depart: DEPART_EXEMPLE };

export const REGLAGES_PAR_DEFAUT: Reglages = {
  ton: 'encourageant',
  registre: 'personnage',
  plage: { debut: '08:00', fin: '21:00' },
  // Lot N : l'heure de la séance, rappelée le soir (docs/spec-notifications.md, section 5).
  heureEnvoi: '18:00',
};

/**
 * Réponses possibles depuis une notification de séance. La catégorie « seance »
 * et les clés de message qui la portent sont dans le registre reponses.ts.
 */
export type ActionNotification = 'avance' | 'retiens' | 'demain';

export function erreursReglages(r: Reglages): string[] {
  const erreurs: string[] = [];
  if (!estHeureValide(r.plage.debut) || !estHeureValide(r.plage.fin)) erreurs.push('Les heures s’écrivent HH:MM, par exemple 08:00.');
  else if (r.plage.debut === r.plage.fin) erreurs.push('Le début et la fin de la plage doivent être différents.');
  else if (r.heureEnvoi !== undefined && (!estHeureValide(r.heureEnvoi) || !estDansPlage(`2000-01-01T${r.heureEnvoi}`, r.plage))) {
    erreurs.push(`L’heure de ta séance doit être dans la plage, entre ${r.plage.debut} et ${r.plage.fin}.`);
  }
  return erreurs;
}

/**
 * Démarre le parcours aujourd'hui : les dates du plan sont décalées pour que son jour de
 * départ devienne aujourd'hui. Sans source, le parcours d'exemple.
 */
export function nouveauParcours(
  reglages: Reglages,
  aujourdhui: DateJour,
  source: SourcePlan = SOURCE_EXEMPLE,
): Resultat<Parcours, string> {
  const erreurs = erreursReglages(reglages);
  if (erreurs.length > 0) return { ok: false, erreur: erreurs.join(' ') };
  const plan = decalerPlan(source.plan, ecartJours(source.depart, aujourdhui));
  const suivi = demarrerSuivi(plan, aujourdhui);
  if (!suivi.ok) return { ok: false, erreur: 'Le plan n’a pas pu être daté.' };
  return {
    ok: true,
    valeur: {
      suivi: suivi.valeur,
      reglages,
      file: [],
      ...(source.catalogue ? { catalogue: source.catalogue } : {}),
      ...(source.lectures && source.lectures.length > 0 ? { lectures: source.lectures } : {}),
    },
  };
}

/**
 * Jours couverts par la file des messages du compagnon. Trente jours, et non sept : sans
 * ouverture de l'application, rien ne recalcule la file, et le téléphone se tairait dès le
 * 8e jour (le ton encourageant de la 2e semaine ne partirait jamais). Après 3 messages sans
 * réaction, le moteur n'envoie plus qu'un message tous les 3 jours : une douzaine de
 * notifications sur 30 jours, loin du plafond de 64 d'iOS. Les petites questions et les
 * « Le saviez-vous ? » restent sur 7 jours.
 */
export const JOURS_MESSAGES = 30;

/**
 * À chaque ouverture, et après chaque action : note les notifications déjà
 * parties, puis recalcule celles des 30 prochains jours. Lot J6 : les catégories coupées ou
 * espacées dans le profil filtrent la file.
 */
export function actualiser(p: Parcours, quand: Instant): Parcours {
  const suivi = noterNotificationsPassees(p.suivi, p.file, quand);
  return { ...p, suivi, file: fileDeNotifications(suivi, p.reglages, quand, TEXTES, JOURS_MESSAGES, filtreMoteur(profilDe(p))) };
}

const MESSAGES_ERREUR: Partial<Record<ErreurAction, string>> = {
  epreuve_requise: 'Toutes les séances de l’étape sont faites : l’épreuve t’attend.',
  parcours_termine: 'Le parcours est terminé.',
  ordre_chronologique: 'L’heure du téléphone semble avoir reculé.',
  avant_le_depart: 'Le parcours n’a pas encore commencé.',
  valeur_invalide: 'Ce nombre de séances ne peut pas être noté.',
};

export function messageErreur(e: ErreurAction): string {
  return MESSAGES_ERREUR[e] ?? 'Action refusée.';
}

/** Transformation pure du parcours, appliquée par modifier() d'actions.ts. */
export type Transformation = (p: Parcours, quand: Instant) => Resultat<Parcours, string> | Parcours;

/**
 * Applique une transformation au parcours : les notifications déjà parties
 * sont notées avant, la file est recalculée après. Un refus ne change rien.
 */
export function appliquer(p: Parcours, f: Transformation, quand: Instant): Resultat<Parcours, string> {
  const r = f(actualiser(p, quand), quand);
  if ('ok' in r) return r.ok ? { ok: true, valeur: actualiser(r.valeur, quand) } : r;
  return { ok: true, valeur: actualiser(r, quand) };
}

/**
 * « J'ai avancé » depuis l'application, avec ce que l'utilisateur retient (facultatif). Lot J2 :
 * `nombre` séances d'un coup (1 par défaut), la note sur la dernière.
 */
export function avancer(p: Parcours, quand: Instant, note?: string, nombre = 1, mesures?: ResultatsMesures): Resultat<Parcours, string> {
  const base = actualiser(p, quand);
  const texte = note?.trim();
  const r =
    nombre === 1
      ? declarerSeance(base.suivi, quand, texte || undefined, mesures)
      : declarerSeances(base.suivi, quand, nombre, texte || undefined, mesures);
  if (!r.ok) return { ok: false, erreur: messageErreur(r.erreur) };
  return { ok: true, valeur: actualiser({ ...base, suivi: r.valeur }, quand) };
}

/** Réponse donnée depuis une notification ; renvoie le parcours et le texte de confirmation. */
export function repondre(
  p: Parcours,
  action: ActionNotification,
  quand: Instant,
  texte?: string,
): { parcours: Parcours; confirmation: string } {
  if (action === 'demain') return { parcours: actualiser(p, quand), confirmation: 'À demain.' };
  const r = avancer(p, quand, action === 'retiens' ? texte : undefined);
  if (!r.ok) return { parcours: actualiser(p, quand), confirmation: `Pas noté : ${r.erreur}` };
  const phrase = texte?.trim();
  return {
    parcours: r.valeur,
    confirmation: action === 'retiens' && phrase ? `Séance notée, avec « ${phrase} ».` : 'Séance notée.',
  };
}

// ---------------------------------------------------------------------------
// Ce que montre l'écran « Aujourd'hui »
// ---------------------------------------------------------------------------

export interface VueDuJour {
  etat: Etat;
  objectif: string;
  situation: string;
  etape: { titre: string; competence: string; numero: number; total: number } | null;
  prochaineSeance: { titre: string; duree: number; numero: number; sur: number} | null;
  peutAvancer: boolean;
}

function phraseSituation(s: Situation, etat: Etat, nom: string): string {
  switch (s) {
    case 'termine':
      return 'Parcours terminé : tous les jalons sont validés.';
    case 'epreuve_disponible':
      return 'Toutes les séances de l’étape sont faites : l’épreuve du jalon t’attend.';
    case 'absence':
      return `Aucune activité depuis ${pluriel(etat.joursSansActivite, 'jour')}. Une séance suffit pour reprendre.`;
    case 'attend':
      return `${nom} est au jalon et t’attend depuis ${pluriel(etat.joursAttenteCompagnon, 'jour')}.`;
    case 'retard':
      return `${nom} a ${pluriel(etat.ecart, 'séance')} d’avance sur toi.`;
    case 'en_avance':
      return `Tu as ${pluriel(-etat.ecart, 'séance')} d’avance sur ${nom}.`;
    case 'ensemble':
      return `${nom} et toi avancez ensemble.`;
  }
}

export function vueDuJour(p: Parcours, aujourdhui: DateJour): VueDuJour {
  const etat = calculerEtat(p.suivi, aujourdhui);
  const courante = etat.etapeCourante;
  const indexSeance = etat.seancesUtilisateur - (courante?.debut ?? 0);
  const seance = courante && etat.seancesUtilisateur < courante.fin ? courante.etape.seances[indexSeance] : undefined;
  const competence = courante ? p.suivi.plan.competences[courante.competence] : undefined;
  return {
    etat,
    objectif: p.suivi.plan.objectif,
    situation: phraseSituation(etat.situation, etat, compagnonDe(p).nom),
    etape:
      courante && competence
        ? { titre: courante.etape.titre, competence: competence.titre, numero: courante.index + 1, total: indexerTotalEtapes(p) }
        : null,
    prochaineSeance:
      seance && courante
        ? {
            titre: seance.titre,
            duree: seance.duree_min,
            numero: indexSeance + 1,
            sur: courante.fin - courante.debut,
          }
        : null,
    peutAvancer: !etat.termine && !etat.epreuveDisponible,
  };
}

function indexerTotalEtapes(p: Parcours): number {
  return p.suivi.plan.competences.reduce((n, c) => n + c.etapes.length, 0);
}

export { jourDe };
