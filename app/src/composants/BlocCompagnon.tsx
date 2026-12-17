import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { maintenant } from '../horloge';
import { etatCompagnon } from '../logique/compagnon';
import type { Parcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';
import { FigureCompagnon } from './Compagnon';
import { Texte } from './ui';

/** Taille de la figure sur un écran de résultat ou un état vide. */
const FIGURE = 96;

/**
 * Bloc centré autour du compagnon (lot V4a ; créé ici, ui/ étant gelé) : la figure à son
 * palier et dans son registre, un titre facultatif, une phrase, puis ce qu'on y ajoute.
 * Sert à l'écran de résultat d'une épreuve ou d'une évaluation (section 10.4) et aux états
 * vides (section 11 : la figure, une phrase, au plus un lien).
 */
export function BlocCompagnon({
  parcours,
  titre,
  phrase,
  children,
}: {
  /** Sans parcours (aucun en cours), la figure prend son premier palier. */
  parcours: Parcours | null;
  titre?: string;
  phrase: string;
  children?: ReactNode;
}) {
  const st = useStyles(styles);
  const c = parcours ? etatCompagnon(parcours, jourDe(maintenant())) : null;
  return (
    <View style={st.bloc}>
      <FigureCompagnon palier={c?.palier ?? 1} registre={c?.registre ?? 'personnage'} taille={FIGURE} />
      <View style={st.textes}>
        {titre !== undefined && (
          <Texte variante="titreEcran" centre accessibilityRole="header">
            {titre}
          </Texte>
        )}
        <Texte centre>{phrase}</Texte>
      </View>
      {children !== undefined && <View style={st.suite}>{children}</View>}
    </View>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    bloc: { alignItems: 'center', gap: ESPACE.l },
    textes: { alignSelf: 'stretch', gap: ESPACE.xs },
    suite: { alignSelf: 'stretch', gap: ESPACE.m },
  });
