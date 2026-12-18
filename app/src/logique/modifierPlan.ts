import {
  CAPACITE_MAX,
  type DateJour,
  type ErreurModification,
  type Evenement,
  type ModificationPlan,
  NOTIONS_ETAPE_MAX,
  NOTION_MAX,
  type Plan,
  type Resultat,
  SEANCES_ETAPE_MAX,
  TITRE_ETAPE_MAX,
  droitsCompetence,
  droitsDuSuivi,
  dureeMoyenneSeances,
  modifierPlanAvantAdoption,
  modifierSuivi,
  pluriel,
} from '../../../src/index.js';
import type { Parcours, Transformation } from '../parcours';
import type { NoteMemoire } from './memoire';

/**
 * Modifier son plan (lot J9, docs/spec-modifier-plan.md) : logique de l'écran, sans React
 * Native, testée par tests/app-modifier-plan.test.ts. Les règles sont celles du moteur
 * (src/modification.ts) ; ce module prépare ce que l'écran montre et dit les refus en clair.
 *
 * Avant l'adoption, l'éditeur change le plan de l'aperçu (rien n'est noté). Après, chaque
 * modification passe par modifier() d'actions.ts : le moteur la note dans le journal.
 */

export { CAPACITE_MAX, NOTIONS_ETAPE_MAX, NOTION_MAX, SEANCES_ETAPE_MAX, TITRE_ETAPE_MAX };

export type EtatEtape = 'validee' | 'commencee' | 'libre';

export interface LigneEtape {
  /** Place dans la compétence. */
  place: number;
  titre: string;
  seances: number;
  etat: EtatEtape;
  /** Mention montrée sous le titre, ou null. */
  mention: string | null;
  retirable: boolean;
}

export interface LigneCompetence {
  index: number;
  titre: string;
  capacites: { index: number; texte: string; retirable: boolean }[];
  etapes: LigneEtape[];
  /** Places où une étape peut s'insérer, dans l'ordre (vide : compétence acquise ou figée). */
  insertions: number[];
}

/** Ce que l'éditeur sait du parcours : rien avant l'adoption, les étapes figées et validées après. */
export interface Droits {
  figees: number;
  validees: number;
}

export const DROITS_AVANT_ADOPTION: Droits = { figees: 0, validees: 0 };

/** Droits d'un parcours en cours. */
export function droitsDuParcours(p: Parcours, aujourdhui: DateJour): Droits {
  return droitsDuSuivi(p.suivi, aujourdhui);
}

/** Les lignes de l'éditeur : chaque compétence, ses capacités, ses étapes et ce qu'on peut en faire. */
export function lignesEditeur(plan: Plan, droits: Droits): LigneCompetence[] {
  return plan.competences.map((c, ic) => {
    const d = droitsCompetence(plan, ic, droits.figees, droits.validees);
    const etapes: LigneEtape[] = c.etapes.map((e, ie) => {
      const x = d.etapes[ie]!;
      const etat: EtatEtape = x.index < droits.validees ? 'validee' : x.figee ? 'commencee' : 'libre';
      const mention =
        etat === 'validee'
          ? 'Validée : elle se renomme, mais reste dans le plan.'
          : etat === 'commencee'
            ? 'Commencée : elle se renomme, mais reste dans le plan.'
            : null;
      return { place: ie, titre: e.titre, seances: e.seances.length, etat, mention, retirable: x.retrait === null };
    });
    const insertions =
      d.insertionDes === null ? [] : Array.from({ length: c.etapes.length - d.insertionDes + 1 }, (_, i) => d.insertionDes! + i);
    return {
      index: ic,
      titre: c.titre,
      capacites: c.capacites.map((t, i) => ({ index: i, texte: t, retirable: c.capacites.length > 1 })),
      etapes,
      insertions,
    };
  });
}

/** Où s'insère une étape, en clair : « Au début », « Après « Variables » ». */
export function libelleInsertion(plan: Plan, competence: number, place: number): string {
  const c = plan.competences[competence];
  if (!c || place === 0) return 'Au début de la compétence';
  return `Après « ${c.etapes[place - 1]?.titre ?? ''} »`;
}

/** Les notions tapées par la personne, séparées par des virgules, des points-virgules ou des retours à la ligne. */
export function lireNotions(texte: string): string[] {
  return [...new Set(texte.split(/[,;\n]/).map((n) => n.trim().replace(/\s+/g, ' ')).filter((n) => n.length > 0))];
}

/** Séances proposées par défaut pour une étape ajoutée : la moyenne du plan, arrondie, au moins 1. */
export function seancesParDefaut(plan: Plan): number {
  const etapes = plan.competences.flatMap((c) => c.etapes);
  if (etapes.length === 0) return 3;
  const moyenne = etapes.reduce((s, e) => s + e.seances.length, 0) / etapes.length;
  return Math.min(SEANCES_ETAPE_MAX, Math.max(1, Math.round(moyenne)));
}

/** Ce qui sera ajouté, en une ligne, sous le formulaire. */
export function resumeAjout(plan: Plan, seances: number): string {
  const jours = Math.max(1, Math.ceil((seances * 7) / plan.rythme.seances_par_semaine));
  return `${pluriel(seances, 'séance')} de ${dureeMoyenneSeances(plan)} min, environ ${pluriel(jours, 'jour')} au rythme du plan. L’épreuve de fin d’étape sera une auto-évaluation.`;
}

/** Les refus du moteur, en phrases. */
export function phraseErreur(e: ErreurModification): string {
  switch (e) {
    case 'texte_invalide':
      return 'Écris un texte, sans dépasser la longueur permise.';
    case 'etape_figee':
      return 'Cette étape est validée ou commencée : tu peux la renommer, pas la retirer ni placer une étape avant elle.';
    case 'competence_acquise':
      return 'Cette compétence est acquise : on n’y ajoute plus d’étape.';
    case 'competence_vide':
      return 'C’est la seule étape de cette compétence : elle reste.';
    case 'capacite_unique':
      return 'Une compétence garde au moins une capacité.';
    case 'notion_evaluee':
      return 'Cette étape porte une notion de l’évaluation que tu as déjà passée : elle reste.';
    case 'date_fixe_depassee':
      return 'Ta date visée est fixe : cette étape la dépasserait. Retire une étape ou ajoute moins de séances.';
    case 'valeur_invalide':
      return `Choisis entre 1 et ${SEANCES_ETAPE_MAX} séances.`;
    case 'parcours_termine':
      return 'Ce parcours est terminé.';
    default:
      return 'Cette modification n’a pas pu être faite. Rien n’a changé.';
  }
}

/** Avant l'adoption : la modification appliquée au plan de l'aperçu, ou la phrase du refus. */
export function modifierApercu(plan: Plan, depart: DateJour, m: ModificationPlan): Resultat<Plan, string> {
  const r = modifierPlanAvantAdoption(plan, depart, m);
  return r.ok ? r : { ok: false, erreur: phraseErreur(r.erreur) };
}

/**
 * Les notes de Ma mémoire désignent l'étape en cours par sa position : une étape retirée ou
 * insérée avant elle les décale. Les notes de l'étape retirée passent à celle qui prend sa place.
 */
export function recalerNotes(notes: readonly NoteMemoire[], m: ModificationPlan, plan: Plan): NoteMemoire[] {
  if (m.action !== 'retirer_etape' && m.action !== 'ajouter_etape') return [...notes];
  let global = 0;
  for (let i = 0; i < m.competence; i += 1) global += plan.competences[i]?.etapes.length ?? 0;
  global += m.action === 'retirer_etape' ? m.etape : m.position;
  return notes.map((n) => {
    if (n.etape === null) return n;
    if (m.action === 'ajouter_etape' && n.etape >= global) return { ...n, etape: n.etape + 1 };
    if (m.action === 'retirer_etape' && n.etape > global) return { ...n, etape: n.etape - 1 };
    return n;
  });
}

/** Après l'adoption : transformation pour modifier() d'actions.ts. */
export function transformationModification(m: ModificationPlan): Transformation {
  return (p, quand) => {
    const r = modifierSuivi(p.suivi, quand, m);
    if (!r.ok) return { ok: false, erreur: phraseErreur(r.erreur) };
    const memoire = p.memoire ? { memoire: recalerNotes(p.memoire, m, p.suivi.plan) } : {};
    return { ok: true, valeur: { ...p, suivi: r.valeur, ...memoire } };
  };
}

/** La phrase de confirmation après une modification réussie. */
export function confirmationModification(m: ModificationPlan): string {
  switch (m.action) {
    case 'renommer_etape':
      return 'Étape renommée.';
    case 'retirer_etape':
      return 'Étape retirée. Les dates suivantes avancent d’autant.';
    case 'ajouter_etape':
      return 'Étape ajoutée. Les dates suivantes reculent d’autant.';
    case 'renommer_capacite':
      return 'Capacité renommée.';
    case 'retirer_capacite':
      return 'Capacité retirée.';
    case 'ajouter_capacite':
      return 'Capacité ajoutée.';
  }
}

/** Ligne de Ma mémoire pour une modification notée dans le journal. */
export function texteModification(e: Extract<Evenement, { type: 'modification' }>): string {
  switch (e.action) {
    case 'renommer_etape':
      return `Étape renommée : « ${e.texte} ».`;
    case 'retirer_etape':
      return `Étape retirée : « ${e.texte} ».`;
    case 'ajouter_etape':
      return `Étape ajoutée : « ${e.texte} ».`;
    case 'renommer_capacite':
      return `Capacité renommée : « ${e.texte} ».`;
    case 'retirer_capacite':
      return `Capacité retirée : « ${e.texte} ».`;
    case 'ajouter_capacite':
      return `Capacité ajoutée : « ${e.texte} ».`;
  }
}
