import type { ReactNode } from 'react';
import { Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { ESPACE, MESURES, OPACITES, type Theme, useStyles, useTheme } from '../../theme';
import { LienAction } from './Boutons';
import { Icone } from './Icones';
import { Texte } from './Texte';

/** Carte principale (section 7) : une seule par écran. */
export function CartePrincipale({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const st = useStyles(styles);
  return <View style={[st.principale, style]}>{children}</View>;
}

/**
 * Carte de contexte (section 7) : une puce et un surtitre, une phrase, un lien.
 * La carte n'est pas cliquable : seul le lien l'est.
 */
export function CarteContexte({
  surtitre,
  puce = 'lueur',
  phrase,
  lien,
}: {
  surtitre: string;
  puce?: 'alerte' | 'lueur';
  phrase: string;
  lien?: { titre: string; onPress: () => void; navigation?: boolean };
}) {
  const { theme } = useTheme();
  const st = useStyles(styles);
  return (
    <View style={st.contexte}>
      <View style={st.ligneSurtitre}>
        <View style={[st.puceContexte, { backgroundColor: theme.couleurs[puce] }]} />
        <Texte variante="surtitre" style={st.flexible}>
          {surtitre}
        </Texte>
      </View>
      <Texte>{phrase}</Texte>
      {lien && <LienAction titre={lien.titre} onPress={lien.onPress} navigation={lien.navigation ?? true} />}
    </View>
  );
}

/** Pastille (section 7) : une puce et un texte court, toute la pilule est cliquable. */
export function Pastille({ texte, onPress, accessibilityHint }: { texte: string; onPress: () => void; accessibilityHint?: string }) {
  const st = useStyles(styles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [st.pastille, pressed && st.presse]}
    >
      <View style={st.pucePastille} />
      <Texte variante="secondaire" couleur="texte">
        {texte}
      </Texte>
    </Pressable>
  );
}

/** Résultat d'un choix après validation : icône et mot, jamais la couleur seule (section 12). */
export type EtatResultat = 'juste' | 'faux';
const MOTS_RESULTAT: Record<EtatResultat, string> = { juste: 'Juste', faux: 'Faux' };

/**
 * Carte de choix (section 7) : réponse à une question, avec un rond à gauche.
 * Sélectionnée : contour et rond `accent`, fond `surfaceAlt`. Après validation, `resultat`
 * ajoute à droite l'icône et le mot.
 */
export function CarteChoix({
  titre,
  selectionne,
  onPress,
  resultat,
  desactive,
}: {
  titre: string;
  selectionne: boolean;
  onPress: () => void;
  resultat?: EtatResultat;
  desactive?: boolean;
}) {
  const { theme } = useTheme();
  const st = useStyles(styles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selectionne, disabled: Boolean(desactive) }}
      accessibilityLabel={resultat ? `${titre}, ${MOTS_RESULTAT[resultat]}` : titre}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [st.choix, selectionne && st.choisi, pressed && st.presse]}
    >
      <View style={[st.rond, selectionne && st.rondChoisi]}>{selectionne && <View style={st.rondPlein} />}</View>
      <Texte style={st.flexible}>{titre}</Texte>
      {resultat && (
        <View style={st.resultat}>
          <Icone nom={resultat === 'juste' ? 'valide' : 'fermer'} taille={MESURES.iconeBoutonRond} couleur={theme.couleurs.texte} />
          <Texte variante="secondaire" couleur="texte">
            {MOTS_RESULTAT[resultat]}
          </Texte>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Carte d'option (section 7) : comme une carte de choix, sans rond ; un titre et une ligne
 * d'effet. Avec `selectionne` (vrai ou faux), c'est un choix parmi d'autres (rôle radio) ;
 * sans, c'est une action (rôle bouton), comme dans « Je bloque ».
 */
export function CarteOption({
  titre,
  effet,
  selectionne,
  onPress,
  desactive,
  compacte,
  accessibilityHint,
  apres,
}: {
  titre: string;
  effet?: string;
  selectionne?: boolean;
  onPress: () => void;
  desactive?: boolean;
  /** Version plus petite (par exemple le registre, à l'installation). */
  compacte?: boolean;
  accessibilityHint?: string;
  /** Élément affiché à droite du titre (par exemple les pastilles de couleur d'un thème). */
  apres?: ReactNode;
}) {
  const st = useStyles(styles);
  const radio = selectionne !== undefined;
  return (
    <Pressable
      accessibilityRole={radio ? 'radio' : 'button'}
      accessibilityState={radio ? { checked: selectionne, disabled: Boolean(desactive) } : { disabled: Boolean(desactive) }}
      accessibilityHint={accessibilityHint}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [
        st.choix,
        st.option,
        compacte && st.compacte,
        selectionne && st.choisi,
        pressed && st.presse,
        desactive && st.indisponible,
      ]}
    >
      <View style={st.flexible}>
        <Texte style={compacte ? undefined : st.titreOption}>{titre}</Texte>
        {effet !== undefined && <Texte variante="secondaire">{effet}</Texte>}
      </View>
      {apres}
    </Pressable>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    principale: {
      backgroundColor: t.couleurs.surface,
      borderWidth: MESURES.trait,
      borderColor: t.couleurs.bord,
      borderRadius: t.rayons.carte,
      padding: MESURES.margeCartePrincipale,
      gap: ESPACE.m,
    },
    contexte: { backgroundColor: t.couleurs.surfaceAlt, borderRadius: t.rayons.carte, padding: ESPACE.l, gap: ESPACE.xs },
    ligneSurtitre: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
    puceContexte: { width: MESURES.puceContexte, height: MESURES.puceContexte, borderRadius: MESURES.puceContexte / 2 },
    pastille: {
      minHeight: MESURES.toucher,
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: ESPACE.s,
      paddingHorizontal: ESPACE.l,
      borderRadius: t.rayons.pilule,
      backgroundColor: t.couleurs.surfaceAlt,
    },
    pucePastille: { width: MESURES.pucePastille, height: MESURES.pucePastille, borderRadius: MESURES.pucePastille / 2, backgroundColor: t.couleurs.lueur },
    choix: {
      minHeight: MESURES.choixMin,
      flexDirection: 'row',
      alignItems: 'center',
      gap: ESPACE.m,
      paddingVertical: ESPACE.m,
      paddingHorizontal: 18,
      backgroundColor: t.couleurs.surface,
      borderWidth: MESURES.traitFort,
      borderColor: t.couleurs.bord,
      borderRadius: t.rayons.choix,
    },
    choisi: { borderColor: t.couleurs.accent, backgroundColor: t.couleurs.surfaceAlt },
    option: { alignItems: 'center' },
    compacte: { minHeight: MESURES.toucher + ESPACE.s, paddingVertical: ESPACE.s },
    titreOption: { fontFamily: t.familles.texteFort, fontSize: MESURES.titreOption, lineHeight: MESURES.titreOptionInterligne },
    rond: {
      width: MESURES.rond,
      height: MESURES.rond,
      borderRadius: MESURES.rond / 2,
      borderWidth: MESURES.traitFort,
      borderColor: t.couleurs.bord,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rondChoisi: { borderColor: t.couleurs.accent },
    rondPlein: { width: MESURES.rond / 2, height: MESURES.rond / 2, borderRadius: MESURES.rond / 4, backgroundColor: t.couleurs.accent },
    resultat: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.xxs },
    flexible: { flex: 1 },
    presse: { opacity: OPACITES.presse },
    indisponible: { opacity: OPACITES.indisponible },
  });
