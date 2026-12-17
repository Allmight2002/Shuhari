import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';
import { ESPACE, MESURES, type Theme, useStyles, useTheme } from '../theme';
import { Icone, LienAction, Texte } from './ui';

/**
 * Les trois réglages dont dépendent les messages (lot V4c, sections 10.8 et 10.9) : une
 * ligne chacun, avec son état et un bouton. Le prototype l'a montré sur un téléphone
 * Xiaomi : sans « Batterie : aucune restriction », une notification programmée peut ne
 * jamais partir quand l'application est fermée.
 */

type Etat = 'inconnu' | 'accorde' | 'a_autoriser' | 'inutile';

const ETATS: Record<Etat, string> = {
  inconnu: 'Vérification…',
  accorde: 'Autorisées',
  a_autoriser: 'À autoriser',
  inutile: 'Pas nécessaire sur ce téléphone',
};

export function Autorisations() {
  const st = useStyles(styles);
  const [notifs, setNotifs] = useState<Etat>('inconnu');
  const [exact, setExact] = useState<Etat>('inconnu');

  const lire = useCallback(async () => {
    setNotifs((await Notifications.getPermissionsAsync()).granted ? 'accorde' : 'a_autoriser');
    try {
      setExact((await Notifications.getExactAlarmPermissionsAsync()).granted ? 'accorde' : 'a_autoriser');
    } catch {
      setExact('inutile');
    }
  }, []);

  useEffect(() => {
    void lire();
    const a = AppState.addEventListener('change', (e) => e === 'active' && void lire());
    return () => a.remove();
  }, [lire]);

  return (
    <View style={st.liste}>
      <Ligne
        titre="Notifications"
        etat={notifs}
        action="Autoriser"
        onPress={() => void Notifications.requestPermissionsAsync().then(lire)}
      />
      {/* Sur iPhone, l'heure exacte et la batterie ne se règlent pas : seule la première ligne compte. */}
      {Platform.OS !== 'ios' && (
        <>
          <Ligne
            titre="Heure exacte"
            etat={exact}
            action="Autoriser"
            onPress={() => void Notifications.requestExactAlarmPermissionsAsync().then(lire).catch(lire)}
          />
          <Ligne
            titre="Batterie sans restriction"
            detail="Touche « Batterie », puis « Aucune restriction »."
            action="Ouvrir"
            icone
            onPress={() => void Linking.openSettings()}
          />
          <Texte variante="secondaire">
            Sur certains téléphones, désactive aussi la mise en pause des applications peu utilisées.
          </Texte>
        </>
      )}
    </View>
  );
}

/** Une autorisation : son nom, son état (ou une précision), et son bouton tant qu'elle manque. */
function Ligne({
  titre,
  etat,
  detail,
  action,
  icone,
  onPress,
}: {
  titre: string;
  etat?: Etat;
  detail?: string;
  action: string;
  icone?: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const st = useStyles(styles);
  const faite = etat === 'accorde' || etat === 'inutile';
  return (
    <View style={st.ligne}>
      <View style={st.textes}>
        <Texte>{titre}</Texte>
        <Texte variante="secondaire">{etat ? ETATS[etat] : detail}</Texte>
      </View>
      {faite ? (
        <View style={st.fait} accessible accessibilityLabel={`${titre} : ${ETATS[etat]}`}>
          <Icone nom="valide" taille={MESURES.icone} couleur={theme.couleurs.accent} />
        </View>
      ) : (
        <LienAction
          titre={action}
          icone={icone ? 'ressource' : undefined}
          navigation={icone}
          desactive={etat === 'inconnu'}
          onPress={onPress}
        />
      )}
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    liste: { gap: ESPACE.s },
    ligne: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: ESPACE.m,
      paddingVertical: ESPACE.xs,
      borderBottomWidth: MESURES.trait,
      borderBottomColor: t.couleurs.bord,
    },
    textes: { flex: 1, gap: ESPACE.xxs },
    fait: { minWidth: MESURES.toucher, minHeight: MESURES.toucher, alignItems: 'center', justifyContent: 'center' },
  });
