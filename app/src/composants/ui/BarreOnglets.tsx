import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ESPACE, MESURES, type Theme, useStyles, useTheme } from '../../theme';
import { Icone, type NomIcone } from './Icones';
import { Texte } from './Texte';

export interface Onglet<C extends string> {
  cle: C;
  libelle: string;
  icone: NomIcone;
}

/**
 * Barre d'onglets (section 7). Composant de présentation : le lot V3 la branche sur la
 * navigation (option `tabBar` de `Tabs`). Actif : icône `accent`, libellé `texte` en 600.
 */
export function BarreOnglets<C extends string>({
  onglets,
  actif,
  onChoisir,
}: {
  onglets: readonly Onglet<C>[];
  actif: C;
  onChoisir: (cle: C) => void;
}) {
  const { theme } = useTheme();
  const st = useStyles(styles);
  const marges = useSafeAreaInsets();
  return (
    <View style={[st.barre, { paddingBottom: Math.max(marges.bottom, ESPACE.xs) }]} accessibilityRole="tablist">
      {onglets.map((o) => {
        const choisi = o.cle === actif;
        return (
          <Pressable
            key={o.cle}
            accessibilityRole="tab"
            accessibilityLabel={o.libelle}
            accessibilityState={{ selected: choisi }}
            onPress={() => onChoisir(o.cle)}
            style={st.onglet}
          >
            <Icone nom={o.icone} couleur={choisi ? theme.couleurs.accent : theme.couleurs.texteDoux} />
            <Texte variante="onglet" couleur={choisi ? 'texte' : 'texteDoux'} style={choisi ? st.libelleActif : undefined}>
              {o.libelle}
            </Texte>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    barre: {
      flexDirection: 'row',
      borderTopWidth: MESURES.trait,
      borderTopColor: t.couleurs.bord,
      backgroundColor: t.couleurs.fond,
      paddingTop: ESPACE.xs,
    },
    onglet: { flex: 1, minHeight: MESURES.toucher + ESPACE.s, alignItems: 'center', justifyContent: 'center', gap: ESPACE.xxs },
    libelleActif: { fontFamily: t.familles.texteFort },
  });
