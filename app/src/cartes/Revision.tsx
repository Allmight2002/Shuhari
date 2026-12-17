import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import type { PropsCarte } from '../cartes';
import { Pastille } from '../composants/ui';
import { textePastilleRevisions } from '../logique/aujourdhui';
import { ouvreRevision } from '../logique/revision';

/** Réponse de notification déjà suivie d'une ouverture de l'écran de révision (identifiant et action). */
let derniereOuverture: string | null = null;

/**
 * Ouvre l'écran de révision quand on touche « Réviser » sur une notification
 * de révision, ou la notification elle-même, application ouverte ou non
 * (useLastNotificationResponse rend aussi la réponse qui a lancé l'application).
 * Appelé par l'écran Aujourd'hui, que la pastille soit affichée ou non.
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
    // Sans quoi la même réponse rouvrirait l'écran au prochain montage de l'écran Aujourd'hui.
    Notifications.clearLastNotificationResponse();
    router.push('/revision');
  }, [reponse, router]);
}

/** Pastille « n notions à réviser » (A3), qui ouvre l'écran de révision. */
export function Revision({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const texte = textePastilleRevisions(parcours, aujourdhui);
  if (!texte) return null;
  return <Pastille texte={texte} onPress={() => router.push('/revision')} accessibilityHint="Ouvre les révisions" />;
}
