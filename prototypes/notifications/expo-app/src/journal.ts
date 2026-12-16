import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';

/** Journal des réponses, partagé par l'écran et la tâche en arrière-plan. */

const CLE = 'journal';

export interface Reponse {
  recue: string;
  notification: string;
  action: string;
  texte?: string;
  /** « tâche » : traitée par la tâche en arrière-plan ; « écran » : traitée par l'application en mémoire. */
  par: 'tâche' | 'écran';
  /** État de l'application à la réception : « active » si elle était à l'écran ou s'est ouverte. */
  etat?: string;
}

const LIBELLES: Record<string, string> = {
  'expo.modules.notifications.actions.DEFAULT': 'notification touchée',
  avance: "J'ai avancé",
  retiens: 'Je retiens',
  demain: 'Demain',
  r0: 'réponse 3',
  r1: 'réponse 3.5',
  r2: 'réponse 4',
};

export function heure(d: Date): string {
  return d.toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export async function lireJournal(): Promise<Reponse[]> {
  const brut = await AsyncStorage.getItem(CLE);
  return brut ? (JSON.parse(brut) as Reponse[]) : [];
}

export async function viderJournal(): Promise<void> {
  await AsyncStorage.removeItem(CLE);
}

/** Note une réponse, une seule fois même si la tâche et l'écran la reçoivent tous deux. */
export async function noterReponse(r: Notifications.NotificationResponse, par: Reponse['par']): Promise<void> {
  const journal = await lireJournal();
  const id = `${r.notification.request.identifier}|${r.actionIdentifier}|${r.notification.date}`;
  if (journal.some((x) => (x as Reponse & { id?: string }).id === id)) return;
  const entree: Reponse & { id: string } = {
    id,
    recue: heure(new Date()),
    notification: r.notification.request.content.title ?? '?',
    action: LIBELLES[r.actionIdentifier] ?? r.actionIdentifier,
    par,
    etat: AppState.currentState ?? 'inconnu',
    ...(r.userText ? { texte: r.userText } : {}),
  };
  await AsyncStorage.setItem(CLE, JSON.stringify([entree, ...journal]));
  await confirmer(r, entree);
}

/**
 * Une notification ne prend qu'une réponse : dès qu'elle est reçue, la
 * notification est remplacée par une confirmation, sans boutons.
 */
async function confirmer(r: Notifications.NotificationResponse, entree: Reponse): Promise<void> {
  const identifiant = r.notification.request.identifier;
  await Notifications.dismissNotificationAsync(identifiant).catch(() => undefined);
  if (r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  await Notifications.scheduleNotificationAsync({
    identifier: identifiant,
    content: { title: 'Noté', body: entree.texte ? `${entree.action} : « ${entree.texte} »` : entree.action },
    trigger: { channelId: 'shuhari-messages' },
  });
}
