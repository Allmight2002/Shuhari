import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { type Reponse, heure, lireJournal, noterReponse, viderJournal } from './src/journal';

/**
 * Prototype du lot 2 : notifications locales interactives avec Expo.
 * Même scénario que le prototype Capacitor, pour comparer les deux.
 */

const CANAL = 'shuhari-messages';
const IDS = ['point', 'revision', 'lendemain'];

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function preparer() {
  await Notifications.setNotificationChannelAsync(CANAL, {
    name: 'Messages du compagnon',
    description: 'Un message par jour au plus',
    importance: Notifications.AndroidImportance.HIGH,
  });
  const sansOuvrir = { opensAppToForeground: false };
  await Notifications.setNotificationCategoryAsync('point', [
    { identifier: 'avance', buttonTitle: "J'ai avancé", options: sansOuvrir },
    {
      identifier: 'retiens',
      buttonTitle: 'Je retiens',
      textInput: { submitButtonTitle: 'Envoyer', placeholder: 'Une phrase' },
      options: sansOuvrir,
    },
    { identifier: 'demain', buttonTitle: 'Demain', options: sansOuvrir },
  ]);
  await Notifications.setNotificationCategoryAsync('revision', [
    { identifier: 'r0', buttonTitle: '3', options: sansOuvrir },
    { identifier: 'r1', buttonTitle: '3.5', options: sansOuvrir },
    { identifier: 'r2', buttonTitle: '4', options: sansOuvrir },
  ]);
}

function demainA(h: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return d;
}

async function lancerScenario() {
  for (const id of IDS) await Notifications.cancelScheduledNotificationAsync(id);
  const date = (d: Date) => ({ type: Notifications.SchedulableTriggerInputTypes.DATE, date: d, channelId: CANAL }) as const;
  await Notifications.scheduleNotificationAsync({
    identifier: 'point',
    content: { title: 'Point du jour', body: "Séance faite aujourd'hui ? Réponds sans ouvrir l'application.", categoryIdentifier: 'point' },
    trigger: date(new Date(Date.now() + 60_000)),
  });
  await Notifications.scheduleNotificationAsync({
    identifier: 'revision',
    content: { title: 'Révision · divisions', body: 'Que vaut 7 // 2 en Python ?', categoryIdentifier: 'revision' },
    trigger: date(new Date(Date.now() + 3 * 60_000)),
  });
  await Notifications.scheduleNotificationAsync({
    identifier: 'lendemain',
    content: { title: 'Point du lendemain', body: 'Message programmé hier : arrivé à 8 h 00 ?', categoryIdentifier: 'point' },
    trigger: date(demainA(8)),
  });
}

interface Etat {
  notifications: string;
  exact: string;
  prevues: { titre: string; quand: string }[];
  journal: Reponse[];
}

export default function App() {
  const [etat, setEtat] = useState<Etat | null>(null);

  const rafraichir = useCallback(async () => {
    const perm = await Notifications.getPermissionsAsync();
    let exact = 'non applicable';
    try {
      exact = (await Notifications.getExactAlarmPermissionsAsync()).status;
    } catch {
      /* Android < 12 */
    }
    const prevues = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => {
      const t = n.trigger as { value?: number; date?: number } | null;
      const ms = t?.value ?? t?.date;
      return { titre: n.content.title ?? '?', quand: ms ? heure(new Date(ms)) : '?' };
    });
    setEtat({ notifications: perm.status, exact, prevues, journal: await lireJournal() });
  }, []);

  useEffect(() => {
    void preparer().then(rafraichir);
    // Réponse reçue application ouverte, ou application lancée par une notification.
    const abonnement = Notifications.addNotificationResponseReceivedListener((r) => {
      void noterReponse(r, 'écran').then(rafraichir);
    });
    const premierPlan = AppState.addEventListener('change', (s) => {
      if (s === 'active') void rafraichir();
    });
    return () => {
      abonnement.remove();
      premierPlan.remove();
    };
  }, [rafraichir]);

  const action = (f: () => Promise<unknown>) => () => {
    f()
      .then(rafraichir)
      .catch((e: unknown) => Alert.alert('Erreur', String(e)));
  };

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu}>
      <StatusBar style="light" />
      <Text style={s.titre}>Prototype notifications · Expo</Text>
      <Text style={s.texte}>
        Ce prototype vérifie qu'une notification arrive à l'heure application fermée, qu'on peut y répondre, et que la
        réponse est enregistrée.
      </Text>
      {etat && (
        <>
          <Text style={s.etat}>Notifications : {etat.notifications}</Text>
          <Text style={s.etat}>Alarmes exactes : {etat.exact}</Text>
        </>
      )}
      <Bouton titre="1. Autoriser les notifications" onPress={action(() => Notifications.requestPermissionsAsync())} />
      <Bouton
        titre="Autoriser les alarmes exactes (réglages Android)"
        second
        onPress={action(() => Notifications.requestExactAlarmPermissionsAsync())}
      />
      <Bouton titre="2. Lancer le scénario" onPress={action(lancerScenario)} />
      <Bouton
        titre="Tout annuler et vider le journal"
        second
        onPress={action(async () => {
          await Notifications.cancelAllScheduledNotificationsAsync();
          await viderJournal();
        })}
      />
      <Text style={s.sous}>Notifications programmées</Text>
      {etat?.prevues.length ? (
        etat.prevues.map((p) => (
          <Text key={p.titre + p.quand} style={s.ligne}>
            <Text style={s.fort}>{p.titre}</Text> · prévue {p.quand}
          </Text>
        ))
      ) : (
        <Text style={s.texte}>Aucune.</Text>
      )}
      <Text style={s.sous}>Journal des réponses</Text>
      {etat?.journal.length ? (
        etat.journal.map((r, i) => (
          <Text key={i} style={s.ligne}>
            <Text style={s.fort}>{r.action}</Text>
            {r.texte ? ` · « ${r.texte} »` : ''}
            {`\n${r.notification} · reçue ${r.recue}\n${r.par === 'tâche' ? 'par la tâche en arrière-plan' : "par l'application en mémoire"} · état : ${r.etat === 'active' ? "à l'écran" : (r.etat ?? '?')}`}
          </Text>
        ))
      ) : (
        <Text style={s.texte}>Aucune réponse pour l'instant.</Text>
      )}
    </ScrollView>
  );
}

function Bouton({ titre, onPress, second }: { titre: string; onPress: () => void; second?: boolean }) {
  return (
    <Pressable style={[s.bouton, second && s.boutonSecond]} onPress={onPress}>
      <Text style={s.boutonTexte}>{titre}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#0f1226' },
  contenu: { padding: 16, paddingTop: 56, paddingBottom: 48 },
  titre: { fontSize: 20, fontWeight: '600', color: '#e8e9f3', marginBottom: 6 },
  sous: { fontSize: 16, fontWeight: '600', color: '#e8e9f3', marginTop: 24, marginBottom: 8 },
  texte: { fontSize: 14, lineHeight: 20, color: '#c4c6da' },
  etat: { fontSize: 13, color: '#c4c6da', backgroundColor: '#191d3d', padding: 8, borderRadius: 8, marginTop: 6 },
  bouton: { marginTop: 10, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#5b6cff', backgroundColor: '#232859' },
  boutonSecond: { backgroundColor: 'transparent' },
  boutonTexte: { color: '#fff', fontSize: 15, textAlign: 'center' },
  ligne: { fontSize: 13, color: '#c4c6da', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#2a2f5e' },
  fort: { color: '#fff', fontWeight: '600' },
});
