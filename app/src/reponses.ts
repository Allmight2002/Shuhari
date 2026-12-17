import type { CleMessage, Instant, NotificationProgrammee, Plan } from '../../src/index.js';
import { type ActionNotification, type Parcours, repondre } from './parcours';
import { CATEGORIE_GENERIQUE, categoriesQuestions } from './logique/revision';

/**
 * Registre des catégories de notification : les boutons qu'une notification
 * propose, et ce que fait chacun. Logique pure, sans React Native : ce fichier
 * est chargé aussi par la tâche d'arrière-plan (index.ts → tache.ts → actions.ts).
 *
 * Pour ajouter une catégorie : écrire sa fonction `repondre` dans
 * app/src/logique/<sujet>.ts, puis ajouter UNE entrée à la fin de REPONSES.
 * notifications.ts déclare les catégories et actions.ts aiguille les réponses
 * à partir de ce registre : ni l'un ni l'autre n'est à modifier.
 *
 * Lot P1 : REPONSES ne contient que les catégories fixes. Les catégories des questions
 * de révision dépendent du plan du parcours : `registre(plan)` les ajoute.
 */

/** Android coupe les libellés au-delà de 10 caractères avec trois boutons (prototype, Xiaomi). */
export const LIBELLE_MAX = 10;
export const BOUTONS_MAX = 3;

export interface BoutonNotification {
  /** Identifiant de l'action, reçu dans la réponse ; unique dans sa catégorie. */
  id: string;
  /** Libellé du bouton : 10 caractères au plus. */
  titre: string;
  /** Champ de saisie ouvert par le bouton ; le texte saisi arrive dans `repondre`. */
  saisie?: { indication: string; envoyer: string };
  /** Ouvre l'application au lieu de répondre en arrière-plan (faux par défaut). */
  ouvreApplication?: boolean;
}

export interface ReponseNotification {
  parcours: Parcours;
  /** Texte de la notification « Noté » qui remplace celle à laquelle on a répondu. */
  confirmation: string;
}

/** Données portées par la notification programmée (au moins `cle`, `quand`, `categorie`). */
export type DonneesNotification = Readonly<Record<string, unknown>>;

/** Ce qu'une catégorie peut changer à une notification de la file avant sa programmation. */
export interface Habillage {
  texte: string;
  /** Catégorie, donc boutons, de cette notification ; `null` : aucun bouton. */
  categorie: string | null;
  /** Données transmises à `repondre` (ex. : la question de révision posée). */
  donnees: Readonly<Record<string, string | number>>;
}

export interface CategorieNotification {
  /** Identifiant de la catégorie : lettres minuscules, chiffres et « _ » (ni « - » ni « : »). */
  id: string;
  /** Trois boutons au plus. */
  boutons: readonly BoutonNotification[];
  /** Clés des messages du moteur dont la notification porte cette catégorie. */
  cles: readonly CleMessage[];
  /**
   * Réponse à un bouton de la catégorie, sous forme de fonction pure. Elle ne
   * reçoit que les actions déclarées dans `boutons`. Elle ne lève pas
   * d'exception : un refus du moteur se dit dans la confirmation.
   */
  repondre: (
    p: Parcours,
    action: string,
    quand: Instant,
    texte?: string,
    donnees?: DonneesNotification,
  ) => ReponseNotification;
  /**
   * Facultatif : adapte une notification de la file qui porte l'une des `cles`
   * (texte, catégorie précise, données). Par défaut : texte du moteur, cette catégorie.
   */
  habiller?: (n: NotificationProgrammee, p: Parcours) => Habillage;
}

/** Séance : déclarer depuis la notification les messages après lesquels une séance peut se déclarer. */
const SEANCE: CategorieNotification = {
  id: 'seance',
  boutons: [
    { id: 'avance', titre: "J'ai fait" },
    { id: 'retiens', titre: 'Je retiens', saisie: { indication: 'Ce que je retiens', envoyer: 'Envoyer' } },
    { id: 'demain', titre: 'Demain' },
  ],
  cles: ['ensemble', 'en_avance', 'retard', 'absence', 'seance_difficile'],
  // aiguiller() ne transmet que les actions déclarées dans `boutons`.
  repondre: (p, action, quand, texte) => repondre(p, action as ActionNotification, quand, texte),
};

/** Catégories fixes, dans l'ordre de déclaration ; pour une clé, la première qui la liste l'emporte. */
export const REPONSES: readonly CategorieNotification[] = [
  SEANCE,
  CATEGORIE_GENERIQUE,
  // Lots suivants : une entrée par ligne, ajoutée à la fin.
];

/** Registre complet pour un plan : les catégories fixes, puis celles de ses questions de révision. */
export function registre(plan?: Plan): readonly CategorieNotification[] {
  return plan ? [...REPONSES, ...categoriesQuestions(plan)] : REPONSES;
}

export function categorie(id: string | null | undefined, plan?: Plan): CategorieNotification | null {
  return registre(plan).find((c) => c.id === id) ?? null;
}

/** Catégorie d'une notification selon la clé de son message ; `null` : aucun bouton. */
export function categorieDe(cle: CleMessage): string | null {
  return REPONSES.find((c) => c.cles.includes(cle))?.id ?? null;
}

/** Texte, catégorie et données d'une notification de la file, avant sa programmation. */
export function habillage(n: NotificationProgrammee, p: Parcours): Habillage {
  const c = REPONSES.find((x) => x.cles.includes(n.cle));
  if (c?.habiller) return c.habiller(n, p);
  return { texte: n.texte, categorie: c?.id ?? null, donnees: {} };
}

/**
 * Catégorie d'une réponse reçue : celle enregistrée dans les données de la
 * notification, sinon celle donnée par le système, sinon celle de la clé du
 * message (notifications programmées avant l'ajout de `categorie` aux données).
 */
export function categorieDeReponse(donnees: DonneesNotification, categorieSysteme: string | null): string | null {
  if (typeof donnees.categorie === 'string') return donnees.categorie;
  if (categorieSysteme) return categorieSysteme;
  return typeof donnees.cle === 'string' ? categorieDe(donnees.cle as CleMessage) : null;
}

/** La catégorie si elle existe (pour ce plan) et déclare ce bouton ; sinon `null` (la réponse est ignorée). */
export function categoriePourAction(id: string | null, action: string, plan?: Plan): CategorieNotification | null {
  const c = categorie(id, plan);
  return c && c.boutons.some((b) => b.id === action) ? c : null;
}

export interface ReponseRecue {
  categorie: string | null;
  action: string;
  quand: Instant;
  texte?: string;
  donnees?: DonneesNotification;
}

/** Aiguille une réponse vers sa catégorie ; `null` si la catégorie ou le bouton est inconnu (rien ne change). */
export function aiguiller(
  p: Parcours,
  r: ReponseRecue,
  liste: readonly CategorieNotification[] = registre(p.suivi.plan),
): ReponseNotification | null {
  const c = liste.find((x) => x.id === r.categorie);
  if (!c || !c.boutons.some((b) => b.id === r.action)) return null;
  return c.repondre(p, r.action, r.quand, r.texte, r.donnees ?? {});
}

/** Contrôle du registre (tests) : identifiants, nombre et longueur des boutons. */
export function erreursRegistre(liste: readonly CategorieNotification[] = REPONSES): string[] {
  const erreurs: string[] = [];
  const ids = new Set<string>();
  for (const c of liste) {
    if (!/^[a-z0-9_]+$/.test(c.id)) erreurs.push(`${c.id} : identifiant de catégorie invalide`);
    if (ids.has(c.id)) erreurs.push(`${c.id} : catégorie en double`);
    ids.add(c.id);
    if (c.boutons.length === 0 || c.boutons.length > BOUTONS_MAX) erreurs.push(`${c.id} : 1 à ${BOUTONS_MAX} boutons`);
    const actions = new Set<string>();
    for (const b of c.boutons) {
      if ([...b.titre].length > LIBELLE_MAX) erreurs.push(`${c.id}.${b.id} : « ${b.titre} » dépasse ${LIBELLE_MAX} caractères`);
      if (actions.has(b.id)) erreurs.push(`${c.id}.${b.id} : bouton en double`);
      actions.add(b.id);
    }
  }
  return erreurs;
}
