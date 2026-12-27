import {
  type DateJour,
  type ErreurAction,
  type Etat,
  type Instant,
  type OptionReplanification,
  type Resultat,
  type Suivi,
  RYTHME_MAX,
  SEUILS,
  allegerRythme,
  calculerEtat,
  decalerDates,
  ecartJours,
  estSansFin,
  intensifierRythme,
  jourDe,
  optionsDeReplanification,
  pluriel,
  refuserReplanification,
  rythmeNecessaire,
} from '../../../src/index.js';
import { jourEnClair } from '../horloge';
import { type Parcours, type Transformation, messageErreur } from '../parcours';

/**
 * Replanification (lot A4) : ce que montrent la carte « Retard » et l'écran
 * replanifier.tsx. Logique pure, sans React Native ; toutes les règles sont
 * celles du moteur (src/replanification.ts), rien n'est recalculé ici à part
 * la valeur proposée par défaut pour chaque option.
 */

/** Un choix de l'écran : une option du moteur, ou le refus, choix à part entière. */
export type Choix = OptionReplanification | 'refuser';

export const CHOIX: readonly Choix[] = ['decaler', 'alleger', 'intensifier', 'refuser'];

export function estChoix(x: unknown): x is Choix {
  return typeof x === 'string' && (CHOIX as readonly string[]).includes(x);
}

/** Valeur réglable d'une option : jours de décalage, ou séances par semaine. */
export interface Reglage {
  min: number;
  max: number;
  pas: number;
  parDefaut: number;
  unite: 'jour' | 'séance';
}

export interface OptionProposee {
  choix: Choix;
  titre: string;
  /** `null` pour le refus, qui n'a pas de valeur. */
  reglage: Reglage | null;
  /** Faux quand le moteur refuserait toute valeur (ex. : date fixe intenable). */
  disponible: boolean;
  /** Pourquoi l'option n'est pas disponible. */
  raison?: string;
}

const TITRES: Record<Choix, string> = {
  decaler: 'Décaler les dates',
  alleger: 'Alléger le rythme',
  intensifier: 'Intensifier le rythme',
  refuser: 'Refuser : garder le plan',
};

const borner = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** « sam. 17 avr. 2027 ». */
export function dateEnClair(jour: DateJour): string {
  return `${jourEnClair(jour)} ${jour.slice(0, 4)}`;
}

const rythmeDu = (suivi: Suivi) => suivi.plan.rythme.seances_par_semaine;
const parSemaine = (n: number) => `${pluriel(n, 'séance')} par semaine`;

/**
 * Valeur réglable de chaque option, ou `null` si l'option est impossible.
 * - Décaler : de quoi tenir à nouveau le rythme du plan, jusqu'à la date visée
 *   comme jusqu'au jalon de l'étape en cours ; au moins 1 jour, au plus 365.
 * - Alléger : de 1 au rythme actuel ; un cran de moins par défaut.
 * - Intensifier : du rythme nécessaire (rythmeNecessaire) à 14 ; par défaut le
 *   plus grand du rythme nécessaire et du rythme actuel. Impossible si la date
 *   ne peut plus être tenue.
 */
export function reglageDe(suivi: Suivi, choix: Choix, aujourdhui: DateJour): Reglage | null {
  const rythme = borner(rythmeDu(suivi), 1, RYTHME_MAX);
  switch (choix) {
    case 'refuser':
      return null;
    case 'decaler': {
      const etat = calculerEtat(suivi, aujourdhui);
      const restantes = etat.totalSeances - etat.seancesUtilisateur;
      // Une routine n'a pas de fin à tenir : seul le bloc en cours compte.
      const pourLaFin = etat.sansFin ? 0 : Math.ceil((restantes * 7) / rythme) - ecartJours(aujourdhui, suivi.plan.date_cible);
      const courante = etat.etapeCourante;
      const pourLeJalon = courante
        ? ecartJours(courante.etape.jalon.date, aujourdhui) +
          Math.max(1, Math.ceil((Math.max(0, courante.fin - etat.seancesUtilisateur) * 7) / rythme))
        : 0;
      return { min: 1, max: 365, pas: 7, parDefaut: borner(Math.max(pourLaFin, pourLeJalon), 1, 365), unite: 'jour' };
    }
    case 'alleger':
      return { min: 1, max: rythme, pas: 1, parDefaut: Math.max(1, rythme - 1), unite: 'séance' };
    case 'intensifier': {
      const necessaire = rythmeNecessaire(suivi, aujourdhui);
      if (necessaire && !necessaire.tenable) return null;
      const min = necessaire?.seancesParSemaine ?? 1;
      return { min, max: RYTHME_MAX, pas: 1, parDefaut: borner(Math.max(min, rythme), min, RYTHME_MAX), unite: 'séance' };
    }
  }
}

/** Options de l'écran : celles du moteur selon l'échéance du plan, puis le refus. */
export function optionsProposees(suivi: Suivi, aujourdhui: DateJour): OptionProposee[] {
  const choix: Choix[] = [...optionsDeReplanification(suivi.plan), 'refuser'];
  return choix.map((c) => {
    const reglage = reglageDe(suivi, c, aujourdhui);
    const disponible = c === 'refuser' || reglage !== null;
    return {
      choix: c,
      titre: TITRES[c],
      reglage,
      disponible,
      ...(disponible
        ? {}
        : {
            raison: `Même à ${parSemaine(RYTHME_MAX)}, la date du ${dateEnClair(suivi.plan.date_cible)} ne peut plus être tenue.`,
          }),
    };
  });
}

/** Tous les jalons sont validés : il n'y a plus rien à replanifier. */
export function parcoursTermine(suivi: Suivi, aujourdhui: DateJour): boolean {
  return calculerEtat(suivi, aujourdhui).termine;
}

/** Une replanification est-elle en attente de réponse (proposée par le moteur) ? */
export function propositionEnCours(suivi: Suivi, aujourdhui: DateJour): boolean {
  return calculerEtat(suivi, aujourdhui).replanificationProposee;
}

const MESSAGES: Partial<Record<ErreurAction, string>> = {
  option_indisponible: 'Cette option ne correspond pas à l’échéance du plan.',
  valeur_invalide: `Ce réglage n’est pas accepté : il faut au moins le rythme nécessaire, et au plus ${parSemaine(RYTHME_MAX)}.`,
};

const enClair = (e: ErreurAction) => MESSAGES[e] ?? messageErreur(e);

/**
 * Applique un choix au suivi, par les actions du moteur. Le refus n'est noté
 * dans le journal que si une proposition est en cours : sinon, rien à refuser,
 * et noter un refus ferait taire une vraie proposition pendant 7 jours.
 */
export function appliquerChoix(suivi: Suivi, choix: Choix, valeur: number, quand: Instant): Resultat<Suivi, string> {
  let r: Resultat<Suivi, ErreurAction>;
  switch (choix) {
    case 'decaler':
      r = decalerDates(suivi, quand, valeur);
      break;
    case 'alleger':
      r = allegerRythme(suivi, quand, valeur);
      break;
    case 'intensifier':
      r = intensifierRythme(suivi, quand, valeur);
      break;
    case 'refuser':
      if (!propositionEnCours(suivi, jourDe(quand))) return { ok: true, valeur: suivi };
      r = refuserReplanification(suivi, quand);
      break;
  }
  return r.ok ? r : { ok: false, erreur: enClair(r.erreur) };
}

/** Transformation à passer à modifier() d'actions.ts. */
export function transformation(choix: Choix, valeur: number): Transformation {
  return (p: Parcours, quand: Instant) => {
    const r = appliquerChoix(p.suivi, choix, valeur, quand);
    return r.ok ? { ok: true, valeur: { ...p, suivi: r.valeur } } : r;
  };
}

/** Phrase d'effet d'un choix, calculée en l'appliquant pour de faux ; ou la raison du refus du moteur. */
export function apercu(suivi: Suivi, choix: Choix, valeur: number, quand: Instant): Resultat<string, string> {
  const r = appliquerChoix(suivi, choix, valeur, quand);
  if (!r.ok) return r;
  const avant = suivi.plan.date_cible;
  const apres = r.valeur.plan.date_cible;
  const rythme = rythmeDu(r.valeur);
  const sansFin = estSansFin(suivi.plan);
  // Une routine n'a pas d'arrivée : on dit quand tombe le prochain test.
  const test = sansFin ? prochainTest(r.valeur, jourDe(quand)) : apres;
  const fin = sansFin
    ? `prochain test prévu le ${dateEnClair(test)}`
    : apres === avant
      ? `arrivée toujours prévue le ${dateEnClair(apres)}`
      : `arrivée prévue le ${dateEnClair(apres)} au lieu du ${dateEnClair(avant)}`;
  switch (choix) {
    case 'decaler':
      return { ok: true, valeur: `Les dates à venir reculent de ${pluriel(valeur, 'jour')} : ${fin}, toujours ${parSemaine(rythme)}.` };
    case 'alleger':
      return { ok: true, valeur: `Passer à ${parSemaine(rythme)}, jalons recalculés à partir d’aujourd’hui : ${fin}.` };
    case 'intensifier':
      return { ok: true, valeur: `Passer à ${parSemaine(rythme)}, jalons resserrés : ${fin}.` };
    case 'refuser': {
      const suite = r.valeur === suivi ? '' : ` Pas de nouvelle proposition avant ${pluriel(SEUILS.delaiApresReponseJours, 'jour')}.`;
      const echeance = sansFin ? `prochain test prévu le ${dateEnClair(test)}` : `arrivée prévue le ${dateEnClair(avant)}`;
      return { ok: true, valeur: `Le plan reste tel quel : ${echeance}, ${parSemaine(rythme)}.${suite}` };
    }
  }
}

/** Le jalon du bloc en cours : ce qu'une routine annonce à la place d'une arrivée. */
export function prochainTest(suivi: Suivi, aujourdhui: DateJour): DateJour {
  return calculerEtat(suivi, aujourdhui).etapeCourante?.etape.jalon.date ?? suivi.plan.date_cible;
}

/** Texte affiché une fois le choix enregistré. */
export function confirmation(choix: Choix, apres: Suivi, nom = 'Ton soi idéal'): string {
  const echeance = estSansFin(apres.plan)
    ? `prochain test prévu le ${dateEnClair(prochainTest(apres, apres.dateDebut))}`
    : `arrivée prévue le ${dateEnClair(apres.plan.date_cible)}`;
  const plan = `${echeance}, ${parSemaine(rythmeDu(apres))}`;
  if (choix === 'refuser') return `C’est noté, le plan ne change pas : ${plan}.`;
  return `Plan replanifié : ${plan}. ${nom} repart de là où tu en es.`;
}

// ---------------------------------------------------------------------------
// Paramètres de route : présélection d'une option (utilisé par A9, « Je suis bloqué »)
// ---------------------------------------------------------------------------

/** Paramètres de l'écran : `/replanifier?option=alleger&valeur=2`, tous deux facultatifs. */
export interface ParametresReplanifier {
  option?: Choix;
  valeur?: number;
}

/** Route de l'écran de replanification, avec une option (et une valeur) présélectionnées. */
export function routeReplanifier(p: ParametresReplanifier = {}): string {
  const q: string[] = [];
  if (p.option) q.push(`option=${p.option}`);
  if (p.option && p.valeur !== undefined) q.push(`valeur=${p.valeur}`);
  return q.length > 0 ? `/replanifier?${q.join('&')}` : '/replanifier';
}

const premier = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Présélection lue dans les paramètres de route. Une option inconnue, ou que
 * l'échéance du plan n'offre pas (« alleger » sur une date fixe), ou impossible,
 * ne présélectionne rien. Une valeur absente ou hors bornes donne la valeur
 * par défaut de l'option.
 */
export function preselection(
  params: Readonly<Record<string, string | string[] | undefined>>,
  suivi: Suivi,
  aujourdhui: DateJour,
): { choix: Choix; valeur: number } | null {
  const option = premier(params.option);
  if (!estChoix(option)) return null;
  const proposee = optionsProposees(suivi, aujourdhui).find((o) => o.choix === option);
  if (!proposee?.disponible) return null;
  const r = proposee.reglage;
  if (!r) return { choix: option, valeur: 0 };
  const brute = premier(params.valeur);
  const n = brute !== undefined && /^\d+$/.test(brute) ? Number(brute) : NaN;
  return { choix: option, valeur: Number.isInteger(n) && n >= r.min && n <= r.max ? n : r.parDefaut };
}

// ---------------------------------------------------------------------------
// Carte « Retard » de l'écran Aujourd'hui
// ---------------------------------------------------------------------------

function pourquoi(suivi: Suivi, etat: Etat, nom: string): string {
  if (etat.joursAttenteCompagnon >= SEUILS.joursAttenteReplanification)
    return `${nom} t’attend au jalon depuis ${pluriel(etat.joursAttenteCompagnon, 'jour')}.`;
  if (etat.dateProjetee)
    return `Au rythme actuel, l’arrivée serait le ${dateEnClair(etat.dateProjetee)}, après la date visée du ${dateEnClair(suivi.plan.date_cible)}.`;
  return 'Le plan semble difficile à tenir.';
}

/** Contenu de la carte « Retard », ou `null` quand le moteur ne propose pas de replanification. */
/** `nom` : le compagnon dans la phrase (lot U2, section 6.6), « Ton soi idéal » en registre sobre. */
export function carteRetard(
  suivi: Suivi,
  aujourdhui: DateJour,
  nom = 'Ton soi idéal',
): { constat: string; proposition: string } | null {
  const etat = calculerEtat(suivi, aujourdhui);
  if (!etat.replanificationProposee) return null;
  let proposition: string;
  if (suivi.plan.echeance !== 'fixe') {
    proposition = 'Tu peux décaler les dates, alléger le rythme, ou garder le plan tel quel.';
  } else {
    const n = rythmeNecessaire(suivi, aujourdhui);
    const date = dateEnClair(suivi.plan.date_cible);
    proposition =
      n && !n.tenable
        ? `Ta date du ${date} ne peut plus être tenue, même à ${parSemaine(RYTHME_MAX)}.`
        : `Pour tenir ta date du ${date}, il faudrait ${parSemaine(n?.seancesParSemaine ?? 1)}.`;
  }
  return { constat: pourquoi(suivi, etat, nom), proposition };
}
