import { type DateJour, ajouterJours, maxDate } from "./dates.js";
import { indexerEtapes } from "./plan.js";
import type { Evenement, Exercice, Plan, ResultatsMesures, Seance, UniteExercice, ModeleSeance } from "./types.js";

/**
 * Entraînement (docs/spec-entrainement.md) : ce que la séance du jour demande. L'IA écrit les
 * exercices et les règles de progression ; ces fonctions ne font que les appliquer.
 */

/** La séance type d'une séance du plan ; null pour une séance d'apprentissage. */
export function modeleDe(plan: Plan, seance: Seance): ModeleSeance | null {
  if (seance.modele === undefined) return null;
  return plan.programme?.modeles[seance.modele] ?? null;
}

/**
 * Le dernier résultat retenu de chaque mesure : celui du test de départ ou d'une épreuve
 * réussie. Un test raté ne baisse ni la barre à atteindre ni les séries.
 */
export function dernieresMesures(journal: readonly Evenement[]): ResultatsMesures {
  const r: ResultatsMesures = {};
  for (const e of journal) {
    if (e.type === "seance" || (e.type === "epreuve" && e.reussie)) Object.assign(r, e.mesures);
  }
  return r;
}

/** Un test est réussi quand aucune mesure ne recule par rapport au dernier résultat retenu. */
export function testReussi(noms: readonly string[], nouvelles: ResultatsMesures, precedentes: ResultatsMesures): boolean {
  return noms.every((n) => !Object.hasOwn(precedentes, n) || (nouvelles[n] ?? 0) >= precedentes[n]!);
}

/** Vrai si `valeurs` donne un nombre positif ou nul à chacune des mesures de `noms`. */
export function mesuresCompletes(noms: readonly string[], valeurs: ResultatsMesures): boolean {
  return noms.every((n) => Object.hasOwn(valeurs, n) && Number.isFinite(valeurs[n]) && valeurs[n]! >= 0);
}

type Place = Pick<Seance, "semaine" | "bloc" | "allegee">;

/** La quantité par série d'un exercice, à la place donnée dans le programme. */
export function quantitePrevue(ex: Exercice, place: Place, allegement: number, mesures: ResultatsMesures): number {
  const dernier = ex.mesure !== undefined && Object.hasOwn(mesures, ex.mesure) ? mesures[ex.mesure]! : null;
  const reglee = dernier !== null && ex.part_du_max !== undefined && dernier > 0;
  const base = reglee ? ex.part_du_max! * dernier! : ex.quantite + (ex.ajout_par_bloc ?? 0) * (place.bloc ?? 0);
  const q = place.allegee ? base * allegement : base + (ex.ajout_par_semaine ?? 0) * ((place.semaine ?? 1) - 1);
  return Math.max(1, Math.round(q));
}

const COURT: Record<UniteExercice, string> = { repetitions: "", secondes: " s", minutes: " min" };
const LONG: Record<UniteExercice, string> = { repetitions: " répétitions", secondes: " s", minutes: " min" };

/** « 4 × 9 », « 3 × 35 s », « 5 min », « 20 répétitions ». */
export function libelleQuantite(series: number, quantite: number, unite: UniteExercice): string {
  return series === 1 ? `${quantite}${LONG[unite]}` : `${series} × ${quantite}${COURT[unite]}`;
}

export interface LigneExercice {
  nom: string;
  /** « 4 × 9 ». */
  quantite: string;
  /** Consigne et repos, ou chaîne vide. */
  detail: string;
  /** La même chose la semaine d'avant du même bloc, si elle demandait moins ; sinon null. */
  avant: string | null;
}

/** Les exercices de la séance, prêts à afficher ; vide pour une séance sans exercice. */
export function exercicesDeSeance(plan: Plan, seance: Seance, mesures: ResultatsMesures): LigneExercice[] {
  const modele = modeleDe(plan, seance);
  if (!modele) return [];
  const allegement = plan.programme!.allegement;
  return modele.exercices.map((ex) => {
    const q = quantitePrevue(ex, seance, allegement, mesures);
    const avant =
      !seance.allegee && (seance.semaine ?? 1) > 1
        ? quantitePrevue(ex, { ...seance, semaine: seance.semaine! - 1 }, allegement, mesures)
        : null;
    const detail = [ex.consigne?.trim(), ex.repos_s ? `repos ${ex.repos_s} s` : null]
      .filter((x): x is string => !!x)
      .map((x, i) => (i === 0 ? x.charAt(0).toLocaleUpperCase("fr") + x.slice(1) : x))
      .join(" · ");
    return {
      nom: ex.nom,
      quantite: libelleQuantite(ex.series, q, ex.unite),
      detail,
      avant: avant !== null && avant < q ? libelleQuantite(ex.series, avant, ex.unite) : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Routine sans date de fin (docs/spec-entrainement.md, section 4)
// ---------------------------------------------------------------------------

/** Blocs non validés gardés devant soi, celui en cours compris. */
export const BLOCS_D_AVANCE = 2;

/** Vrai pour un entraînement sans date de fin. */
export function estSansFin(plan: Plan): boolean {
  return plan.programme?.sans_fin !== undefined;
}

/**
 * Ajoute à la fin d'une routine les blocs qu'il faut pour qu'il en reste BLOCS_D_AVANCE à
 * valider. Un bloc ajouté reprend les séances types de la dernière phase, au même rang
 * (`bloc`) : les exercices sans mesure ne montent plus, les autres suivent les tests.
 * Rend le plan reçu, inchangé, quand il n'y a rien à ajouter.
 */
export function prolongerRoutine(plan: Plan, jalonsValides: number, aujourdhui: DateJour): Plan {
  if (!estSansFin(plan) || indexerEtapes(plan).length - jalonsValides >= BLOCS_D_AVANCE) return plan;
  const copie = structuredClone(plan);
  while (indexerEtapes(copie).length - jalonsValides < BLOCS_D_AVANCE) {
    if (!ajouterBloc(copie, aujourdhui)) return plan;
  }
  return copie;
}

/** Ajoute un bloc à la dernière phase ; faux quand le plan n'a plus de séance type à reprendre. */
function ajouterBloc(plan: Plan, aujourdhui: DateJour): boolean {
  const { modeles, sans_fin } = plan.programme!;
  const repris = (s: Seance) => s.modele !== undefined && modeles[s.modele] !== undefined && !modeles[s.modele]!.test;
  const etapes = indexerEtapes(plan);
  const source = [...etapes].reverse().find((x) => x.etape.seances.some(repris));
  const derniere = etapes.at(-1);
  if (!source || !derniere || !sans_fin) return false;

  const dejaFaites = plan.competences[source.competence]!.etapes.flatMap((e) => e.seances).filter(repris);
  const tour = [...new Set(dejaFaites.map((s) => s.modele!))].sort((a, b) => a - b);
  const precedente = dejaFaites.at(-1)!;
  let rang = tour.indexOf(precedente.modele!) + 1;

  const semaines = sans_fin.semaines_par_bloc;
  const seances: Seance[] = [];
  for (let semaine = 1; semaine <= semaines; semaine += 1) {
    for (let s = 0; s < plan.rythme.seances_par_semaine; s += 1) {
      const modele = tour[rang % tour.length]!;
      rang += 1;
      seances.push({
        titre: modeles[modele]!.titre,
        duree_min: modeles[modele]!.duree_min,
        modele,
        semaine,
        bloc: precedente.bloc ?? 0,
        ...(semaine === semaines && semaines >= 3 ? { allegee: true } : {}),
      });
    }
  }

  const competence = plan.competences.at(-1)!;
  // Un test passé tard ne date pas le bloc suivant dans le passé.
  const date = ajouterJours(maxDate(derniere.etape.jalon.date, aujourdhui), semaines * 7);
  competence.etapes.push({
    titre: `${competence.titre}, bloc ${competence.etapes.length + 1}`,
    notions: [...source.etape.notions],
    seances,
    jalon: { date, epreuve: structuredClone(source.etape.jalon.epreuve) },
  });
  plan.date_cible = maxDate(plan.date_cible, date);
  return true;
}
