import * as Notifications from 'expo-notifications';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../../src/index.js';
import { ouvrir, traiterReponse } from '../../actions';
import { CARTES } from '../../cartes';
import { useOuvertureDepuisNotification } from '../../cartes/Revision';
import { Compagnon } from '../../composants/Compagnon';
import { BoutonRond, Chargement, Page, Texte } from '../../composants/ui';
import { maintenant } from '../../horloge';
import { capitale, choisirCartes, disposition, jourEnLong } from '../../logique/aujourdhui';
import { type Parcours, vueDuJour } from '../../parcours';
import { ESPACE, MESURES, type Theme, useStyles } from '../../theme';

/**
 * Aujourd'hui (section 10.1), de haut en bas et rien d'autre : la date et le bouton
 * Réglages, le compagnon, au plus une carte de contexte, la carte principale, au plus deux
 * pastilles. Le choix des cartes vient de logique/aujourdhui.ts (choisirCartes).
 */
export default function Aujourdhui() {
  const router = useRouter();
  const st = useStyles(styles);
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

  // Toucher une notification de révision ouvre l'écran de révision, pastille affichée ou non.
  useOuvertureDepuisNotification();

  if (parcours === undefined) return <Chargement />;
  if (parcours === null) return <Redirect href="/installation" />;

  const aujourdhui = jourDe(maintenant());
  const vue = vueDuJour(parcours, aujourdhui);
  const choix = choisirCartes(CARTES, parcours, aujourdhui);
  const props = { vue, parcours, aujourdhui, changer: setParcours };
  const Contexte = choix.contexte?.Composant;
  const Principale = choix.principale?.Composant;

  return (
    <Page
      sansBas
      entete={
        <View style={st.entete}>
          <Texte variante="secondaire" style={st.date}>
            {capitale(jourEnLong(aujourdhui))}
          </Texte>
          <BoutonRond icone="reglages" libelle="Réglages" onPress={() => router.push('/reglages')} />
        </View>
      }
    >
      <Compagnon vue={vue} parcours={parcours} disposition={disposition(choix)} />
      {Contexte && <Contexte {...props} />}
      {Principale && <Principale {...props} />}
      {choix.pastilles.length > 0 && (
        <View style={st.pastilles}>
          {choix.pastilles.map(({ id, Composant }) => (
            <Composant key={id} {...props} />
          ))}
        </View>
      )}
    </Page>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    // L'en-tête de Page a une marge de 12 : la date reprend la marge d'écran de 24.
    entete: { flexDirection: 'row', alignItems: 'center', minHeight: MESURES.entete },
    date: { flex: 1, paddingHorizontal: ESPACE.s },
    pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.xs },
  });
