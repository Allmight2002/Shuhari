# Prototype de notifications (début du lot 2)

Deux petites applications Android, l'une en **Capacitor**, l'autre en **Expo** (React Native), font exactement le même scénario. Le test, sur un vrai téléphone, tranche la décision 13 de la revue critique : quelle technologie pour l'application V1.

Ce prototype ne contient ni le moteur ni l'interface de Shuhari : seulement des notifications.

## Ce qu'on vérifie

| N° | Question | Comment |
|---|---|---|
| 1 | Une notification programmée arrive-t-elle à l'heure, application fermée ? | Lancer le scénario, puis fermer l'application (balayer la carte dans les applications récentes). |
| 2 | Peut-on répondre par un bouton sans ouvrir l'application ? | Toucher « J'ai avancé » sur la notification « Point du jour ». |
| 3 | Peut-on écrire une phrase depuis la notification ? | Toucher « Je retiens », écrire, envoyer. |
| 4 | Une question de révision à 3 boutons fonctionne-t-elle ? | Répondre à « Révision · divisions » (bonne réponse : 3). |
| 5 | La réponse est-elle enregistrée ? | Rouvrir l'application : la réponse est dans le journal, avec l'heure. |
| 6 | Un message programmé la veille arrive-t-il après une nuit, téléphone posé ? | « Point du lendemain », prévu à 8 h 00. |
| 7 | Survit-il à un redémarrage du téléphone ? | Lancer le scénario, redémarrer, attendre l'heure prévue. |

Pour chaque application : noter l'heure d'arrivée réelle, si l'application s'est ouverte en touchant un bouton, et si la réponse figure dans le journal.

## Premier essai (16 décembre 2026, Capacitor, téléphone Xiaomi)

- Les notifications arrivent à l'heure et les réponses sont enregistrées, réponse écrite comprise.
- Avec 3 boutons, Android coupe les libellés au-delà d'une dizaine de caractères (« Ce que je r… », « Pas aujour… »). Règle retenue : **10 caractères au plus** par bouton. Les boutons deviennent « J'ai avancé », « Je retiens », « Demain ».
- Après une réponse, la notification restait avec ses boutons, et un second bouton touché n'était pas pris en compte. Règle retenue : **une seule réponse par notification**. Dès qu'une réponse est reçue, la notification est remplacée par une confirmation sans boutons (« Noté : J'ai avancé »).
- Conséquence pour les révisions depuis une notification : 57 questions sur 82 du plan Python ont des réponses de 10 caractères au plus. Pour les autres, la notification pose la question et ouvre l'application pour répondre.

## Deuxième essai (16 décembre 2026, applications fermées, sans réglage de batterie)

Applications balayées des récentes, sans démarrage automatique ni levée des restrictions de batterie (réglages par défaut de MIUI) :

- **Expo** : la révision (prévue à 3 minutes) est arrivée. Le bouton « 3.5 » a été traité **par la tâche en arrière-plan, sans ouvrir l'application**, et la notification est devenue « Noté ». Le point du jour (prévu à 1 minute) n'est pas arrivé : il est resté dans la liste des notifications programmées, avec une heure passée.
- **Capacitor** : aucune notification n'est arrivée.

Conclusion provisoire : seul Expo sait traiter une réponse application fermée sans l'ouvrir. La livraison application fermée reste irrégulière sur MIUI sans réglage ; essai suivant avec démarrage automatique et sans restriction de batterie.

## Troisième essai (16 décembre 2026, batterie sans restriction, sans démarrage automatique)

Batterie réglée sur « Aucune restriction », démarrage automatique non activé, applications fermées :

- Les deux notifications « Point du jour » arrivent à l'heure, avec les trois libellés lisibles en entier.
- **Capacitor** : le bouton « Demain » est enregistré, mais l'application s'ouvre (état : à l'écran). La notification devient « Noté ».
- **Expo** : la réponse écrite « Je retiens » est enregistrée **par la tâche en arrière-plan, application fermée et non ouverte** (état : background).

**Choix : Expo.** Lui seul permet de répondre depuis la notification sans ouvrir l'application (décision 9). À l'installation, l'application guidera vers le réglage de batterie « Aucune restriction ».

## Ce que dit déjà le code

- **Capacitor** (`@capacitor/local-notifications` 9) : chaque bouton d'action ouvre l'application (`PendingIntent.getActivity`). La réponse est enregistrée, mais l'application passe au premier plan. Répondre sans ouvrir demanderait du code natif Android en plus.
- **Expo** (`expo-notifications`, SDK 58) : un bouton avec `opensAppToForeground: false` lance une tâche en arrière-plan qui enregistre la réponse sans ouvrir l'application, même si elle était fermée. Le journal indique « par la tâche, application fermée » quand c'est ce chemin qui a servi.
- Les deux programment des alarmes exactes si Android l'autorise (réglage « Alarmes et rappels » sur Android 12 et plus), sinon des alarmes approximatives : d'où le bouton qui ouvre ce réglage.
- Les deux reprogramment les notifications après un redémarrage.

## Installer

Les APK ne sont pas publiés dans le dépôt. Sur le téléphone : autoriser l'installation d'applications de source inconnue pour l'application qui ouvre le fichier, puis ouvrir l'APK. Les deux applications peuvent être installées en même temps : « Proto Capacitor » et « Proto Expo ».

Dans chaque application : 1. Autoriser les notifications. Puis le bouton des alarmes exactes, et activer le réglage. 2. Lancer le scénario. Fermer l'application dans la minute qui suit.

Sur certains téléphones (Xiaomi, Huawei, Samsung, Oppo…), l'économie de batterie retarde ou bloque les notifications des applications fermées. Si c'est le cas, le noter : c'est une information du test, pas une erreur de manipulation.

## Construire

Prérequis : Node 24, JDK 21, SDK Android (`ANDROID_HOME`).

```bash
# Capacitor
cd capacitor && npm install && npx vite build && npx cap sync android
cd android && ./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk

# Expo
cd expo-app && npm install && npx expo prebuild -p android
cd android && ./gradlew assembleRelease      # app/build/outputs/apk/release/app-release.apk
```

L'APK Expo « release » est signé avec la clé de débogage : il convient à un test, pas à une publication.
