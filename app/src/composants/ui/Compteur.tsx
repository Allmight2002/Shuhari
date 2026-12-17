import { StyleSheet, View } from 'react-native';
import { ESPACE, MESURES, type Theme, useStyles } from '../../theme';
import { BoutonRond } from './Boutons';
import { Texte } from './Texte';

/**
 * Compteur (section 7) : − valeur +. Les boutons deviennent indisponibles aux bornes.
 * `format` met la valeur en mots (« 14 jours ») ; `libelleMoins` et `libellePlus` sont lus
 * par TalkBack (« Moins 7 jours »).
 */
export function Compteur({
  valeur,
  min,
  max,
  pas = 1,
  onChange,
  format = String,
  libelleMoins,
  libellePlus,
}: {
  valeur: number;
  min: number;
  max: number;
  pas?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  libelleMoins: string;
  libellePlus: string;
}) {
  const st = useStyles(styles);
  const moins = () => onChange(Math.max(min, valeur - pas));
  const plus = () => onChange(Math.min(max, valeur + pas));
  return (
    <View style={st.ligne}>
      <BoutonRond icone="moins" libelle={libelleMoins} onPress={moins} desactive={valeur <= min} />
      <View
        style={st.valeur}
        accessible
        accessibilityRole="adjustable"
        accessibilityValue={{ text: format(valeur) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'increment' ? plus() : moins())}
      >
        <Texte style={st.texteValeur} centre>
          {format(valeur)}
        </Texte>
      </View>
      <BoutonRond icone="plus" libelle={libellePlus} onPress={plus} desactive={valeur >= max} />
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ESPACE.m },
    valeur: { minWidth: MESURES.compteurValeur, alignItems: 'center' },
    texteValeur: { fontFamily: t.familles.texteFort, fontSize: MESURES.titreOption, lineHeight: MESURES.titreOptionInterligne },
  });
