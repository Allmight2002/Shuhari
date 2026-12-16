import * as Notifications from 'expo-notifications';
import { Link, Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, ScrollView, Text, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { ouvrir, traiterReponse } from '../actions';
import { CARTES } from '../cartes';
import { Compagnon } from '../composants/Compagnon';
import { Menu } from '../composants/Menu';
import { jourEnClair, maintenant } from '../horloge';
import { type Parcours, vueDuJour } from '../parcours';
import { COULEURS, s } from '../theme';

export default function Aujourdhui() {
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);

  const charger = useCallback(async () => {
    setParcours(await ouvrir());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void charger();
    }, [charger]),
  );

  useEffect(() => {
    // Application ouverte : les réponses aux notifications arrivent aussi ici.
    const reponses = Notifications.addNotificationResponseReceivedListener((r) => {
      void traiterReponse(r).then(charger);
    });
    const premierPlan = AppState.addEventListener('change', (e) => e === 'active' && void charger());
    return () => {
      reponses.remove();
      premierPlan.remove();
    };
  }, [charger]);

  if (parcours === undefined) {
    return (
      <View style={[s.page, { justifyContent: 'center' }]}>
        <ActivityIndicator color={COULEURS.accent} />
      </View>
    );
  }
  if (parcours === null) return <Redirect href="/installation" />;

  const aujourdhui = jourDe(maintenant());
  const v = vueDuJour(parcours, aujourdhui);

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
      <Text style={s.petit}>{jourEnClair(aujourdhui)}</Text>
      <Text style={s.titre}>{v.objectif}</Text>

      <Compagnon vue={v} parcours={parcours} />

      {CARTES.map(({ id, Composant }) => (
        <Composant key={id} vue={v} parcours={parcours} aujourdhui={aujourdhui} changer={setParcours} />
      ))}

      <Text style={s.sous}>Prochains messages</Text>
      {parcours.file.length === 0 ? (
        <Text style={s.petit}>Aucun message prévu dans les 7 prochains jours.</Text>
      ) : (
        parcours.file.map((n) => (
          <Text key={n.quand} style={s.petit}>
            <Text style={s.fort}>
              {jourEnClair(jourDe(n.quand))} à {n.quand.slice(11)}
            </Text>
            {` · ${n.texte}`}
          </Text>
        ))
      )}

      <Menu />
      <Link href="/reglages" asChild>
        <Text style={[s.texte, { color: COULEURS.accent, marginTop: 12 }]}>Réglages</Text>
      </Link>
    </ScrollView>
  );
}
