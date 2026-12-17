import { useId, useState } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import { AGRANDISSEMENT_MAX, ESPACE, MESURES, type Theme, useStyles, useTheme } from '../../theme';
import { Texte } from './Texte';

/** Police à chasse fixe du système (épreuve « sortie », section 10.4). */
const CHASSE_FIXE = Platform.select({ ios: 'Menlo', default: 'monospace' });

/**
 * Champ de texte (section 7) avec son libellé visible au-dessus. En erreur, le message
 * s'affiche dessous en `alerte` : jamais le contour seul.
 */
export function ChampTexte({
  libelle,
  valeur,
  onChange,
  erreur,
  multiligne,
  chasseFixe,
  ...reste
}: {
  libelle: string;
  valeur: string;
  onChange: (texte: string) => void;
  erreur?: string;
  multiligne?: boolean;
  chasseFixe?: boolean;
} & Omit<TextInputProps, 'value' | 'onChange' | 'onChangeText' | 'multiline' | 'style'>) {
  const { theme } = useTheme();
  const st = useStyles(styles);
  const [focus, setFocus] = useState(false);
  const id = useId();
  return (
    <View style={st.bloc}>
      <Texte variante="secondaire" nativeID={id}>
        {libelle}
      </Texte>
      <TextInput
        accessibilityLabel={libelle}
        accessibilityLabelledBy={id}
        maxFontSizeMultiplier={AGRANDISSEMENT_MAX}
        placeholderTextColor={theme.couleurs.texteDoux}
        selectionColor={theme.couleurs.accent}
        cursorColor={theme.couleurs.accent}
        {...reste}
        value={valeur}
        onChangeText={onChange}
        multiline={multiligne}
        onFocus={(e) => {
          setFocus(true);
          reste.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          reste.onBlur?.(e);
        }}
        style={[
          st.champ,
          multiligne && st.multiligne,
          chasseFixe && { fontFamily: CHASSE_FIXE },
          focus && st.focus,
        ]}
      />
      {erreur !== undefined && (
        <Texte variante="secondaire" couleur="alerte" accessibilityLiveRegion="polite">
          {erreur}
        </Texte>
      )}
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xs },
    champ: {
      ...t.typo.corps,
      color: t.couleurs.texte,
      backgroundColor: t.couleurs.surface,
      borderWidth: MESURES.trait,
      borderColor: t.couleurs.bord,
      borderRadius: t.rayons.champ,
      // Le contour passe à 2 au focus : la marge compense pour que le texte ne bouge pas.
      padding: MESURES.margeChampTexte + MESURES.traitFort - MESURES.trait,
      minHeight: MESURES.bouton,
    },
    multiligne: { minHeight: MESURES.bouton * 3, textAlignVertical: 'top' },
    focus: { borderWidth: MESURES.traitFort, borderColor: t.couleurs.accent, padding: MESURES.margeChampTexte },
  });
