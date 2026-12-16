import * as Notifications from 'expo-notifications';
import { jourDe } from '../../src/index.js';
import { maintenant } from './horloge';
import { actionDe, confirmer, programmer } from './notifications';
import { type Parcours, actualiser, avancer, repondre } from './parcours';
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

export async function declarer(note: string): Promise<{ parcours: Parcours | null; erreur?: string }> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return { parcours: null, erreur: 'Parcours introuvable.' };
    const r = avancer(l.parcours, maintenant(), note);
    if (!r.ok) return { parcours: l.parcours, erreur: r.erreur };
    await ecrire(r.valeur);
    await programmer(r.valeur);
    return { parcours: r.valeur };
  });
}

/** Réponse à une notification, depuis la tâche en arrière-plan ou depuis l'application. */
export async function traiterReponse(r: Notifications.NotificationResponse): Promise<void> {
  const action = actionDe(r.actionIdentifier);
  if (!action) return;
  await enSerie(async () => {
    const l = await lire();
    const identifiant = r.notification.request.identifier;
    if (l.etat !== 'ok') return;
    // Une même réponse peut arriver deux fois (tâche et écran) : une notification ne prend qu'une réponse.
    if (!(await marquerRepondue(identifiant))) return;
    const quand = maintenant();
    const { parcours, confirmation } = repondre(l.parcours, action, quand, r.userText);
    await ecrire(parcours);
    await confirmer(identifiant, confirmation);
    await programmer(parcours);
  });
}

export { jourDe };
