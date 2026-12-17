import { useRouter } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DETAILS_MENU, MENU } from '../menu';
import { ESPACE, MESURES, OPACITES, type Theme, useStyles, useTheme } from '../theme';
import { Icone, Texte } from './ui';

/**
 * Les lignes du menu de l'accueil (lot S, section 6), dans l'ordre du registre menu.ts ;
 * `apres` est inséré après « Je bloque » (« Comment lire la carte », qui ouvre une feuille).
 */
export function Menu({ lireLaCarte }: { lireLaCarte: () => void }) {
  const router = useRouter();
  const lignes: ReactNode[] = [];
  for (const e of MENU) {
    lignes.push(<LigneMenu key={e.route} titre={e.libelle} detail={DETAILS_MENU[e.route]} onPress={() => router.push(e.route as never)} />);
    if (e.route === '/bloque') lignes.push(<LigneMenu key="lire" titre="Comment lire la carte" onPress={lireLaCarte} />);
  }
  return <View>{lignes}</View>;
}

function LigneMenu({ titre, detail, onPress }: { titre: string; detail?: string; onPress: () => void }) {
  const st = useStyles(styles);
  const { theme } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${titre}. ${detail}` : titre}
      onPress={onPress}
      style={({ pressed }) => [st.ligne, pressed && st.presse]}
    >
      <View style={st.textes}>
        <Texte variante="titreCarte">{titre}</Texte>
        {detail && <Texte variante="secondaire">{detail}</Texte>}
      </View>
      <View style={st.fleche}>
        <Icone nom="retour" couleur={theme.couleurs.texteDoux} />
      </View>
    </Pressable>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    ligne: {
      minHeight: MESURES.toucher + ESPACE.s,
      flexDirection: 'row',
      alignItems: 'center',
      gap: ESPACE.s,
      paddingVertical: ESPACE.s,
      borderBottomWidth: MESURES.trait,
      borderBottomColor: t.couleurs.bord,
    },
    textes: { flex: 1, gap: ESPACE.xxs },
    fleche: { transform: [{ rotate: '180deg' }] },
    presse: { opacity: OPACITES.presse },
  });
