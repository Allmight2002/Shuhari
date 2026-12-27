import * as mots from './mots';
import {
  calculerEtat,
  type DateJour,
  dernieresMesures,
  exercicesDeSeance,
  indexerEtapes,
  type LigneExercice,
  modeleDe,
  pluriel,
  seancesDeclarables,
} from '../../../src/index.js';
import { jourDe, type Parcours, type VueDuJour } from '../parcours';
import {
  capitale,
  contenuBilan,
  contenuEpreuve,
  contenuEvaluationDepart,
  contenuEvaluationFinale,
  contenuReplanification,
  contenuSeance,
  contenuTermine,
  jourEnLong,
} from './aujourdhui';
import { type MesureDemandee, mesuresDemandees } from './epreuve';
import { evaluationAPasser } from './evaluation';
import { type EtatAstre, type Galaxie, type Selection } from './galaxie';
import { dues } from './revision';

/**
 * Écran principal (lot S, docs/spec-simplification.md) : la carte, la zone du jour qui brille,
 * la feuille du jour et la feuille d'un autre astre. Logique de présentation pure, sans React
 * Native, testée par tests/app-accueil.test.ts. Les règles de chaque lot d'origine (A2 à A7)
 * ne changent pas : ce fichier les met en mots pour l'accueil.
 */

// ---------------------------------------------------------------------------
// Le compteur unique (section 2, principe 3 ; décision S-D1)
// ---------------------------------------------------------------------------

export interface Compteur {
  valeur: number;
  max: number;
  /** « Séance 3 sur 43 ». */
  legende: string;
}

/** « 1 séance faite », « 3 séances faites ». */
const seancesFaites = (n: number) => `${pluriel(n, 'séance')} faite${n > 1 ? 's' : ''}`;

export function compteur(vue: VueDuJour): Compteur {
  const e = vue.etat;
  // Une routine n'a pas de total : la barre suit le bloc en cours, jusqu'au prochain test.
  if (e.sansFin && e.etapeCourante) {
    const max = e.etapeCourante.fin - e.etapeCourante.debut;
    const valeur = Math.min(max, Math.max(0, e.seancesUtilisateur - e.etapeCourante.debut));
    return { valeur, max, legende: seancesFaites(e.seancesUtilisateur) };
  }
  const max = vue.etat.totalSeances;
  const valeur = Math.min(vue.etat.seancesUtilisateur, max);
  return { valeur, max, legende: `Séance ${valeur} sur ${max}` };
}

// ---------------------------------------------------------------------------
// La zone du jour (section 3)
// ---------------------------------------------------------------------------

/** La zone qui brille : l'objectif en fin de parcours, sinon la planète en cours. */
export function zoneDuJour(g: Galaxie, p: Parcours, aujourdhui: DateJour): Selection | null {
  const fin = evaluationAPasser(p, 'finale', aujourdhui) !== null || g.enCours === null;
  if (fin) return g.soleils.length > 0 ? { type: 'soleil', index: g.soleils.length - 1 } : null;
  return { type: 'planete', index: g.enCours! };
}

export function memeZone(a: Selection | null, b: Selection | null): boolean {
  return a !== null && b !== null && a.type === b.type && a.index === b.index;
}

/** Où en est la journée : la séance attend, elle est faite, ou elle est reportée à demain. */
export type EtatDuJour = 'attend' | 'faite' | 'reportee';

/**
 * Vrai si la tâche du jour a été notée ce jour-là : une séance, une épreuve ou l'évaluation
 * finale. L'évaluation de départ, facultative, ne remplace pas la séance du jour (spec § 3).
 */
export function actifCeJour(p: Parcours, aujourdhui: DateJour): boolean {
  return p.suivi.journal.some(
    (e) =>
      (e.type === 'seance' || e.type === 'epreuve' || (e.type === 'evaluation' && e.moment === 'finale')) &&
      jourDe(e.quand) === aujourdhui,
  );
}

/**
 * `reporte` : le dernier jour où l'utilisateur a répondu « Pas aujourd'hui » (stockage de
 * l'écran, hors du parcours ; décision S-D2).
 */
export function etatDuJour(p: Parcours, aujourdhui: DateJour, reporte: DateJour | null): EtatDuJour {
  if (actifCeJour(p, aujourdhui)) return 'faite';
  if (reporte === aujourdhui) return 'reportee';
  return 'attend';
}

/** Ce que l'écran montre autour de la zone du jour. */
export interface Indices {
  /** Le halo pulse (S-D3) ; sinon il reste allumé, immobile. */
  pulse: boolean;
  /** L'étiquette « Touche ta planète » sous la zone. */
  etiquette: string | null;
}

export function indices(etat: EtatDuJour, sobre: boolean): Indices {
  const attend = etat === 'attend';
  return {
    pulse: attend,
    etiquette: attend ? `Touche ${sobre ? 'ta place' : `ta ${mots.etape()}`}` : null,
  };
}

/** Le geste que l'utilisateur vient de faire, pour la bulle du compagnon. */
export type Geste = 'fait' | 'reporte' | null;

/** La bulle du compagnon : « Séance notée. », « À demain. », sinon la phrase de situation. */
export function bulleCompagnon(situation: string, geste: Geste): string {
  if (geste === 'fait') return 'Séance notée.';
  if (geste === 'reporte') return 'À demain.';
  return capitale(situation);
}

// ---------------------------------------------------------------------------
// La feuille du jour (section 4)
// ---------------------------------------------------------------------------

export type FeuilleDuJour =
  | {
      type: 'seance';
      surtitre: string;
      titre: string;
      /** Faux quand le moteur refuserait la déclaration (épreuve due, parcours fini). */
      peutDeclarer: boolean;
      /** Lot J2 : séances déclarables d'un coup (« J'en ai fait plusieurs » à partir de 2). */
      declarables: number;
      /** Entraînement : « Bloc 2 sur 12 · test dans 8 séances ». */
      repere?: string;
      /** Entraînement : les exercices de la séance, avec séries et répétitions. */
      exercices?: LigneExercice[];
      /** Test de départ d'un entraînement : les mesures à noter (facultatif). */
      mesuresDepart?: MesureDemandee[];
    }
  | { type: 'action'; surtitre: string; titre: string; ligne: string | null; bouton: string; route: string };

/** Libellé du bouton de la feuille du jour (lot J2) : « C'est fait », ou avec le nombre de séances. */
export function libelleDeclaration(nombre: number): string {
  return nombre <= 1 ? 'C’est fait' : `C’est fait · ${nombre} séances`;
}

export function feuilleDuJour(p: Parcours, vue: VueDuJour, aujourdhui: DateJour): FeuilleDuJour {
  const finale = contenuEvaluationFinale(p, aujourdhui);
  if (finale) return { type: 'action', surtitre: 'Évaluation finale', titre: finale.ligne ?? finale.titre, ligne: null, bouton: finale.bouton, route: finale.route };
  if (calculerEtat(p.suivi, aujourdhui).termine) {
    const t = contenuTermine();
    return { type: 'action', surtitre: t.titre, titre: vue.objectif, ligne: null, bouton: 'Voir mon bilan', route: t.route };
  }
  const e = contenuEpreuve(p, aujourdhui);
  if (e) return { type: 'action', surtitre: e.surtitre, titre: e.titre, ligne: e.ligne, bouton: e.bouton, route: '/epreuve' };
  const s = contenuSeance(vue);
  const duree = vue.prochaineSeance ? ` · ${vue.prochaineSeance.duree} min` : '';
  const declarables = s.peutAvancer ? seancesDeclarables(p.suivi, aujourdhui) : 0;
  const detail = detailSeance(p, aujourdhui);
  const semaine = detail?.semaine ? ` · semaine ${detail.semaine}` : '';
  return {
    type: 'seance',
    surtitre: `Séance du jour${semaine}${duree}`,
    titre: s.titre,
    peutDeclarer: s.peutAvancer,
    declarables,
    ...(detail ? { repere: detail.repere } : {}),
    ...(detail && detail.exercices.length > 0 ? { exercices: detail.exercices } : {}),
    ...(detail && detail.mesuresDepart.length > 0 ? { mesuresDepart: detail.mesuresDepart } : {}),
  };
}

/** La prochaine séance d'un entraînement : ses exercices, ou les mesures du test de départ. */
function detailSeance(p: Parcours, aujourdhui: DateJour) {
  const etat = calculerEtat(p.suivi, aujourdhui);
  const courante = etat.etapeCourante;
  if (!courante || etat.seancesUtilisateur >= courante.fin) return null;
  const plan = p.suivi.plan;
  const seance = courante.etape.seances[etat.seancesUtilisateur - courante.debut];
  const modele = seance ? modeleDe(plan, seance) : null;
  if (!seance || !modele) return null;
  const noms = modele.test ? plan.programme!.mesures.map((m) => m.nom) : [];
  return {
    repere: `Bloc ${courante.index + 1}${etat.sansFin ? '' : ` sur ${indexerEtapes(plan).length}`} · test dans ${pluriel(courante.fin - etat.seancesUtilisateur, 'séance')}`,
    semaine: modele.test ? null : (seance.semaine ?? null),
    exercices: exercicesDeSeance(plan, seance, dernieresMesures(p.suivi.journal)),
    mesuresDepart: mesuresDemandees(p, noms),
  };
}

export interface LigneASavoir {
  /** Lot N : « alleger », « heure-seance » et « prenom » viennent de logique/rappels.ts ; lot J6 : « espacer ». */
  id: 'revisions' | 'replanification' | 'bilan' | 'evaluation_depart' | 'alleger' | 'espacer' | 'heure-seance' | 'prenom';
  phrase: string;
  lien: string;
  route: string;
  puce: 'alerte' | 'lueur';
}

export const LIGNES_A_SAVOIR_MAX = 2;

/**
 * Au plus deux lignes en bas de la feuille du jour : les révisions dues, puis une seule parmi
 * le plan qui glisse, un nouveau bilan et l'évaluation de départ (règles des lots A3, A4, A7, A2).
 */
export function lignesASavoir(p: Parcours, aujourdhui: DateJour): LigneASavoir[] {
  const lignes: LigneASavoir[] = [];
  const n = dues(p, aujourdhui).length;
  if (n > 0) lignes.push({ id: 'revisions', phrase: `${pluriel(n, 'notion')} à réviser.`, lien: 'Réviser', route: '/revision', puce: 'lueur' });
  const r = contenuReplanification(p, aujourdhui);
  const b = contenuBilan(p, aujourdhui);
  const d = contenuEvaluationDepart(p, aujourdhui);
  if (r) lignes.push({ id: 'replanification', phrase: r.phrase, lien: r.lien, route: r.route, puce: 'alerte' });
  else if (b) lignes.push({ id: 'bilan', phrase: b.phrase, lien: b.lien, route: b.route, puce: 'lueur' });
  else if (d) lignes.push({ id: 'evaluation_depart', phrase: `Facultatif : ${d.phrase.charAt(0).toLocaleLowerCase('fr')}${d.phrase.slice(1)}`, lien: d.lien, route: d.route, puce: 'lueur' });
  return lignes.slice(0, LIGNES_A_SAVOIR_MAX);
}

// ---------------------------------------------------------------------------
// La feuille d'un autre astre (section 5)
// ---------------------------------------------------------------------------

export interface FeuilleAstre {
  surtitre: string;
  titre: string;
  lignes: string[];
  /** Soleil allumé : ouvre son bilan. */
  bilan: string | null;
}

function etatPlanete(e: EtatAstre): string {
  return e === 'acquise' ? 'faite' : e === 'en_cours' ? 'en cours' : 'à venir';
}

export function feuilleAstre(g: Galaxie, sel: Selection, objectif: string): FeuilleAstre | null {
  if (sel.type === 'planete') {
    const p = g.planetes[sel.index];
    if (!p) return null;
    const lignes =
      p.etat === 'acquise'
        ? ['Jalon validé.']
        : p.etat === 'en_cours'
          ? [`${p.seancesFaites} séance${p.seancesFaites > 1 ? 's' : ''} faite${p.seancesFaites > 1 ? 's' : ''} sur ${p.seancesTotal}.`]
          : [`${pluriel(p.seancesTotal, 'séance')}.`];
    return { surtitre: `Étape ${p.numero} · ${etatPlanete(p.etat)}`, titre: p.titre, lignes, bilan: null };
  }
  const s = g.soleils[sel.index];
  if (!s) return null;
  if (s.objectif) {
    return {
      surtitre: 'Ton objectif',
      titre: objectif,
      lignes: [s.etat === 'acquise' ? 'Atteint.' : `${s.etapesAcquises} étape${s.etapesAcquises > 1 ? 's' : ''} validée${s.etapesAcquises > 1 ? 's' : ''} sur ${s.etapesTotal} pour sa compétence : ${s.titre}.`],
      bilan: s.etat === 'acquise' ? `/bilan?competence=${s.index}` : null,
    };
  }
  if (s.etat === 'acquise') return { surtitre: 'Compétence acquise', titre: s.titre, lignes: [], bilan: `/bilan?competence=${s.index}` };
  return {
    surtitre: `Compétence · ${s.etat === 'en_cours' ? 'en cours' : 'à venir'}`,
    titre: s.titre,
    lignes: [
      s.etat === 'en_cours'
        ? `${s.etapesAcquises} étape${s.etapesAcquises > 1 ? 's' : ''} validée${s.etapesAcquises > 1 ? 's' : ''} sur ${s.etapesTotal}.`
        : `${pluriel(s.etapesTotal, 'étape')} à parcourir.`,
    ],
    bilan: null,
  };
}

// ---------------------------------------------------------------------------
// Mon parcours (section 7)
// ---------------------------------------------------------------------------

export interface EnTeteParcours {
  /** Deux lignes au plus : séances, date d'arrivée projetée. */
  lignes: string[];
}

export function enTeteParcours(vue: VueDuJour, aujourdhui: DateJour): EnTeteParcours {
  const e = vue.etat;
  const lignes = [e.sansFin ? `${seancesFaites(e.seancesUtilisateur)}.` : `${pluriel(e.seancesUtilisateur, 'séance')} sur ${e.totalSeances}.`];
  if (e.dateProjetee) lignes.push(`Arrivée prévue le ${jourEnLong(e.dateProjetee, aujourdhui).split(' ').slice(1).join(' ')}.`);
  return { lignes };
}
