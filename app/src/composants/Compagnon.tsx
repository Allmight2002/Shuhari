import { StyleSheet, View } from 'react-native';
import Svg, { Circle, SvgXml } from 'react-native-svg';
import type { Palier, Registre } from '../../../src/index.js';
import type { CompagnonChoisi } from '../compagnon-choisi';
import { compagnonDuJour } from '../logique/aujourdhui';
import { type Apparence, apparenceCompagnon } from '../logique/compagnon';
import type { Parcours, VueDuJour } from '../parcours';
import { palierDe, personnage } from '../univers';
import { ESPACE, MESURES, OPACITES, type Theme, useStyles, useTheme } from '../theme';
import { Progression, Texte } from './ui';

/** Tailles de la figure sur Aujourd'hui (section 10.1). */
const FIGURE_LARGE = 132;
const FIGURE_COMPACTE = 80;

/**
 * Le compagnon en tête d'Aujourd'hui (lots A6 et V3) : la figure et la phrase de situation.
 * Disposition large sans carte de contexte (figure centrée, phrase en grand, progression),
 * compacte avec une carte de contexte (figure à gauche, phrase à droite).
 */
export function Compagnon({
  vue,
  parcours,
  disposition,
}: {
  vue: VueDuJour;
  parcours: Parcours;
  disposition: 'large' | 'compacte';
}) {
  const st = useStyles(styles);
  const c = compagnonDuJour(parcours, vue);
  if (disposition === 'compacte') {
    return (
      <View style={st.compacte}>
        <Figure apparence={c.apparence} taille={FIGURE_COMPACTE} />
        <Texte style={[st.phrase, st.phraseCompacte]}>{c.situation}</Texte>
      </View>
    );
  }
  return (
    <View style={st.large}>
      <Figure apparence={c.apparence} taille={FIGURE_LARGE} />
      <Texte centre style={[st.phrase, st.phraseLarge]}>
        {c.situation}
      </Texte>
      <View style={st.progression}>
        <Progression valeur={c.progression.valeur} max={c.progression.max} legende={c.progression.legende} />
      </View>
    </View>
  );
}

/**
 * Le compagnon (lot U2, section 6.3) : en registre personnage, l'image du personnage choisi au
 * palier ; en registre sobre, le cercle. Réutilisé partout (galaxie, bilans, installation…).
 */
export function FigureCompagnon({
  palier,
  registre,
  compagnon,
  taille = 64,
}: {
  palier: Palier;
  registre: Registre;
  /** Personnage et nom choisis ; Mira si absent. */
  compagnon?: CompagnonChoisi;
  taille?: number;
}) {
  return <Figure apparence={apparenceCompagnon(palier, registre, compagnon)} taille={taille} />;
}

/** Boîte de dessin de la figure (section 7) : 120 × 120, disque de rayon 36 au dernier palier. */
const BOITE = 120;
const CENTRE = BOITE / 2;
/** Les rayons d'A6 sont donnés sur une boîte de 100 : 30 au palier 5 donne 36 ici. */
const ECHELLE_A6 = BOITE / 100;
const ORBITE = 50;
const SATELLITE = 5;

function Figure({ apparence: a, taille }: { apparence: Apparence; taille: number }) {
  const { theme } = useTheme();
  const c = theme.couleurs;
  const rayon = a.rayon * ECHELLE_A6;
  if (a.forme === 'personnage' && a.compagnon) {
    // Lot U2 : l'image du paquet d'univers, contour et fond lus dans le jeu de couleurs courant.
    const xml = palierDe(personnage(a.compagnon.personnage), a.palier).image({ contour: c.texte, fond: c.surfaceAlt });
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={a.description}>
        <SvgXml xml={xml} width={taille} height={taille} />
      </View>
    );
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={a.description}>
      <Svg width={taille} height={taille} viewBox={`0 0 ${BOITE} ${BOITE}`}>
        {a.forme === 'repere' ? (
          <>
            <Circle cx={CENTRE} cy={CENTRE} r={rayon} stroke={c.accent} strokeWidth={4} fill="none" />
            <Circle cx={CENTRE} cy={CENTRE} r={5} fill={c.accent} />
          </>
        ) : (
          <>
            {a.halo && <Circle cx={CENTRE} cy={CENTRE} r={ORBITE + 8} fill={c.lueur} opacity={OPACITES.halo} />}
            <Circle cx={CENTRE} cy={CENTRE} r={ORBITE} stroke={c.bord} strokeWidth={MESURES.traitFort} fill="none" />
            {Array.from({ length: a.satellites }, (_, i) => {
              // Premier point en haut à droite, comme sur la maquette, puis répartis sur l'orbite.
              const angle = -Math.PI / 4 + (i * 2 * Math.PI) / Math.max(1, a.satellites);
              return (
                <Circle
                  key={i}
                  cx={CENTRE + ORBITE * Math.cos(angle)}
                  cy={CENTRE + ORBITE * Math.sin(angle)}
                  r={SATELLITE}
                  fill={c.lueur}
                />
              );
            })}
            <Circle cx={CENTRE} cy={CENTRE} r={rayon} fill={c.accent} />
            <Circle cx={CENTRE - rayon * 0.32} cy={CENTRE - rayon * 0.08} r={rayon * 0.12} fill={c.surAccent} />
            <Circle cx={CENTRE + rayon * 0.32} cy={CENTRE - rayon * 0.08} r={rayon * 0.12} fill={c.surAccent} />
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    large: { alignItems: 'center', gap: ESPACE.xl },
    compacte: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m },
    phrase: { fontFamily: t.familles.titre },
    phraseLarge: { fontSize: MESURES.phraseLarge, lineHeight: MESURES.phraseLargeInterligne },
    phraseCompacte: { flex: 1, fontSize: MESURES.phraseCompacte, lineHeight: MESURES.phraseCompacteInterligne },
    progression: { alignSelf: 'stretch' },
  });
