import { StyleSheet, View } from 'react-native';
import { ESPACE, MESURES, type Theme, useStyles } from '../../theme';
import { Texte } from './Texte';

/**
 * Barre de progression (section 7) et sa légende (« Séance 12 sur 48 ») : centrée dessous par
 * défaut, ou au-dessus et alignée à gauche (`legendeDessus`, en-tête de l'accueil, lot S).
 */
export function Progression({
  valeur,
  max,
  legende,
  legendeDessus = false,
}: {
  valeur: number;
  max: number;
  legende?: string;
  legendeDessus?: boolean;
}) {
  const st = useStyles(styles);
  const part = max > 0 ? Math.min(1, Math.max(0, valeur / max)) : 0;
  return (
    <View
      style={st.bloc}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={legende}
      accessibilityValue={{ min: 0, max, now: Math.min(max, Math.max(0, valeur)) }}
    >
      {legendeDessus && legende !== undefined && (
        <Texte variante="secondaire" couleur="texte">
          {legende}
        </Texte>
      )}
      <View style={st.piste}>
        <View style={[st.rempli, { width: `${part * 100}%` }]} />
      </View>
      {!legendeDessus && legende !== undefined && (
        <Texte variante="secondaire" centre>
          {legende}
        </Texte>
      )}
    </View>
  );
}

/**
 * Étapes (section 7) : un segment par étape, faites et en cours en `accent`. La légende
 * textuelle est obligatoire (« Question 2 sur 5 ») : la couleur seule ne dit rien.
 */
export function Etapes({ total, courante, legende }: { total: number; /** De 1 à total. */ courante: number; legende: string }) {
  const st = useStyles(styles);
  return (
    <View style={st.bloc} accessible accessibilityLabel={legende}>
      <View style={st.segments}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[st.segment, i < courante && st.segmentFait]} />
        ))}
      </View>
      <Texte variante="secondaire">{legende}</Texte>
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xs },
    piste: {
      height: MESURES.pisteProgression,
      borderRadius: MESURES.pisteProgression / 2,
      backgroundColor: t.couleurs.bord,
      overflow: 'hidden',
    },
    rempli: { height: '100%', borderRadius: MESURES.pisteProgression / 2, backgroundColor: t.couleurs.accent },
    segments: { flexDirection: 'row', gap: MESURES.segmentEtapes },
    segment: { flex: 1, height: MESURES.segmentEtapes, borderRadius: MESURES.segmentEtapes / 2, backgroundColor: t.couleurs.bord },
    segmentFait: { backgroundColor: t.couleurs.accent },
  });
