import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, View } from 'react-native';
import { ouvrir } from '../actions';
import { Bouton } from '../composants/Bouton';
import { maintenant } from '../horloge';
import { type RessourceProposee, recours } from '../logique/bloque';
import type { Parcours } from '../parcours';
import { COULEURS, s } from '../theme';

/**
 * « Je suis bloqué » (lot A9) : revoir la ressource, en essayer une autre sur
 * la même notion, puis alléger ou décaler via l'écran de replanification
 * (lot A4), ouvert avec l'option présélectionnée. Cet écran n'écrit rien.
 */

function Ressource({ r, titre }: { r: RessourceProposee; titre: string }) {
  return (
    <View style={s.carte}>
      <Text style={s.fort}>{r.titre}</Text>
      <Text style={s.petit}>
        {r.source} · {r.duree} min · {r.notions.join(', ')}
      </Text>
      <Bouton second titre={titre} onPress={() => void Linking.openURL(r.url)} />
    </View>
  );
}

export default function Bloque() {
  const router = useRouter();
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  const titre = <Stack.Screen options={{ title: 'Je suis bloqué' }} />;

  if (parcours === undefined) {
    return (
      <View style={[s.page, { justifyContent: 'center' }]}>
        {titre}
        <ActivityIndicator color={COULEURS.accent} />
      </View>
    );
  }

  if (parcours === null) {
    return (
      <View style={[s.page, s.contenu]}>
        {titre}
        <Text style={s.texte}>Aucun parcours en cours.</Text>
      </View>
    );
  }

  const r = recours(parcours.suivi, maintenant());

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu}>
      {titre}
      <Text style={s.texte}>{r.contexte}</Text>

      {r.aRevoir.length > 0 && (
        <>
          <Text style={s.sous}>1. Revoir la ressource</Text>
          <Text style={s.texte}>
            {r.moment === 'epreuve'
              ? 'Reprendre les ressources de l’étape avant l’épreuve.'
              : 'Relire ou refaire la ressource de la séance, à ton rythme.'}
          </Text>
          {r.aRevoir.map((x) => (
            <Ressource key={x.id} r={x} titre="Ouvrir" />
          ))}
        </>
      )}

      {r.alternatives.length > 0 && (
        <>
          <Text style={s.sous}>2. Essayer une autre explication</Text>
          <Text style={s.texte}>D’autres ressources du catalogue sur les mêmes notions.</Text>
          {r.alternatives.map((x) => (
            <Ressource key={x.id} r={x} titre="Ouvrir" />
          ))}
        </>
      )}

      {r.moment !== 'termine' && (
        <>
          <Text style={s.sous}>{r.alternatives.length > 0 ? '3' : '2'}. Adapter le plan</Text>
          {r.replanifier.map((o) => (
            <View key={o.option} style={s.carte}>
              <Text style={s.fort}>{o.titre}</Text>
              <Text style={s.texte}>{o.effet}</Text>
              <Bouton second titre="Choisir" onPress={() => router.push(o.route)} />
            </View>
          ))}
          {r.sansReplanification && <Text style={s.texte}>{r.sansReplanification}</Text>}
          {r.revoirLePlan && <Bouton second titre="Revoir le plan" onPress={() => router.push(r.revoirLePlan!)} />}
          <Text style={s.petit}>Rien ne change tant que tu ne valides pas ton choix sur l’écran suivant.</Text>
        </>
      )}
    </ScrollView>
  );
}
