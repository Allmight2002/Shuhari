import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { type Reglages, jourDe } from '../../../src/index.js';
import { enregistrer } from '../actions';
import { Autorisations } from '../composants/Autorisations';
import { ApercuPlan } from '../composants/ApercuPlan';
import { FigureCompagnon } from '../composants/Compagnon';
import { ChampMotivation, ChampsPlage, ChoixRegistre, ChoixTon } from '../composants/FormulaireReglages';
import { BoutonPrincipal, CarteContexte, CarteOption, Etapes, LienAction, Page, Texte } from '../composants/ui';
import { ouvrirFichierPlan } from '../fichierPlan';
import { maintenant } from '../horloge';
import {
  CHOIX_PARCOURS,
  ETAPES_INSTALLATION,
  LIEN_RESTAURER_INSTALLATION,
  etapePrecedente,
  etapeSuivante,
  legendeEtape,
  libelleBoutonEtape,
  phrasesBienvenue,
  registreDe,
} from '../logique/reglages';
import { NOM_EXEMPLE } from '../moteur';
import { REGLAGES_PAR_DEFAUT, SOURCE_EXEMPLE, type SourcePlan, erreursReglages, nouveauParcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';

/** Taille de la figure : grande à la bienvenue, plus petite aux étapes suivantes (maquette). */
const FIGURE_BIENVENUE = 132;
const FIGURE_ETAPE = 96;

/**
 * Installation (lot V4c, section 10.8, maquette Installation.png ; lot P1, section 8.3) :
 * quatre étapes, une par écran (Ton parcours, Bienvenue, Ton, Moments), sans onglets ni
 * retour à l'écran. Le retour Android ramène à l'étape précédente. Le parcours n'est créé
 * qu'à « Commencer », avec le plan choisi à la première étape.
 */
export default function Installation() {
  const router = useRouter();
  const st = useStyles(styles);
  const [etape, setEtape] = useState(0);
  const [reglages, setReglages] = useState<Reglages>(REGLAGES_PAR_DEFAUT);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  /** Le plan choisi : null tant que rien n'est choisi ; importe dit s'il vient d'un fichier. */
  const [choix, setChoix] = useState<{ source: SourcePlan; importe: boolean } | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [lecture, setLecture] = useState(false);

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
  const source = choix?.source ?? SOURCE_EXEMPLE;
  const apercu = nouveauParcours(reglages, aujourdhui, source);
  const nom = ETAPES_INSTALLATION[etape] ?? 'parcours';
  const derniere = nom === 'moments';
  const changer = (r: Reglages) => {
    setErreur(null);
    setReglages(r);
  };

  const commencer = async () => {
    const r = nouveauParcours(reglages, aujourdhui, source);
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

  const ouvrirPlan = async () => {
    setRefus(null);
    setLecture(true);
    try {
      const l = await ouvrirFichierPlan();
      if (l === null) return;
      if (!l.ok) return setRefus(l.raison);
      setChoix({ source: l.source, importe: true });
    } finally {
      setLecture(false);
    }
  };
  const prendreExemple = () => {
    setRefus(null);
    setChoix({ source: SOURCE_EXEMPLE, importe: false });
  };
  const planImporte = choix?.importe === true;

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
            titre={libelleBoutonEtape(etape, planImporte)}
            desactive={
              (nom === 'parcours' && choix === null) || (derniere && (!apercu.ok || erreursReglages(reglages).length > 0))
            }
            occupe={occupe}
            onPress={continuer}
          />
        </View>
      }
    >
      <Etapes total={ETAPES_INSTALLATION.length} courante={etape + 1} legende={legendeEtape(etape)} />

      {nom === 'parcours' && (
        <>
          <View style={st.centre}>
            <FigureCompagnon palier={1} registre={registreDe(reglages)} taille={FIGURE_ETAPE} />
            <Texte variante="titreEcran" centre accessibilityRole="header">
              Ton parcours
            </Texte>
          </View>
          {planImporte && choix ? (
            <>
              <ApercuPlan source={choix.source} aujourdhui={aujourdhui} />
              <LienAction titre={CHOIX_PARCOURS.autreFichier} onPress={() => void ouvrirPlan()} centre />
            </>
          ) : (
            <View style={st.bloc}>
              <CarteOption
                titre={CHOIX_PARCOURS.importer.titre}
                effet={CHOIX_PARCOURS.importer.effet}
                desactive={lecture}
                onPress={() => void ouvrirPlan()}
              />
              <CarteOption
                titre={CHOIX_PARCOURS.exemple.titre}
                effet={NOM_EXEMPLE}
                selectionne={choix !== null}
                onPress={prendreExemple}
              />
            </View>
          )}
          {refus && <CarteContexte surtitre="Plan refusé" puce="alerte" phrase={refus} />}
          {/* Lot C (choix A8 n° 1) : restauration discrète, pour qui change de téléphone. */}
          <LienAction titre={LIEN_RESTAURER_INSTALLATION} onPress={() => router.push('/sauvegarde')} navigation centre />
        </>
      )}

      {nom === 'bienvenue' && (
        <View style={st.centre}>
          <FigureCompagnon palier={1} registre={registreDe(reglages)} taille={FIGURE_BIENVENUE} />
          <Texte variante="titreEcran" centre accessibilityRole="header">
            {source.plan.objectif}
          </Texte>
          {phrasesBienvenue(source.plan, apercu.ok ? apercu.valeur.suivi.plan.date_cible : null, aujourdhui).map((p) => (
            <Texte key={p} centre>
              {p}
            </Texte>
          ))}
          <Texte variante="secondaire" centre>
            Ton soi idéal suit le plan au rythme prévu. Tu avances avec lui.
          </Texte>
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
