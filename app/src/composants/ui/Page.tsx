import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ESPACE, MARGES, type Theme, useStyles, useTheme } from '../../theme';

/**
 * Gabarit d'écran : fond du thème, zones sûres, marges de 24 (section 6), défilement.
 * `entete` reste fixe en haut (Entete ou en-tête d'Aujourd'hui), `pied` fixe en bas
 * (bouton principal), le reste défile avec 24 entre blocs.
 */
export function Page({
  entete,
  pied,
  children,
  sansDefilement,
  sansBas,
}: {
  entete?: ReactNode;
  pied?: ReactNode;
  children: ReactNode;
  sansDefilement?: boolean;
  /** Sans marge sûre en bas : l'écran est au-dessus de la barre d'onglets, qui la gère. */
  sansBas?: boolean;
}) {
  const st = useStyles(styles);
  return (
    <SafeAreaView style={st.page} edges={sansBas ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}>
      {entete !== undefined && <View style={st.entete}>{entete}</View>}
      {sansDefilement ? (
        <View style={[st.contenu, st.plein]}>{children}</View>
      ) : (
        <ScrollView contentContainerStyle={st.contenu} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      )}
      {pied !== undefined && <View style={st.pied}>{pied}</View>}
    </SafeAreaView>
  );
}

/** État de chargement (section 11) : fond du thème, indicateur `accent` centré, rien d'autre. */
export function Chargement() {
  const { theme } = useTheme();
  const st = useStyles(styles);
  return (
    <View style={[st.page, st.centre]} accessibilityLabel="Chargement" accessible>
      <ActivityIndicator size="large" color={theme.couleurs.accent} />
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: t.couleurs.fond },
    // Le bouton retour (44) centre son icône (20) : 12 + 12 aligne l'icône sur la marge de 24.
    entete: { paddingHorizontal: ESPACE.s },
    contenu: { paddingHorizontal: MARGES.ecran, paddingTop: MARGES.sousEntete, paddingBottom: MARGES.entreBlocs, gap: MARGES.entreBlocs },
    plein: { flex: 1 },
    pied: { paddingHorizontal: MARGES.ecran, paddingTop: ESPACE.s, paddingBottom: MARGES.entreBlocs },
    centre: { alignItems: 'center', justifyContent: 'center' },
  });
