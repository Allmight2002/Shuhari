import type { ReactNode } from 'react';
import { type StyleProp, Text, type TextProps, type TextStyle } from 'react-native';
import { AGRANDISSEMENT_MAX, type Jeton, type StyleTexte, useTheme } from '../../theme';

/**
 * Texte au style du thème (section 5). Suit la taille de police du téléphone jusqu'à
 * 1,3 fois. Par défaut : `corps` en `texte`, `secondaire` et `surtitre` en `texteDoux`.
 */
export function Texte({
  variante = 'corps',
  couleur,
  centre,
  style,
  children,
  ...reste
}: {
  variante?: StyleTexte;
  couleur?: Jeton;
  centre?: boolean;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
} & Omit<TextProps, 'style' | 'children'>) {
  const { theme } = useTheme();
  const parDefaut: Jeton = variante === 'secondaire' || variante === 'surtitre' ? 'texteDoux' : 'texte';
  return (
    <Text
      maxFontSizeMultiplier={AGRANDISSEMENT_MAX}
      {...reste}
      style={[theme.typo[variante], { color: theme.couleurs[couleur ?? parDefaut] }, centre && { textAlign: 'center' }, style]}
    >
      {children}
    </Text>
  );
}
