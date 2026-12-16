import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Line } from 'react-native-svg';
import { type EtatAstre, type Galaxie as Carte, type Selection, libelleAstre } from '../logique/galaxie';
import { COULEURS } from '../theme';
import { FigureCompagnon } from './Compagnon';

/**
 * Carte de la galaxie (lot A5). Le dessin est en react-native-svg ; les zones
 * à toucher sont des Pressable posés par-dessus, pour une cible d'au moins
 * 44 points et des libellés lisibles par le lecteur d'écran.
 *
 * Tout l'habillage est dans HABILLAGE : couleurs, rayons et traits par état.
 * Pour rhabiller la carte après le test Magicien d'Oz, on change cet objet
 * (ou ce fichier) ; la logique (logique/galaxie.ts) ne bouge pas.
 * Pas d'animation : la progression se voit aux changements d'état.
 */

export const HABILLAGE = {
  planete: {
    rayon: 13,
    remplissage: { a_venir: COULEURS.carte, en_cours: COULEURS.accentFond, acquise: COULEURS.accent },
    contour: { a_venir: COULEURS.bord, en_cours: COULEURS.accent, acquise: COULEURS.accent },
  },
  soleil: {
    rayon: 20,
    rayonObjectif: 26,
    remplissage: { a_venir: COULEURS.carte, en_cours: '#6b5a3a', acquise: COULEURS.alerte },
    contour: { a_venir: COULEURS.bord, en_cours: COULEURS.alerte, acquise: COULEURS.alerte },
    /** Halo d'un soleil acquis : « il brille ». */
    halo: { couleur: COULEURS.alerte, opacite: 0.22, ecart: 12 },
  },
  /** Anneau autour de la planète en cours : la place de l'utilisateur. */
  utilisateur: { couleur: COULEURS.texte, ecart: 7 },
  selection: { couleur: COULEURS.texte, ecart: 4 },
  route: { parcourue: COULEURS.accent, aVenir: COULEURS.bord, epaisseur: 2, pointilles: '4 6' },
  etoile: COULEURS.texte,
  /** Taille du compagnon, en unités de la carte. */
  compagnon: 40,
  /** Côté minimal d'une zone à toucher, en points d'écran. */
  cible: 44,
} as const;

type Couleurs = Record<EtatAstre, string>;
const couleur = (c: Couleurs, e: EtatAstre) => c[e];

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
  const H = HABILLAGE;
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
          <Circle key={`e${i}`} cx={e.x} cy={e.y} r={e.rayon} fill={H.etoile} opacity={e.eclat} />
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
              <Circle
                cx={s.x}
                cy={s.y}
                r={r}
                fill={couleur(H.soleil.remplissage, s.etat)}
                stroke={couleur(H.soleil.contour, s.etat)}
                strokeWidth={2}
              />
              {s.objectif && <Circle cx={s.x} cy={s.y} r={r - 7} fill="none" stroke={COULEURS.fond} strokeWidth={2} />}
              {estChoisi('soleil', s.index) && (
                <Circle cx={s.x} cy={s.y} r={r + H.selection.ecart} fill="none" stroke={H.selection.couleur} strokeWidth={1.5} />
              )}
            </G>
          );
        })}

        {carte.planetes.map((p) => (
          <G key={`p${p.index}`}>
            {p.etat === 'en_cours' && (
              <Circle
                cx={p.x}
                cy={p.y}
                r={H.planete.rayon + H.utilisateur.ecart}
                fill="none"
                stroke={H.utilisateur.couleur}
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
            )}
            <Circle
              cx={p.x}
              cy={p.y}
              r={H.planete.rayon}
              fill={couleur(H.planete.remplissage, p.etat)}
              stroke={couleur(H.planete.contour, p.etat)}
              strokeWidth={2}
            />
            {estChoisi('planete', p.index) && (
              <Circle
                cx={p.x}
                cy={p.y}
                r={H.planete.rayon + H.selection.ecart}
                fill="none"
                stroke={H.selection.couleur}
                strokeWidth={1.5}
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
        <FigureCompagnon palier={carte.compagnon.palier} registre={carte.compagnon.registre} taille={tailleCompagnon} />
      </View>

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
