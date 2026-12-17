import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import { MESURES, useTheme } from '../../theme';

/**
 * Icônes de l'application (section 6) : tracées au trait de 1,8, bouts arrondis, dans une
 * boîte de 24 × 24. Leur couleur est celle du texte qui les accompagne (`couleur`), le
 * `texte` du thème par défaut. Décoratives : le libellé accessible est porté par le bouton.
 */
export type NomIcone =
  | 'aujourdhui'
  | 'galaxie'
  | 'bilans'
  | 'reglages'
  | 'retour'
  | 'plus'
  | 'moins'
  | 'ressource'
  | 'bloque'
  | 'sauvegarde'
  | 'valide'
  | 'fermer'
  | 'menu';

export const NOMS_ICONES: readonly NomIcone[] = [
  'aujourdhui',
  'galaxie',
  'bilans',
  'reglages',
  'retour',
  'plus',
  'moins',
  'ressource',
  'bloque',
  'sauvegarde',
  'valide',
  'fermer',
  'menu',
];

export function Icone({ nom, couleur, taille = MESURES.icone }: { nom: NomIcone; couleur?: string; taille?: number }) {
  const { theme } = useTheme();
  const c = couleur ?? theme.couleurs.texte;
  const trait = { stroke: c, strokeWidth: MESURES.traitIcone, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {trace(nom, trait, c)}
    </Svg>
  );
}

type Trait = { stroke: string; strokeWidth: number; strokeLinecap: 'round'; strokeLinejoin: 'round'; fill: string };

function trace(nom: NomIcone, t: Trait, c: string) {
  switch (nom) {
    case 'aujourdhui':
      // Un soleil : disque et quatre rayons.
      return (
        <>
          <Circle cx={12} cy={12} r={4.5} {...t} />
          <Line x1={12} y1={2.5} x2={12} y2={4.5} {...t} />
          <Line x1={12} y1={19.5} x2={12} y2={21.5} {...t} />
          <Line x1={2.5} y1={12} x2={4.5} y2={12} {...t} />
          <Line x1={19.5} y1={12} x2={21.5} y2={12} {...t} />
        </>
      );
    case 'galaxie':
      // Deux astres reliés par une route.
      return (
        <>
          <Circle cx={6.5} cy={17.5} r={2.5} {...t} />
          <Circle cx={17.5} cy={6.5} r={2.5} {...t} />
          <Line x1={8.3} y1={15.7} x2={15.7} y2={8.3} {...t} />
        </>
      );
    case 'menu':
      // Trois traits : le menu de l'accueil (lot S).
      return (
        <>
          <Line x1={4} y1={7} x2={20} y2={7} {...t} />
          <Line x1={4} y1={12} x2={20} y2={12} {...t} />
          <Line x1={4} y1={17} x2={20} y2={17} {...t} />
        </>
      );
    case 'bilans':
      // Trois barres de hauteurs différentes.
      return (
        <>
          <Line x1={6} y1={20} x2={6} y2={11} {...t} />
          <Line x1={12} y1={20} x2={12} y2={4} {...t} />
          <Line x1={18} y1={20} x2={18} y2={14} {...t} />
        </>
      );
    case 'reglages':
      // Un rouage simplifié : anneau et huit rayons courts.
      return (
        <>
          <Circle cx={12} cy={12} r={3.2} {...t} />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            const [x1, y1] = [12 + 6.2 * Math.cos(a), 12 + 6.2 * Math.sin(a)];
            const [x2, y2] = [12 + 8.6 * Math.cos(a), 12 + 8.6 * Math.sin(a)];
            return <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} {...t} />;
          })}
        </>
      );
    case 'retour':
      return <Polyline points="15,5 8,12 15,19" {...t} />;
    case 'plus':
      return (
        <>
          <Line x1={12} y1={5} x2={12} y2={19} {...t} />
          <Line x1={5} y1={12} x2={19} y2={12} {...t} />
        </>
      );
    case 'moins':
      return <Line x1={5} y1={12} x2={19} y2={12} {...t} />;
    case 'ressource':
      // Flèche qui sort d'un cadre.
      return (
        <>
          <Path d="M19 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18V6.5A1.5 1.5 0 0 1 6.5 5H11" {...t} />
          <Polyline points="14.5,4.5 19.5,4.5 19.5,9.5" {...t} />
          <Line x1={19.5} y1={4.5} x2={11.5} y2={12.5} {...t} />
        </>
      );
    case 'bloque':
      // Un mur sur la route : cercle barré.
      return (
        <>
          <Circle cx={12} cy={12} r={8.5} {...t} />
          <Line x1={6} y1={18} x2={18} y2={6} {...t} />
        </>
      );
    case 'sauvegarde':
      // Flèche qui descend dans un bac.
      return (
        <>
          <Line x1={12} y1={4} x2={12} y2={14} {...t} />
          <Polyline points="8,10.5 12,14.5 16,10.5" {...t} />
          <Path d="M4.5 15.5V18a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.5" {...t} />
        </>
      );
    case 'valide':
      return <Polyline points="5,12.5 10,17.5 19,7" {...t} />;
    case 'fermer':
      return (
        <>
          <Line x1={6} y1={6} x2={18} y2={18} {...t} />
          <Line x1={18} y1={6} x2={6} y2={18} {...t} />
        </>
      );
    default: {
      const inconnu: never = nom;
      void inconnu;
      return <Rect x={4} y={4} width={16} height={16} {...t} stroke={c} />;
    }
  }
}
