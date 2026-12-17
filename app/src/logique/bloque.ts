import {
  type EntreeCatalogue,
  type Instant,
  type Suivi,
  calculerEtat,
  indexerEtapes,
  jourDe,
} from '../../../src/index.js';
import { CATALOGUE_EXEMPLE } from '../moteur';
import { apercu, optionsProposees, routeReplanifier } from './replanification';

/**
 * « Je suis bloqué » (lot A9) : ce que montre l'écran bloque.tsx. Logique
 * pure, sans React Native. Rien n'est écrit dans le journal : l'écran ouvre
 * des ressources ou renvoie à l'écran de replanification (lot A4), où seul
 * un choix validé par l'utilisateur modifie le plan.
 *
 * Ni le moteur ni docs/regles-et-tests.md ne prévoient ce recours : le
 * comportement ci-dessous est une proposition, à valider.
 */

/** Une ressource du catalogue telle que l'écran l'affiche. */
export interface RessourceProposee {
  id: string;
  titre: string;
  source: string;
  url: string;
  duree: number;
  /** Notions de la ressource. */
  notions: string[];
}

/** Renvoi vers l'écran de replanification, avec l'option présélectionnée. */
export interface RenvoiReplanification {
  option: 'alleger' | 'decaler';
  titre: string;
  /** Effet de l'option avec sa valeur par défaut, tel que le calcule l'écran d'A4. */
  effet: string;
  route: string;
}

export interface Recours {
  /** Où en est l'utilisateur : une séance à faire, l'épreuve du jalon, ou plus rien. */
  moment: 'seance' | 'epreuve' | 'termine';
  /** Phrase d'introduction de l'écran. */
  contexte: string;
  /** 1. Ressource(s) à revoir : celle de la séance en cours, ou celles de l'étape si l'épreuve attend. */
  aRevoir: RessourceProposee[];
  /** 2. Autres ressources du catalogue sur les mêmes notions (au plus ALTERNATIVES_MAX). */
  alternatives: RessourceProposee[];
  /** 3. Alléger ou décaler, dans cet ordre, quand l'échéance du plan le permet. */
  replanifier: RenvoiReplanification[];
  /** Explication quand ni l'allègement ni le décalage ne sont possibles, sinon `null`. */
  sansReplanification: string | null;
  /** Route de l'écran de replanification sans présélection (date fixe), sinon `null`. */
  revoirLePlan: string | null;
}

export const ALTERNATIVES_MAX = 3;

const enProposition = (r: EntreeCatalogue): RessourceProposee => ({
  id: r.id,
  titre: r.titre,
  source: r.source,
  url: r.url,
  duree: r.duree_min,
  notions: [...r.notions],
});

/**
 * Ressources des séances jusqu'à la position de l'utilisateur, séance en cours
 * comprise : une alternative n'est proposée que si tous ses prérequis en font
 * partie (même règle que le plan : pas de ressource avant son prérequis).
 */
function ressourcesVues(suivi: Suivi, jusqua: number): Set<string> {
  const vues = new Set<string>();
  for (const x of indexerEtapes(suivi.plan)) {
    x.etape.seances.forEach((s, i) => {
      if (x.debut + i < jusqua) vues.add(s.ressource);
    });
  }
  return vues;
}

/**
 * Autres ressources du catalogue partageant au moins une notion avec les
 * ressources à revoir, dont les prérequis sont déjà vus. Les plus proches
 * (le plus de notions en commun) d'abord, puis dans l'ordre du catalogue.
 */
export function alternatives(
  aRevoir: readonly EntreeCatalogue[],
  vues: ReadonlySet<string>,
  catalogue: readonly EntreeCatalogue[],
): EntreeCatalogue[] {
  const exclues = new Set(aRevoir.map((r) => r.id));
  const notions = new Set(aRevoir.flatMap((r) => r.notions));
  return catalogue
    .map((r, rang) => ({ r, rang, communes: r.notions.filter((n) => notions.has(n)).length }))
    .filter(({ r, communes }) => communes > 0 && !exclues.has(r.id) && r.prerequis.every((p) => vues.has(p)))
    .sort((a, b) => b.communes - a.communes || a.rang - b.rang)
    .slice(0, ALTERNATIVES_MAX)
    .map(({ r }) => r);
}

const TITRES = { alleger: 'Alléger le rythme', decaler: 'Décaler les dates' } as const;

function renvois(suivi: Suivi, quand: Instant): RenvoiReplanification[] {
  const options = optionsProposees(suivi, jourDe(quand));
  const resultat: RenvoiReplanification[] = [];
  for (const option of ['alleger', 'decaler'] as const) {
    const o = options.find((x) => x.choix === option);
    if (!o?.disponible || !o.reglage) continue;
    // Alléger n'a pas de sens au rythme minimal : rien de plus léger.
    if (option === 'alleger' && o.reglage.parDefaut >= o.reglage.max) continue;
    const effet = apercu(suivi, option, o.reglage.parDefaut, quand);
    if (!effet.ok) continue;
    resultat.push({ option, titre: TITRES[option], effet: effet.valeur, route: routeReplanifier({ option }) });
  }
  return resultat;
}

/** Contenu de l'écran « Je suis bloqué » à l'instant `quand`. */
export function recours(suivi: Suivi, quand: Instant, catalogue: readonly EntreeCatalogue[] = CATALOGUE_EXEMPLE): Recours {
  const etat = calculerEtat(suivi, jourDe(quand));
  const courante = etat.etapeCourante;
  if (etat.termine || !courante) {
    return {
      moment: 'termine',
      contexte: 'Le parcours est terminé : il n’y a plus de séance ni d’épreuve en cours.',
      aRevoir: [],
      alternatives: [],
      replanifier: [],
      sansReplanification: null,
      revoirLePlan: null,
    };
  }

  const trouver = (id: string) => catalogue.find((c) => c.id === id);
  const enSeance = etat.seancesUtilisateur < courante.fin;
  const seances = enSeance
    ? [courante.etape.seances[etat.seancesUtilisateur - courante.debut]!]
    : courante.etape.seances;
  const aRevoir = [...new Set(seances.map((s) => s.ressource))]
    .map(trouver)
    .filter((r): r is EntreeCatalogue => r !== undefined);
  const vues = ressourcesVues(suivi, enSeance ? etat.seancesUtilisateur + 1 : courante.fin);

  const replanifier = renvois(suivi, quand);
  const fixe = suivi.plan.echeance === 'fixe';
  return {
    moment: enSeance ? 'seance' : 'epreuve',
    contexte: enSeance
      ? `Séance en cours : ${seances[0]!.titre}, étape « ${courante.etape.titre} ».`
      : `L’épreuve de l’étape « ${courante.etape.titre} » t’attend.`,
    aRevoir: aRevoir.map(enProposition),
    alternatives: alternatives(aRevoir, vues, catalogue).map(enProposition),
    replanifier,
    sansReplanification:
      replanifier.length > 0
        ? null
        : fixe
          ? 'Ta date est fixe : elle ne peut ni reculer ni s’alléger. Tu peux revoir le plan pour en adapter le rythme.'
          : 'Le rythme est déjà au plus léger.',
    revoirLePlan: fixe ? routeReplanifier() : null,
  };
}
