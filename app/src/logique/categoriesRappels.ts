import {
  type CleMessage,
  type DateJour,
  type FiltreMessage,
  type Instant,
  type Suivi,
  ajouterJours,
  ecartJours,
  estReaction,
  jourDe,
} from '../../../src/index.js';
import { type CompagnonChoisi, compagnonDe } from '../compagnon-choisi';
import { COULEURS_RAPPELS } from '../theme/themes';
import {
  type CategorieMoteur,
  type CategorieRappel,
  type Frequence,
  type Profil,
  CATEGORIES_MOTEUR,
  CATEGORIES_RAPPEL,
  profilDe,
} from '../profil';
import { type Humeur, reponseDu } from './humeur';

/**
 * Lots J6 et J7 (docs/spec-notifications.md, section 13) : les catégories de rappels, leur
 * interrupteur et leur fréquence (J6), leur canal Android, leur couleur et leur icône (J7).
 * Logique pure, sans React Native, testée par tests/app-j6-j7.test.ts ; notifications.ts crée
 * les canaux et habille les notifications avec ce que ce fichier calcule.
 */

// ---------------------------------------------------------------------------
// Canaux Android (J7)
// ---------------------------------------------------------------------------

export interface DefinitionCanal {
  id: string;
  nom: string;
  description: string;
  /** Importance haute (son et bandeau) ; sinon importance par défaut. */
  haute: boolean;
  /** Faux : sans son ni vibration. */
  sonore: boolean;
  couleur?: string;
}

/** Canal des « Noté » qui remplacent une notification répondue (identifiant d'avant le lot J7). */
export const CANAL_REPONSES = 'shuhari-messages';
export const CANAL_LEGER = 'shuhari-legers';
export const CANAL_SAVOIR = 'shuhari-saviez-vous';
/** Lot J5 : rappels qui se souviennent, canal silencieux à part. */
export const CANAL_SOUVENIRS = 'shuhari-souvenirs';

// ---------------------------------------------------------------------------
// Catégories (J6 et J7)
// ---------------------------------------------------------------------------

export interface DefinitionCategorie {
  id: CategorieRappel;
  /** Titre de la ligne dans Réglages. */
  titre: string;
  /** Ligne d'effet sous le titre. */
  effet: string;
  /** Pour la proposition d'espacer : « Les rappels de révision ». */
  nom: string;
  /** Messages du moteur de la catégorie (vide pour les rappels légers). */
  cles: readonly CleMessage[];
  canal: string;
  couleur: string;
  /** Emoji en tête du titre de la notification. */
  icone: string;
  /** Jours entre deux rappels de la catégorie, par fréquence. */
  ecarts: Readonly<Record<Frequence, number>>;
  /** Libellé de la fréquence normale (les autres se disent par leur écart). */
  normale: string;
  /** Libellés des fréquences espacées, quand l'écart ne suffit pas à les dire. */
  libelles?: Partial<Record<Frequence, string>>;
}

const ECARTS_MOTEUR = { normale: 1, espacee: 2, rare: 7 } as const;

export const CATEGORIES: readonly DefinitionCategorie[] = [
  {
    id: 'seance',
    titre: 'Rappels de séance',
    effet: 'À l’heure de ta séance, avec sa durée.',
    nom: 'Les rappels de séance',
    cles: ['ensemble', 'en_avance', 'retard', 'seance_difficile'],
    canal: 'shuhari-seance',
    couleur: COULEURS_RAPPELS.seance,
    icone: '📘',
    ecarts: ECARTS_MOTEUR,
    normale: 'Quand il faut',
  },
  {
    id: 'epreuve',
    titre: 'Épreuves',
    effet: 'Quand l’épreuve d’un jalon t’attend.',
    nom: 'Les rappels d’épreuve',
    cles: ['epreuve_disponible', 'attend', 'epreuve_reussie', 'epreuve_echouee'],
    canal: 'shuhari-epreuve',
    couleur: COULEURS_RAPPELS.epreuve,
    icone: '☀️',
    ecarts: ECARTS_MOTEUR,
    normale: 'Quand il faut',
  },
  {
    id: 'revision',
    titre: 'Révisions',
    effet: 'Une notion à revoir avant de l’oublier.',
    nom: 'Les rappels de révision',
    cles: ['revision'],
    canal: 'shuhari-revision',
    couleur: COULEURS_RAPPELS.revision,
    icone: '🔁',
    ecarts: ECARTS_MOTEUR,
    normale: 'Quand il faut',
  },
  {
    id: 'plan',
    titre: 'Ton plan',
    effet: 'Quand je te propose de revoir le rythme du plan.',
    nom: 'Les messages sur ton plan',
    cles: ['replanification', 'replanification_date_fixe'],
    canal: 'shuhari-plan',
    couleur: COULEURS_RAPPELS.plan,
    icone: '🧭',
    ecarts: ECARTS_MOTEUR,
    normale: 'Quand il faut',
  },
  {
    id: 'compagnon',
    titre: 'Messages du compagnon',
    effet: 'Quand tu n’as pas donné de nouvelles depuis quelques jours.',
    nom: 'Les messages du compagnon',
    cles: ['absence'],
    canal: 'shuhari-compagnon',
    couleur: COULEURS_RAPPELS.compagnon,
    icone: '✨',
    ecarts: ECARTS_MOTEUR,
    normale: 'Quand il faut',
  },
  {
    id: 'motDuJour',
    titre: 'Mot du jour',
    effet: 'Le matin, un mot de ton étape à placer dans ta journée.',
    nom: 'Les mots du jour',
    cles: [],
    canal: CANAL_LEGER,
    couleur: COULEURS_RAPPELS.legers,
    icone: '✏️',
    ecarts: { normale: 1, espacee: 2, rare: 7 },
    normale: 'Chaque jour',
  },
  {
    id: 'questions',
    titre: 'Petites questions',
    effet: 'Oui ou non, d’une touche. Ta séance s’adapte à ta journée.',
    nom: 'Les petites questions',
    cles: [],
    canal: CANAL_LEGER,
    couleur: COULEURS_RAPPELS.legers,
    icone: '💬',
    ecarts: { normale: 1, espacee: 2, rare: 7 },
    normale: 'Chaque jour',
  },
  {
    id: 'saviezVous',
    titre: 'Le saviez-vous ?',
    effet: 'Un fait surprenant sur ton étape.',
    nom: 'Les « Le saviez-vous ? »',
    cles: [],
    canal: CANAL_SAVOIR,
    couleur: COULEURS_RAPPELS.saviezVous,
    icone: '💡',
    ecarts: { normale: 2, espacee: 4, rare: 7 },
    normale: 'Un jour sur deux',
  },
  {
    // Lot J5 : écarts en jours entre deux jours possibles (logique/souvenirs.ts).
    id: 'souvenirs',
    titre: 'Rappels de ton parcours',
    effet: 'Un mot sur ton chemin, tiré de Ma mémoire, sans jamais citer tes notes.',
    nom: 'Les rappels de ton parcours',
    cles: [],
    canal: CANAL_SOUVENIRS,
    couleur: COULEURS_RAPPELS.souvenirs,
    icone: '🌱',
    ecarts: { normale: 4, espacee: 8, rare: 16 },
    normale: 'Deux fois par semaine au plus',
    libelles: { espacee: 'Une fois par semaine au plus', rare: 'Deux fois par mois au plus' },
  },
];

/** Les canaux Android, dans l'ordre de création. */
export const CANAUX: readonly DefinitionCanal[] = [
  { id: 'shuhari-seance', nom: 'Rappels de séance', description: 'À l’heure de ta séance', haute: true, sonore: true, couleur: COULEURS_RAPPELS.seance },
  { id: 'shuhari-epreuve', nom: 'Épreuves', description: 'Quand l’épreuve d’un jalon t’attend', haute: false, sonore: true, couleur: COULEURS_RAPPELS.epreuve },
  { id: 'shuhari-revision', nom: 'Révisions', description: 'Une notion à revoir', haute: false, sonore: true, couleur: COULEURS_RAPPELS.revision },
  { id: 'shuhari-plan', nom: 'Ton plan', description: 'Propositions pour revoir le rythme', haute: false, sonore: true, couleur: COULEURS_RAPPELS.plan },
  { id: 'shuhari-compagnon', nom: 'Messages du compagnon', description: 'Quand tu n’as pas donné de nouvelles', haute: false, sonore: true, couleur: COULEURS_RAPPELS.compagnon },
  { id: CANAL_LEGER, nom: 'Petites questions et mot du jour', description: 'Deux par jour au plus, sans son ni vibration', haute: false, sonore: false },
  {
    id: CANAL_SAVOIR,
    nom: 'Le saviez-vous ?',
    description: 'Un fait sur ce que tu apprends, sans son ni vibration',
    haute: false,
    sonore: false,
    couleur: COULEURS_RAPPELS.saviezVous,
  },
  {
    id: CANAL_SOUVENIRS,
    nom: 'Rappels de ton parcours',
    description: 'Deux par semaine au plus, à la place du « Le saviez-vous ? », sans son ni vibration',
    haute: false,
    sonore: false,
    couleur: COULEURS_RAPPELS.souvenirs,
  },
  { id: CANAL_REPONSES, nom: 'Réponses notées', description: 'Le « Noté » qui remplace un rappel auquel tu as répondu', haute: false, sonore: false },
];

export function definition(id: CategorieRappel): DefinitionCategorie {
  return CATEGORIES.find((c) => c.id === id)!;
}

export function estCategorieMoteur(id: CategorieRappel): id is CategorieMoteur {
  return (CATEGORIES_MOTEUR as readonly string[]).includes(id);
}

/** La catégorie d'un message du moteur. */
export function categorieDeCle(cle: CleMessage): CategorieMoteur {
  const c = CATEGORIES.find((x) => x.cles.includes(cle));
  return c && estCategorieMoteur(c.id) ? c.id : 'compagnon';
}

// ---------------------------------------------------------------------------
// Réglages par catégorie (J6)
// ---------------------------------------------------------------------------

export interface ReglageRappel {
  actif: boolean;
  frequence: Frequence;
}

export function reglageDe(p: Profil, id: CategorieRappel): ReglageRappel {
  const frequence = p.frequences?.[id] ?? 'normale';
  if (id === 'motDuJour' || id === 'questions' || id === 'saviezVous') return { actif: p[id], frequence };
  if (id === 'souvenirs') return { actif: p.souvenirs !== false, frequence };
  return { actif: !(p.coupees ?? []).includes(id), frequence };
}

/**
 * Le profil avec un nouveau réglage pour une catégorie. Les champs vides disparaissent : un
 * profil revenu aux réglages par défaut est identique à celui d'avant le lot J6.
 */
export function avecReglage(p: Profil, id: CategorieRappel, changement: Partial<ReglageRappel>): Profil {
  const actuel = reglageDe(p, id);
  const r = { ...actuel, ...changement };
  const suite: Profil = { ...p };
  if (id === 'motDuJour' || id === 'questions' || id === 'saviezVous') suite[id] = r.actif;
  else if (id === 'souvenirs') {
    // Absent : activés (lot J5) ; seul `false` les coupe.
    if (r.actif) delete suite.souvenirs;
    else suite.souvenirs = false;
  } else {
    const coupees = CATEGORIES_MOTEUR.filter((c) => (c === id ? !r.actif : (p.coupees ?? []).includes(c)));
    if (coupees.length > 0) suite.coupees = coupees;
    else delete suite.coupees;
  }
  const frequences: Partial<Record<CategorieRappel, Frequence>> = {};
  for (const c of CATEGORIES_RAPPEL) {
    const f = c === id ? r.frequence : p.frequences?.[c];
    if (f && f !== 'normale') frequences[c] = f;
  }
  if (Object.keys(frequences).length > 0) suite.frequences = frequences;
  else delete suite.frequences;
  return suite;
}

/** Jours entre deux rappels de la catégorie pour ce profil. */
export function ecartDe(p: Profil, id: CategorieRappel): number {
  return definition(id).ecarts[reglageDe(p, id).frequence];
}

/** « Quand il faut », « Un jour sur deux », « Chaque semaine »… */
export function libelleFrequence(id: CategorieRappel, f: Frequence): string {
  const d = definition(id);
  if (f === 'normale') return d.normale;
  const libelle = d.libelles?.[f];
  if (libelle) return libelle;
  const ecart = d.ecarts[f];
  if (ecart === 7) return 'Chaque semaine';
  if (ecart === 2) return 'Un jour sur deux';
  return `Un jour sur ${ecart === 4 ? 'quatre' : ecart}`;
}

/**
 * Le filtre des messages du moteur : une catégorie coupée ne part plus ; une catégorie
 * espacée attend son écart depuis son dernier message (envoyé ou déjà programmé). Undefined
 * quand tout est réglé par défaut : la file reste exactement celle d'avant le lot J6.
 */
export function filtreMoteur(p: Profil): FiltreMessage | undefined {
  const regle = CATEGORIES_MOTEUR.some((c) => {
    const r = reglageDe(p, c);
    return !r.actif || r.frequence !== 'normale';
  });
  if (!regle) return undefined;
  return (cle: CleMessage, quand: Instant, suivi: Suivi) => {
    const c = categorieDeCle(cle);
    if (!reglageDe(p, c).actif) return false;
    const ecart = ecartDe(p, c);
    if (ecart <= 1) return true;
    const cles = definition(c).cles;
    const dernier = [...suivi.journal].reverse().find((e) => e.type === 'message' && cles.includes(e.cle));
    return !dernier || ecartJours(jourDe(dernier.quand), jourDe(quand)) >= ecart;
  };
}

/**
 * Un rappel léger (mot du jour, petites questions) part-il ce jour-là ? Coupé : non. Espacé :
 * un jour sur `écart`, compté depuis le début du parcours, pour qu'il ne dépende que de la date.
 */
export function jourPermis(p: Profil, id: CategorieRappel, dateDebut: DateJour, jour: DateJour): boolean {
  if (!reglageDe(p, id).actif) return false;
  const ecart = ecartDe(p, id);
  if (ecart <= 1) return true;
  const n = ecartJours(dateDebut, jour);
  return n >= 0 && n % ecart === 0;
}

// ---------------------------------------------------------------------------
// Rappels souvent ignorés : « On espace ? » (J6)
// ---------------------------------------------------------------------------

/** Rappels mesurés : les derniers de la catégorie depuis la dernière réponse à la proposition. */
export const RAPPELS_MESURES = 5;
/** À partir de combien de rappels sans réponse parmi les mesurés l'application propose d'espacer. */
export const IGNORES_MIN = 4;

/**
 * Pour chacun des derniers rappels de la catégorie dont le délai de réponse est passé : vrai
 * s'il est resté sans réponse. Un message du moteur est ignoré quand aucune réaction (séance,
 * épreuve, révision, réponse au plan) ne suit, le jour même ou le lendemain ; une petite
 * question, quand elle n'a pas eu de réponse. Null : la catégorie n'a pas de réponse mesurable
 * (mot du jour, « Le saviez-vous ? », rappels de ton parcours : sans bouton).
 */
export function rappelsIgnores(
  id: CategorieRappel,
  suivi: Suivi,
  humeur: Humeur,
  aujourdhui: DateJour,
  depuis: DateJour | undefined,
): boolean[] | null {
  if (id === 'motDuJour' || id === 'saviezVous' || id === 'souvenirs') return null;
  if (id === 'questions') {
    return humeur.posees
      .filter((q) => q.jour < aujourdhui && (!depuis || q.jour > depuis))
      .sort((a, b) => (a.quand < b.quand ? -1 : 1))
      .slice(-RAPPELS_MESURES)
      .map((q) => reponseDu(humeur, q.jour, q.moment) === null);
  }
  const cles = definition(id).cles;
  const reactions = suivi.journal.filter(estReaction);
  return suivi.journal
    .filter((e) => e.type === 'message' && cles.includes(e.cle))
    .filter((e) => ajouterJours(jourDe(e.quand), 1) < aujourdhui && (!depuis || jourDe(e.quand) > depuis))
    .slice(-RAPPELS_MESURES)
    .map((m) => {
      const limite = ajouterJours(jourDe(m.quand), 1);
      return !reactions.some((r) => r.quand > m.quand && jourDe(r.quand) <= limite);
    });
}

export interface PropositionEspacer {
  categorie: CategorieRappel;
  /** La fréquence proposée : un cran plus espacée. */
  frequence: Frequence;
}

/**
 * La première catégorie active, pas encore au plus espacé, dont au moins 4 des 5 derniers
 * rappels sont restés sans réponse. Après une réponse à la proposition (espacer, couper ou
 * garder), seuls les rappels suivants comptent : rien n'est reproposé avant 5 nouveaux rappels.
 */
export function propositionEspacer(p: { suivi: Suivi; profil?: Profil }, humeur: Humeur, aujourdhui: DateJour): PropositionEspacer | null {
  const profil = profilDe(p);
  for (const c of CATEGORIES) {
    const r = reglageDe(profil, c.id);
    if (!r.actif || r.frequence === 'rare') continue;
    const ignores = rappelsIgnores(c.id, p.suivi, humeur, aujourdhui, profil.espacerRepondu?.[c.id]);
    if (!ignores || ignores.length < RAPPELS_MESURES) continue;
    if (ignores.filter(Boolean).length < IGNORES_MIN) continue;
    return { categorie: c.id, frequence: r.frequence === 'normale' ? 'espacee' : 'rare' };
  }
  return null;
}

/** La phrase de la ligne « à savoir », sans reproche : on parle des rappels, pas de la personne. */
export function phraseEspacer(x: PropositionEspacer): string {
  return `${definition(x.categorie).nom} restent souvent sans réponse. On les espace ?`;
}

export const ROUTE_ESPACER = '/espacer';

export type ChoixEspacer = Frequence | 'couper' | 'garder';

/** Les choix de l'écran « On espace ? », la fréquence proposée en tête. */
export function choixEspacer(x: PropositionEspacer): { choix: ChoixEspacer; titre: string }[] {
  const autre: Frequence | null = x.frequence === 'espacee' ? 'rare' : null;
  return [
    { choix: x.frequence, titre: libelleFrequence(x.categorie, x.frequence) },
    ...(autre ? [{ choix: autre, titre: libelleFrequence(x.categorie, autre) }] : []),
    { choix: 'couper', titre: 'Ne plus les recevoir' },
    { choix: 'garder', titre: 'Garder comme ça' },
  ];
}

/** Applique la réponse à « On espace ? » et note le jour, pour ne pas reproposer tout de suite. */
export function repondreEspacer(p: Profil, id: CategorieRappel, choix: ChoixEspacer, jour: DateJour): Profil {
  const suite =
    choix === 'garder' ? { ...p } : choix === 'couper' ? avecReglage(p, id, { actif: false }) : avecReglage(p, id, { frequence: choix });
  return { ...suite, espacerRepondu: { ...p.espacerRepondu, [id]: jour } };
}

/** « Fréquence réglée », « Coupés » : confirmation sous l'écran « On espace ? ». */
export function confirmationEspacer(id: CategorieRappel, choix: ChoixEspacer): string {
  const nom = definition(id).nom;
  if (choix === 'garder') return `${nom} restent comme avant.`;
  if (choix === 'couper') return `${nom} sont coupés. Tu peux les remettre dans Réglages.`;
  return `${nom} : ${libelleFrequence(id, choix).toLocaleLowerCase('fr')}. Tu peux changer ça dans Réglages.`;
}

// ---------------------------------------------------------------------------
// Habillage d'une notification (J7)
// ---------------------------------------------------------------------------

/**
 * Les messages qui parlent au nom du compagnon : son nom en titre. Les rappels de ton parcours
 * (lot J5) n'en sont pas : ils gardent leur titre (« Le chemin parcouru »…) et le compagnon les
 * signe déjà en fin de texte.
 */
export const CATEGORIES_RELATIONNELLES: readonly CategorieRappel[] = ['compagnon'];

export interface Apparence {
  titre: string;
  canal: string;
  couleur: string;
}

/**
 * Titre, canal et couleur d'une notification de la catégorie. Une notification relationnelle
 * porte le nom du compagnon en titre, sauf en registre sobre (pas de personnage) ; les autres
 * portent l'icône de la catégorie devant leur titre.
 */
export function apparence(
  id: CategorieRappel,
  titre: string,
  p: { reglages: { registre?: 'personnage' | 'sobre' }; compagnon?: CompagnonChoisi },
): Apparence {
  const d = definition(id);
  const base = { canal: d.canal, couleur: d.couleur };
  if (CATEGORIES_RELATIONNELLES.includes(id) && (p.reglages.registre ?? 'personnage') === 'personnage') {
    return { ...base, titre: compagnonDe(p).nom };
  }
  return { ...base, titre: titre.startsWith(d.icone) ? titre : `${d.icone} ${titre}` };
}

/** La catégorie d'une notification du matin ou de l'après-midi : avec boutons, une petite question ; sans, le mot du jour seul. */
export function categorieLegere(n: { categorie: string | null }): 'questions' | 'motDuJour' {
  return n.categorie ? 'questions' : 'motDuJour';
}

/**
 * La proposition pour une catégorie donnée (écran « On espace ? », ouvert par la ligne « à
 * savoir ») : un cran plus espacé que la fréquence actuelle ; null si la catégorie est
 * inconnue, coupée ou déjà au plus espacé.
 */
export function propositionPour(p: Profil, id: string | undefined): PropositionEspacer | null {
  const c = CATEGORIES.find((x) => x.id === id);
  if (!c) return null;
  const r = reglageDe(p, c.id);
  if (!r.actif || r.frequence === 'rare') return null;
  return { categorie: c.id, frequence: r.frequence === 'normale' ? 'espacee' : 'rare' };
}
