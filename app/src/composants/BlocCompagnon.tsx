import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { maintenant } from '../horloge';
import { etatCompagnon } from '../logique/compagnon';
import type { Parcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';
import { FigureCompagnon } from './Compagnon';
import { LienAction, Texte } from './ui';

/** Taille de la figure sur un écran de résultat. */
export const FIGURE_RESULTAT = 96;
/** Taille de la figure d'un état vide : celle de la disposition compacte d'Aujourd'hui. */
export const FIGURE_ETAT_VIDE = 80;

/**
 * Bloc centré autour du compagnon : la figure à son palier et dans son registre, un titre,
 * une phrase, au plus un lien, puis ce qu'on y ajoute. Un seul composant pour l'écran de
 * résultat d'une épreuve ou d'une évaluation (section 10.4) et pour les états vides
 * (section 11) ; lot C, écart V6 n° 3 : il remplace les deux composants presque identiques
 * de V4a et V4b. `EtatVide` n'en est plus qu'un réglage.
 */
export function BlocCompagnon({
  parcours,
  titre,
  phrase,
  lien,
  taille = FIGURE_RESULTAT,
  sansParcours = 'premier_palier',
  etatVide = false,
  children,
}: {
  parcours: Parcours | null;
  titre?: string;
  phrase?: string;
  lien?: { titre: string; onPress: () => void };
  taille?: number;
  /** Sans parcours en cours : la figure au premier palier, ou pas de figure. */
  sansParcours?: 'premier_palier' | 'aucune';
  /** Disposition d'un état vide : marge en haut, blocs plus serrés. */
  etatVide?: boolean;
  children?: ReactNode;
}) {
  const st = useStyles(styles);
  const c = parcours ? etatCompagnon(parcours, jourDe(maintenant())) : null;
  const figure = c !== null || sansParcours === 'premier_palier';
  return (
    <View style={etatVide ? st.blocVide : st.bloc}>
      {figure && <FigureCompagnon palier={c?.palier ?? 1} registre={c?.registre ?? 'personnage'} compagnon={c?.compagnon} taille={taille} />}
      {(titre !== undefined || phrase !== undefined) && (
        <View style={st.textes}>
          {titre !== undefined && (
            <Texte variante="titreEcran" centre accessibilityRole="header">
              {titre}
            </Texte>
          )}
          {phrase !== undefined && <Texte centre>{phrase}</Texte>}
        </View>
      )}
      {lien && <LienAction titre={lien.titre} onPress={lien.onPress} navigation centre />}
      {children !== undefined && <View style={st.suite}>{children}</View>}
    </View>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    bloc: { alignItems: 'center', gap: ESPACE.l },
    blocVide: { alignItems: 'center', gap: ESPACE.m, paddingTop: ESPACE.xxxl },
    textes: { alignSelf: 'stretch', gap: ESPACE.xs },
    suite: { alignSelf: 'stretch', gap: ESPACE.m },
  });
