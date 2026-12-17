import * as Notifications from 'expo-notifications';
import { jourDe } from '../../src/index.js';
import { maintenant } from './horloge';
import { confirmer, programmer, retirer } from './notifications';
import { type Parcours, type Transformation, actualiser, appliquer, avancer } from './parcours';
import { type Humeur, type Moment, type ReponseHumeur, repondreHumeur, reponsesPossibles } from './logique/humeur';
import {
  HEURE_SEANCE_PAR_DEFAUT,
  PREFIXES_LEGERS,
  type Version,
  confirmationApresMidi,
  confirmationMatin,
  momentDeCategorie,
  noteDeSeance,
} from './logique/rappels';
import { ACTION_TOUCHER, confirmationQuestionInconnue } from './logique/revision';
import { lireJourReporte } from './jourReporte';
import { aiguiller, categorieDeReponse, categoriePourAction } from './reponses';
import { ajouterVues, ecrire, ecrireHumeur, enSerie, lire, lireHumeur, lireVues, marquerRepondue } from './stockage';
import { erreursReglages } from './parcours';

/** Opérations de l'application : lire, appliquer une action du moteur, enregistrer, reprogrammer. */

/** Ligne « une fois » : la séance d'un parcours déjà installé est passée à 18 h (N-D6). */
export const VUE_HEURE_SEANCE = 'heure-seance';
const MIGRATION_HEURE = 'migration-heure-seance';

/**
 * Lot N, décision N-D6 : un parcours installé avant le lot N n'a pas d'heure de séance (le
 * rappel partait au début de la plage) ; il passe à 18:00, une seule fois, si 18:00 est dans
 * sa plage. Renvoie le parcours, changé ou non.
 */
async function migrerHeureSeance(p: Parcours): Promise<Parcours> {
  const vues = await lireVues();
  if (vues.includes(MIGRATION_HEURE)) return p;
  if (p.reglages.heureEnvoi !== undefined) {
    await ajouterVues([MIGRATION_HEURE, VUE_HEURE_SEANCE]);
    return p;
  }
  const reglages = { ...p.reglages, heureEnvoi: HEURE_SEANCE_PAR_DEFAUT };
  if (erreursReglages(reglages).length > 0) {
    await ajouterVues([MIGRATION_HEURE, VUE_HEURE_SEANCE]);
    return p;
  }
  await ajouterVues([MIGRATION_HEURE]);
  return { ...p, reglages };
}

export async function ouvrir(): Promise<Parcours | null> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return null;
    const p = actualiser(await migrerHeureSeance(l.parcours), maintenant());
    await ecrire(p);
    await programmer(p);
    return p;
  });
}

export async function enregistrer(p: Parcours): Promise<Parcours> {
  return enSerie(async () => {
    const q = actualiser(p, maintenant());
    await ecrire(q);
    await programmer(q);
    return q;
  });
}

export interface Modification {
  /** Parcours après la modification ; en cas de refus, le parcours lu, inchangé ; `null` s'il n'y en a pas. */
  parcours: Parcours | null;
  /** Raison du refus, à afficher telle quelle ; rien n'a été écrit. */
  erreur?: string;
}

/**
 * Modification générique du parcours, sous le verrou enSerie : lit le parcours
 * enregistré, applique la transformation pure `f` (une action du moteur
 * enveloppée, qui rend un Resultat ou directement un parcours), puis enregistre
 * et reprogramme les notifications. Un refus n'écrit rien.
 */
export async function modifier(f: Transformation): Promise<Modification> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return { parcours: null, erreur: 'Parcours introuvable.' };
    const r = appliquer(l.parcours, f, maintenant());
    if (!r.ok) return { parcours: l.parcours, erreur: r.erreur };
    await ecrire(r.valeur);
    await programmer(r.valeur);
    return { parcours: r.valeur };
  });
}

/**
 * « J'ai avancé » depuis l'écran. Lot N : une séance raccourcie compte comme une séance
 * entière, et sa note commence par « (version courte) » ou « (version allégée) ».
 */
export async function declarer(note: string, version: Version = 'normale'): Promise<Modification> {
  return modifier((p, quand) => avancer(p, quand, noteDeSeance(note, version)));
}

/**
 * Réponse à une petite question (lot N), depuis la notification ou depuis l'application. Note
 * la réponse, recalcule le rappel du soir avec le nouveau score et rend la confirmation.
 * À appeler sous le verrou enSerie.
 */
async function noterReponseHumeur(jour: string, moment: Moment, reponse: ReponseHumeur, mot: string | null): Promise<{ humeur: Humeur; confirmation: string; parcours: Parcours | null }> {
  const quand = maintenant();
  const humeur = repondreHumeur(await lireHumeur(), jour, moment, reponse, quand);
  await ecrireHumeur(humeur);
  const l = await lire();
  if (l.etat !== 'ok') return { humeur, confirmation: confirmationMatin(reponse, mot), parcours: null };
  const p = actualiser(l.parcours, quand);
  await ecrire(p);
  const reporte = await lireJourReporte();
  const confirmation = moment === 'matin' ? confirmationMatin(reponse, mot) : confirmationApresMidi({ parcours: p, humeur, reporte }, jour);
  return { humeur, confirmation, parcours: p };
}

/** Réponse à une petite question depuis la feuille du jour : elle compte comme dans la notification. */
export async function repondreQuestion(jour: string, moment: Moment, reponse: ReponseHumeur): Promise<Humeur> {
  return enSerie(async () => {
    const identifiant = `${PREFIXES_LEGERS[moment]}${jour}`;
    await marquerRepondue(identifiant);
    const r = await noterReponseHumeur(jour, moment, reponse, null);
    await retirer(identifiant);
    if (r.parcours) await programmer(r.parcours);
    return r.humeur;
  });
}

/**
 * Réponse à une notification, depuis la tâche en arrière-plan ou depuis
 * l'application : aiguillée vers sa catégorie du registre reponses.ts.
 */
export async function traiterReponse(r: Notifications.NotificationResponse): Promise<void> {
  const contenu = r.notification.request.content;
  const donnees = contenu.data ?? {};
  const categorie = categorieDeReponse(donnees, contenu.categoryIdentifier ?? null);
  // Toucher la notification elle-même ouvre l'application : aucune réponse à noter.
  if (r.actionIdentifier === ACTION_TOUCHER) return;
  // Lot N : petites questions du matin et de l'après-midi.
  const moment = momentDeCategorie(categorie);
  if (moment) {
    const reponse = r.actionIdentifier as ReponseHumeur;
    const jour = typeof donnees.jour === 'string' ? donnees.jour : null;
    if (!jour || !reponsesPossibles(moment).includes(reponse)) return;
    await enSerie(async () => {
      const identifiant = r.notification.request.identifier;
      if (!(await marquerRepondue(identifiant))) return;
      const mot = typeof donnees.mot === 'string' ? donnees.mot : null;
      const x = await noterReponseHumeur(jour, moment, reponse, mot);
      await confirmer(identifiant, x.confirmation, true);
      if (x.parcours) await programmer(x.parcours);
    });
    return;
  }
  await enSerie(async () => {
    const l = await lire();
    const identifiant = r.notification.request.identifier;
    if (l.etat !== 'ok') return;
    // Les catégories des questions viennent du plan du parcours enregistré (lot P1).
    if (!categoriePourAction(categorie, r.actionIdentifier, l.parcours.suivi.plan)) {
      // Question d'un ancien plan : rien n'est noté, la confirmation invite à ouvrir l'application.
      const texte = confirmationQuestionInconnue(categorie);
      if (texte && (await marquerRepondue(identifiant))) await confirmer(identifiant, texte);
      return;
    }
    // Une même réponse peut arriver deux fois (tâche et écran) : une notification ne prend qu'une réponse.
    if (!(await marquerRepondue(identifiant))) return;
    const quand = maintenant();
    const reponse = aiguiller(l.parcours, {
      categorie,
      action: r.actionIdentifier,
      quand,
      ...(r.userText !== undefined ? { texte: r.userText } : {}),
      donnees,
    });
    if (!reponse) return;
    await ecrire(reponse.parcours);
    await confirmer(identifiant, reponse.confirmation);
    await programmer(reponse.parcours);
  });
}

export { jourDe };
