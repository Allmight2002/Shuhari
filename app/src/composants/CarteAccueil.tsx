import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { type HabillageCarte, habillageCarte } from '../logique/carteEtBilans';
import { type Galaxie as Carte, type Selection, libelleAstre } from '../logique/galaxie';
import { ESPACE, OPACITES, type Theme, useStyles, useTheme } from '../theme';
import { Galaxie } from './Galaxie';

/** Côté de la zone à toucher de la zone du jour, en points d'écran (section 3 : 64 au moins). */
const CIBLE_DU_JOUR = 72;
/** Une respiration du halo, en millisecondes (section 3 : 2 s). */
const RESPIRATION = 2000;

/**
 * La carte de l'accueil (lot S, docs/spec-simplification.md, section 3) : le dessin de la
 * galaxie qui défile, ouvert sur la zone du jour ; la zone du jour qui brille (halo qui
 * respire tant que la séance attend, immobile ensuite, immobile aussi si le téléphone demande
 * moins d'animations). Rien ne flotte par-dessus la carte : la phrase du compagnon, l'invitation
 * « Touche ta planète » et le point « à savoir » sont dans le bandeau du bas (BandeauCompagnon),
 * depuis le retour du 17 décembre 2026 (bulle coupée sous l'en-tête, étiquette tombée à côté
 * d'une autre planète). Toucher la zone du jour ou un autre astre appelle `toucher`.
 */
export function CarteAccueil({
  carte,
  zone,
  selection,
  toucher,
  pulse,
}: {
  carte: Carte;
  /** La zone du jour (null si la carte n'en a pas). */
  zone: Selection | null;
  /** L'astre dont une feuille est ouverte, pour l'anneau de sélection. */
  selection: Selection | null;
  toucher: (s: Selection) => void;
  pulse: boolean;
}) {
  const st = useStyles(styles);
  const { theme } = useTheme();
  const H = habillageCarte(theme.couleurs);
  const [largeur, setLargeur] = useState(0);
  const [hauteurVue, setHauteurVue] = useState(0);
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const place = useRef(false);
  const respire = useRespiration(pulse);

  const echelle = largeur > 0 ? largeur / carte.largeur : 0;
  const centre = zone ? centreDe(carte, zone, H) : null;

  const halo = centre ? centre.r * echelle + ESPACE.l : 0;

  // À l'ouverture, amène la zone du jour au milieu de la partie visible.
  useEffect(() => {
    if (place.current || !centre || largeur <= 0 || hauteurVue <= 0) return;
    place.current = true;
    const cible = centre.y * echelle - hauteurVue / 2;
    setTimeout(() => defilement.current?.scrollTo({ y: Math.max(0, cible), animated: false }), 0);
  }, [centre, echelle, largeur, hauteurVue]);

  const echelleHalo = respire.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.15] });
  const opaciteHalo = respire.interpolate({ inputRange: [0, 1], outputRange: [OPACITES.halo, OPACITES.halo * 2] });

  return (
    <ScrollView
      ref={defilement}
      style={st.plein}
      contentContainerStyle={st.defilement}
      onLayout={(e) => setHauteurVue(e.nativeEvent.layout.height)}
    >
      <View onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}>
        {largeur > 0 && (
          <View>
            {centre && zone && (
              <Animated.View
                pointerEvents="none"
                style={[
                  st.halo,
                  {
                    left: centre.x * echelle - halo,
                    top: centre.y * echelle - halo,
                    width: 2 * halo,
                    height: 2 * halo,
                    borderRadius: halo,
                    opacity: opaciteHalo,
                    transform: [{ scale: echelleHalo }],
                  },
                ]}
              />
            )}
            <Galaxie carte={carte} largeur={largeur} selection={selection} choisir={toucher} />
            {centre && zone && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${libelleAstre(carte, zone)}. Ouvre la séance du jour.`}
                  onPress={() => toucher(zone)}
                  style={[
                    st.cible,
                    { left: centre.x * echelle - CIBLE_DU_JOUR / 2, top: centre.y * echelle - CIBLE_DU_JOUR / 2 },
                  ]}
                />
              </>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

/** Centre et rayon (en unités de la carte) de l'astre sélectionné. */
function centreDe(carte: Carte, s: Selection, H: HabillageCarte): { x: number; y: number; r: number } | null {
  if (s.type === 'planete') {
    const p = carte.planetes[s.index];
    return p ? { x: p.x, y: p.y, r: H.planete.rayon } : null;
  }
  const so = carte.soleils[s.index];
  return so ? { x: so.x, y: so.y, r: so.objectif ? H.soleil.rayonObjectif : H.soleil.rayon } : null;
}

/** Valeur de 0 à 1 qui va et vient tant que `actif` ; 0,5 fixe sinon ou si le téléphone réduit les animations. */
function useRespiration(actif: boolean): Animated.Value {
  const valeur = useRef(new Animated.Value(0.5)).current;
  const [reduire, setReduire] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduire);
    const abonnement = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduire);
    return () => abonnement.remove();
  }, []);
  useEffect(() => {
    if (!actif || reduire) {
      valeur.setValue(0.5);
      return;
    }
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(valeur, { toValue: 1, duration: RESPIRATION / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(valeur, { toValue: 0, duration: RESPIRATION / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [actif, reduire, valeur]);
  return valeur;
}

const styles = (t: Theme) =>
  StyleSheet.create({
    plein: { flex: 1 },
    defilement: { paddingBottom: ESPACE.xl },
    halo: { position: 'absolute', backgroundColor: t.couleurs.lueur },
    cible: { position: 'absolute', width: CIBLE_DU_JOUR, height: CIBLE_DU_JOUR },
  });
