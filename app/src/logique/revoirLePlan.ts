import { type DateJour, type Instant, type Resultat, type Suivi, SEUILS, estSansFin, jourDe, pluriel } from '../../../src/index.js';
import type { RenvoiReplanification } from './bloque';
import {
  type Choix,
  type OptionProposee,
  type Reglage,
  appliquerChoix,
  carteRetard,
  optionsProposees,
  prochainTest,
} from './replanification';

/**
 * Présentation des écrans « Revoir le plan » et « Je bloque » (lot V4b, sections 10.6 et
 * 10.7), sans React Native. Les règles restent celles d'A4 (logique/replanification.ts) et
 * d'A9 (logique/bloque.ts) : ce module ne fait que les dire plus court.
 */

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** « 13 avril », « 1er mai » ; l'année seulement si ce n'est pas celle de `reference` (section 9). */
export function dateCourte(jour: DateJour, reference: DateJour): string {
  const [a, m, j] = jour.split('-').map(Number);
  const annee = a === Number(reference.slice(0, 4)) ? '' : ` ${a}`;
  return `${j === 1 ? '1er' : j} ${MOIS[(m ?? 1) - 1]}${annee}`;
}

const parSemaine = (n: number) => `${pluriel(n, 'séance')} par semaine`;

/** Question en tête de l'écran : celle de la maquette quand le plan glisse. */
export function questionReplanifier(suivi: Suivi, aujourdhui: DateJour): string {
  return carteRetard(suivi, aujourdhui) ? 'Le plan glisse un peu. Que veux-tu faire ?' : 'Que veux-tu changer ?';
}

/** Une phrase de raison sous la question : le constat d'A4, ou ce que fait l'écran. */
export function raisonReplanifier(suivi: Suivi, aujourdhui: DateJour, nom?: string): string {
  return carteRetard(suivi, aujourdhui, nom)?.constat ?? 'Rien ne change tant que tu n’appliques pas ton choix.';
}

/** Titre d'une option : « Garder le plan » pour le refus (section 10.6), sinon celui d'A4. */
export function titreOption(o: Pick<OptionProposee, 'choix' | 'titre'>): string {
  return o.choix === 'refuser' ? 'Garder le plan' : o.titre;
}

/**
 * Ligne d'effet d'une option, calculée comme l'aperçu d'A4 (le choix appliqué pour de faux)
 * et dite en une ligne : « Arrivée le 13 avril · rythme inchangé ». En cas de refus du
 * moteur, son message.
 */
export function effetCourt(suivi: Suivi, choix: Choix, valeur: number, quand: Instant): Resultat<string, string> {
  const r = appliquerChoix(suivi, choix, valeur, quand);
  if (!r.ok) return r;
  const aujourdhui = jourDe(quand);
  // Une routine n'a pas d'arrivée : on dit quand tombe le prochain test.
  const arrivee = estSansFin(suivi.plan)
    ? `prochain test le ${dateCourte(prochainTest(r.valeur, aujourdhui), aujourdhui)}`
    : `arrivée le ${dateCourte(r.valeur.plan.date_cible, aujourdhui)}`;
  const rythme = r.valeur.plan.rythme.seances_par_semaine;
  switch (choix) {
    case 'decaler':
      return { ok: true, valeur: `${arrivee.charAt(0).toUpperCase()}${arrivee.slice(1)} · rythme inchangé` };
    case 'alleger':
    case 'intensifier':
      return { ok: true, valeur: `${parSemaine(rythme)} · ${arrivee}` };
    case 'refuser':
      // Même règle qu'apercu() : le refus n'écrit rien quand aucune proposition n'attend.
      return {
        ok: true,
        valeur:
          r.valeur === suivi
            ? 'Rien ne change'
            : `Rien ne change, la carte se tait ${pluriel(SEUILS.delaiApresReponseJours, 'jour')}`,
      };
  }
}

/** Ligne d'effet affichée sous une option : raison d'indisponibilité, effet court, ou erreur du moteur. */
export function ligneOption(suivi: Suivi, o: OptionProposee, valeur: number, quand: Instant): { texte: string; erreur: boolean } {
  if (!o.disponible) return { texte: o.raison ?? '', erreur: true };
  const e = effetCourt(suivi, o.choix, valeur, quand);
  return e.ok ? { texte: e.valeur, erreur: false } : { texte: e.erreur, erreur: true };
}

export interface ReglageCompteur {
  /** Libellé à gauche du compteur (maquette Replanifier.png). */
  libelle: string;
  format: (v: number) => string;
  libelleMoins: string;
  libellePlus: string;
}

/** Libellés du compteur de l'option sélectionnée : jours de décalage ou séances par semaine. */
export function reglageCompteur(r: Reglage): ReglageCompteur {
  const unite = r.unite === 'jour' ? 'jour' : 'séance';
  return {
    libelle: r.unite === 'jour' ? 'Décaler de' : 'Par semaine',
    format: (v) => pluriel(v, unite),
    libelleMoins: `Moins ${pluriel(r.pas, unite)}`,
    libellePlus: `Plus ${pluriel(r.pas, unite)}`,
  };
}

// ---------------------------------------------------------------------------
// « Je bloque »
// ---------------------------------------------------------------------------

/**
 * Surtitres des sections de « Je bloque ». Depuis le lot R, l'écran ne propose plus de
 * ressource à ouvrir : il adapte le plan et, quand une lecture conseillée accompagne la
 * compétence en cours, il y renvoie.
 */
export const SECTIONS_BLOQUE = { adapter: 'Adapter le plan', lecture: 'Une lecture sur ce sujet' } as const;

/**
 * Ligne d'effet d'un renvoi vers Revoir le plan (alléger, décaler), au format de l'écran
 * Revoir le plan, avec la valeur par défaut que l'écran présélectionnera. À défaut, l'effet
 * calculé par A9.
 */
export function effetRenvoi(suivi: Suivi, renvoi: RenvoiReplanification, quand: Instant): string {
  const o = optionsProposees(suivi, jourDe(quand)).find((x) => x.choix === renvoi.option);
  if (!o?.reglage) return renvoi.effet;
  const e = effetCourt(suivi, renvoi.option, o.reglage.parDefaut, quand);
  return e.ok ? e.valeur : renvoi.effet;
}
