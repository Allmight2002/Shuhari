import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import type { PropsCarte } from '../cartes';
import { Bouton } from '../composants/Bouton';
import { carteRetard, routeReplanifier } from '../logique/replanification';
import { COULEURS, s } from '../theme';

/** Carte « Retard » : visible quand le moteur propose une replanification ; ouvre l'écran de replanification. */
export function Retard({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const carte = carteRetard(parcours.suivi, aujourdhui);
  if (!carte) return null;
  return (
    <View style={[s.carte, { borderWidth: 1, borderColor: COULEURS.alerte }]}>
      <Text style={s.fort}>Revoir le plan ?</Text>
      <Text style={s.texte}>{carte.constat}</Text>
      <Text style={s.texte}>{carte.proposition}</Text>
      <Bouton titre="Voir les options" onPress={() => router.push(routeReplanifier())} />
    </View>
  );
}
