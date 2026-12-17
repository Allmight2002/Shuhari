import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { MESURES, OPACITES, type Theme, useStyles, useTheme } from '../../theme';
import { Icone, type NomIcone } from './Icones';
import { Texte } from './Texte';

interface ProprietesBouton {
  titre: string;
  onPress: () => void;
  /** Indisponible : opacité 0,4, ne réagit plus. */
  desactive?: boolean;
  /** Pleine largeur (par défaut) ou à la taille du texte. */
  pleineLargeur?: boolean;
  accessibilityHint?: string;
}

/** Le bouton principal d'un écran (section 7) : un seul par écran (section 2). */
export function BoutonPrincipal({
  titre,
  onPress,
  desactive,
  occupe,
  pleineLargeur = true,
  accessibilityHint,
}: ProprietesBouton & { /** Occupé : un indicateur remplace le texte, la largeur ne change pas. */ occupe?: boolean }) {
  const { theme } = useTheme();
  const st = useStyles(styles);
  const inactif = Boolean(desactive || occupe);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titre}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactif, busy: Boolean(occupe) }}
      disabled={inactif}
      onPress={onPress}
      style={({ pressed }) => [
        st.pilule,
        st.principal,
        !pleineLargeur && st.ajuste,
        pressed && st.presse,
        desactive && st.indisponible,
      ]}
    >
      {/* Le texte reste en place, invisible, pour garder la largeur pendant l'attente. */}
      <Texte variante="bouton" couleur="surAccent" centre style={occupe ? st.cache : undefined}>
        {titre}
      </Texte>
      {occupe && (
        <View style={st.indicateur}>
          <ActivityIndicator color={theme.couleurs.surAccent} />
        </View>
      )}
    </Pressable>
  );
}

/** Bouton secondaire (section 7) : contour, sans fond. */
export function BoutonSecondaire({ titre, onPress, desactive, pleineLargeur = true, accessibilityHint }: ProprietesBouton) {
  const st = useStyles(styles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(desactive) }}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [st.pilule, st.secondaire, !pleineLargeur && st.ajuste, pressed && st.presse, desactive && st.indisponible]}
    >
      <Texte variante="bouton" centre>
        {titre}
      </Texte>
    </Pressable>
  );
}

/**
 * Lien d'action (section 7) : texte en `accent`, zone de 44 de haut, sans soulignement.
 * `navigation` : rôle « lien » (ouvre un écran ou une ressource) au lieu de « bouton ».
 * `discret` : en `texteDoux` (par exemple « Plus tard »).
 */
export function LienAction({
  titre,
  onPress,
  navigation,
  discret,
  desactive,
  icone,
  centre,
}: {
  titre: string;
  onPress: () => void;
  navigation?: boolean;
  discret?: boolean;
  desactive?: boolean;
  icone?: NomIcone;
  centre?: boolean;
}) {
  const { theme } = useTheme();
  const st = useStyles(styles);
  return (
    <Pressable
      accessibilityRole={navigation ? 'link' : 'button'}
      accessibilityState={{ disabled: Boolean(desactive) }}
      disabled={desactive}
      onPress={onPress}
      hitSlop={{ left: 8, right: 8 }}
      style={({ pressed }) => [st.lien, centre && st.lienCentre, pressed && st.presseLien, desactive && st.indisponible]}
    >
      <Texte variante="bouton" couleur={discret ? 'texteDoux' : 'accent'}>
        {titre}
      </Texte>
      {icone && <Icone nom={icone} taille={MESURES.iconeBoutonRond} couleur={discret ? theme.couleurs.texteDoux : theme.couleurs.accent} />}
    </Pressable>
  );
}

/** Bouton rond de 44 avec une icône (section 7) : le libellé accessible est obligatoire. */
export function BoutonRond({
  icone,
  libelle,
  onPress,
  desactive,
  sansContour,
}: {
  icone: NomIcone;
  libelle: string;
  onPress: () => void;
  desactive?: boolean;
  sansContour?: boolean;
}) {
  const { theme } = useTheme();
  const st = useStyles(styles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={libelle}
      accessibilityState={{ disabled: Boolean(desactive) }}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [st.rond, sansContour && st.sansContour, pressed && st.presse, desactive && st.indisponible]}
    >
      <Icone nom={icone} taille={MESURES.iconeBoutonRond} couleur={sansContour ? theme.couleurs.texte : theme.couleurs.texteDoux} />
    </Pressable>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    pilule: {
      minHeight: MESURES.bouton,
      borderRadius: t.rayons.pilule,
      paddingHorizontal: 28,
      paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'stretch',
    },
    ajuste: { alignSelf: 'flex-start' },
    principal: { backgroundColor: t.couleurs.accent },
    secondaire: { borderWidth: MESURES.traitFort, borderColor: t.couleurs.bord },
    presse: { opacity: OPACITES.presse },
    presseLien: { opacity: OPACITES.presseLien },
    indisponible: { opacity: OPACITES.indisponible },
    cache: { opacity: 0 },
    indicateur: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    lien: { minHeight: MESURES.toucher, flexDirection: 'row', alignItems: 'center', gap: 8 },
    lienCentre: { alignSelf: 'center' },
    rond: {
      width: MESURES.boutonRond,
      height: MESURES.boutonRond,
      borderRadius: MESURES.boutonRond / 2,
      borderWidth: MESURES.trait,
      borderColor: t.couleurs.bord,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sansContour: { borderWidth: 0 },
  });
