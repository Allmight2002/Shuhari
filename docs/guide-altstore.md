# Installer Shuhari sur iPhone avec AltStore

Ce guide est pour les testeurs qui ont un iPhone. Shuhari n'est pas sur l'App Store : le
fichier `.ipa` publié dans les releases du dépôt (étiquettes `ipa-…`) n'est **pas signé**.
AltStore le signe avec **votre propre identifiant Apple gratuit**, puis l'installe.

## Ce qu'il faut savoir avant de commencer

- Il faut un **ordinateur** (Mac ou Windows) et un câble pour brancher l'iPhone, au moins la
  première fois.
- Il faut **iOS 16.4 ou plus récent** sur l'iPhone.
- Avec un identifiant Apple gratuit, l'application **expire au bout de 7 jours**. Il faut la
  renouveler avant (voir plus bas). Si elle expire, elle ne s'ouvre plus ; la renouveler suffit.
- Un identifiant Apple gratuit permet **3 applications installées par AltStore à la fois**
  (AltStore compte pour une).
- Votre mot de passe Apple est envoyé à Apple par AltServer, pas aux auteurs de Shuhari.
  Un identifiant Apple secondaire convient très bien.

## 1. Installer AltStore (une seule fois)

Suivez le guide officiel d'AltStore Classic, à jour pour chaque système :

- Mac : <https://faq.altstore.io/altstore-classic/how-to-install-altstore-macos>
- Windows : <https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows>

En résumé :

1. Installez **AltServer** sur l'ordinateur (sur Windows, installez aussi **iTunes** depuis
   le Microsoft Store, et lancez AltServer « en tant qu'administrateur »).
2. Branchez l'iPhone, déverrouillez-le et touchez « Se fier à cet ordinateur ».
3. Activez la synchronisation par Wi-Fi : sur Mac, dans le Finder, cochez « Afficher cet
   iPhone lorsqu'il est connecté au Wi-Fi » ; sur Windows, dans iTunes.
4. Cliquez sur l'icône d'AltServer (barre des menus du Mac, ou zone de notification de
   Windows), puis **Install AltStore** et choisissez votre iPhone. Entrez votre identifiant
   Apple et son mot de passe.
5. Sur l'iPhone : **Réglages > Général > VPN et gestion de l'appareil**, touchez votre
   identifiant Apple, puis **Faire confiance**.
6. Sur l'iPhone : **Réglages > Confidentialité et sécurité > Mode développeur**, activez-le
   et redémarrez quand l'iPhone le demande.

## 2. Installer Shuhari

1. Sur l'iPhone, ouvrez la page des releases du dépôt dans Safari, prenez la release
   `ipa-…` la plus récente et téléchargez le fichier `shuhari-….ipa`. Il arrive dans
   l'application **Fichiers**, dossier **Téléchargements**.
2. Laissez l'ordinateur allumé avec AltServer ouvert, sur le **même réseau Wi-Fi** que
   l'iPhone (ou branchez l'iPhone).
3. Ouvrez **AltStore**, onglet **My Apps**, touchez le **+** en haut à gauche, puis choisissez
   le fichier `.ipa`.
4. Attendez la fin de l'installation. Shuhari apparaît sur l'écran d'accueil.
5. Au premier lancement, acceptez les notifications quand Shuhari les demande : c'est par
   elles que le compagnon vous écrit.

## 3. Renouveler tous les 7 jours

- AltStore essaie de renouveler tout seul en arrière-plan si l'ordinateur avec AltServer est
  allumé sur le même Wi-Fi. Laissez **Réglages > Général > Actualisation en arrière-plan**
  activée pour AltStore.
- Sinon, à la main : ouvrez AltStore, onglet **My Apps**, **Refresh All**, avec AltServer
  ouvert sur l'ordinateur.
- L'onglet **My Apps** indique combien de jours il reste.
- Vos données Shuhari restent en place après un renouvellement.

## 4. Installer une nouvelle version

Téléchargez le nouveau `.ipa` et installez-le de la même façon (My Apps, **+**). Tant que
l'identifiant de l'application ne change pas (`app.shuhari`), la nouvelle version remplace
l'ancienne et garde vos données. Par précaution, faites d'abord une sauvegarde depuis
Shuhari (menu, Sauvegarde).

## Limites connues

- **Rien n'a été essayé sur un vrai iPhone.** Le fichier est construit et vérifié
  automatiquement sur un Mac de GitHub (il se compile, contient le code de l'application et
  vise les iPhone 64 bits), mais personne de l'équipe n'a d'iPhone pour l'essayer. Merci de
  signaler tout ce qui ne marche pas, avec une capture d'écran.
- **Notifications :** Shuhari programme ses messages sur le téléphone (pas de serveur de
  notifications), ce qui fonctionne sans compte payant. À vérifier en particulier :
  - que les messages arrivent à l'heure prévue quand l'application est fermée ;
  - que les **boutons des notifications** (répondre sans ouvrir l'application) enregistrent
    bien la réponse. Ils ont été réglés et vérifiés sur Android uniquement.
- iOS limite à **64** le nombre de notifications programmées en même temps par une
  application ; Shuhari programme au plus un message par jour sur les 7 jours à venir,
  ce qui reste loin de cette limite.
- Les réglages « Heure exacte » et « Batterie sans restriction » n'existent que sur Android :
  ils sont masqués sur iPhone.
- **Plan sur mesure (IA) :** il passe par le même service en ligne que sur Android ; il faut
  une connexion Internet au moment de créer le plan.
- **Sauvegarde et partage :** l'export ouvre la feuille de partage d'iOS ; l'import passe par
  l'application Fichiers.
- Sans renouvellement pendant 7 jours, l'application ne s'ouvre plus jusqu'au prochain
  « Refresh All ». Les données ne sont pas perdues tant que l'application n'est pas
  supprimée.

## En cas de problème

- « Could not find AltServer » : l'ordinateur n'est pas allumé, AltServer n'est pas ouvert,
  ou l'iPhone n'est pas sur le même Wi-Fi. Branchez l'iPhone avec le câble et réessayez.
- « Maximum number of apps » : vous avez déjà 3 applications installées par AltStore.
  Désactivez-en une dans **My Apps**.
- Autres messages : guide de dépannage d'AltStore,
  <https://faq.altstore.io/altstore-classic/troubleshooting-guide>.
