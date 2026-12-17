import * as Notifications from 'expo-notifications';
import { jourDe } from '../../src/index.js';
import { maintenant } from './horloge';
import { confirmer, programmer } from './notifications';
import { type Parcours, type Transformation, actualiser, appliquer, avancer } from './parcours';
import { ACTION_TOUCHER, confirmationQuestionInconnue } from './logique/revision';
import { aiguiller, categorieDeReponse, categoriePourAction } from './reponses';
import { ecrire, enSerie, lire, marquerRepondue } from './stockage';

/** Opérations de l'application : lire, appliquer une action du moteur, enregistrer, reprogrammer. */

export async function ouvrir(): Promise<Parcours | null> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return null;
    const p = actualiser(l.parcours, maintenant());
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

/** « J'ai avancé » depuis l'écran. */
export async function declarer(note: string): Promise<Modification> {
  return modifier((p, quand) => avancer(p, quand, note));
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
