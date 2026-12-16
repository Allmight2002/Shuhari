import * as Notifications from 'expo-notifications';
import { Link, Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, ScrollView, Text, TextInput, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { declarer, ouvrir, traiterReponse } from '../actions';
import { Bouton } from '../composants/Bouton';
import { jourEnClair, maintenant } from '../horloge';
import { type Parcours, vueDuJour } from '../parcours';
import { COULEURS, s } from '../theme';

export default function Aujourdhui() {
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);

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
  const { etat } = v;

  const avancer = async () => {
    const r = await declarer(note);
    if (r.parcours) setParcours(r.parcours);
    setMessage(r.erreur ?? 'Séance notée.');
    if (!r.erreur) setNote('');
  };

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
      <Text style={s.petit}>{jourEnClair(aujourdhui)}</Text>
      <Text style={s.titre}>{v.objectif}</Text>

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

      {v.etape && (
        <View style={s.carte}>
          <Text style={s.petit}>
            {v.etape.competence} · étape {v.etape.numero} sur {v.etape.total}
          </Text>
          <Text style={s.fort}>{v.etape.titre}</Text>
          {v.prochaineSeance ? (
            <>
              <Text style={s.texte}>
                Séance {v.prochaineSeance.numero} sur {v.prochaineSeance.sur} : {v.prochaineSeance.titre} (
                {v.prochaineSeance.duree} min)
              </Text>
              <Text style={s.petit}>{v.prochaineSeance.ressource}</Text>
              {v.prochaineSeance.url && (
                <Bouton second titre="Ouvrir la ressource" onPress={() => void Linking.openURL(v.prochaineSeance!.url!)} />
              )}
            </>
          ) : (
            <Text style={s.texte}>
              L’épreuve du jalon arrive dans la prochaine version de l’application. En attendant, la suite du parcours
              reste bloquée à ce jalon.
            </Text>
          )}
        </View>
      )}

      {v.peutAvancer && (
        <View style={{ gap: 10 }}>
          <TextInput
            style={s.champ}
            value={note}
            onChangeText={setNote}
            placeholder="Ce que je retiens (facultatif)"
            placeholderTextColor="#6b6f90"
            multiline
          />
          <Bouton titre="J’ai avancé" onPress={() => void avancer()} />
        </View>
      )}
      {message && <Text style={s.texte}>{message}</Text>}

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

      <Link href="/reglages" asChild>
        <Text style={[s.texte, { color: COULEURS.accent, marginTop: 12 }]}>Réglages</Text>
      </Link>
    </ScrollView>
  );
}
