import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { type HabillageCarte, habillageCarte } from '../logique/carteEtBilans';
import { type Galaxie as Carte, type Selection, anneauProgression, libelleAstre, libellesSoleils } from '../logique/galaxie';
import { useTheme } from '../theme';
import { FigureCompagnon } from './Compagnon';
import { Texte } from './ui';

/**
 * Dessin de la carte du parcours, vue « galaxie » (lots A5 et V4d). Le dessin est en
 * react-native-svg ; les zones à toucher sont des Pressable posés par-dessus, pour une cible
 * d'au moins 44 points et des libellés lisibles par le lecteur d'écran.
 *
 * L'habillage (couleurs par jeton du thème, rayons et traits par état) est calculé par
 * habillageCarte (logique/carteEtBilans.ts, testé sans React Native) à partir du thème courant :
 * HABILLAGE ci-dessous. Pour rhabiller la carte après le test Magicien d'Oz, on change cette
 * fonction ; la logique et la disposition (logique/galaxie.ts) ne bougent pas.
 * Pas d'animation : la progression se voit aux changements d'état, et séance par séance sur
 * l'anneau de la planète en cours (anneauProgression).
 */

/** L'habillage, fonction des jetons du thème (section 10.2) : `HABILLAGE(theme.couleurs)`. */
export const HABILLAGE = habillageCarte;

/** L'habillage du thème courant. */
function useHabillage(): HabillageCarte {
  const { theme } = useTheme();
  return useMemo(() => HABILLAGE(theme.couleurs), [theme]);
}

export function Galaxie({
  carte,
  largeur,
  selection,
  choisir,
}: {
  carte: Carte;
  /** Largeur d'affichage, en points d'écran ; la hauteur suit les proportions de la carte. */
  largeur: number;
  selection: Selection | null;
  choisir: (s: Selection) => void;
}) {
  const echelle = largeur / carte.largeur;
  const hauteur = carte.hauteur * echelle;
  const H = useHabillage();
  const estChoisi = (type: Selection['type'], index: number) => selection?.type === type && selection.index === index;
  const cible = (x: number, y: number, r: number) => {
    const cote = Math.max(H.cible, 2 * r * echelle);
    return { position: 'absolute' as const, left: x * echelle - cote / 2, top: y * echelle - cote / 2, width: cote, height: cote };
  };
  const tailleCompagnon = H.compagnon * echelle;

  return (
    <View style={{ width: largeur, height: hauteur }}>
      <Svg
        width={largeur}
        height={hauteur}
        viewBox={`0 0 ${carte.largeur} ${carte.hauteur}`}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {carte.etoiles.map((e, i) => (
          <Circle key={`e${i}`} cx={e.x} cy={e.y} r={H.etoile.rayon} fill={H.etoile.couleur} opacity={e.eclat} />
        ))}

        {carte.traits.map((t, i) => (
          <Line
            key={`t${i}`}
            x1={t.de.x}
            y1={t.de.y}
            x2={t.a.x}
            y2={t.a.y}
            stroke={t.parcouru ? H.route.parcourue : H.route.aVenir}
            strokeWidth={H.route.epaisseur}
            strokeDasharray={t.parcouru ? undefined : H.route.pointilles}
          />
        ))}

        {carte.soleils.map((s) => {
          const r = s.objectif ? H.soleil.rayonObjectif : H.soleil.rayon;
          return (
            <G key={`s${s.index}`}>
              {s.etat === 'acquise' && (
                <Circle cx={s.x} cy={s.y} r={r + H.soleil.halo.ecart} fill={H.soleil.halo.couleur} opacity={H.soleil.halo.opacite} />
              )}
              {Array.from({ length: H.soleil.rayons.nombre }, (_, k) => {
                const angle = (2 * Math.PI * k) / H.soleil.rayons.nombre;
                const de = r + H.soleil.rayons.de;
                const a = r + H.soleil.rayons.a;
                return (
                  <Line
                    key={`r${k}`}
                    x1={s.x + de * Math.cos(angle)}
                    y1={s.y + de * Math.sin(angle)}
                    x2={s.x + a * Math.cos(angle)}
                    y2={s.y + a * Math.sin(angle)}
                    stroke={H.soleil.rayons.couleur}
                    strokeWidth={H.soleil.rayons.trait}
                    strokeLinecap="round"
                    opacity={s.etat === 'a_venir' ? H.soleil.rayons.opaciteAVenir : 1}
                  />
                );
              })}
              <Circle
                cx={s.x}
                cy={s.y}
                r={r}
                fill={H.soleil.remplissage[s.etat]}
                stroke={s.objectif ? H.soleil.objectif.contour : H.soleil.contour[s.etat]}
                strokeWidth={H.soleil.trait}
                strokeDasharray={s.objectif ? H.soleil.objectif.pointilles : undefined}
              />
              {estChoisi('soleil', s.index) && (
                <Circle
                  cx={s.x}
                  cy={s.y}
                  r={r + H.selection.ecart}
                  fill="none"
                  stroke={H.selection.couleur}
                  strokeWidth={H.selection.trait}
                  strokeDasharray={H.selection.pointilles}
                />
              )}
            </G>
          );
        })}

        {carte.planetes.map((p) => (
          <G key={`p${p.index}`}>
            {/* La planète en cours : un segment par séance de l'étape, rempli à chaque séance faite. */}
            {p.etat === 'en_cours' &&
              anneauProgression(p, H.planete.rayon + H.utilisateur.ecart).map((a, k) => (
                <Path
                  key={`a${k}`}
                  d={a.d}
                  fill="none"
                  stroke={a.faite ? H.progression.faite : H.progression.aFaire}
                  strokeWidth={H.progression.trait}
                  strokeLinecap="round"
                />
              ))}
            <Circle
              cx={p.x}
              cy={p.y}
              r={H.planete.rayon}
              fill={H.planete.remplissage[p.etat]}
              stroke={H.planete.contour[p.etat]}
              strokeWidth={H.planete.trait}
            />
            {/* La planète en cours a déjà son anneau : la sélection ne s'y ajoute pas. */}
            {estChoisi('planete', p.index) && p.etat !== 'en_cours' && (
              <Circle
                cx={p.x}
                cy={p.y}
                r={H.planete.rayon + H.selection.ecart}
                fill="none"
                stroke={H.selection.couleur}
                strokeWidth={H.selection.trait}
                strokeDasharray={H.selection.pointilles}
              />
            )}
          </G>
        ))}
      </Svg>

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: carte.compagnon.x * echelle - tailleCompagnon / 2,
          top: carte.compagnon.y * echelle - tailleCompagnon / 2,
        }}
      >
        <FigureCompagnon
          palier={carte.compagnon.palier}
          registre={carte.compagnon.registre}
          compagnon={carte.compagnon.compagnon}
          taille={tailleCompagnon}
        />
      </View>

      {libellesSoleils(carte, H.soleil).map((l) => (
        <View
          key={`ls${l.index}`}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: l.x * echelle,
            top: l.y * echelle,
            width: l.l * echelle,
            height: l.h * echelle,
            justifyContent: 'center',
          }}
        >
          <Texte
            variante="secondaire"
            couleur={H.soleil.libelle.jeton}
            numberOfLines={2}
            style={{
              textAlign: l.cote === 'gauche' ? 'right' : 'left',
              fontSize: H.soleil.libelle.taille,
              lineHeight: H.soleil.libelle.interligne,
            }}
          >
            {l.titre}
          </Texte>
        </View>
      ))}

      {carte.soleils.map((s) => (
        <Pressable
          key={`zs${s.index}`}
          accessibilityRole="button"
          accessibilityLabel={libelleAstre(carte, { type: 'soleil', index: s.index })}
          accessibilityState={{ selected: estChoisi('soleil', s.index) }}
          onPress={() => choisir({ type: 'soleil', index: s.index })}
          style={cible(s.x, s.y, s.objectif ? H.soleil.rayonObjectif : H.soleil.rayon)}
        />
      ))}
      {carte.planetes.map((p) => (
        <Pressable
          key={`zp${p.index}`}
          accessibilityRole="button"
          accessibilityLabel={libelleAstre(carte, { type: 'planete', index: p.index })}
          accessibilityState={{ selected: estChoisi('planete', p.index) }}
          onPress={() => choisir({ type: 'planete', index: p.index })}
          style={cible(p.x, p.y, H.planete.rayon)}
        />
      ))}
    </View>
  );
}
