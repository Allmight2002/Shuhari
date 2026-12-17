import { Pressable, StyleSheet, View } from 'react-native';
import type { Palier, Registre } from '../../../src/index.js';
import type { CompagnonChoisi } from '../compagnon-choisi';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';
import { FigureCompagnon } from './Compagnon';
import { Texte } from './ui';

/** Taille de la petite figure du compagnon dans le bandeau. */
const FIGURE = 40;

/**
 * Le bandeau du compagnon, posé en bas de l'accueil (lot S, correction du 17 décembre 2026) :
 * la phrase du compagnon, l'invitation « Touche ta planète » tant que la séance attend, et le
 * point « à savoir ». Il remplace la bulle et l'étiquette qui flottaient sur la carte et
 * pouvaient en cacher une partie ou passer sous l'en-tête. Le toucher ouvre la feuille du jour.
 */
export function BandeauCompagnon({
  texte,
  appel,
  aSavoir,
  ouvrir,
  palier,
  registre,
  compagnon,
}: {
  texte: string;
  /** « Touche ta planète », ou null une fois la séance faite ou reportée. */
  appel: string | null;
  aSavoir: boolean;
  ouvrir: () => void;
  palier: Palier;
  registre: Registre;
  compagnon: CompagnonChoisi;
}) {
  const st = useStyles(styles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${texte}${appel ? ` ${appel}.` : ''}${aSavoir ? ' Une information t’attend.' : ''}`}
      accessibilityHint="Ouvre la séance du jour."
      onPress={ouvrir}
      style={({ pressed }) => [st.bandeau, pressed && st.appuye]}
    >
      <FigureCompagnon palier={palier} registre={registre} compagnon={compagnon} taille={FIGURE} />
      <View style={st.textes} accessibilityLiveRegion="polite">
        <Texte variante="secondaire" couleur="texte">
          {texte}
        </Texte>
        {appel && (
          <Texte variante="secondaire" couleur="lueur" style={st.gras}>
            {appel}
          </Texte>
        )}
      </View>
      {aSavoir && <View style={st.point} />}
    </Pressable>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bandeau: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: ESPACE.s,
      minHeight: MESURES.toucher,
      paddingHorizontal: ESPACE.m,
      paddingVertical: ESPACE.s,
      backgroundColor: t.couleurs.surface,
      borderColor: t.couleurs.bord,
      borderWidth: MESURES.trait,
      borderRadius: t.rayons.choix,
    },
    appuye: { backgroundColor: t.couleurs.surfaceAlt },
    textes: { flex: 1, gap: ESPACE.xxs },
    gras: { fontFamily: t.familles.titre },
    point: {
      width: MESURES.puceContexte,
      height: MESURES.puceContexte,
      borderRadius: MESURES.puceContexte / 2,
      backgroundColor: t.couleurs.lueur,
    },
  });
