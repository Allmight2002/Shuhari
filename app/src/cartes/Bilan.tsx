import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import type { PropsCarte } from '../cartes';
import { Bouton } from '../composants/Bouton';
import { nouveauBilan, routeBilan } from '../logique/bilan';
import { s } from '../theme';

/**
 * Carte « bilan » : signale le bilan de la dernière compétence acquise,
 * pendant quelques jours après le soleil atteint (nouveauBilan). Rien n'est
 * enregistré quand on l'ouvre : la carte disparaît d'elle-même.
 */
export function Bilan({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const b = nouveauBilan(parcours, aujourdhui);
  if (!b) return null;
  return (
    <View style={s.carte}>
      <Text style={s.fort}>{b.derniere ? 'Dernier soleil atteint' : 'Soleil atteint'}</Text>
      <Text style={s.texte}>{b.texte}</Text>
      <Bouton second titre="Voir le bilan" onPress={() => router.push(routeBilan({ type: 'competence', index: b.index }))} />
      {b.derniere && <Bouton second titre="Bilan final" onPress={() => router.push(routeBilan({ type: 'final' }))} />}
    </View>
  );
}
