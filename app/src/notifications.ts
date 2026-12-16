import * as Notifications from 'expo-notifications';
import { dateDe } from './horloge';
import type { Parcours } from './parcours';
import { REPONSES, habillage } from './reponses';

/**
 * Notifications locales : la file calculée par le moteur est programmée sur le
 * téléphone ; les boutons répondent sans ouvrir l'application (voir tache.ts).
 * Les catégories et leurs boutons viennent du registre reponses.ts.
 */

export const CANAL = 'shuhari-messages';
const PREFIXE = 'msg-';

/** Déclare le canal et une catégorie par entrée du registre (libellés de 10 caractères au plus). */
export async function preparerNotifications(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CANAL, {
    name: 'Messages du compagnon',
    description: 'Un message par jour au plus',
    importance: Notifications.AndroidImportance.HIGH,
  });
  for (const c of REPONSES) {
    await Notifications.setNotificationCategoryAsync(
      c.id,
      c.boutons.map((b) => ({
        identifier: b.id,
        buttonTitle: b.titre,
        ...(b.saisie ? { textInput: { submitButtonTitle: b.saisie.envoyer, placeholder: b.saisie.indication } } : {}),
        options: { opensAppToForeground: b.ouvreApplication ?? false },
      })),
    );
  }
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
    const h = habillage(n, p);
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIXE}${n.quand}`,
      content: {
        title: 'Shuhari',
        body: h.texte,
        // La catégorie est aussi dans les données : actions.ts aiguille la réponse avec elle.
        data: { ...h.donnees, cle: n.cle, quand: n.quand, ...(h.categorie ? { categorie: h.categorie } : {}) },
        ...(h.categorie ? { categoryIdentifier: h.categorie } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: CANAL },
    });
  }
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
