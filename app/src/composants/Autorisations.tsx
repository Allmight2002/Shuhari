import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';
import { s } from '../theme';
import { Bouton } from './Bouton';

/**
 * Les trois réglages dont dépendent les messages. Le prototype l'a montré sur
 * un téléphone Xiaomi : sans « Batterie : aucune restriction », une
 * notification programmée peut ne jamais partir quand l'application est fermée.
 */
export function Autorisations() {
  const [notifs, setNotifs] = useState('…');
  const [exact, setExact] = useState('…');

  const lire = useCallback(async () => {
    setNotifs((await Notifications.getPermissionsAsync()).granted ? 'autorisées' : 'à autoriser');
    try {
      setExact((await Notifications.getExactAlarmPermissionsAsync()).granted ? 'autorisées' : 'à autoriser');
    } catch {
      setExact('non nécessaire');
    }
  }, []);

  useEffect(() => {
    void lire();
    const a = AppState.addEventListener('change', (e) => e === 'active' && void lire());
    return () => a.remove();
  }, [lire]);

  return (
    <View style={{ gap: 10 }}>
      <Text style={s.sous}>Pour recevoir les messages</Text>
      <Bouton titre={`1. Notifications : ${notifs}`} onPress={() => void Notifications.requestPermissionsAsync().then(lire)} />
      <Bouton
        titre={`2. Heure exacte : ${exact}`}
        onPress={() => void Notifications.requestExactAlarmPermissionsAsync().then(lire).catch(lire)}
      />
      <Bouton titre="3. Batterie : aucune restriction" onPress={() => void Linking.openSettings()} />
      <Text style={s.petit}>
        Le bouton 3 ouvre la fiche de l’application : touche « Batterie », puis choisis « Aucune restriction ». Sur
        certains téléphones, désactive aussi « Interrompre l’activité de l’application si elle n’est pas utilisée ».
      </Text>
    </View>
  );
}
