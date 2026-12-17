import { StyleSheet, View } from 'react-native';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';

/** Diamètre d'une pastille d'aperçu : celui d'une puce de carte de contexte, doublé. */
const DIAMETRE = MESURES.puceContexte * 2;

/**
 * Aperçu d'un thème dans Réglages (lot V4c, section 4.1) : deux pastilles, son fond et son
 * accent, cerclées du `bord` du thème courant pour rester visibles sur n'importe quel fond.
 * Décoratif : le nom du thème porte l'information.
 */
export function ApercuTheme({ couleurs }: { couleurs: readonly [string, string] }) {
  const st = useStyles(styles);
  return (
    <View style={st.ligne} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {couleurs.map((c, i) => (
        <View key={i} style={[st.pastille, { backgroundColor: c }]} />
      ))}
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    ligne: { flexDirection: 'row', gap: ESPACE.xxs },
    pastille: { width: DIAMETRE, height: DIAMETRE, borderRadius: DIAMETRE / 2, borderWidth: MESURES.trait, borderColor: t.couleurs.bord },
  });
