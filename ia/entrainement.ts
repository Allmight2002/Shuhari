import {
  type Competence,
  type Etape,
  type Exercice,
  type Mesure,
  type ModeleSeance,
  type Plan,
  type Resultat,
  type Seance,
  type TypeParcours,
  EXERCICES_PAR_SEANCE_MAX,
  MESURES_MAX,
  UNITES_EXERCICE,
  ajouterJours,
  ecartJours,
  nettoyerAdaptation,
  validerPlanAvecCatalogue,
} from "../src/index.js";
import { extraireJson } from "../outils/plan/commandes.js";
import type { DemandePlan } from "./contrat.js";

/**
 * Entraînement (docs/spec-entrainement.md) : lit le programme compact écrit par l'IA (phases,
 * séances types, mesures, règle de progression) et le déroule semaine par semaine en un plan
 * ordinaire. L'IA choisit les exercices et les nombres ; ce fichier ne fait que les répéter.
 */

export const PHASES_MAX = 6;
export const SEANCES_PAR_PHASE_MAX = 4;
export const SEMAINES_PAR_BLOC = { min: 3, max: 6 } as const;

export interface PhaseIA {
  titre: string;
  capacite: string;
  semaines: number;
  /** Mixte : ce que la personne vérifie aussi au test, pour la partie à apprendre. */
  verification?: string;
  seances: ModeleSeance[];
}

export interface ProgrammeIA {
  adaptation?: string;
  semaines_par_bloc: number;
  allegement: number;
  mesures: Mesure[];
  phases: PhaseIA[];
}

/** Ce que l'IA écrit d'avance pour une routine sans date de fin : la première année. */
export const SEMAINES_ROUTINE = 52;

/** Un entraînement sans date de fin : demandé par l'application, et pour ce type seulement. */
export function estRoutine(d: Pick<DemandePlan, "sans_fin">, type: TypeParcours): boolean {
  return d.sans_fin === true && type === "entrainement";
}

/** La demande d'une routine : la date choisie au formulaire ne compte pas, on écrit la première année. */
export function demandeDeRoutine(d: DemandePlan): DemandePlan {
  return { ...d, date_cible: ajouterJours(d.depart, SEMAINES_ROUTINE * 7), echeance: "souple" };
}

/** Semaines entières du programme : le dernier test tombe au plus tard à la date visée. */
export function semainesDuProgramme(d: Pick<DemandePlan, "depart" | "date_cible">): number {
  return Math.max(2, Math.floor(ecartJours(d.depart, d.date_cible) / 7));
}

type Objet = Record<string, unknown>;
const estObjet = (v: unknown): v is Objet => typeof v === "object" && v !== null && !Array.isArray(v);
const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const estEntier = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const estNombre = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

/** Un exercice bien formé, ou les erreurs à renvoyer à l'IA. Les champs en trop sont retirés. */
function lireExercice(x: unknown, c: string, mesures: ReadonlyMap<string, string>, erreurs: string[]): Exercice | null {
  if (!estObjet(x)) {
    erreurs.push(`${c} : objet attendu`);
    return null;
  }
  const avant = erreurs.length;
  const nom = texte(x.nom);
  if (nom === "") erreurs.push(`${c}.nom : texte non vide attendu`);
  if (!estEntier(x.series, 1, 30)) erreurs.push(`${c}.series : entier entre 1 et 30 attendu`);
  if (!estEntier(x.quantite, 1, 1000)) erreurs.push(`${c}.quantite : entier entre 1 et 1000 attendu`);
  if (!UNITES_EXERCICE.includes(x.unite as (typeof UNITES_EXERCICE)[number])) {
    erreurs.push(`${c}.unite : ${UNITES_EXERCICE.join(", ")} attendu`);
  }
  const ex = { nom, series: x.series, quantite: x.quantite, unite: x.unite } as Exercice;
  if (estEntier(x.repos_s, 0, 600)) ex.repos_s = x.repos_s;
  if (texte(x.consigne) !== "") ex.consigne = texte(x.consigne);
  for (const cle of ["ajout_par_semaine", "ajout_par_bloc"] as const) {
    if (x[cle] === undefined || x[cle] === null) continue;
    if (estNombre(x[cle], 0, 100)) ex[cle] = x[cle];
    else erreurs.push(`${c}.${cle} : nombre positif ou nul attendu`);
  }
  const mesure = texte(x.mesure);
  if (mesure !== "") {
    if (!mesures.has(mesure)) erreurs.push(`${c}.mesure : « ${mesure} » n'est pas une des mesures du programme`);
    else if (mesures.get(mesure) !== x.unite) erreurs.push(`${c}.mesure : « ${mesure} » n'a pas la même unité que l'exercice`);
    else if (!estNombre(x.part_du_max, 0.05, 2)) erreurs.push(`${c}.part_du_max : nombre entre 0.05 et 2 attendu avec « mesure »`);
    else {
      ex.mesure = mesure;
      ex.part_du_max = x.part_du_max;
    }
  }
  return erreurs.length === avant ? ex : null;
}

function lireMesures(v: unknown, erreurs: string[]): Mesure[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > MESURES_MAX) {
    erreurs.push(`programme.mesures : de 1 à ${MESURES_MAX} mesures attendues`);
    return [];
  }
  const r: Mesure[] = [];
  v.forEach((m, i) => {
    const c = `programme.mesures[${i}]`;
    if (!estObjet(m)) return void erreurs.push(`${c} : objet attendu`);
    const nom = texte(m.nom);
    if (nom === "" || r.some((x) => x.nom === nom)) return void erreurs.push(`${c}.nom : nom non vide et différent des autres attendu`);
    if (!UNITES_EXERCICE.includes(m.unite as Mesure["unite"])) return void erreurs.push(`${c}.unite : ${UNITES_EXERCICE.join(", ")} attendu`);
    r.push({ nom, unite: m.unite as Mesure["unite"], ...(texte(m.consigne) !== "" ? { consigne: texte(m.consigne) } : {}) });
  });
  return r;
}

/** Lit la réponse de l'IA (`{ "programme": … }`) ; les erreurs lui sont renvoyées pour correction. */
export function lireProgramme(reponse: string, type: TypeParcours): Resultat<ProgrammeIA, string[]> {
  const lu = extraireJson(reponse);
  if (!lu.ok) return { ok: false, erreur: [lu.erreur] };
  const p = estObjet(lu.valeur) && estObjet(lu.valeur.programme) ? lu.valeur.programme : lu.valeur;
  if (!estObjet(p)) return { ok: false, erreur: ["la réponse doit être un objet { \"programme\": … }"] };
  const erreurs: string[] = [];

  if (!estEntier(p.semaines_par_bloc, SEMAINES_PAR_BLOC.min, SEMAINES_PAR_BLOC.max)) {
    erreurs.push(`programme.semaines_par_bloc : entier entre ${SEMAINES_PAR_BLOC.min} et ${SEMAINES_PAR_BLOC.max} attendu`);
  }
  if (!estNombre(p.allegement, 0.3, 1)) erreurs.push("programme.allegement : nombre entre 0.3 et 1 attendu");
  const mesures = lireMesures(p.mesures, erreurs);
  const unites = new Map(mesures.map((m) => [m.nom, m.unite]));

  const phases: PhaseIA[] = [];
  if (!Array.isArray(p.phases) || p.phases.length === 0 || p.phases.length > PHASES_MAX) {
    erreurs.push(`programme.phases : de 1 à ${PHASES_MAX} phases attendues`);
  } else {
    p.phases.forEach((ph, i) => {
      const c = `programme.phases[${i}]`;
      if (!estObjet(ph)) return void erreurs.push(`${c} : objet attendu`);
      const titre = texte(ph.titre);
      const capacite = texte(ph.capacite);
      if (titre === "") erreurs.push(`${c}.titre : texte non vide attendu`);
      if (capacite === "") erreurs.push(`${c}.capacite : texte non vide attendu`);
      if (!estEntier(ph.semaines, 1, 52)) erreurs.push(`${c}.semaines : entier entre 1 et 52 attendu`);
      const seances: ModeleSeance[] = [];
      if (!Array.isArray(ph.seances) || ph.seances.length === 0 || ph.seances.length > SEANCES_PAR_PHASE_MAX) {
        erreurs.push(`${c}.seances : de 1 à ${SEANCES_PAR_PHASE_MAX} séances types attendues`);
      } else {
        ph.seances.forEach((s, j) => {
          const cs = `${c}.seances[${j}]`;
          if (!estObjet(s)) return void erreurs.push(`${cs} : objet attendu`);
          if (texte(s.titre) === "") erreurs.push(`${cs}.titre : texte non vide attendu`);
          if (!estEntier(s.duree_min, 1, 240)) erreurs.push(`${cs}.duree_min : entier entre 1 et 240 attendu`);
          const liste = Array.isArray(s.exercices) ? s.exercices : [];
          if (liste.length > EXERCICES_PAR_SEANCE_MAX) erreurs.push(`${cs}.exercices : ${EXERCICES_PAR_SEANCE_MAX} exercices au plus`);
          if (type === "entrainement" && liste.length === 0) erreurs.push(`${cs}.exercices : liste non vide attendue`);
          const exercices = liste
            .slice(0, EXERCICES_PAR_SEANCE_MAX)
            .map((x, k) => lireExercice(x, `${cs}.exercices[${k}]`, unites, erreurs))
            .filter((x): x is Exercice => x !== null);
          seances.push({ titre: texte(s.titre), duree_min: s.duree_min as number, exercices });
        });
        if (!ph.seances.some((s) => estObjet(s) && Array.isArray(s.exercices) && s.exercices.length > 0)) {
          erreurs.push(`${c}.seances : au moins une séance avec des exercices attendue`);
        }
      }
      phases.push({
        titre,
        capacite,
        semaines: ph.semaines as number,
        ...(texte(ph.verification) !== "" ? { verification: texte(ph.verification) } : {}),
        seances,
      });
    });
  }

  if (erreurs.length > 0) return { ok: false, erreur: erreurs };
  return {
    ok: true,
    valeur: {
      ...(texte(p.adaptation) !== "" ? { adaptation: texte(p.adaptation) } : {}),
      semaines_par_bloc: p.semaines_par_bloc as number,
      allegement: p.allegement as number,
      mesures,
      phases,
    },
  };
}

/** Les semaines d'une phase découpées en blocs ; un reste d'une semaine rejoint le dernier bloc. */
export function decouperEnBlocs(semaines: number, parBloc: number): number[] {
  if (semaines <= parBloc + 1) return [semaines];
  const blocs = Array<number>(Math.floor(semaines / parBloc)).fill(parBloc);
  const reste = semaines % parBloc;
  if (reste >= 2) blocs.push(reste);
  else blocs[blocs.length - 1]! += reste;
  return blocs;
}

export const CONSIGNE_TEST = "Fais le test : donne ton maximum à chaque mesure, sans tricher sur la forme.";
export const CRITERE_TEST = "Aucune mesure en baisse depuis ton dernier test.";
export const CRITERE_ROUTINE = "Note ton maximum : tes prochaines séries partent de ce résultat.";
export const TITRE_TEST_DEPART = "Test de départ";

/** Déroule le programme en un plan daté : une compétence par phase, une étape par bloc, un test à la fin de chaque bloc. */
export function developper(p: ProgrammeIA, d: DemandePlan, type: TypeParcours): Resultat<Plan, string[]> {
  const routine = estRoutine(d, type);
  const rythme = d.seances_par_semaine;
  const modeles: ModeleSeance[] = [];
  const competences: Competence[] = [];
  let restantes = semainesDuProgramme(d);
  let ecoulees = 0;

  p.phases.forEach((phase, i) => {
    // La dernière phase prend ce qui reste, les autres ne dépassent jamais la durée demandée.
    const semaines = i === p.phases.length - 1 ? restantes : Math.min(phase.semaines, restantes);
    if (semaines <= 0) return;
    restantes -= semaines;
    const premier = modeles.length;
    modeles.push(...phase.seances);
    let tour = 0;
    const etapes: Etape[] = decouperEnBlocs(semaines, p.semaines_par_bloc).map((duree, bloc) => {
      const seances: Seance[] = [];
      for (let semaine = 1; semaine <= duree; semaine += 1) {
        for (let s = 0; s < rythme; s += 1) {
          const rang = tour % phase.seances.length;
          tour += 1;
          const modele = phase.seances[rang]!;
          seances.push({
            titre: modele.titre,
            duree_min: modele.duree_min,
            modele: premier + rang,
            semaine,
            bloc,
            ...(semaine === duree && duree >= 3 ? { allegee: true } : {}),
          });
        }
      }
      ecoulees += duree;
      return {
        titre: `${phase.titre}, bloc ${bloc + 1}`,
        notions: [phase.titre],
        seances,
        jalon: {
          date: ajouterJours(d.depart, ecoulees * 7),
          epreuve: {
            type: "mesure",
            consigne: phase.verification ? `${CONSIGNE_TEST} Vérifie aussi : ${phase.verification}` : CONSIGNE_TEST,
            critere_reussite: routine ? CRITERE_ROUTINE : CRITERE_TEST,
            mesures: p.mesures.map((m) => m.nom),
          },
        },
      };
    });
    competences.push({ titre: phase.titre, capacites: [phase.capacite], etapes });
  });

  // La toute première séance est le test de départ : il règle les séries dès le deuxième jour.
  const premiere = competences[0]?.etapes[0]?.seances[0];
  if (premiere) {
    const test: ModeleSeance = { titre: TITRE_TEST_DEPART, duree_min: Math.min(20, d.duree_seance), exercices: [], test: true };
    competences[0]!.etapes[0]!.seances[0] = { titre: test.titre, duree_min: test.duree_min, modele: modeles.length, semaine: 1, bloc: 0 };
    modeles.push(test);
  }

  const brut: Plan = {
    version_format: 1,
    objectif: d.objectif,
    date_cible: d.date_cible,
    rythme: { seances_par_semaine: rythme },
    echeance: d.echeance,
    ...(p.adaptation !== undefined && d.motivation !== undefined ? { adaptation: p.adaptation } : {}),
    type,
    programme: {
      allegement: p.allegement,
      mesures: p.mesures,
      modeles,
      ...(routine ? { sans_fin: { semaines_par_bloc: p.semaines_par_bloc } } : {}),
    },
    competences,
  };
  const { plan } = nettoyerAdaptation(brut);
  const v = validerPlanAvecCatalogue(plan, []);
  return v.ok ? { ok: true, valeur: v.valeur } : { ok: false, erreur: v.erreur };
}

/** Règle non bloquante : redemandée une fois à l'IA, puis la dernière phase absorbe l'écart. */
export function ecartDeSemaines(p: ProgrammeIA, d: DemandePlan): string[] {
  const voulu = semainesDuProgramme(d);
  const somme = p.phases.reduce((s, ph) => s + ph.semaines, 0);
  return somme === voulu ? [] : [`programme.phases : les semaines des phases font ${somme}, il en faut ${voulu} en tout`];
}
