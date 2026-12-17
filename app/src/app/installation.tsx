import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { type Reglages, jourDe } from '../../../src/index.js';
import { enregistrer } from '../actions';
import { Autorisations } from '../composants/Autorisations';
import { FigureCompagnon } from '../composants/Compagnon';
import { ChampMotivation, ChampsPlage, ChoixRegistre, ChoixTon } from '../composants/FormulaireReglages';
import { BoutonPrincipal, Etapes, LienAction, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import {
  ETAPES_INSTALLATION,
  LIEN_RESTAURER_INSTALLATION,
  etapePrecedente,
  etapeSuivante,
  legendeEtape,
  libelleBoutonEtape,
  phrasesBienvenue,
  registreDe,
} from '../logique/reglages';
import { PLAN } from '../moteur';
import { REGLAGES_PAR_DEFAUT, erreursReglages, nouveauParcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';

/** Taille de la figure : grande à la bienvenue, plus petite aux étapes suivantes (maquette). */
const FIGURE_BIENVENUE = 132;
const FIGURE_ETAPE = 96;

/**
 * Installation (lot V4c, section 10.8, maquette Installation.png) : trois étapes, une par
 * écran (Bienvenue, Ton, Moments), sans onglets ni retour à l'écran. Le retour Android
 * ramène à l'étape précédente. Le parcours n'est créé qu'à « Commencer ».
 */
export default function Installation() {
  const router = useRouter();
  const st = useStyles(styles);
  const [etape, setEtape] = useState(0);
  const [reglages, setReglages] = useState<Reglages>(REGLAGES_PAR_DEFAUT);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
        const precedente = etapePrecedente(etape);
        if (precedente === null) return false;
        setEtape(precedente);
        return true;
      });
      return () => abonnement.remove();
    }, [etape]),
  );

  const aujourdhui = jourDe(maintenant());
  const apercu = nouveauParcours(reglages, aujourdhui);
  const nom = ETAPES_INSTALLATION[etape] ?? 'bienvenue';
  const derniere = nom === 'moments';
  const changer = (r: Reglages) => {
    setErreur(null);
    setReglages(r);
  };

  const commencer = async () => {
    const r = nouveauParcours(reglages, aujourdhui);
    if (!r.ok) return setErreur(r.erreur);
    setOccupe(true);
    try {
      await enregistrer(r.valeur);
      router.replace('/');
    } catch {
      setErreur('Le parcours n’a pas pu être enregistré. Réessaie.');
    } finally {
      setOccupe(false);
    }
  };

  const continuer = () => (derniere ? void commencer() : setEtape(etapeSuivante(etape)));

  return (
    <Page
      pied={
        <View style={st.pied}>
          {erreur && (
            <Texte variante="secondaire" couleur="alerte" accessibilityLiveRegion="polite">
              {erreur}
            </Texte>
          )}
          <BoutonPrincipal
            titre={libelleBoutonEtape(etape)}
            desactive={derniere && (!apercu.ok || erreursReglages(reglages).length > 0)}
            occupe={occupe}
            onPress={continuer}
          />
        </View>
      }
    >
      <Etapes total={ETAPES_INSTALLATION.length} courante={etape + 1} legende={legendeEtape(etape)} />

      {nom === 'bienvenue' && (
        <View style={st.centre}>
          <FigureCompagnon palier={1} registre={registreDe(reglages)} taille={FIGURE_BIENVENUE} />
          <Texte variante="titreEcran" centre accessibilityRole="header">
            {PLAN.objectif}
          </Texte>
          {phrasesBienvenue(PLAN, apercu.ok ? apercu.valeur.suivi.plan.date_cible : null, aujourdhui).map((p) => (
            <Texte key={p} centre>
              {p}
            </Texte>
          ))}
          <Texte variante="secondaire" centre>
            Ton soi idéal suit le plan au rythme prévu. Tu avances avec lui.
          </Texte>
          {/* Lot C (choix A8 n° 1) : restauration discrète, pour qui change de téléphone. */}
          <LienAction titre={LIEN_RESTAURER_INSTALLATION} onPress={() => router.push('/sauvegarde')} navigation centre />
        </View>
      )}

      {nom === 'ton' && (
        <>
          <View style={st.centre}>
            <FigureCompagnon palier={1} registre={registreDe(reglages)} taille={FIGURE_ETAPE} />
            <Texte variante="titreEcran" centre accessibilityRole="header">
              Comment veux-tu que je te parle ?
            </Texte>
          </View>
          <ChoixTon valeur={reglages} onChange={changer} />
          <View style={st.bloc}>
            <Texte variante="surtitre">Ton compagnon</Texte>
            <ChoixRegistre valeur={reglages} onChange={changer} />
          </View>
          <Texte variante="secondaire" centre>
            Tu pourras changer dans les réglages.
          </Texte>
          <ChampMotivation valeur={reglages} onChange={changer} repliee />
        </>
      )}

      {nom === 'moments' && (
        <>
          <Texte variante="titreEcran" accessibilityRole="header">
            Quand veux-tu mes messages ?
          </Texte>
          <ChampsPlage valeur={reglages} onChange={changer} />
          <View style={st.bloc}>
            <Texte variante="surtitre">Pour recevoir les messages</Texte>
            <Autorisations />
          </View>
        </>
      )}
    </Page>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    centre: { alignItems: 'center', gap: ESPACE.m },
    bloc: { gap: ESPACE.s },
    pied: { gap: ESPACE.xs },
  });
