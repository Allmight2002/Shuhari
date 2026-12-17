import * as Notifications from 'expo-notifications';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { type DateJour, jourDe } from '../../../src/index.js';
import { ouvrir, traiterReponse } from '../actions';
import { useOuvertureDepuisNotification } from '../ouvertureNotification';
import { BandeauCompagnon } from '../composants/BandeauCompagnon';
import { CarteAccueil } from '../composants/CarteAccueil';
import { FeuilleAstre } from '../composants/FeuilleAstre';
import { FeuilleDuJour } from '../composants/FeuilleDuJour';
import { BoutonRond, Chargement, Page, Progression } from '../composants/ui';
import { maintenant } from '../horloge';
import { lireJourReporte, reporterAu } from '../jourReporte';
import {
  bulleCompagnon,
  compteur,
  etatDuJour,
  feuilleAstre,
  feuilleDuJour,
  type Geste,
  indices,
  lignesASavoir,
  memeZone,
  zoneDuJour,
} from '../logique/accueil';
import { galaxie, type Selection } from '../logique/galaxie';
import { type Parcours, vueDuJour } from '../parcours';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';

/**
 * L'accueil (lot S, docs/spec-simplification.md) : la carte, et rien d'autre qu'un compteur et
 * le bouton du menu. La zone du jour brille ; la toucher ouvre la feuille du jour (« C'est
 * fait », « Pas aujourd'hui »), toucher un autre astre ouvre sa feuille. Ce qu'il faut montrer
 * vient de logique/accueil.ts.
 */
export default function Accueil() {
  const router = useRouter();
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [reporte, setReporte] = useState<DateJour | null>(null);
  const [ouverte, setOuverte] = useState<Selection | null>(null);
  const [geste, setGeste] = useState<Geste>(null);

  const charger = useCallback(async () => {
    const [p, r] = await Promise.all([ouvrir(), lireJourReporte()]);
    setReporte(r);
    setParcours(p);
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

  // Toucher une notification de révision ouvre l'écran de révision.
  useOuvertureDepuisNotification();

  if (parcours === undefined) return <Chargement />;
  if (parcours === null) return <Redirect href="/installation" />;

  const aujourdhui = jourDe(maintenant());
  const vue = vueDuJour(parcours, aujourdhui);
  const carte = galaxie(parcours, aujourdhui);
  const zone = zoneDuJour(carte, parcours, aujourdhui);
  const etat = etatDuJour(parcours, aujourdhui, reporte);
  const ind = indices(etat, carte.compagnon.registre === 'sobre');
  const aSavoir = lignesASavoir(parcours, aujourdhui);
  const c = compteur(vue);
  const duJour = ouverte !== null && memeZone(ouverte, zone);

  return (
    <Page
      sansDefilement
      pied={
        <BandeauCompagnon
          texte={bulleCompagnon(vue.situation, geste)}
          appel={ind.etiquette}
          aSavoir={aSavoir.length > 0}
          ouvrir={() => {
            if (!zone) return;
            setGeste(null);
            setOuverte(zone);
          }}
          palier={carte.compagnon.palier}
          registre={carte.compagnon.registre}
          compagnon={carte.compagnon.compagnon}
        />
      }
      entete={
        <View style={st.entete}>
          <View style={st.compteur}>
            <Progression valeur={c.valeur} max={c.max} legende={c.legende} legendeDessus />
          </View>
          <BoutonRond icone="menu" libelle="Menu" onPress={() => router.push('/menu')} />
        </View>
      }
    >
      <CarteAccueil
        carte={carte}
        zone={zone}
        selection={ouverte}
        toucher={(s) => {
          setGeste(null);
          setOuverte(s);
        }}
        pulse={ind.pulse}
      />

      <FeuilleDuJour
        ouverte={duJour}
        fermer={() => setOuverte(null)}
        contenu={feuilleDuJour(parcours, vue, aujourdhui)}
        aSavoir={aSavoir}
        fait={(p) => {
          setParcours(p);
          setGeste('fait');
          setOuverte(null);
        }}
        reporte={() => {
          setReporte(aujourdhui);
          void reporterAu(aujourdhui);
          setGeste('reporte');
          setOuverte(null);
        }}
      />
      <FeuilleAstre
        contenu={ouverte && !duJour ? feuilleAstre(carte, ouverte, parcours.suivi.plan.objectif) : null}
        fermer={() => setOuverte(null)}
      />
    </Page>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    entete: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m, minHeight: MESURES.entete, paddingLeft: ESPACE.s },
    compteur: { flex: 1 },
  });
