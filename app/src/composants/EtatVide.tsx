import { StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { maintenant } from '../horloge';
import { etatCompagnon, registreDe } from '../logique/compagnon';
import type { Parcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';
import { FigureCompagnon } from './Compagnon';
import { LienAction, Texte } from './ui';

/** Taille de la figure d'un état vide : celle de la disposition compacte d'Aujourd'hui. */
const FIGURE = 80;

/**
 * État vide (section 11) : la figure du compagnon, une phrase, au plus un lien. Sans
 * parcours, pas de figure. Créé par le lot V4b hors de ui/ (gelé) : V6 décide de le promouvoir.
 */
export function EtatVide({
  parcours,
  titre,
  phrase,
  lien,
}: {
  parcours?: Parcours | null;
  /** Phrase principale, en grand (`titreEcran`). */
  titre: string;
  /** Précision facultative, en `corps`. */
  phrase?: string;
  lien?: { titre: string; onPress: () => void };
}) {
  const st = useStyles(styles);
  const etat = parcours ? etatCompagnon(parcours, jourDe(maintenant())) : null;
  return (
    <View style={st.bloc}>
      {parcours && etat && <FigureCompagnon palier={etat.palier} registre={registreDe(parcours)} taille={FIGURE} />}
      <Texte variante="titreEcran" centre accessibilityRole="header">
        {titre}
      </Texte>
      {phrase !== undefined && <Texte centre>{phrase}</Texte>}
      {lien && <LienAction titre={lien.titre} onPress={lien.onPress} navigation centre />}
    </View>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    bloc: { alignItems: 'center', gap: ESPACE.m, paddingTop: ESPACE.xxxl },
  });
