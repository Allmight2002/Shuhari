import { Stack, useFocusEffect } from 'expo-router';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { jourDe } from '../../../../src/index.js';
import { ouvrir } from '../../actions';
import { Galaxie } from '../../composants/Galaxie';
import { maintenant } from '../../horloge';
import { type Selection, detail, galaxie, selectionParDefaut } from '../../logique/galaxie';
import type { Parcours } from '../../parcours';
import { COULEURS, s } from '../../theme';

/**
 * Galaxie (lot A5) : la carte du parcours. Planète = étape, soleil =
 * compétence, dernier soleil = objectif. Toucher un astre affiche son titre et
 * sa compétence. Cet écran n'écrit rien.
 */
export default function EcranGalaxie() {
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [largeur, setLargeur] = useState(0);
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const place = useRef(false);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  const titre = <Stack.Screen options={{ title: 'Galaxie' }} />;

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

  const carte = galaxie(parcours, jourDe(maintenant()));
  const choisie = selection ?? selectionParDefaut(carte);
  const d = detail(carte, choisie, parcours.suivi.plan.objectif);
  const sobre = carte.compagnon.registre === 'sobre';

  return (
    <ScrollView ref={defilement} style={s.page} contentContainerStyle={s.contenu}>
      {titre}
      <Text style={s.texte}>{carte.resume}</Text>

      {d && (
        <View style={s.carte} accessibilityLiveRegion="polite">
          <Text style={s.fort}>{d.titre}</Text>
          <Text style={s.petit}>{d.sousTitre}</Text>
          {d.lignes.map((l, i) => (
            <Text key={i} style={s.texte}>
              {l}
            </Text>
          ))}
        </View>
      )}

      <View
        onLayout={(e) => {
          const { width, y } = e.nativeEvent.layout;
          setLargeur(width);
          // À l'ouverture, amène la planète en cours vers le haut de l'écran.
          if (!place.current && width > 0 && carte.enCours !== null) {
            place.current = true;
            const planete = carte.planetes[carte.enCours];
            if (planete) {
              const cible = y + planete.y * (width / carte.largeur) - 160;
              setTimeout(() => defilement.current?.scrollTo({ y: Math.max(0, cible), animated: false }), 0);
            }
          }
        }}
      >
        {largeur > 0 && <Galaxie carte={carte} largeur={largeur} selection={choisie} choisir={setSelection} />}
      </View>

      <Text style={s.petit}>
        Planète : une étape, allumée quand son jalon est validé. Soleil : une compétence, qui brille quand elle est
        acquise. Le dernier soleil est ton objectif. L’anneau en pointillés marque ta place ;{' '}
        {sobre ? 'le cercle marque la position prévue par le plan.' : 'la silhouette est ton soi idéal.'}
      </Text>
    </ScrollView>
  );
}
