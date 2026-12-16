import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import type { PropsCarte } from '../cartes';
import { Bouton } from '../composants/Bouton';
import { epreuveDuJour, libelleForme } from '../logique/epreuve';
import { s } from '../theme';

/** Carte « épreuve » : affichée quand toutes les séances de l'étape sont faites et que son jalon reste à valider. */
export function Epreuve({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const e = epreuveDuJour(parcours, aujourdhui);
  if (!e) return null;
  return (
    <View style={s.carte}>
      <Text style={s.petit}>
        Épreuve du jalon {e.numero} sur {e.total}
        {e.tentative > 0 ? ` · tentative ${e.tentative + 1}` : ''}
      </Text>
      <Text style={s.fort}>{e.titre}</Text>
      <Text style={s.texte}>{libelleForme(e)}.</Text>
      <Text style={s.petit}>Critère : {e.critere}</Text>
      <Bouton titre={e.tentative > 0 ? 'Retenter l’épreuve' : 'Passer l’épreuve'} onPress={() => router.push('/epreuve')} />
    </View>
  );
}
