import { StyleSheet, View } from 'react-native';
import { ESPACE, MESURES, type Theme, useStyles } from '../../theme';
import { BoutonRond } from './Boutons';
import { Texte } from './Texte';

/** En-tête d'un écran empilé (section 7) : bouton retour et titre. Sans `onRetour` : pas de retour (installation). */
export function Entete({ titre, onRetour }: { titre: string; onRetour?: () => void }) {
  const st = useStyles(styles);
  return (
    <View style={st.entete}>
      {onRetour && <BoutonRond icone="retour" libelle="Retour" onPress={onRetour} sansContour />}
      <Texte accessibilityRole="header" style={st.titre} numberOfLines={2}>
        {titre}
      </Texte>
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    entete: { minHeight: MESURES.entete, flexDirection: 'row', alignItems: 'center', gap: ESPACE.xxs },
    titre: { flex: 1, fontFamily: t.familles.texteFort, fontSize: MESURES.titreEntete, lineHeight: MESURES.titreEnteteInterligne },
  });
