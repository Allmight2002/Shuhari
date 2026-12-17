import { View } from 'react-native';
import Svg, { Circle, SvgXml } from 'react-native-svg';
import type { Palier, Registre } from '../../../src/index.js';
import type { CompagnonChoisi } from '../compagnon-choisi';
import { type Apparence, apparenceCompagnon } from '../logique/compagnon';
import { palierDe, personnage } from '../univers';
import { MESURES, OPACITES, useTheme } from '../theme';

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
