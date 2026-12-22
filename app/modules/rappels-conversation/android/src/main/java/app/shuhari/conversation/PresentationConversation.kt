package app.shuhari.conversation

import android.app.Notification
import android.app.Person
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.os.Build
import android.util.Log
import androidx.annotation.RequiresApi
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate
import expo.modules.notifications.notifications.model.Notification as Rappel

/** Une seule conversation : celle avec le compagnon. */
private const val CONVERSATION = "shuhari-compagnon"

/**
 * Habille une notification en conversation (docs/spec-notifications.md, section 14) : le
 * titre est le nom de la personne qui écrit, le texte son message, et la donnée « portrait »
 * choisit sa photo. Sans cette donnée, la notification reste telle qu'expo-notifications la
 * construit. Boutons, canal, couleur et données sont conservés.
 */
class PresentationConversation(context: Context) : ExpoPresentationDelegate(context) {
  override suspend fun createNotification(
    notification: Rappel,
    notificationBehavior: NotificationBehaviorRecord?
  ): Notification {
    val simple = super.createNotification(notification, notificationBehavior)
    return try {
      enConversation(notification, simple) ?: simple
    } catch (e: Exception) {
      // Un rappel ne doit jamais être perdu à cause de sa mise en forme.
      Log.w("Shuhari", "Rappel affiché sans la forme conversation", e)
      simple
    }
  }

  private fun enConversation(rappel: Rappel, simple: Notification): Notification? {
    val contenu = rappel.notificationRequest.content
    val image = when (contenu.body?.optString("portrait")) {
      "mira" -> R.drawable.shuhari_avatar_mira
      "rigel" -> R.drawable.shuhari_avatar_rigel
      "cercle" -> R.drawable.shuhari_avatar_cercle
      else -> return null
    }
    val nom = contenu.title ?: return null
    val message = contenu.text ?: return null

    val constructeur = Notification.Builder.recoverBuilder(context, simple)
    // Avant Android 11, et sur certaines surcouches, la photo vient de la grande icône.
    constructeur.setLargeIcon(BitmapFactory.decodeResource(context.resources, image))

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val icone = Icon.createWithResource(context, image)
      val personne = Person.Builder().setName(nom).setKey(CONVERSATION).setIcon(icone).build()
      val lecteur = Person.Builder().setName("Toi").build()
      constructeur.setStyle(
        Notification.MessagingStyle(lecteur)
          .addMessage(Notification.MessagingStyle.Message(message, simple.`when`, personne))
      )
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && publierConversation(nom, icone, personne)) {
        constructeur.setShortcutId(CONVERSATION)
      }
    } else {
      @Suppress("DEPRECATION")
      constructeur.setStyle(Notification.MessagingStyle("Toi").addMessage(message, simple.`when`, nom))
    }
    return constructeur.build()
  }

  /**
   * Android 11 et suivants ne traitent une notification comme une conversation (photo à gauche,
   * à la place de l'icône de l'application) que si elle renvoie à un raccourci durable.
   */
  @RequiresApi(Build.VERSION_CODES.R)
  private fun publierConversation(nom: String, icone: Icon, personne: Person): Boolean {
    val ouvrir = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return false
    return try {
      val raccourci = ShortcutInfo.Builder(context, CONVERSATION)
        .setShortLabel(nom)
        .setLongLived(true)
        .setIcon(icone)
        .setPerson(personne)
        .setIntent(ouvrir.setAction(Intent.ACTION_VIEW))
        .build()
      context.getSystemService(ShortcutManager::class.java).pushDynamicShortcut(raccourci)
      true
    } catch (e: Exception) {
      Log.w("Shuhari", "Conversation non déclarée", e)
      false
    }
  }
}
