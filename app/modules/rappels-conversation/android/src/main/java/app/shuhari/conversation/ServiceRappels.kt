package app.shuhari.conversation

import android.content.Context
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.interfaces.PresentationDelegate

/**
 * Le service de notifications d'expo-notifications, à une différence près : il affiche les
 * rappels de Shuhari comme le message d'une personne. La programmation, les boutons et les
 * réponses en arrière-plan restent ceux de la bibliothèque.
 */
class ServiceRappels : NotificationsService() {
  override fun getPresentationDelegate(context: Context): PresentationDelegate =
    PresentationConversation(context)
}
