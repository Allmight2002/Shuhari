import * as Notifications from 'expo-notifications';
import { dateDe } from './horloge';
import { type ActionNotification, type Parcours, categorieDe } from './parcours';

/**
 * Notifications locales : la file calculée par le moteur est programmée sur le
 * téléphone ; les boutons répondent sans ouvrir l'application (voir tache.ts).
 */

export const CANAL = 'shuhari-messages';
const PREFIXE = 'msg-';

/** Libellés de 10 caractères au plus : Android coupe au-delà avec 3 boutons. */
export async function preparerNotifications(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CANAL, {
    name: 'Messages du compagnon',
    description: 'Un message par jour au plus',
    importance: Notifications.AndroidImportance.HIGH,
  });
  const sansOuvrir = { opensAppToForeground: false };
  await Notifications.setNotificationCategoryAsync('seance', [
    { identifier: 'avance', buttonTitle: "J'ai avancé", options: sansOuvrir },
    {
      identifier: 'retiens',
      buttonTitle: 'Je retiens',
      textInput: { submitButtonTitle: 'Envoyer', placeholder: 'Ce que je retiens' },
      options: sansOuvrir,
    },
    { identifier: 'demain', buttonTitle: 'Demain', options: sansOuvrir },
  ]);
}

/** Remplace toutes les notifications programmées par la file du parcours. */
export async function programmer(p: Parcours): Promise<void> {
  const deja = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    deja
      .filter((n) => n.identifier.startsWith(PREFIXE))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  for (const n of p.file) {
    const categorie = categorieDe(n.cle);
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIXE}${n.quand}`,
      content: {
        title: 'Shuhari',
        body: n.texte,
        data: { cle: n.cle, quand: n.quand },
        ...(categorie ? { categoryIdentifier: categorie } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: CANAL },
    });
  }
}

export function actionDe(identifiant: string): ActionNotification | null {
  return identifiant === 'avance' || identifiant === 'retiens' || identifiant === 'demain' ? identifiant : null;
}

/** Une notification ne prend qu'une réponse : elle est remplacée par une confirmation, sans boutons. */
export async function confirmer(identifiant: string, texte: string): Promise<void> {
  await Notifications.dismissNotificationAsync(identifiant).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier: identifiant,
    content: { title: 'Noté', body: texte },
    trigger: { channelId: CANAL },
  });
}
