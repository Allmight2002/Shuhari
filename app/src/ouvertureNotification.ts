import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ouvreRevision } from './logique/revision';
import { routeSouvenir } from './logique/souvenirs';

/** Réponse de notification déjà suivie d'une ouverture de l'écran de révision (identifiant et action). */
let derniereOuverture: string | null = null;

/**
 * Ouvre l'écran de révision quand on touche « Réviser » sur une notification
 * de révision, ou la notification elle-même, application ouverte ou non ; Ma mémoire
 * quand on touche un rappel qui se souvient (lot J5)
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
    const donnees = reponse.notification.request.content.data ?? {};
    // Lot J5 : un rappel qui se souvient touché ouvre Ma mémoire.
    const route = ouvreRevision(donnees, reponse.actionIdentifier) ? '/revision' : routeSouvenir(donnees, reponse.actionIdentifier);
    if (!route) return;
    derniereOuverture = cle;
    // Sans quoi la même réponse rouvrirait l'écran au prochain montage de l'accueil.
    Notifications.clearLastNotificationResponse();
    router.push(route);
  }, [reponse, router]);
}
