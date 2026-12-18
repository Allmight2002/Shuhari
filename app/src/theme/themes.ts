/**
 * Thèmes de Shuhari (lot V1, docs/spec-visuel.md, sections 4 à 6).
 * Logique et données pures, sans React Native : testées par tests/app-theme.test.ts.
 * C'est le seul endroit, avec theme.ts (compatibilité jusqu'au lot V6), où une couleur,
 * une taille de police, un rayon ou un espacement est écrit en dur.
 */

export const NOMS_THEMES = ['aube', 'nuit', 'encre'] as const;
export type NomTheme = (typeof NOMS_THEMES)[number];
export const THEME_PAR_DEFAUT: NomTheme = 'aube';

/** Les dix jetons de couleur (section 4.2), mêmes noms dans les trois thèmes. */
export interface Couleurs {
  fond: string;
  surface: string;
  surfaceAlt: string;
  bord: string;
  texte: string;
  texteDoux: string;
  accent: string;
  surAccent: string;
  lueur: string;
  alerte: string;
}
export type Jeton = keyof Couleurs;
export const JETONS: readonly Jeton[] = [
  'fond',
  'surface',
  'surfaceAlt',
  'bord',
  'texte',
  'texteDoux',
  'accent',
  'surAccent',
  'lueur',
  'alerte',
];

/** Styles de texte (section 5). */
export type StyleTexte = 'titreEcran' | 'titreCarte' | 'corps' | 'secondaire' | 'surtitre' | 'bouton' | 'onglet';
export interface Typo {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  textTransform?: 'uppercase';
}

/** Noms des polices tels que les déclarent les paquets @expo-google-fonts (une famille par graisse). */
export const POLICES = {
  outfit400: 'Outfit_400Regular',
  outfit600: 'Outfit_600SemiBold',
  spaceGrotesk600: 'SpaceGrotesk_600SemiBold',
  fraunces600: 'Fraunces_600SemiBold',
  inter400: 'Inter_400Regular',
  inter600: 'Inter_600SemiBold',
} as const;

interface Familles {
  /** Titres (titreEcran, titreCarte, phrase du compagnon), graisse 600. */
  titre: string;
  /** Texte courant, graisse 400. */
  texte: string;
  /** Texte courant, graisse 600 (boutons, surtitres, onglet actif). */
  texteFort: string;
}

export interface Rayons {
  /** Carte principale, carte de contexte, feuille du bas. */
  carte: number;
  /** Carte de choix, carte d'option. */
  choix: number;
  /** Champ de texte. */
  champ: number;
  /** Bouton, pastille : la moitié de la hauteur suffit, une grande valeur fait la pilule. */
  pilule: number;
}

export interface Theme {
  nom: NomTheme;
  libelle: string;
  /** Thème sombre : icônes claires dans la barre d'état. */
  sombre: boolean;
  couleurs: Couleurs;
  familles: Familles;
  typo: Record<StyleTexte, Typo>;
  rayons: Rayons;
}

/** Échelle d'espacement (section 6) : 4, 8, 12, 16, 20, 24, 28, 40. Rien d'autre. */
export const ESPACE = {
  xxs: 4,
  xs: 8,
  s: 12,
  m: 16,
  l: 20,
  xl: 24,
  xxl: 28,
  xxxl: 40,
} as const;
export const ECHELLE_ESPACES: readonly number[] = Object.values(ESPACE);

/** Marges d'écran (section 6). */
export const MARGES = {
  /** À gauche et à droite de chaque écran. */
  ecran: ESPACE.xl,
  /** Sous l'en-tête. */
  sousEntete: ESPACE.l,
  /** Entre deux blocs. */
  entreBlocs: ESPACE.xl,
} as const;

/** Mesures des composants (section 7) et règles d'accessibilité (section 12). */
export const MESURES = {
  /** Zone à toucher minimale. */
  toucher: 44,
  bouton: 52,
  boutonRond: 44,
  icone: 24,
  iconeBoutonRond: 20,
  trait: 1,
  traitFort: 2,
  traitIcone: 1.8,
  entete: 64,
  pisteProgression: 8,
  segmentEtapes: 6,
  rond: 22,
  pucePastille: 8,
  puceContexte: 10,
  choixMin: 64,
  compteurValeur: 80,
  poigneeLargeur: 36,
  poigneeHauteur: 4,
  margeCartePrincipale: 22,
  margeChampTexte: 14,
  /** Taille du texte du titre d'option et de la valeur du compteur (18 / 600). */
  titreOption: 18,
  titreOptionInterligne: 24,
  /** Titre de l'en-tête d'un écran empilé (17 / 600). */
  titreEntete: 17,
  titreEnteteInterligne: 22,
  /** Phrase du compagnon sur Aujourd'hui (section 5). */
  phraseLarge: 26,
  phraseLargeInterligne: 33,
  phraseCompacte: 22,
  phraseCompacteInterligne: 29,
} as const;

/** Opacités des états (section 7) et du fond assombri derrière une feuille du bas. */
export const OPACITES = {
  presse: 0.85,
  presseLien: 0.7,
  indisponible: 0.4,
  halo: 0.22,
  voile: 0.5,
} as const;

/** Taille de police du téléphone respectée jusqu'à 1,3 fois (section 5). */
export const AGRANDISSEMENT_MAX = 1.3;

/** Couleur du voile derrière une feuille du bas (noir, l'opacité vient d'OPACITES.voile). */
export const VOILE = '#000000';
/** Couleur d'accent des notifications « Le saviez-vous ? » (lot N, section 6.4). */
export const COULEUR_SAVOIR = '#E0A526';
/** Lot J7 : couleur d'accent des notifications et des canaux Android, par catégorie de rappels. */
export const COULEURS_RAPPELS = {
  seance: '#5B7CFA',
  epreuve: '#F2994A',
  revision: '#27AE8F',
  plan: '#9B6BDF',
  compagnon: '#E86A92',
  legers: '#4FA3D9',
  saviezVous: COULEUR_SAVOIR,
  souvenirs: '#6BAF5B',
} as const;

function typo(f: Familles): Record<StyleTexte, Typo> {
  return {
    titreEcran: { fontFamily: f.titre, fontSize: 28, lineHeight: 34 },
    titreCarte: { fontFamily: f.titre, fontSize: 22, lineHeight: 29 },
    corps: { fontFamily: f.texte, fontSize: 17, lineHeight: 25 },
    secondaire: { fontFamily: f.texte, fontSize: 15, lineHeight: 21 },
    // 0,08 em de 13 px.
    surtitre: { fontFamily: f.texteFort, fontSize: 13, lineHeight: 18, letterSpacing: 1.04, textTransform: 'uppercase' },
    bouton: { fontFamily: f.texteFort, fontSize: 17, lineHeight: 22 },
    onglet: { fontFamily: f.texte, fontSize: 12, lineHeight: 16 },
  };
}

const FAMILLES_AUBE: Familles = { titre: POLICES.outfit600, texte: POLICES.outfit400, texteFort: POLICES.outfit600 };
const FAMILLES_NUIT: Familles = { titre: POLICES.spaceGrotesk600, texte: POLICES.inter400, texteFort: POLICES.inter600 };
const FAMILLES_ENCRE: Familles = { titre: POLICES.fraunces600, texte: POLICES.inter400, texteFort: POLICES.inter600 };

const PILULE = 999;

export const THEMES: Record<NomTheme, Theme> = {
  aube: {
    nom: 'aube',
    libelle: 'Aube',
    sombre: true,
    couleurs: {
      fond: '#1f1424',
      surface: '#2e1f35',
      surfaceAlt: '#3a2742',
      bord: '#47304f',
      texte: '#fff4ec',
      texteDoux: '#d6bfca',
      accent: '#ffa577',
      surAccent: '#1f1424',
      lueur: '#ffd9b8',
      alerte: '#ffcf6e',
    },
    familles: FAMILLES_AUBE,
    typo: typo(FAMILLES_AUBE),
    rayons: { carte: 28, choix: 20, champ: 16, pilule: PILULE },
  },
  nuit: {
    nom: 'nuit',
    libelle: 'Nuit calme',
    sombre: true,
    couleurs: {
      fond: '#0f1226',
      surface: '#1a1e3f',
      surfaceAlt: '#232859',
      bord: '#2c3163',
      texte: '#eef0fb',
      texteDoux: '#a9aed0',
      accent: '#8b93ff',
      surAccent: '#0f1226',
      lueur: '#ffd27a',
      alerte: '#ffcf6e',
    },
    familles: FAMILLES_NUIT,
    typo: typo(FAMILLES_NUIT),
    rayons: { carte: 20, choix: 16, champ: 16, pilule: PILULE },
  },
  encre: {
    nom: 'encre',
    libelle: 'Papier et encre',
    sombre: false,
    couleurs: {
      fond: '#f6f1e7',
      surface: '#fffdf8',
      surfaceAlt: '#efe7d6',
      bord: '#e2d9c6',
      texte: '#1c1a17',
      texteDoux: '#5c574e',
      accent: '#1c1a17',
      surAccent: '#f6f1e7',
      lueur: '#c8402a',
      alerte: '#875000',
    },
    familles: FAMILLES_ENCRE,
    typo: typo(FAMILLES_ENCRE),
    rayons: { carte: 14, choix: 12, champ: 16, pilule: PILULE },
  },
};

/** Clé AsyncStorage du thème choisi (section 4.1) : préférence de ce téléphone, hors journal. */
export const CLE_THEME = 'shuhari.theme';

/** Lit la valeur enregistrée : tout ce qui n'est pas un nom de thème donne le thème par défaut, sans erreur. */
export function lireNomTheme(brut: unknown): NomTheme {
  return typeof brut === 'string' && (NOMS_THEMES as readonly string[]).includes(brut)
    ? (brut as NomTheme)
    : THEME_PAR_DEFAUT;
}

/** Luminance relative WCAG 2.1 d'une couleur #rrggbb. */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || m[1] === undefined) throw new Error(`Couleur illisible : ${hex}`);
  const n = parseInt(m[1], 16);
  const canal = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}

/** Rapport de contraste WCAG 2.1 entre deux couleurs #rrggbb (de 1 à 21). */
export function contraste(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Paires texte / fond du tableau des contrastes de la section 4.2 : toutes au-dessus de 4,5:1. */
export const PAIRES_CONTRASTE: readonly (readonly [Jeton, Jeton])[] = [
  ['texte', 'fond'],
  ['texteDoux', 'surfaceAlt'],
  ['accent', 'surface'],
  ['surAccent', 'accent'],
  ['alerte', 'surfaceAlt'],
];
export const CONTRASTE_MIN = 4.5;
