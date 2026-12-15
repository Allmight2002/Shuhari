import { estDateValide } from "./dates.js";
import type { EntreeCatalogue, Plan, Resultat } from "./types.js";

/**
 * Vérification du plan et du catalogue.
 *
 * L'application refuse tout plan qui ne respecte pas le format, qu'il vienne de
 * l'IA ou qu'il soit écrit à la main. Les erreurs indiquent le chemin du champ
 * fautif, pour pouvoir les montrer ou les renvoyer à l'IA.
 */

const TYPES_EPREUVE = ["quiz", "sortie", "mesure", "production"] as const;
const TYPES_RESSOURCE = ["cours", "exercices", "interactif"] as const;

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

  const competences = p["competences"];
  if (!Array.isArray(competences) || competences.length === 0) {
    e.ajouter("plan.competences", "liste non vide attendue");
    return { ok: false, erreur: e.liste };
  }

  let dateJalonPrecedente: string | null = null;
  const ressourcesVues = new Map<string, number>(); // id -> ordre de première apparition
  const placements: { id: string; ordre: number; chemin: string }[] = [];
  let ordreSeance = 0;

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

      const seances = et["seances"];
      if (!Array.isArray(seances) || seances.length === 0) {
        e.ajouter(`${ce}.seances`, "liste non vide attendue");
      } else {
        seances.forEach((s, is) => {
          const cs = `${ce}.seances[${is}]`;
          if (!estObjet(s)) return e.ajouter(cs, "objet attendu");
          e.texte(s, "titre", cs);
          if (!estEntier(s["duree_min"], 1, 240)) e.ajouter(`${cs}.duree_min`, "entier entre 1 et 240 attendu");
          const id = s["ressource"];
          if (!estTexte(id)) {
            e.ajouter(`${cs}.ressource`, "identifiant du catalogue attendu");
          } else if (!ressourcesConnues.has(id)) {
            e.ajouter(`${cs}.ressource`, `identifiant inconnu « ${id} »`);
          } else {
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
    });
  });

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
      questions.forEach((q, iq) => {
        const cq = `${chemin}.questions[${iq}]`;
        if (!estObjet(q)) return e.ajouter(cq, "objet attendu");
        e.texte(q, "question", cq);
        if (!estTexte(q["notion"]) || !notions.includes(q["notion"])) {
          e.ajouter(`${cq}.notion`, "doit être une des notions de l'étape");
        }
        const choix = q["choix"];
        if (!Array.isArray(choix) || choix.length < 2 || !choix.every(estTexte)) {
          e.ajouter(`${cq}.choix`, "au moins deux textes attendus");
        } else if (!estEntier(q["reponse"], 0, choix.length - 1)) {
          e.ajouter(`${cq}.reponse`, "index d'un des choix attendu");
        }
      });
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

/** Vérifie le catalogue : identifiants uniques, prérequis existants, champs complets. */
export function validerCatalogue(donnees: unknown): Resultat<EntreeCatalogue[], string[]> {
  const e = new Erreurs();
  if (!Array.isArray(donnees) || donnees.length === 0) {
    return { ok: false, erreur: ["catalogue : liste non vide attendue"] };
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
