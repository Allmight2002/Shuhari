import { Tabs } from 'expo-router';
import { BarreOnglets } from '../../composants/ui';
import { type CleOnglet, ONGLETS } from '../../logique/aujourdhui';
import { useTheme } from '../../theme';

/**
 * Les trois onglets (section 8) : Aujourd'hui, Carte (route /galaxie), Bilans. La barre est dessinée par
 * BarreOnglets pour un rendu identique dans les trois thèmes ; les routes publiques
 * (/, /galaxie, /bilan) ne changent pas, le groupe (onglets) n'apparaît pas dans l'adresse.
 */
export default function Onglets() {
  const { theme } = useTheme();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.couleurs.fond } }}
      tabBar={({ state, emitter, navigateToTab }) => {
        const actif = state.routes[state.index];
        return (
          <BarreOnglets
            onglets={ONGLETS}
            actif={(actif?.name ?? 'index') as CleOnglet}
            onChoisir={(cle) => {
              const route = state.routes.find((r) => r.name === cle);
              if (!route) return;
              // Même comportement que la barre par défaut : l'événement tabPress, puis le changement d'onglet.
              const evenement = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (route.key !== actif?.key && !evenement.defaultPrevented) navigateToTab(route.key);
            }}
          />
        );
      }}
    >
      {ONGLETS.map((o) => (
        <Tabs.Screen key={o.cle} name={o.cle} options={{ title: o.libelle }} />
      ))}
    </Tabs>
  );
}
