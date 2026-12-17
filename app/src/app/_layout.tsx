import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import { preparerNotifications } from '../notifications';
import { FICHIERS_POLICES, FournisseurTheme, useTheme } from '../theme';

// L'écran de démarrage reste affiché tant que les polices et le thème ne sont pas prêts (section 5).
void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Disposition() {
  const [polices, erreurPolices] = useFonts(FICHIERS_POLICES);
  const [themePret, setThemePret] = useState(false);
  const surThemePret = useCallback(() => setThemePret(true), []);
  // Si une police ne se charge pas, l'application s'ouvre quand même, avec la police du système.
  const pret = (polices || erreurPolices !== null) && themePret;

  useEffect(() => {
    void preparerNotifications();
  }, []);

  useEffect(() => {
    if (pret) void SplashScreen.hideAsync().catch(() => {});
  }, [pret]);

  return (
    <FournisseurTheme onPret={surThemePret}>
      {(polices || erreurPolices !== null) && <Pile />}
    </FournisseurTheme>
  );
}

function Pile() {
  const { theme } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.couleurs.fond },
        headerTintColor: theme.couleurs.texte,
        headerTitleStyle: { fontFamily: theme.familles.texteFort },
        contentStyle: { backgroundColor: theme.couleurs.fond },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Aujourd’hui' }} />
      <Stack.Screen name="installation" options={{ title: 'Bienvenue', headerBackVisible: false }} />
      <Stack.Screen name="reglages" options={{ title: 'Réglages' }} />
    </Stack>
  );
}
