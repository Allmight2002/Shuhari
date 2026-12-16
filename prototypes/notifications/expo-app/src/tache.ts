import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { noterReponse } from './journal';

/**
 * Tâche en arrière-plan : sur Android, elle s'exécute quand l'utilisateur
 * touche un bouton d'action, même application fermée, sans l'ouvrir.
 * Elle doit être définie dès le chargement du module (voir index.ts).
 */
export const TACHE_REPONSES = 'shuhari-reponses';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(TACHE_REPONSES, async ({ data, error }) => {
  if (error || !data || !('actionIdentifier' in data)) return;
  await noterReponse(data, 'tâche');
});

void Notifications.registerTaskAsync(TACHE_REPONSES);
