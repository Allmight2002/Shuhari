import { type Instant, type Suivi, calculerEtat, jourDe } from '../../../src/index.js';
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
  /**
   * Index de la compétence en cours (lot R) : l'écran propose « Une lecture sur ce sujet »
   * quand une lecture conseillée l'accompagne. `null` quand le parcours est terminé.
   */
  competence: number | null;
  /** Alléger ou décaler, dans cet ordre, quand l'échéance du plan le permet. */
  replanifier: RenvoiReplanification[];
  /** Explication quand ni l'allègement ni le décalage ne sont possibles, sinon `null`. */
  sansReplanification: string | null;
  /** Route de l'écran de replanification sans présélection (date fixe), sinon `null`. */
  revoirLePlan: string | null;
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
export function recours(suivi: Suivi, quand: Instant): Recours {
  const etat = calculerEtat(suivi, jourDe(quand));
  const courante = etat.etapeCourante;
  if (etat.termine || !courante) {
    return {
      moment: 'termine',
      contexte: 'Le parcours est terminé : il n’y a plus de séance ni d’épreuve en cours.',
      competence: null,
      replanifier: [],
      sansReplanification: null,
      revoirLePlan: null,
    };
  }

  const enSeance = etat.seancesUtilisateur < courante.fin;
  const seance = enSeance ? courante.etape.seances[etat.seancesUtilisateur - courante.debut]! : null;

  const replanifier = renvois(suivi, quand);
  const fixe = suivi.plan.echeance === 'fixe';
  return {
    moment: enSeance ? 'seance' : 'epreuve',
    contexte: enSeance
      ? `Séance en cours : ${seance!.titre}, étape « ${courante.etape.titre} ».`
      : `L’épreuve de l’étape « ${courante.etape.titre} » t’attend.`,
    competence: courante.competence,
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
