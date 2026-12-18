import * as Notifications from 'expo-notifications';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { type DateJour, heureDe, jourDe } from '../../../src/index.js';
import { afficherParcours, lireMesParcours, type MesParcours, ouvrir, repondreQuestion, traiterReponse } from '../actions';
import { pastilles } from '../logique/mesParcours';
import { IndicateurEnergie } from '../composants/Rappels';
import { type Humeur, humeurVide, indicateur, scoreDuJour } from '../logique/humeur';
import { VUES_UNE_FOIS, lignesRappels, questionOuverte } from '../logique/rappels';
import { dues } from '../logique/revision';
import { profilDe, salutation } from '../profil';
import { ajouterVues, lireHumeur, lireVues } from '../stockage';
import { useOuvertureDepuisNotification } from '../ouvertureNotification';
import { BandeauCompagnon } from '../composants/BandeauCompagnon';
import { CarteAccueil } from '../composants/CarteAccueil';
import { FeuilleAstre } from '../composants/FeuilleAstre';
import { FeuilleDuJour } from '../composants/FeuilleDuJour';
import { BoutonRond, Chargement, Page, Progression, Texte } from '../composants/ui';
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
import { clePause, repriseAMontrer } from '../logique/reprise';
import { lireReprisesVues, noterRepriseVue } from '../reprise';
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
  /** Lot N : réponses du jour et lignes « une fois » déjà montrées. */
  const [humeur, setHumeur] = useState<Humeur>(humeurVide());
  const [vues, setVues] = useState<string[]>([]);
  /** Lot R3 : les parcours en cours, pour les pastilles et la redirection. */
  const [mes, setMes] = useState<MesParcours | null>(null);

  const charger = useCallback(async () => {
    // ouvrir() note d'abord les questions parties : l'humeur se lit après.
    const p = await ouvrir();
    const [r, h, v, m] = await Promise.all([lireJourReporte(), lireHumeur(), lireVues(), lireMesParcours()]);
    setMes(m);
    setReporte(r);
    setHumeur(h);
    setVues(v);
    setParcours(p);
    // Lot J3 : après une pause, l'écran « On reprend », une fois par pause.
    if (p && repriseAMontrer(p, jourDe(maintenant()), await lireReprisesVues())) {
      await noterRepriseVue(clePause(p));
      router.push('/reprise');
    }
  }, [router]);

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
  // Lot R3 : sans parcours en cours mais avec des parcours passés, on va à « Mes parcours ».
  if (parcours === null) return <Redirect href={mes && mes.index.parcours.length > 0 ? '/mes-parcours' : '/installation'} />;

  const aujourdhui = jourDe(maintenant());
  const vue = vueDuJour(parcours, aujourdhui);
  const carte = galaxie(parcours, aujourdhui);
  const zone = zoneDuJour(carte, parcours, aujourdhui);
  const etat = etatDuJour(parcours, aujourdhui, reporte);
  const ind = indices(etat, carte.compagnon.registre === 'sobre');
  const aSavoir = lignesASavoir(parcours, aujourdhui);
  const c = compteur(vue);
  const duJour = ouverte !== null && memeZone(ouverte, zone);
  const lesPastilles = mes ? pastilles(mes.enCours.map((x) => ({ id: x.entree.id, parcours: x.parcours })), mes.index.affiche, aujourdhui) : [];
  const changerDeCarte = async (id: string) => {
    setOuverte(null);
    await afficherParcours(id);
    await charger();
  };

  // Lot N (docs/spec-notifications.md, sections 4.7 et 7).
  const instant = maintenant();
  const profil = profilDe(parcours);
  const contexte = { parcours, humeur, reporte, maintenant: instant };
  const score = scoreDuJour(humeur, parcours.suivi, aujourdhui, reporte, profil.questions);
  const energie = indicateur(score);
  const question = questionOuverte(contexte);
  const lignes = [...aSavoir, ...lignesRappels(contexte, aujourdhui, vues, vues.includes('migration-heure-seance'))].slice(0, 2);
  const fermerFeuille = () => {
    setOuverte(null);
    const montrees = lignes.map((l) => l.id).filter((id) => id === VUES_UNE_FOIS.heure || id === VUES_UNE_FOIS.prenom);
    if (duJour && montrees.length > 0) void ajouterVues(montrees).then(setVues);
  };

  return (
    <Page
      sansDefilement
      pied={
        <BandeauCompagnon
          texte={bulleCompagnon(vue.situation, geste)}
          appel={ind.etiquette}
          aSavoir={lignes.length > 0 || question !== null}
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
            <View style={st.salut}>
              <Texte variante="secondaire" couleur="texte">
                {salutation(profil, heureDe(instant))}
              </Texte>
              {energie && <IndicateurEnergie indicateur={energie} />}
            </View>
            <Progression valeur={c.valeur} max={c.max} legende={c.legende} legendeDessus />
            {lesPastilles.length > 0 && (
              <View style={st.pastilles} accessibilityRole="tablist">
                {lesPastilles.map((x) => (
                  <Pressable
                    key={x.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: x.affichee }}
                    accessibilityLabel={`${x.libelle}, ${x.progression}${x.attend ? ', une séance t’attend aujourd’hui' : ''}`}
                    onPress={() => !x.affichee && void changerDeCarte(x.id)}
                    hitSlop={{ top: 6, bottom: 6 }}
                    style={[st.pastille, x.affichee && st.pastilleChoisie]}
                  >
                    {x.attend && <View style={st.attend} />}
                    <Texte variante="secondaire" couleur={x.affichee ? 'texte' : 'texteDoux'}>
                      {x.libelle}
                    </Texte>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          <BoutonRond icone="menu" libelle="Menu" onPress={() => router.push('/menu')} />
        </View>
      }
    >
      {/* La clé remet la carte et la feuille à zéro quand on passe à l'autre parcours. */}
      <CarteAccueil
        key={`carte-${parcours.id ?? ''}`}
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
        key={`feuille-${parcours.id ?? ''}`}
        ouverte={duJour}
        fermer={fermerFeuille}
        contenu={feuilleDuJour(parcours, vue, aujourdhui)}
        aSavoir={lignes}
        question={question}
        repondre={(q, r) => void repondreQuestion(q.jour, q.moment, r).then(setHumeur)}
        duree={vue.prochaineSeance?.duree ?? null}
        niveau={score.niveau}
        revisionsDues={dues(parcours, aujourdhui).length > 0}
        fait={(p) => {
          setParcours(p);
          setGeste('fait');
          fermerFeuille();
        }}
        reporte={() => {
          setReporte(aujourdhui);
          void reporterAu(aujourdhui);
          setGeste('reporte');
          fermerFeuille();
        }}
      />
      <FeuilleAstre
        contenu={ouverte && !duJour ? feuilleAstre(carte, ouverte, parcours.suivi.plan.objectif) : null}
        fermer={() => setOuverte(null)}
      />
    </Page>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.xs },
    pastille: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: ESPACE.xxs,
      paddingHorizontal: ESPACE.s,
      minHeight: 32,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: t.couleurs.bord,
    },
    pastilleChoisie: { borderColor: t.couleurs.accent },
    attend: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.couleurs.lueur },
    entete: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m, minHeight: MESURES.entete, paddingLeft: ESPACE.s },
    compteur: { flex: 1, gap: ESPACE.xxs },
    salut: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s, flexWrap: 'wrap' },
  });
