import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { preparerNotifications } from '../notifications';
import { COULEURS } from '../theme';

export default function Disposition() {
  useEffect(() => {
    void preparerNotifications();
  }, []);
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: COULEURS.fond },
          headerTintColor: COULEURS.texte,
          contentStyle: { backgroundColor: COULEURS.fond },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Aujourd’hui' }} />
        <Stack.Screen name="installation" options={{ title: 'Bienvenue', headerBackVisible: false }} />
        <Stack.Screen name="reglages" options={{ title: 'Réglages' }} />
      </Stack>
    </>
  );
}
