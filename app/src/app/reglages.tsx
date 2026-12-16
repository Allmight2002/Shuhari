import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';
import * as Notifications from 'expo-notifications';
import { enregistrer, ouvrir } from '../actions';
import { Autorisations } from '../composants/Autorisations';
import { Bouton } from '../composants/Bouton';
import { FormulaireReglages } from '../composants/FormulaireReglages';
import { Menu } from '../composants/Menu';
import { MENU } from '../menu';
import { type Parcours, erreursReglages } from '../parcours';
import { effacer } from '../stockage';
import { s } from '../theme';

export default function ReglagesEcran() {
  const router = useRouter();
  const [parcours, setParcours] = useState<Parcours | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (!parcours) return null;
  const erreurs = erreursReglages(parcours.reglages);

  const sauver = async () => {
    setParcours(await enregistrer(parcours));
    setNote('Réglages enregistrés. Les prochains messages sont recalculés.');
  };

  const recommencer = () =>
    Alert.alert('Recommencer le parcours ?', 'Toutes tes séances déclarées seront effacées de ce téléphone.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Recommencer',
        style: 'destructive',
        onPress: () =>
          void (async () => {
            await Notifications.cancelAllScheduledNotificationsAsync();
            await effacer();
            router.replace('/installation');
          })(),
      },
    ]);

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
      <FormulaireReglages valeur={parcours.reglages} onChange={(reglages) => setParcours({ ...parcours, reglages })} />
      {erreurs.map((e) => (
        <Text key={e} style={s.erreur}>
          {e}
        </Text>
      ))}
      <Bouton titre="Enregistrer" desactive={erreurs.length > 0} onPress={() => void sauver()} />
      {note && <Text style={s.texte}>{note}</Text>}
      <Autorisations />
      {MENU.length > 0 && <Text style={s.sous}>Aller à</Text>}
      <Menu />
      <Text style={s.sous}>Parcours</Text>
      <Bouton second titre="Recommencer le parcours" onPress={recommencer} />
    </ScrollView>
  );
}
