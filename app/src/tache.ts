import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { traiterReponse } from './actions';

/**
 * Sur Android, cette tâche s'exécute quand l'utilisateur touche un bouton
 * d'une notification, même application fermée, sans l'ouvrir (vérifié par le
 * prototype de notifications). Elle est définie dès le chargement (index.ts).
 */
export const TACHE_REPONSES = 'shuhari-reponses';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(TACHE_REPONSES, async ({ data, error }) => {
  if (error || !data || !('actionIdentifier' in data)) return;
  await traiterReponse(data);
});

void Notifications.registerTaskAsync(TACHE_REPONSES);
