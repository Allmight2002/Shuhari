import { estDateValide } from "./dates.js";
import type { EntreeCatalogue, Etape, MotAPlacer, Plan, Resultat } from "./types.js";

/**
 * Vérification du plan et du catalogue.
 *
 * L'application refuse tout plan qui ne respecte pas le format, qu'il vienne de
 * l'IA ou qu'il soit écrit à la main. Les erreurs indiquent le chemin du champ
 * fautif, pour pouvoir les montrer ou les renvoyer à l'IA.
 */

const TYPES_EPREUVE = ["quiz", "sortie", "mesure", "production"] as const;
const TYPES_RESSOURCE = ["cours", "exercices", "interactif"] as const;
const NIVEAUX = ["comprehension", "prediction", "application"] as const;
export const TYPES_PARCOURS = ["apprentissage", "entrainement", "mixte"] as const;
export const UNITES_EXERCICE = ["repetitions", "secondes", "minutes"] as const;
/** Mesures d'un test, au plus : la personne les saisit toutes à la main. */
export const MESURES_MAX = 6;
export const EXERCICES_PAR_SEANCE_MAX = 15;
export const MODELES_SEANCE_MAX = 40;
/** Une question se répond depuis une notification : Android affiche 3 boutons au plus. */
export const CHOIX_MAX = 3;
/** Questions par notion dans la banque d'un quiz, pour qu'une nouvelle tentative pose d'autres questions. */
export const QUESTIONS_PAR_NOTION_MIN = 2;
/** Questions d'une évaluation de départ ou finale. */
export const QUESTIONS_EVALUATION_MAX = 10;

type Objet = Record<string, unknown>;

function estObjet(v: unknown): v is Objet {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function estTexte(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function estEntier(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

class Erreurs {
  readonly liste: string[] = [];
  ajouter(chemin: string, message: string): void {
    this.liste.push(`${chemin} : ${message}`);
  }
  texte(o: Objet, cle: string, chemin: string): void {
    if (!estTexte(o[cle])) this.ajouter(`${chemin}.${cle}`, "texte non vide attendu");
  }
  listeTextes(o: Objet, cle: string, chemin: string): void {
    const v = o[cle];
    if (!Array.isArray(v) || v.length === 0 || !v.every(estTexte)) {
      this.ajouter(`${chemin}.${cle}`, "liste non vide de textes attendue");
    }
  }
}

/**
 * Vérifie un plan. `ressourcesConnues` contient les identifiants du catalogue ;
 * `prerequis` (facultatif) associe un identifiant à ses prérequis, pour refuser
 * une ressource placée avant l'un d'eux.
 */
export function validerPlan(
  donnees: unknown,
  ressourcesConnues: ReadonlySet<string>,
  prerequis: ReadonlyMap<string, readonly string[]> = new Map(),
): Resultat<Plan, string[]> {
  const e = new Erreurs();
  if (!estObjet(donnees)) return { ok: false, erreur: ["plan : objet attendu"] };
  const p = donnees;

  if (p["version_format"] !== 1) e.ajouter("plan.version_format", "1 attendu");
  e.texte(p, "objectif", "plan");
  if (!estDateValide(p["date_cible"])) e.ajouter("plan.date_cible", "date AAAA-MM-JJ attendue");
  const rythme = p["rythme"];
  if (!estObjet(rythme) || !estEntier(rythme["seances_par_semaine"], 1, 14)) {
    e.ajouter("plan.rythme.seances_par_semaine", "entier entre 1 et 14 attendu");
  }
  if (p["echeance"] !== undefined && p["echeance"] !== "fixe" && p["echeance"] !== "souple") {
    e.ajouter("plan.echeance", "« fixe » ou « souple » attendu");
  }

  if (p["type"] !== undefined && !TYPES_PARCOURS.includes(p["type"] as (typeof TYPES_PARCOURS)[number])) {
    e.ajouter("plan.type", `une valeur parmi ${TYPES_PARCOURS.join(", ")} attendue`);
  }
  const programme = validerProgramme(p["programme"], e);

  const competences = p["competences"];
  if (!Array.isArray(competences) || competences.length === 0) {
    e.ajouter("plan.competences", "liste non vide attendue");
    return { ok: false, erreur: e.liste };
  }

  let dateJalonPrecedente: string | null = null;
  const ressourcesVues = new Map<string, number>(); // id -> ordre de première apparition
  const placements: { id: string; ordre: number; chemin: string }[] = [];
  let ordreSeance = 0;
  const toutesNotions: unknown[] = [];

  competences.forEach((c, ic) => {
    const cc = `competences[${ic}]`;
    if (!estObjet(c)) return e.ajouter(cc, "objet attendu");
    e.texte(c, "titre", cc);
    e.listeTextes(c, "capacites", cc);
    const etapes = c["etapes"];
    if (!Array.isArray(etapes) || etapes.length === 0) return e.ajouter(`${cc}.etapes`, "liste non vide attendue");

    etapes.forEach((et, ie) => {
      const ce = `${cc}.etapes[${ie}]`;
      if (!estObjet(et)) return e.ajouter(ce, "objet attendu");
      e.texte(et, "titre", ce);
      e.listeTextes(et, "notions", ce);
      const notions = Array.isArray(et["notions"]) ? (et["notions"] as unknown[]) : [];
      toutesNotions.push(...notions);

      const seances = et["seances"];
      if (!Array.isArray(seances) || seances.length === 0) {
        e.ajouter(`${ce}.seances`, "liste non vide attendue");
      } else {
        seances.forEach((s, is) => {
          const cs = `${ce}.seances[${is}]`;
          if (!estObjet(s)) return e.ajouter(cs, "objet attendu");
          e.texte(s, "titre", cs);
          if (!estEntier(s["duree_min"], 1, 240)) e.ajouter(`${cs}.duree_min`, "entier entre 1 et 240 attendu");
          validerPlace(s, cs, programme.modeles, e);
          const id = s["ressource"];
          // Lot J8 : la ressource est facultative ; quand elle est là, elle doit être au catalogue.
          if (id !== undefined && !estTexte(id)) {
            e.ajouter(`${cs}.ressource`, "identifiant du catalogue attendu");
          } else if (estTexte(id) && !ressourcesConnues.has(id)) {
            e.ajouter(`${cs}.ressource`, `identifiant inconnu « ${id} »`);
          } else if (estTexte(id)) {
            if (!ressourcesVues.has(id)) ressourcesVues.set(id, ordreSeance);
            placements.push({ id, ordre: ordreSeance, chemin: `${cs}.ressource` });
          }
          ordreSeance += 1;
        });
      }

      const jalon = et["jalon"];
      if (!estObjet(jalon)) return e.ajouter(`${ce}.jalon`, "objet attendu");
      const date = jalon["date"];
      if (!estDateValide(date)) {
        e.ajouter(`${ce}.jalon.date`, "date AAAA-MM-JJ attendue");
      } else {
        if (dateJalonPrecedente !== null && date <= dateJalonPrecedente) {
          e.ajouter(`${ce}.jalon.date`, "doit suivre la date du jalon précédent");
        }
        if (estDateValide(p["date_cible"]) && date > (p["date_cible"] as string)) {
          e.ajouter(`${ce}.jalon.date`, "ne doit pas dépasser la date visée");
        }
        dateJalonPrecedente = date;
      }
      validerEpreuve(jalon["epreuve"], `${ce}.jalon.epreuve`, notions, e);
      validerMesuresDEpreuve(jalon["epreuve"], `${ce}.jalon.epreuve.mesures`, programme.mesures, e);
    });
  });

  validerEvaluation(p["evaluation"], toutesNotions, e);

  for (const { id, ordre, chemin } of placements) {
    for (const requis of prerequis.get(id) ?? []) {
      const vu = ressourcesVues.get(requis);
      if (vu !== undefined && vu > ordre) {
        e.ajouter(chemin, `« ${id} » est placée avant son prérequis « ${requis} »`);
      }
    }
  }

  return e.liste.length === 0 ? { ok: true, valeur: donnees as unknown as Plan } : { ok: false, erreur: e.liste };
}

const estNombre = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

/** Le programme d'entraînement, quand le plan en a un ; rend les mesures (nom et unité) et le nombre de séances types. */
function validerProgramme(pr: unknown, e: Erreurs): { mesures: Map<string, unknown>; modeles: number } {
  const mesures = new Map<string, unknown>();
  if (pr === undefined) return { mesures, modeles: 0 };
  const c = "plan.programme";
  if (!estObjet(pr)) {
    e.ajouter(c, "objet attendu");
    return { mesures, modeles: 0 };
  }
  if (!estNombre(pr["allegement"], 0.3, 1)) e.ajouter(`${c}.allegement`, "nombre entre 0,3 et 1 attendu");
  const routine = pr["sans_fin"];
  if (routine !== undefined && !(estObjet(routine) && estEntier(routine["semaines_par_bloc"], 1, 12))) {
    e.ajouter(`${c}.sans_fin.semaines_par_bloc`, "entier entre 1 et 12 attendu");
  }

  const liste = pr["mesures"];
  if (!Array.isArray(liste) || liste.length > MESURES_MAX) {
    e.ajouter(`${c}.mesures`, `liste de ${MESURES_MAX} mesures au plus attendue`);
  } else {
    liste.forEach((m, i) => {
      const cm = `${c}.mesures[${i}]`;
      if (!estObjet(m)) return e.ajouter(cm, "objet attendu");
      e.texte(m, "nom", cm);
      if (!UNITES_EXERCICE.includes(m["unite"] as (typeof UNITES_EXERCICE)[number])) {
        e.ajouter(`${cm}.unite`, `une valeur parmi ${UNITES_EXERCICE.join(", ")} attendue`);
      }
      if (estTexte(m["nom"])) {
        if (mesures.has(m["nom"])) e.ajouter(`${cm}.nom`, "deux mesures portent le même nom");
        mesures.set(m["nom"], m["unite"]);
      }
    });
  }

  const modeles = pr["modeles"];
  if (!Array.isArray(modeles) || modeles.length === 0 || modeles.length > MODELES_SEANCE_MAX) {
    e.ajouter(`${c}.modeles`, `entre 1 et ${MODELES_SEANCE_MAX} séances types attendues`);
    return { mesures, modeles: 0 };
  }
  modeles.forEach((m, i) => validerModele(m, `${c}.modeles[${i}]`, mesures, e));
  return { mesures, modeles: modeles.length };
}

function validerModele(m: unknown, c: string, mesures: ReadonlyMap<string, unknown>, e: Erreurs): void {
  if (!estObjet(m)) return e.ajouter(c, "objet attendu");
  e.texte(m, "titre", c);
  if (!estEntier(m["duree_min"], 1, 240)) e.ajouter(`${c}.duree_min`, "entier entre 1 et 240 attendu");
  const exercices = m["exercices"];
  if (!Array.isArray(exercices) || exercices.length > EXERCICES_PAR_SEANCE_MAX) {
    return e.ajouter(`${c}.exercices`, `liste de ${EXERCICES_PAR_SEANCE_MAX} exercices au plus attendue`);
  }
  exercices.forEach((x, i) => {
    const cx = `${c}.exercices[${i}]`;
    if (!estObjet(x)) return e.ajouter(cx, "objet attendu");
    e.texte(x, "nom", cx);
    if (!estEntier(x["series"], 1, 30)) e.ajouter(`${cx}.series`, "entier entre 1 et 30 attendu");
    if (!estEntier(x["quantite"], 1, 1000)) e.ajouter(`${cx}.quantite`, "entier entre 1 et 1000 attendu");
    if (!UNITES_EXERCICE.includes(x["unite"] as (typeof UNITES_EXERCICE)[number])) {
      e.ajouter(`${cx}.unite`, `une valeur parmi ${UNITES_EXERCICE.join(", ")} attendue`);
    }
    if (x["repos_s"] !== undefined && !estEntier(x["repos_s"], 0, 600)) e.ajouter(`${cx}.repos_s`, "entier entre 0 et 600 attendu");
    if (x["consigne"] !== undefined && typeof x["consigne"] !== "string") e.ajouter(`${cx}.consigne`, "texte attendu");
    for (const cle of ["ajout_par_semaine", "ajout_par_bloc"] as const) {
      if (x[cle] !== undefined && !estNombre(x[cle], 0, 100)) e.ajouter(`${cx}.${cle}`, "nombre entre 0 et 100 attendu");
    }
    const mesure = x["mesure"];
    const part = x["part_du_max"];
    if (mesure === undefined && part === undefined) return;
    if (typeof mesure !== "string" || !mesures.has(mesure)) return e.ajouter(`${cx}.mesure`, "nom d'une des mesures du programme attendu");
    if (mesures.get(mesure) !== x["unite"]) e.ajouter(`${cx}.mesure`, "la mesure doit avoir la même unité que l'exercice");
    if (!estNombre(part, 0.05, 2)) e.ajouter(`${cx}.part_du_max`, "nombre entre 0,05 et 2 attendu avec « mesure »");
  });
}

/** La place d'une séance dans le programme d'entraînement (champs facultatifs). */
function validerPlace(s: Objet, cs: string, modeles: number, e: Erreurs): void {
  if (s["modele"] !== undefined && !estEntier(s["modele"], 0, modeles - 1)) e.ajouter(`${cs}.modele`, "séance type inconnue");
  if (s["semaine"] !== undefined && !estEntier(s["semaine"], 1, 60)) e.ajouter(`${cs}.semaine`, "entier à partir de 1 attendu");
  if (s["bloc"] !== undefined && !estEntier(s["bloc"], 0, 60)) e.ajouter(`${cs}.bloc`, "entier à partir de 0 attendu");
  if (s["allegee"] !== undefined && typeof s["allegee"] !== "boolean") e.ajouter(`${cs}.allegee`, "booléen attendu");
}

function validerMesuresDEpreuve(ep: unknown, c: string, mesures: ReadonlyMap<string, unknown>, e: Erreurs): void {
  if (!estObjet(ep) || ep["mesures"] === undefined) return;
  const liste = ep["mesures"];
  if (ep["type"] !== "mesure") return e.ajouter(c, "réservées aux épreuves de type mesure");
  if (!Array.isArray(liste) || liste.length === 0 || !liste.every((n) => typeof n === "string" && mesures.has(n))) {
    e.ajouter(c, "liste de noms de mesures du programme attendue");
  }
}

function validerEpreuve(ep: unknown, chemin: string, notions: unknown[], e: Erreurs): void {
  if (!estObjet(ep)) return e.ajouter(chemin, "objet attendu");
  const type = ep["type"];
  if (!TYPES_EPREUVE.includes(type as (typeof TYPES_EPREUVE)[number])) {
    e.ajouter(`${chemin}.type`, `une valeur parmi ${TYPES_EPREUVE.join(", ")} attendue`);
  }
  e.texte(ep, "consigne", chemin);
  e.texte(ep, "critere_reussite", chemin);

  if (type === "quiz") {
    const questions = ep["questions"];
    if (!Array.isArray(questions) || questions.length === 0) {
      e.ajouter(`${chemin}.questions`, "liste non vide attendue pour un quiz");
    } else {
      questions.forEach((q, iq) => validerQuestion(q, `${chemin}.questions[${iq}]`, notions, e));
      for (const notion of notions) {
        const n = questions.filter((q) => estObjet(q) && q["notion"] === notion).length;
        if (n < QUESTIONS_PAR_NOTION_MIN) {
          e.ajouter(`${chemin}.questions`, `au moins ${QUESTIONS_PAR_NOTION_MIN} questions attendues pour « ${String(notion)} »`);
        }
      }
    }
    const seuil = ep["seuil"];
    if (seuil !== undefined && !(typeof seuil === "number" && seuil > 0 && seuil <= 1)) {
      e.ajouter(`${chemin}.seuil`, "nombre entre 0 (exclu) et 1 attendu");
    }
  } else if (ep["questions"] !== undefined) {
    e.ajouter(`${chemin}.questions`, "seul un quiz a des questions");
  }

  if (type === "sortie") {
    e.texte(ep, "sortie_attendue", chemin);
  } else if (ep["sortie_attendue"] !== undefined) {
    e.ajouter(`${chemin}.sortie_attendue`, "réservée aux épreuves de type sortie");
  }
}

/**
 * Vérifie le catalogue : identifiants uniques, prérequis existants, champs complets. Il peut être
 * vide depuis le lot J8 (un plan dont aucune séance ne cite de ressource).
 */
export function validerCatalogue(donnees: unknown): Resultat<EntreeCatalogue[], string[]> {
  const e = new Erreurs();
  if (!Array.isArray(donnees)) {
    return { ok: false, erreur: ["catalogue : liste attendue"] };
  }
  const ids = new Set<string>();
  donnees.forEach((x, i) => {
    const c = `catalogue[${i}]`;
    if (!estObjet(x)) return e.ajouter(c, "objet attendu");
    if (!estTexte(x["id"]) || !/^[a-z0-9-]+$/.test(x["id"])) {
      e.ajouter(`${c}.id`, "identifiant en minuscules, chiffres et tirets attendu");
    } else if (ids.has(x["id"])) {
      e.ajouter(`${c}.id`, `identifiant en double « ${x["id"]} »`);
    } else {
      ids.add(x["id"]);
    }
    for (const cle of ["source", "titre", "licence"]) e.texte(x, cle, c);
    if (!estTexte(x["url"]) || !x["url"].startsWith("https://")) e.ajouter(`${c}.url`, "adresse https attendue");
    if (!TYPES_RESSOURCE.includes(x["type"] as (typeof TYPES_RESSOURCE)[number])) {
      e.ajouter(`${c}.type`, `une valeur parmi ${TYPES_RESSOURCE.join(", ")} attendue`);
    }
    if (!estEntier(x["duree_min"], 1, 240)) e.ajouter(`${c}.duree_min`, "entier entre 1 et 240 attendu");
    e.listeTextes(x, "notions", c);
    if (!Array.isArray(x["prerequis"]) || !x["prerequis"].every(estTexte)) {
      e.ajouter(`${c}.prerequis`, "liste de textes attendue");
    }
    if (x["verifie_le"] !== null && !estDateValide(x["verifie_le"])) {
      e.ajouter(`${c}.verifie_le`, "date AAAA-MM-JJ ou null attendue");
    }
  });
  donnees.forEach((x, i) => {
    if (!estObjet(x) || !Array.isArray(x["prerequis"])) return;
    for (const requis of x["prerequis"]) {
      if (typeof requis === "string" && !ids.has(requis)) {
        e.ajouter(`catalogue[${i}].prerequis`, `prérequis inconnu « ${requis} »`);
      }
    }
  });
  return e.liste.length === 0
    ? { ok: true, valeur: donnees as EntreeCatalogue[] }
    : { ok: false, erreur: e.liste };
}

/** Raccourci : vérifie un plan contre un catalogue déjà validé. */
export function validerPlanAvecCatalogue(donnees: unknown, catalogue: readonly EntreeCatalogue[]) {
  return validerPlan(
    donnees,
    new Set(catalogue.map((x) => x.id)),
    new Map(catalogue.map((x) => [x.id, x.prerequis])),
  );
}

function validerQuestion(q: unknown, cq: string, notions: unknown[], e: Erreurs): void {
  if (!estObjet(q)) return e.ajouter(cq, "objet attendu");
  e.texte(q, "question", cq);
  if (!estTexte(q["notion"]) || !notions.includes(q["notion"])) {
    e.ajouter(`${cq}.notion`, "doit être une des notions de l'étape");
  }
  if (!NIVEAUX.includes(q["niveau"] as (typeof NIVEAUX)[number])) {
    e.ajouter(`${cq}.niveau`, `une valeur parmi ${NIVEAUX.join(", ")} attendue`);
  }
  const choix = q["choix"];
  if (!Array.isArray(choix) || choix.length < 2 || choix.length > CHOIX_MAX || !choix.every(estTexte)) {
    e.ajouter(`${cq}.choix`, `entre 2 et ${CHOIX_MAX} textes attendus`);
  } else if (!estEntier(q["reponse"], 0, choix.length - 1)) {
    e.ajouter(`${cq}.reponse`, "index d'un des choix attendu");
  }
}

/**
 * Évaluations de départ et finale (facultatives dans le plan) : 1 à 10
 * questions chacune, sur des notions du plan, les mêmes des deux côtés ;
 * aucune question de départ n'est reposée à la fin.
 */
function validerEvaluation(ev: unknown, notions: unknown[], e: Erreurs): void {
  if (ev === undefined) return;
  if (!estObjet(ev)) return e.ajouter("plan.evaluation", "objet attendu");
  const listes: Record<string, unknown[]> = {};
  for (const moment of ["depart", "finale"] as const) {
    const qs = ev[moment];
    const chemin = `plan.evaluation.${moment}`;
    if (!Array.isArray(qs) || qs.length === 0 || qs.length > QUESTIONS_EVALUATION_MAX) {
      e.ajouter(chemin, `entre 1 et ${QUESTIONS_EVALUATION_MAX} questions attendues`);
      continue;
    }
    qs.forEach((q, i) => validerQuestion(q, `${chemin}[${i}]`, notions, e));
    listes[moment] = qs;
  }
  const depart = listes["depart"];
  const finale = listes["finale"];
  if (!depart || !finale) return;
  const notionsDe = (qs: unknown[]) => qs.map((q) => (estObjet(q) ? String(q["notion"]) : "")).sort().join("|");
  if (notionsDe(depart) !== notionsDe(finale)) {
    e.ajouter("plan.evaluation", "départ et finale doivent porter sur les mêmes notions");
  }
  const textes = new Set(depart.map((q) => (estObjet(q) ? q["question"] : null)));
  finale.forEach((q, i) => {
    if (estObjet(q) && textes.has(q["question"])) {
      e.ajouter(`plan.evaluation.finale[${i}].question`, "ne doit pas reprendre une question de départ");
    }
  });
}

// ---------------------------------------------------------------------------
// Mots à placer (lot N, docs/spec-notifications.md, section 6.3)
// ---------------------------------------------------------------------------

/** Mots à placer par étape, au plus. */
export const MOTS_A_PLACER_MAX = 5;
/** Longueur maximale d'un mot à placer, en caractères. */
export const MOT_A_PLACER_MAX = 40;
/** Longueur maximale de l'idée qui l'accompagne, en caractères. */
export const IDEE_A_PLACER_MAX = 140;

function motValide(x: unknown): x is MotAPlacer {
  return (
    estObjet(x) &&
    estTexte(x["mot"]) &&
    estTexte(x["idee"]) &&
    [...x["mot"].trim()].length <= MOT_A_PLACER_MAX &&
    [...x["idee"].trim()].length <= IDEE_A_PLACER_MAX
  );
}

/**
 * Les mots à placer bien formés d'une étape, au plus 5, nettoyés de leurs espaces. Le champ
 * est facultatif et n'est pas contrôlé par validerPlan : un plan reste valide quoi qu'il
 * contienne, et un élément mal formé est simplement ignoré.
 */
export function motsAPlacer(etape: Etape): MotAPlacer[] {
  const brut: unknown = (etape as { a_placer?: unknown }).a_placer;
  if (!Array.isArray(brut)) return [];
  return brut
    .filter(motValide)
    .slice(0, MOTS_A_PLACER_MAX)
    .map((m) => ({ mot: m.mot.trim(), idee: m.idee.trim() }));
}

/**
 * Plan dont les mots à placer mal formés sont retirés, avec un avertissement par retrait
 * (outil de plan et Worker : un mot à placer ne fait jamais refuser un plan). Le plan reçu
 * n'est pas modifié.
 */
export function nettoyerMotsAPlacer(plan: Plan): { plan: Plan; avertissements: string[] } {
  const avertissements: string[] = [];
  const competences = plan.competences.map((c, ic) => ({
    ...c,
    etapes: c.etapes.map((e, ie) => {
      const brut: unknown = (e as { a_placer?: unknown }).a_placer;
      if (brut === undefined) return e;
      const chemin = `plan.competences[${ic}].etapes[${ie}].a_placer`;
      const { a_placer: _ignore, ...reste } = e as Etape & { a_placer?: unknown };
      if (!Array.isArray(brut)) {
        avertissements.push(`${chemin} : liste attendue ; champ retiré`);
        return reste;
      }
      brut.forEach((m, i) => {
        if (!motValide(m)) {
          avertissements.push(
            `${chemin}[${i}] : { mot (${MOT_A_PLACER_MAX} caractères au plus), idee (${IDEE_A_PLACER_MAX} au plus) } attendu ; élément retiré`,
          );
        }
      });
      const bons = motsAPlacer(e);
      if (brut.filter(motValide).length > MOTS_A_PLACER_MAX) {
        avertissements.push(`${chemin} : ${MOTS_A_PLACER_MAX} mots au plus ; les suivants sont retirés`);
      }
      return bons.length > 0 ? { ...reste, a_placer: bons } : reste;
    }),
  }));
  return { plan: { ...plan, competences }, avertissements };
}

// ---------------------------------------------------------------------------
// Faits « Le saviez-vous ? » (lot N, docs/spec-notifications.md, section 6.4)
// ---------------------------------------------------------------------------

/** Faits par étape, au plus. Chacun n'étant envoyé qu'une fois, il en faut assez pour durer. */
export const FAITS_MAX = 12;
/** Longueur maximale d'un fait, en caractères. */
export const FAIT_MAX = 200;

const faitValide = (x: unknown): x is string => estTexte(x) && [...x.trim()].length <= FAIT_MAX;

/** Les faits bien formés d'une étape, au plus FAITS_MAX, nettoyés de leurs espaces ; jamais refusés. */
export function faitsDeLEtape(etape: Etape): string[] {
  const brut: unknown = (etape as { faits?: unknown }).faits;
  if (!Array.isArray(brut)) return [];
  return brut.filter(faitValide).slice(0, FAITS_MAX).map((f) => f.trim());
}

/** Plan dont les faits mal formés sont retirés, avec un avertissement par retrait. */
export function nettoyerFaits(plan: Plan): { plan: Plan; avertissements: string[] } {
  const avertissements: string[] = [];
  const competences = plan.competences.map((c, ic) => ({
    ...c,
    etapes: c.etapes.map((e, ie) => {
      const brut: unknown = (e as { faits?: unknown }).faits;
      if (brut === undefined) return e;
      const chemin = `plan.competences[${ic}].etapes[${ie}].faits`;
      const { faits: _ignore, ...reste } = e as Etape & { faits?: unknown };
      if (!Array.isArray(brut)) {
        avertissements.push(`${chemin} : liste attendue ; champ retiré`);
        return reste;
      }
      brut.forEach((f, i) => {
        if (!faitValide(f)) avertissements.push(`${chemin}[${i}] : texte de ${FAIT_MAX} caractères au plus attendu ; élément retiré`);
      });
      if (brut.filter(faitValide).length > FAITS_MAX) {
        avertissements.push(`${chemin} : ${FAITS_MAX} faits au plus ; les suivants sont retirés`);
      }
      const bons = faitsDeLEtape(e);
      return bons.length > 0 ? { ...reste, faits: bons } : reste;
    }),
  }));
  return { plan: { ...plan, competences }, avertissements };
}

// ---------------------------------------------------------------------------
// Adaptation au but (lot M, docs/spec-motif.md)
// ---------------------------------------------------------------------------

/** Longueur maximale de la phrase « adaptation », en caractères (200 demandés à l'IA, un peu de marge). */
export const ADAPTATION_MAX = 240;

/** La phrase d'adaptation du plan, nettoyée ; null si absente ou mal formée. Jamais refusée. */
export function adaptationDe(plan: Plan): string | null {
  const brut: unknown = (plan as { adaptation?: unknown }).adaptation;
  if (!estTexte(brut)) return null;
  const t = brut.trim().replace(/\s+/g, " ");
  return [...t].length <= ADAPTATION_MAX ? t : null;
}

/** Plan dont la phrase d'adaptation mal formée est retirée, avec un avertissement. */
export function nettoyerAdaptation(plan: Plan): { plan: Plan; avertissements: string[] } {
  const brut: unknown = (plan as { adaptation?: unknown }).adaptation;
  if (brut === undefined) return { plan, avertissements: [] };
  const { adaptation: _ignore, ...reste } = plan as Plan & { adaptation?: unknown };
  const bonne = adaptationDe(plan);
  if (bonne === null) {
    return { plan: reste, avertissements: [`plan.adaptation : une phrase de ${ADAPTATION_MAX} caractères au plus attendue ; champ retiré`] };
  }
  return { plan: { ...reste, adaptation: bonne }, avertissements: [] };
}
