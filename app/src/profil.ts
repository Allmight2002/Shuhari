/**
 * Le profil de l'utilisateur (lot N, docs/spec-notifications.md, sections 7 et 8) : son prénom
 * et les interrupteurs des petits rappels. Rangé sous la clé AsyncStorage
 * « shuhari.profil », écrit avec le journal comme le compagnon (stockage.ts) et inclus dans la
 * sauvegarde (champ « profil »). Logique pure, sans React Native.
 *
 * Valeur absente ou illisible : pas de prénom, mot du jour, petites questions et « Le saviez-vous ? » activés.
 */

export const CLE_PROFIL = 'shuhari.profil';

/**
 * Lot J6 : les catégories de rappels réglables une à une. Les cinq premières sont des messages
 * du moteur ; les trois dernières sont les rappels légers du lot N, qui gardent leur booléen.
 */
export const CATEGORIES_MOTEUR = ['seance', 'epreuve', 'revision', 'plan', 'compagnon'] as const;
export type CategorieMoteur = (typeof CATEGORIES_MOTEUR)[number];
export const CATEGORIES_RAPPEL = [...CATEGORIES_MOTEUR, 'motDuJour', 'questions', 'saviezVous', 'souvenirs'] as const;
export type CategorieRappel = (typeof CATEGORIES_RAPPEL)[number];
/** « normale » : comme avant le lot J6 ; « espacee » et « rare » laissent plus de jours entre deux. */
export const FREQUENCES = ['normale', 'espacee', 'rare'] as const;
export type Frequence = (typeof FREQUENCES)[number];
/** Longueur du prénom après suppression des espaces autour (section 7). */
export const PRENOM_MAX = 24;

export interface Profil {
  /** Absent : l'application salue sans prénom. */
  prenom?: string;
  /** Mot du jour dans la notification du matin (activé par défaut). */
  motDuJour: boolean;
  /** Petites questions et score d'humeur (activés par défaut). */
  questions: boolean;
  /** « Le saviez-vous ? » un jour sur deux (activé par défaut, section 6.4). */
  saviezVous: boolean;
  /**
   * Rappels qui se souviennent (lot J5, section 6.5) : absent ou vrai, activés ; seul `false` les
   * coupe. Facultatif pour que les profils et sauvegardes d'avant le lot restent identiques.
   */
  souvenirs?: boolean;
  /** Lot J6 : fréquence par catégorie ; absente, « normale ». */
  frequences?: Partial<Record<CategorieRappel, Frequence>>;
  /** Lot J6 : catégories du moteur coupées (les rappels légers ont leur booléen ci-dessus). */
  coupees?: CategorieMoteur[];
  /** Lot J6 : jour de la dernière réponse à « On espace ? », par catégorie. */
  espacerRepondu?: Partial<Record<CategorieRappel, string>>;
}

export function profilParDefaut(): Profil {
  return { motDuJour: true, questions: true, saviezVous: true };
}

/** Erreur à montrer sous le champ du prénom, ou null s'il convient (vide = pas de prénom). */
export function erreurPrenom(prenom: string): string | null {
  return [...prenom.trim()].length > PRENOM_MAX ? `Le prénom tient en ${PRENOM_MAX} caractères au plus.` : null;
}

/** Le prénom retenu : sans espaces autour ; vide, trop long ou absent, undefined. */
export function prenomRetenu(prenom: unknown): string | undefined {
  if (typeof prenom !== 'string') return undefined;
  const p = prenom.trim().replace(/\s+/g, ' ');
  return p.length > 0 && [...p].length <= PRENOM_MAX ? p : undefined;
}

/** Profil avec un nouveau prénom (vide : le prénom est retiré). */
export function avecPrenom(p: Profil, prenom: string): Profil {
  const suite: Profil = { ...p };
  const retenu = prenomRetenu(prenom);
  if (retenu) suite.prenom = retenu;
  else delete suite.prenom;
  return suite;
}

/** Profil lu dans une donnée quelconque (clé stockée ou champ d'une sauvegarde) ; illisible : par défaut. */
export function profilValide(donnees: unknown): Profil {
  if (typeof donnees !== 'object' || donnees === null || Array.isArray(donnees)) return profilParDefaut();
  const o = donnees as Record<string, unknown>;
  const prenom = prenomRetenu(o.prenom);
  const frequences = dictionnaire(o.frequences, (v): v is Frequence => (FREQUENCES as readonly unknown[]).includes(v));
  const espacerRepondu = dictionnaire(o.espacerRepondu, (v): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v));
  const coupees = Array.isArray(o.coupees)
    ? CATEGORIES_MOTEUR.filter((c) => (o.coupees as unknown[]).includes(c))
    : [];
  return {
    ...(prenom ? { prenom } : {}),
    motDuJour: o.motDuJour !== false,
    questions: o.questions !== false,
    saviezVous: o.saviezVous !== false,
    ...(o.souvenirs === false ? { souvenirs: false } : {}),
    ...(frequences ? { frequences } : {}),
    ...(coupees.length > 0 ? { coupees } : {}),
    ...(espacerRepondu ? { espacerRepondu } : {}),
  };
}

/** Lot J6 : les entrées valides d'un objet indexé par catégorie ; aucune, undefined. */
function dictionnaire<T>(brut: unknown, valide: (v: unknown) => v is T): Partial<Record<CategorieRappel, T>> | undefined {
  if (typeof brut !== 'object' || brut === null || Array.isArray(brut)) return undefined;
  const o = brut as Record<string, unknown>;
  const r: Partial<Record<CategorieRappel, T>> = {};
  for (const c of CATEGORIES_RAPPEL) {
    const v = o[c];
    if (valide(v)) r[c] = v;
  }
  return Object.keys(r).length > 0 ? r : undefined;
}

/** Valeur brute de la clé « shuhari.profil ». */
export function lireProfilStocke(brut: string | null): Profil {
  if (brut === null) return profilParDefaut();
  try {
    return profilValide(JSON.parse(brut));
  } catch {
    return profilParDefaut();
  }
}

/** Le profil d'un parcours : celui rangé avec lui, sinon le profil par défaut. */
export function profilDe(p: { profil?: Profil }): Profil {
  return p.profil ?? profilParDefaut();
}

/** « Bonjour, Bonheur » avant 18:00, « Bonsoir, Bonheur » ensuite ; sans prénom, « Bonjour » ou « Bonsoir ». */
export function salutation(p: Profil, heure: string): string {
  const mot = heure < '18:00' ? 'Bonjour' : 'Bonsoir';
  return p.prenom ? `${mot}, ${p.prenom}` : mot;
}
