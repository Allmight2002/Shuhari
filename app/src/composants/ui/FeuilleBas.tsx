import { type ComponentRef, type ReactNode, useEffect, useMemo, useRef } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ESPACE, MESURES, OPACITES, type Theme, useStyles, VOILE } from '../../theme';
import { Texte } from './Texte';

/** Distance de glissement vers le bas qui ferme la feuille. */
const SEUIL_FERMETURE = 80;

/**
 * Feuille du bas (section 7) : un panneau qui monte du bas, le fond d'écran assombri
 * derrière. Elle se ferme en glissant vers le bas, en touchant le fond ou par le retour
 * Android. À l'ouverture, TalkBack se place sur son titre.
 */
export function FeuilleBas({
  ouverte,
  onFermer,
  titre,
  poigneeSeule = false,
  children,
}: {
  ouverte: boolean;
  onFermer: () => void;
  titre?: string;
  /** Contenu qui défile : on ne ferme en glissant que par la poignée. */
  poigneeSeule?: boolean;
  children: ReactNode;
}) {
  const st = useStyles(styles);
  const marges = useSafeAreaInsets();
  const titreRef = useRef<ComponentRef<typeof View>>(null);

  const glisser = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          if (g.dy > SEUIL_FERMETURE) onFermer();
        },
      }),
    [onFermer],
  );

  useEffect(() => {
    if (!ouverte) return;
    const minuteur = setTimeout(() => {
      const noeud = titreRef.current ? findNodeHandle(titreRef.current) : null;
      if (noeud) AccessibilityInfo.setAccessibilityFocus(noeud);
    }, 100);
    return () => clearTimeout(minuteur);
  }, [ouverte]);

  return (
    <Modal visible={ouverte} transparent animationType="fade" onRequestClose={onFermer} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={st.ecran} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={st.voile} onPress={onFermer} accessibilityRole="button" accessibilityLabel="Fermer" />
        <View
          style={[st.feuille, { paddingBottom: Math.max(marges.bottom, 0) + ESPACE.xl }]}
          accessibilityViewIsModal
          {...(poigneeSeule ? {} : glisser.panHandlers)}
        >
          <View style={poigneeSeule ? st.zonePoignee : undefined} {...(poigneeSeule ? glisser.panHandlers : {})}>
            <View style={st.poignee} />
          </View>
          {titre !== undefined && (
            <View ref={titreRef} accessible accessibilityRole="header">
              <Texte variante="titreCarte">{titre}</Texte>
            </View>
          )}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    ecran: { flex: 1, justifyContent: 'flex-end' },
    voile: { ...StyleSheet.absoluteFill, backgroundColor: VOILE, opacity: OPACITES.voile },
    feuille: {
      backgroundColor: t.couleurs.surface,
      borderTopLeftRadius: t.rayons.carte,
      borderTopRightRadius: t.rayons.carte,
      paddingHorizontal: ESPACE.xl,
      paddingTop: ESPACE.s,
      gap: ESPACE.m,
    },
    zonePoignee: { alignSelf: 'stretch', paddingVertical: ESPACE.xxs },
    poignee: {
      alignSelf: 'center',
      width: MESURES.poigneeLargeur,
      height: MESURES.poigneeHauteur,
      borderRadius: MESURES.poigneeHauteur / 2,
      backgroundColor: t.couleurs.bord,
      marginBottom: ESPACE.xxs,
    },
  });
