import { Text, View } from 'react-native';
import { jourEnClair } from '../horloge';
import type { Parcours, VueDuJour } from '../parcours';
import { s } from '../theme';

/**
 * Carte du compagnon en tête de l'écran Aujourd'hui : situation, séances de
 * l'utilisateur et du soi idéal, jalons. Le parcours est fourni pour les
 * réglages (registre, ton) dont le lot A6 aura besoin.
 */
export function Compagnon({ vue: v }: { vue: VueDuJour; parcours: Parcours }) {
  const { etat } = v;
  return (
    <View style={s.carte}>
      <Text style={s.fort}>{v.situation}</Text>
      <Text style={s.texte}>
        Toi : {etat.seancesUtilisateur} séances · ton soi idéal : {etat.seancesCompagnon} · sur {etat.totalSeances}
      </Text>
      <Text style={s.petit}>
        Jalons validés : {etat.jalonsValides}
        {v.etape ? ` sur ${v.etape.total}` : ''}
        {etat.dateProjetee ? ` · arrivée prévue au rythme actuel : ${jourEnClair(etat.dateProjetee)}` : ''}
      </Text>
    </View>
  );
}
