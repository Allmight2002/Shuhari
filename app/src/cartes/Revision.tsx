import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import type { PropsCarte } from '../cartes';
import { Bouton } from '../composants/Bouton';
import { dues, ouvreRevision } from '../logique/revision';
import { s } from '../theme';

/** Réponse de notification déjà suivie d'une ouverture de l'écran de révision (identifiant et action). */
let derniereOuverture: string | null = null;

/**
 * Ouvre l'écran de révision quand on touche « Réviser » sur une notification
 * de révision, ou la notification elle-même, application ouverte ou non
 * (useLastNotificationResponse rend aussi la réponse qui a lancé l'application).
 * La réponse elle-même est traitée par actions.ts, via le registre reponses.ts.
 */
function useOuvertureDepuisNotification() {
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

/** Carte « révisions » : les notions à revoir aujourd'hui, et le chemin vers l'écran de révision. */
export function Revision({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  useOuvertureDepuisNotification();
  const aRevoir = dues(parcours, aujourdhui);
  if (aRevoir.length === 0) return null;
  const notions = aRevoir.map((c) => `« ${c.notion} »`).join(', ');
  return (
    <View style={s.carte}>
      <Text style={s.fort}>Révisions</Text>
      <Text style={s.texte}>
        {aRevoir.length === 1 ? `Une notion à revoir : ${notions}.` : `${aRevoir.length} notions à revoir : ${notions}.`}
      </Text>
      <Text style={s.petit}>Une question par notion, quelques minutes. Les révisions ne changent pas ta position.</Text>
      <Bouton titre="Réviser" onPress={() => router.push('/revision')} />
    </View>
  );
}
