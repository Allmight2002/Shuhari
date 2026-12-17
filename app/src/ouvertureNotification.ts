import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ouvreRevision } from './logique/revision';

/** Réponse de notification déjà suivie d'une ouverture de l'écran de révision (identifiant et action). */
let derniereOuverture: string | null = null;

/**
 * Ouvre l'écran de révision quand on touche « Réviser » sur une notification
 * de révision, ou la notification elle-même, application ouverte ou non
 * (useLastNotificationResponse rend aussi la réponse qui a lancé l'application).
 * Appelé par l'écran d'accueil (la carte).
 * La réponse elle-même est traitée par actions.ts, via le registre reponses.ts.
 */
export function useOuvertureDepuisNotification() {
  const router = useRouter();
  const reponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!reponse) return;
    const cle = `${reponse.notification.request.identifier}|${reponse.actionIdentifier}`;
    if (cle === derniereOuverture) return;
    if (!ouvreRevision(reponse.notification.request.content.data ?? {}, reponse.actionIdentifier)) return;
    derniereOuverture = cle;
    // Sans quoi la même réponse rouvrirait l'écran au prochain montage de l'accueil.
    Notifications.clearLastNotificationResponse();
    router.push('/revision');
  }, [reponse, router]);
}
