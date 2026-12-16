import { Pressable, StyleSheet, Text } from 'react-native';
import { COULEURS } from '../theme';

export function Bouton({
  titre,
  onPress,
  second,
  desactive,
}: {
  titre: string;
  onPress: () => void;
  second?: boolean;
  desactive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [b.bouton, second && b.second, desactive && b.desactive, pressed && b.presse]}
    >
      <Text style={b.texte}>{titre}</Text>
    </Pressable>
  );
}

export function Choix<T extends string>({
  options,
  valeur,
  onChange,
}: {
  options: { valeur: T; titre: string }[];
  valeur: T;
  onChange: (v: T) => void;
}) {
  return (
    <>
      {options.map((o) => (
        <Pressable
          key={o.valeur}
          accessibilityRole="radio"
          accessibilityState={{ selected: o.valeur === valeur }}
          onPress={() => onChange(o.valeur)}
          style={[b.choix, o.valeur === valeur && b.choisi]}
        >
          <Text style={b.texte}>{o.titre}</Text>
        </Pressable>
      ))}
    </>
  );
}

const b = StyleSheet.create({
  bouton: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COULEURS.accent,
    backgroundColor: COULEURS.accentFond,
  },
  second: { backgroundColor: 'transparent' },
  desactive: { opacity: 0.4 },
  presse: { opacity: 0.7 },
  texte: { color: '#fff', fontSize: 15, textAlign: 'center' },
  choix: { padding: 12, borderRadius: 10, borderWidth: 1, borderColor: COULEURS.bord },
  choisi: { borderColor: COULEURS.accent, backgroundColor: COULEURS.accentFond },
});
