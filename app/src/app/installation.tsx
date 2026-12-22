import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { type Reglages, jourDe } from '../../../src/index.js';
import { enregistrer, rangerLectures } from '../actions';
import { VUES_UNE_FOIS } from '../logique/rappels';
import type { ContexteParcours } from '../logique/plan-genere';
import { ajouterVues } from '../stockage';
import { Autorisations } from '../composants/Autorisations';
import { ApercuPlan } from '../composants/ApercuPlan';
import { ModifierAvantAdoption } from '../composants/EditeurPlan';
import { FigureCompagnon } from '../composants/Compagnon';
import { ChampMotivation, ChampsPlage, ChoixCompagnon, ChoixTon } from '../composants/FormulaireReglages';
import { ChampHeureSeance, ChampPrenom } from '../composants/Rappels';
import { avecPrenom, erreurPrenom, profilParDefaut } from '../profil';
import { BoutonPrincipal, CarteContexte, CarteOption, Etapes, LienAction, Page, Texte } from '../composants/ui';
import {
  type CompagnonChoisi,
  EXPLICATION_COMPAGNON,
  compagnonParDefaut,
  erreurNom,
  nomRetenu,
} from '../compagnon-choisi';
import { ouvrirFichierPlan } from '../fichierPlan';
import { chercherLecturesEnLigne, creationDisponible, reprendreContexte, reprendrePlanCree } from '../planIA';
import { completerSavoirsEnLigne } from '../savoirs';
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
import { personnage } from '../univers';

/** Taille de la figure : grande à la bienvenue, plus petite aux étapes suivantes (maquette). */
const FIGURE_BIENVENUE = 132;
const FIGURE_ETAPE = 96;

/**
 * Installation (lot V4c, section 10.8, maquette Installation.png ; lot P1, section 8.3) :
 * cinq étapes, une par écran (Ton parcours, Bienvenue, Ton compagnon, Ton, Moments), sans onglets ni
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
  /** Le plan choisi : null tant que rien n'est choisi ; importe dit s'il vient d'un fichier ou de l'IA (ia). */
  const [choix, setChoix] = useState<{ source: SourcePlan; importe: boolean; ia?: boolean; contexte?: ContexteParcours } | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [lecture, setLecture] = useState(false);
  /** Lot U2 : le compagnon choisi et le nom tel qu'il est tapé, prérempli avec le nom par défaut. */
  const [compagnon, setCompagnon] = useState<CompagnonChoisi>(compagnonParDefaut());
  const [nom, setNom] = useState(compagnonParDefaut().nom);
  /** Lot N : le prénom, facultatif. */
  const [prenom, setPrenom] = useState('');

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

  // Lot 3 : retour de « Créer mon plan » avec le plan retenu.
  useFocusEffect(
    useCallback(() => {
      const cree = reprendrePlanCree();
      const contexte = reprendreContexte();
      if (cree) {
        setRefus(null);
        setChoix({ source: cree, importe: true, ia: true, contexte });
        // Lot M : le « pourquoi » du diagnostic devient la motivation du parcours (modifiable à l'étape Ton).
        if (contexte.motivation) setReglages((r) => ({ ...r, motivation: contexte.motivation }));
      }
    }, []),
  );

  const aujourdhui = jourDe(maintenant());
  const source = choix?.source ?? SOURCE_EXEMPLE;
  const apercu = nouveauParcours(reglages, aujourdhui, source);
  const etapeNom = ETAPES_INSTALLATION[etape] ?? 'parcours';
  const derniere = etapeNom === 'moments';
  const changer = (r: Reglages) => {
    setErreur(null);
    setReglages(r);
  };

  const choisi: CompagnonChoisi = { personnage: compagnon.personnage, nom: nomRetenu(nom, compagnon.personnage) };

  const commencer = async () => {
    const r = nouveauParcours(reglages, aujourdhui, source);
    if (!r.ok) return setErreur(r.erreur);
    setOccupe(true);
    try {
      const p = await enregistrer({ ...r.valeur, compagnon: choisi, profil: avecPrenom(profilParDefaut(), prenom) }, {
        ...(choix?.contexte?.niveau ? { niveau: choix.contexte.niveau } : {}),
        ...(choix?.contexte?.niveauVise ? { niveauVise: choix.contexte.niveauVise } : {}),
        ...(choix?.contexte?.echeance ? { echeance: choix.contexte.echeance } : {}),
      });
      // Lot R2 : un plan écrit par l'IA cherche ses lectures, puis ses faits et ses mots, en arrière-plan.
      if (choix?.ia && p.id) {
        const id = p.id;
        void chercherLecturesEnLigne(p.suivi.plan, choix.contexte?.niveau).then((l) => (l ? rangerLectures(id, l) : null));
        void completerSavoirsEnLigne(id, choix.contexte?.niveau);
      }
      // Le prénom vient d'être demandé : la ligne « Comment veux-tu que je t'appelle ? » ne revient pas.
      await ajouterVues([VUES_UNE_FOIS.prenom]);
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
              (etapeNom === 'parcours' && choix === null) ||
              (etapeNom === 'compagnon' && erreurNom(nom) !== null) ||
              (etapeNom === 'bienvenue' && erreurPrenom(prenom) !== null) ||
              (derniere && (!apercu.ok || erreursReglages(reglages).length > 0))
            }
            occupe={occupe}
            onPress={continuer}
          />
        </View>
      }
    >
      <Etapes total={ETAPES_INSTALLATION.length} courante={etape + 1} legende={legendeEtape(etape)} />

      {etapeNom === 'parcours' && (
        <>
          <View style={st.centre}>
            <FigureCompagnon palier={1} registre={registreDe(reglages)} compagnon={choisi} taille={FIGURE_ETAPE} />
            <Texte variante="titreEcran" centre accessibilityRole="header">
              Ton parcours
            </Texte>
          </View>
          {planImporte && choix ? (
            <>
              <ApercuPlan source={choix.source} aujourdhui={aujourdhui} />
              {/* Lot J9 : modifier le plan avant de le commencer. */}
              <ModifierAvantAdoption source={choix.source} onChange={(source) => setChoix({ ...choix, source })} />
              {choix.ia ? (
                <LienAction titre={CHOIX_PARCOURS.autrePlanIA} onPress={() => router.push('/creer-plan')} centre />
              ) : (
                <LienAction titre={CHOIX_PARCOURS.autreFichier} onPress={() => void ouvrirPlan()} centre />
              )}
            </>
          ) : (
            <View style={st.bloc}>
              {creationDisponible() && (
                <CarteOption
                  titre={CHOIX_PARCOURS.creer.titre}
                  effet={CHOIX_PARCOURS.creer.effet}
                  desactive={lecture}
                  onPress={() => router.push('/creer-plan')}
                />
              )}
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

      {etapeNom === 'bienvenue' && (
        <View style={st.centre}>
          <FigureCompagnon palier={1} registre={registreDe(reglages)} compagnon={choisi} taille={FIGURE_BIENVENUE} />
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
          <View style={st.champ}>
            <ChampPrenom valeur={prenom} onChange={setPrenom} />
          </View>
        </View>
      )}

      {etapeNom === 'compagnon' && (
        <>
          <View style={st.centre}>
            <FigureCompagnon palier={1} registre={registreDe(reglages)} compagnon={choisi} taille={FIGURE_ETAPE} />
            <Texte variante="titreEcran" centre accessibilityRole="header">
              Ton compagnon
            </Texte>
            <Texte centre>{EXPLICATION_COMPAGNON}</Texte>
          </View>
          <ChoixCompagnon
            valeur={reglages}
            compagnon={compagnon}
            nom={nom}
            onChange={(r, c) => {
              changer(r);
              // Le nom suit le personnage, sauf si l'utilisateur en a tapé un autre.
              if (nom.trim() === '' || nom.trim() === personnage(compagnon.personnage).nomParDefaut) setNom(c.nom);
              setCompagnon(c);
            }}
            onNom={setNom}
          />
          <Texte variante="secondaire" centre>
            Tu pourras changer dans les réglages.
          </Texte>
        </>
      )}

      {etapeNom === 'ton' && (
        <>
          <View style={st.centre}>
            <FigureCompagnon palier={1} registre={registreDe(reglages)} compagnon={choisi} taille={FIGURE_ETAPE} />
            <Texte variante="titreEcran" centre accessibilityRole="header">
              Comment veux-tu que je te parle ?
            </Texte>
          </View>
          <ChoixTon valeur={reglages} onChange={changer} />
          <Texte variante="secondaire" centre>
            Tu pourras changer dans les réglages.
          </Texte>
          <ChampMotivation valeur={reglages} onChange={changer} repliee />
        </>
      )}

      {etapeNom === 'moments' && (
        <>
          <Texte variante="titreEcran" accessibilityRole="header">
            Quand veux-tu mes messages ?
          </Texte>
          <ChampHeureSeance valeur={reglages} onChange={changer} />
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
    champ: { alignSelf: 'stretch' },
  });
