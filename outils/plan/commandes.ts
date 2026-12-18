import {
  type DateJour,
  type EntreeCatalogue,
  type Plan,
  type QuestionQuiz,
  type Resultat,
  ajouterJours,
  ecartJours,
  estDateValide,
  indexerEtapes,
  totalSeances,
  validerCatalogue,
  nettoyerAdaptation,
  nettoyerFaits,
  nettoyerMotsAPlacer,
  validerPlanAvecCatalogue,
} from "../../src/index.js";

/**
 * Outil du plan importé (lot P2, docs/spec-plan-importe.md sections 3 à 7) :
 * l'animateur fait écrire un plan par l'IA de son choix, l'outil l'assemble,
 * le vérifie comme l'application, en tire une fiche de relecture, puis date les
 * ressources ouvertes. Ces fonctions ne lisent ni n'écrivent aucun fichier (voir main.ts).
 */

export type Sortie<T> = Resultat<T, string>;

/** Le fichier envoyé au testeur (section 3), extension `.shuhari.json`. */
export interface FichierPlan {
  format: "shuhari-plan";
  version: 1;
  /** Jour pour lequel les dates du plan ont été écrites ; l'application le ramène à aujourd'hui. */
  depart: DateJour;
  plan: Plan;
  catalogue: EntreeCatalogue[];
}

export const FORMAT = "shuhari-plan";
export const VERSION = 1;
export const EXTENSION = ".shuhari.json";

/** Liste de relecture de l'animateur (section 5), reprise en tête de chaque fiche et dans docs/relecture-plan.md. */
export const LISTE_RELECTURE: readonly string[] = [
  "L'objectif est celui du testeur, dans ses mots.",
  "La date d'arrivée et le rythme sont tenables pour sa semaine.",
  "Chaque lien s'ouvre, est gratuit, et correspond au titre de la séance.",
  "Chaque titre de séance dit l'action concrète à faire, sans avoir à ouvrir de lien.",
  "Chaque question a une seule bonne réponse, et je saurais la justifier.",
  "Les épreuves « mesure » et « production » ont un critère que le testeur peut juger seul.",
  "Rien ne ressemble à un conseil professionnel sur un cas réel.",
  "La première semaine est facile : le testeur doit réussir sa première séance.",
];

/** Limites de la section 4 vérifiées par l'outil (avertissements). */
export const LIMITES = {
  semaines: { min: 4, max: 12 },
  competences: { min: 2, max: 5 },
  etapesParCompetence: { min: 1, max: 4 },
  dureeSeance: { min: 10, max: 90 },
  /** Écart toléré entre la durée d'une séance et la durée moyenne du plan. */
  ecartDureeSeance: 0.5,
  /** Écart toléré entre le rythme du plan et les séances réellement prévues par semaine. */
  ecartRythme: 0.25,
} as const;

/** Libellé d'un bouton de notification : mêmes limites que app/src/logique/revision.ts (un test vérifie l'égalité). */
export const LIBELLE_BOUTON = 10;
export const BOUTONS_QUESTION = 3;

type Objet = Record<string, unknown>;

function estObjet(v: unknown): v is Objet {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// prompt
// ---------------------------------------------------------------------------

export interface EntreesPrompt {
  objectif: string;
  date: DateJour;
  echeance: "fixe" | "souple";
  rythme: number;
  duree: number;
  depart: DateJour;
  niveau?: string;
  contraintes?: string;
  motivation?: string;
  /** Lot M : niveau visé à l'arrivée. */
  niveau_vise?: string;
}

/** Remplace les entrées du modèle `outils/plan/prompt.md` et enlève son commentaire de tête. */
export function construirePrompt(modele: string, e: EntreesPrompt): Sortie<string> {
  if (e.objectif.trim().length === 0) return { ok: false, erreur: "--objectif : texte non vide attendu" };
  if (!estDateValide(e.date)) return { ok: false, erreur: "--date : date AAAA-MM-JJ attendue" };
  if (!estDateValide(e.depart)) return { ok: false, erreur: "--depart : date AAAA-MM-JJ attendue" };
  if (e.date <= e.depart) return { ok: false, erreur: "la date visée doit suivre le départ" };
  if (e.echeance !== "fixe" && e.echeance !== "souple") return { ok: false, erreur: "--echeance : souple ou fixe" };
  if (!Number.isInteger(e.rythme) || e.rythme < 1 || e.rythme > 14) {
    return { ok: false, erreur: "--rythme : nombre entier de séances par semaine, entre 1 et 14" };
  }
  if (!Number.isInteger(e.duree) || e.duree < LIMITES.dureeSeance.min || e.duree > LIMITES.dureeSeance.max) {
    return { ok: false, erreur: `--duree : nombre entier de minutes, entre ${LIMITES.dureeSeance.min} et ${LIMITES.dureeSeance.max}` };
  }
  const semaines = Math.round((ecartJours(e.depart, e.date) / 7) * 10) / 10;
  const valeurs: Record<string, string> = {
    objectif: e.objectif.trim(),
    date: e.date,
    echeance: e.echeance,
    depart: e.depart,
    semaines: String(semaines).replace(".", ","),
    rythme: String(e.rythme),
    duree: String(e.duree),
    niveau: e.niveau?.trim() || "non précisé",
    contraintes: e.contraintes?.trim() || "aucune",
    motivation: e.motivation?.trim() || "non précisée",
    niveau_vise: e.niveau_vise?.trim() || "non précisé",
  };
  const sansCommentaire = modele.replace(/^\s*<!--[\s\S]*?-->\s*/, "");
  const inconnues = new Set<string>();
  // Un seul passage : une entrée qui contient elle-même des accolades n'est pas remplacée à son tour.
  const texte = sansCommentaire.replace(/\{\{(\w+)\}\}/g, (tout, nom: string) => {
    const v = valeurs[nom];
    if (v === undefined) inconnues.add(nom);
    return v ?? tout;
  });
  if (inconnues.size > 0) return { ok: false, erreur: `le modèle du prompt cite des entrées inconnues : ${[...inconnues].join(", ")}` };
  return { ok: true, valeur: texte };
}

// ---------------------------------------------------------------------------
// assembler
// ---------------------------------------------------------------------------

/**
 * Extrait l'objet JSON de la réponse de l'IA : le contenu d'un bloc de code
 * Markdown s'il y en a un qui se lit, sinon le texte du premier « { » au dernier « } ».
 */
export function extraireJson(reponse: string): Sortie<unknown> {
  const candidats: string[] = [];
  for (const m of reponse.matchAll(/```[a-zA-Z]*[ \t]*\r?\n([\s\S]*?)```/g)) candidats.push(m[1]!);
  const debut = reponse.indexOf("{");
  const fin = reponse.lastIndexOf("}");
  if (debut !== -1 && fin > debut) candidats.push(reponse.slice(debut, fin + 1));
  for (const c of candidats) {
    try {
      return { ok: true, valeur: JSON.parse(c) as unknown };
    } catch {
      // candidat suivant
    }
  }
  return {
    ok: false,
    erreur: candidats.length === 0
      ? debut === -1
        ? "la réponse ne contient aucun objet JSON"
        : "la réponse semble coupée avant la fin du JSON : demandez à l'IA de la renvoyer en entier"
      : "le JSON de la réponse est mal formé (virgule, guillemet ou accolade en trop ou manquant) : redemandez une réponse complète à l'IA",
  };
}

/** Construit le fichier de plan (section 3) à partir de la réponse de l'IA. */
export function assembler(reponse: string, depart: DateJour): Sortie<FichierPlan> {
  if (!estDateValide(depart)) return { ok: false, erreur: "--depart : date AAAA-MM-JJ attendue" };
  const lu = extraireJson(reponse);
  if (!lu.ok) return lu;
  let objet = lu.valeur;
  // L'IA a pu renvoyer un fichier complet : on en reprend le contenu.
  if (estObjet(objet) && objet["format"] === FORMAT) objet = { plan: objet["plan"], catalogue: objet["catalogue"] };
  if (!estObjet(objet)) return { ok: false, erreur: "la réponse doit être un objet { \"plan\": …, \"catalogue\": … }" };
  const manque = ["plan", "catalogue"].filter((cle) => objet[cle] === undefined);
  if (manque.length > 0) {
    return { ok: false, erreur: `la réponse n'a pas de champ ${manque.map((m) => `« ${m} »`).join(" ni de champ ")}` };
  }
  if (!estObjet(objet["plan"])) return { ok: false, erreur: "« plan » doit être un objet" };
  if (!Array.isArray(objet["catalogue"])) return { ok: false, erreur: "« catalogue » doit être une liste" };
  return {
    ok: true,
    valeur: {
      format: FORMAT,
      version: VERSION,
      depart,
      plan: objet["plan"] as unknown as Plan,
      catalogue: objet["catalogue"] as EntreeCatalogue[],
    },
  };
}

// ---------------------------------------------------------------------------
// verifier
// ---------------------------------------------------------------------------

export interface Verification {
  /** Refus : l'application n'ouvrirait pas ce fichier (ou, sans --brouillon, une ressource n'est pas vérifiée). */
  bloquantes: string[];
  /** Règles de contenu de la section 4 qui ne bloquent pas, à regarder à la relecture. */
  avertissements: string[];
  /** Ressources citées dont `verifie_le` est null, à ouvrir puis à dater avec `marquer`. */
  nonVerifiees: string[];
  /** Fichier lu, s'il passe le format et le moteur (règles 1 et 2 d'ouverture) ; null sinon. */
  fichier: FichierPlan | null;
}

export interface OptionsVerification {
  /** Ne bloque pas sur une ressource citée dont `verifie_le` est null (avertissement à la place). */
  brouillon?: boolean;
}

/** Les erreurs du moteur sur le plan commencent par « competences[…] » ou « plan. » : on les ramène au chemin dans le fichier. */
function cheminPlan(erreur: string): string {
  return erreur.startsWith("plan") ? erreur : `plan.${erreur}`;
}

/** Identifiants des ressources citées par le plan, dans l'ordre de première apparition. */
export function ressourcesCitees(plan: Plan): string[] {
  const vus = new Set<string>();
  for (const { etape } of indexerEtapes(plan)) for (const s of etape.seances) if (s.ressource) vus.add(s.ressource);
  return [...vus];
}

/**
 * Vérifie un fichier de plan : d'abord les règles d'ouverture de l'application
 * (section 3), dans le même ordre, puis les règles de contenu vérifiables (section 4).
 */
export function verifier(donnees: unknown, options: OptionsVerification = {}): Verification {
  const bloquantes: string[] = [];
  const avertissements: string[] = [];
  const nonVerifiees: string[] = [];
  const refus = (): Verification => ({ bloquantes, avertissements, nonVerifiees, fichier: null });

  // Règle 1 : enveloppe.
  if (!estObjet(donnees)) {
    bloquantes.push("fichier : objet JSON attendu");
    return refus();
  }
  if (donnees["format"] !== FORMAT) bloquantes.push(`format : « ${FORMAT} » attendu`);
  if (donnees["version"] !== VERSION) bloquantes.push(`version : ${VERSION} attendu`);
  if (!estDateValide(donnees["depart"])) bloquantes.push("depart : date AAAA-MM-JJ attendue");
  if (donnees["plan"] === undefined) bloquantes.push("plan : champ manquant");
  if (donnees["catalogue"] === undefined) bloquantes.push("catalogue : champ manquant");
  if (bloquantes.length > 0) return refus();

  // Règle 2 : moteur.
  const catalogue = validerCatalogue(donnees["catalogue"]);
  if (!catalogue.ok) {
    bloquantes.push(...catalogue.erreur);
    return refus();
  }
  const plan = validerPlanAvecCatalogue(donnees["plan"], catalogue.valeur);
  if (!plan.ok) {
    bloquantes.push(...plan.erreur.map(cheminPlan));
    return refus();
  }

  // Règle 3 : chaque ressource citée a été ouverte par une personne.
  const parId = new Map(catalogue.valeur.map((c, i) => [c.id, { entree: c, index: i }]));
  for (const id of ressourcesCitees(plan.valeur)) {
    const x = parId.get(id)!;
    if (x.entree.verifie_le === null) {
      nonVerifiees.push(id);
      const message = `catalogue[${x.index}].verifie_le : « ${id} » n'a pas encore été ouverte par une personne (npm run plan -- marquer)`;
      (options.brouillon ? avertissements : bloquantes).push(message);
    }
  }

  // Lot N : les mots à placer et les faits mal formés sont retirés du fichier, avec un avertissement.
  const mots = nettoyerMotsAPlacer(plan.valeur);
  const faits = nettoyerFaits(mots.plan);
  // Lot M : la phrase d'adaptation au but, retirée si elle est mal formée.
  const adaptation = nettoyerAdaptation(faits.plan);
  avertissements.push(...mots.avertissements, ...faits.avertissements, ...adaptation.avertissements);
  const fichier = { ...(donnees as unknown as FichierPlan), plan: adaptation.plan };
  bloquantes.push(...reglesDeDates(fichier));
  avertissements.push(...reglesDeContenu(fichier));
  return { bloquantes, avertissements, nonVerifiees, fichier };
}

/** Section 4, « Dates » : ce que le moteur ne voit pas, faute de connaître le départ. */
function reglesDeDates(f: FichierPlan): string[] {
  const erreurs: string[] = [];
  if (f.plan.date_cible <= f.depart) erreurs.push("plan.date_cible : doit suivre le départ du fichier");
  indexerEtapes(f.plan).forEach((x) => {
    if (x.etape.jalon.date <= f.depart) {
      erreurs.push(`${cheminEtape(f.plan, x.index)}.jalon.date : doit suivre le départ du fichier (${f.depart})`);
    }
  });
  return erreurs;
}

function cheminEtape(plan: Plan, indexGlobal: number): string {
  const x = indexerEtapes(plan)[indexGlobal]!;
  const ie = plan.competences[x.competence]!.etapes.indexOf(x.etape);
  return `plan.competences[${x.competence}].etapes[${ie}]`;
}

/** Durée moyenne d'une séance, en minutes, arrondie. */
export function dureeMoyenne(plan: Plan): number {
  const durees = indexerEtapes(plan).flatMap(({ etape }) => etape.seances.map((s) => s.duree_min));
  return durees.length === 0 ? 0 : Math.round(durees.reduce((a, b) => a + b, 0) / durees.length);
}

/** Les choix tiennent dans des boutons de notification (même règle que l'application). */
export function tientEnBoutons(q: QuestionQuiz): boolean {
  return q.choix.length >= 1 && q.choix.length <= BOUTONS_QUESTION && q.choix.every((c) => [...c].length <= LIBELLE_BOUTON);
}

/** Section 4 : taille, séances, rythme, épreuve finale, questions en boutons. Avertissements seulement. */
function reglesDeContenu(f: FichierPlan): string[] {
  const a: string[] = [];
  const p = f.plan;
  const semaines = ecartJours(f.depart, p.date_cible) / 7;
  const { semaines: s, competences: c, etapesParCompetence: e, dureeSeance: d } = LIMITES;

  if (semaines < s.min || semaines > s.max) {
    a.push(`plan.date_cible : le plan dure ${enSemaines(semaines)} semaines ; ${s.min} à ${s.max} semaines attendues pour la bêta`);
  }
  if (p.competences.length < c.min || p.competences.length > c.max) {
    a.push(`plan.competences : ${pluriel(p.competences.length, "compétence")} ; ${c.min} à ${c.max} attendues`);
  }
  p.competences.forEach((comp, ic) => {
    if (comp.etapes.length < e.min || comp.etapes.length > e.max) {
      a.push(`plan.competences[${ic}].etapes : ${comp.etapes.length} étapes ; ${e.min} à ${e.max} attendues`);
    }
  });

  const moyenne = dureeMoyenne(p);
  p.competences.forEach((comp, ic) =>
    comp.etapes.forEach((et, ie) =>
      et.seances.forEach((se, is) => {
        const chemin = `plan.competences[${ic}].etapes[${ie}].seances[${is}].duree_min`;
        if (se.duree_min < d.min || se.duree_min > d.max) {
          a.push(`${chemin} : ${se.duree_min} minutes ; ${d.min} à ${d.max} attendues`);
        } else if (Math.abs(se.duree_min - moyenne) > moyenne * LIMITES.ecartDureeSeance) {
          a.push(`${chemin} : ${se.duree_min} minutes, loin de la durée moyenne du plan (${moyenne} minutes)`);
        }
      }),
    ),
  );

  // Rythme : séances prévues par semaine, sur tout le plan puis étape par étape.
  const rythme = p.rythme.seances_par_semaine;
  if (semaines > 0) {
    const parSemaine = totalSeances(p) / semaines;
    if (Math.abs(parSemaine - rythme) > rythme * LIMITES.ecartRythme) {
      a.push(
        `plan.rythme.seances_par_semaine : ${rythme} par semaine annoncées, mais le plan prévoit ${enSemaines(parSemaine)} séances par semaine en moyenne (${totalSeances(p)} séances en ${enSemaines(semaines)} semaines)`,
      );
    }
  }
  let precedent = f.depart;
  for (const x of indexerEtapes(p)) {
    const jours = ecartJours(precedent, x.etape.jalon.date);
    const possibles = Math.ceil((jours * rythme) / 7);
    if (jours > 0 && x.etape.seances.length > possibles + 1) {
      a.push(
        `${cheminEtape(p, x.index)}.jalon.date : ${x.etape.seances.length} séances en ${jours} jours, alors que le rythme en permet environ ${possibles}`,
      );
    }
    precedent = x.etape.jalon.date;
  }

  const etapes = indexerEtapes(p);
  const derniere = etapes[etapes.length - 1];
  if (derniere) {
    const type = derniere.etape.jalon.epreuve.type;
    if (type !== "production" && type !== "mesure") {
      a.push(`${cheminEtape(p, derniere.index)}.jalon.epreuve.type : l'épreuve finale est un « ${type} » ; une « production » ou une « mesure » est attendue`);
    }
  }

  const questions = etapes.flatMap(({ etape }) => etape.jalon.epreuve.questions ?? []);
  if (questions.length > 0) {
    const enBoutons = questions.filter(tientEnBoutons).length;
    if (enBoutons < questions.length) {
      a.push(
        `questions : ${enBoutons} sur ${questions.length} se répondent depuis une notification (choix de ${LIBELLE_BOUTON} caractères au plus) ; les autres ne servent aux révisions qu'en ouvrant l'application`,
      );
    }
  }
  return a;
}

function pluriel(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

function enSemaines(n: number): string {
  return String(Math.round(n * 10) / 10).replace(".", ",");
}

// ---------------------------------------------------------------------------
// fiche
// ---------------------------------------------------------------------------

const TYPES_EPREUVE: Record<string, string> = {
  quiz: "quiz",
  sortie: "sortie d'un programme",
  mesure: "mesure (jugée par le testeur)",
  production: "production (jugée par le testeur)",
};

function questionEnMarkdown(q: QuestionQuiz, numero: number): string[] {
  const enonce = q.question.split("\n");
  const lignes = [`${numero}. ${enonce[0]}${enonce.length > 1 ? "  " : ""} *(notion : ${q.notion})*`];
  for (const l of enonce.slice(1)) lignes.push(`   \`${l}\``);
  q.choix.forEach((c, i) => lignes.push(`   - ${i === q.reponse ? `**${c}** ✓ bonne réponse` : c}`));
  return lignes;
}

/** Fiche Markdown de relecture (section 6, commande `fiche`). Le fichier doit avoir passé les règles d'ouverture. */
export function fiche(f: FichierPlan): string {
  const p = f.plan;
  const parId = new Map(f.catalogue.map((c) => [c.id, c]));
  const etapes = indexerEtapes(p);
  const l: string[] = [
    `# Fiche de relecture : ${p.objectif}`,
    "",
    "## Avant d'envoyer le plan",
    "",
    ...LISTE_RELECTURE.map((x) => `- [ ] ${x}`),
    "",
    "## Calendrier",
    "",
    `- Objectif : ${p.objectif}`,
    `- Départ du plan : ${f.depart} (l'application le ramène au jour de l'ouverture)`,
    `- Date visée : ${p.date_cible}, échéance ${p.echeance ?? "souple"}, soit ${enSemaines(ecartJours(f.depart, p.date_cible) / 7)} semaines`,
    `- Rythme : ${p.rythme.seances_par_semaine} séances par semaine ; ${totalSeances(p)} séances d'environ ${dureeMoyenne(p)} minutes`,
    `- ${pluriel(p.competences.length, "compétence")}, ${pluriel(etapes.length, "étape")}`,
    "",
    "| Jalon | Date | Étape | Épreuve |",
    "|---|---|---|---|",
    ...etapes.map((x) => `| ${x.index + 1} | ${x.etape.jalon.date} | ${x.etape.titre} | ${x.etape.jalon.epreuve.type} |`),
    "",
  ];
  let numeroSeance = 0;
  p.competences.forEach((c, ic) => {
    l.push(`## Compétence ${ic + 1} : ${c.titre}`, "", ...c.capacites.map((x) => `- ${x}`), "");
    for (const x of etapes.filter((y) => y.competence === ic)) {
      const ep = x.etape.jalon.epreuve;
      l.push(`### Étape ${x.index + 1} : ${x.etape.titre} (jalon le ${x.etape.jalon.date})`, "", `Notions : ${x.etape.notions.join(", ")}`, "");
      for (const s of x.etape.seances) {
        numeroSeance += 1;
        if (!s.ressource) {
          // Lot J8 : séance sans ressource.
          l.push(`${numeroSeance}. ${s.titre} · ${s.duree_min} min · sans ressource`);
          continue;
        }
        const r = parId.get(s.ressource);
        const statut = r?.verifie_le ? `vérifiée le ${r.verifie_le}` : "**à ouvrir**";
        l.push(`${numeroSeance}. ${s.titre} · ${s.duree_min} min · [${r?.titre ?? s.ressource}](${r?.url ?? ""}) (${r?.source ?? "?"}, ${statut})`);
      }
      l.push("", `**Épreuve, ${TYPES_EPREUVE[ep.type] ?? ep.type}** : ${ep.consigne}`, "", `Critère : ${ep.critere_reussite}`);
      if (ep.seuil !== undefined) l.push("", `Seuil : ${Math.round(ep.seuil * 100)} % de bonnes réponses`);
      if (ep.sortie_attendue !== undefined) l.push("", "Sortie attendue :", "", "```text", ep.sortie_attendue, "```");
      if (ep.questions?.length) {
        l.push("");
        ep.questions.forEach((q, i) => l.push(...questionEnMarkdown(q, i + 1)));
      }
      l.push("");
    }
  });
  if (p.evaluation) {
    for (const [moment, titre] of [["depart", "Évaluation de départ (facultative)"], ["finale", "Évaluation finale"]] as const) {
      l.push(`## ${titre}`, "");
      p.evaluation[moment].forEach((q, i) => l.push(...questionEnMarkdown(q, i + 1)));
      l.push("");
    }
  }
  const autres = f.catalogue.filter((c) => !ressourcesCitees(p).includes(c.id));
  if (autres.length > 0) {
    l.push("## Ressources de dépannage (non citées par une séance)", "");
    for (const r of autres) l.push(`- [${r.titre}](${r.url}) (${r.source}, ${r.verifie_le ? `vérifiée le ${r.verifie_le}` : "à ouvrir"})`);
    l.push("");
  }
  return `${l.join("\n").trimEnd()}\n`;
}

// ---------------------------------------------------------------------------
// liens et marquer
// ---------------------------------------------------------------------------

/** URL des ressources citées par le plan, sans doublon, dans l'ordre des séances. */
export function liens(f: FichierPlan): string[] {
  const parId = new Map(f.catalogue.map((c) => [c.id, c.url]));
  return [...new Set(ressourcesCitees(f.plan).map((id) => parId.get(id)).filter((u): u is string => u !== undefined))];
}

/**
 * Date les ressources désignées (`"tout"` : toutes celles que cite le plan, la
 * liste de `liens`). Refuse un identifiant inconnu sans rien changer.
 */
export function marquer(f: FichierPlan, quoi: "tout" | readonly string[], le: DateJour): Sortie<{ fichier: FichierPlan; marquees: string[] }> {
  if (!estDateValide(le)) return { ok: false, erreur: "--le : date AAAA-MM-JJ attendue" };
  if (!Array.isArray(f.catalogue)) return { ok: false, erreur: "le fichier n'a pas de catalogue" };
  const ids = quoi === "tout" ? ressourcesCitees(f.plan) : [...new Set(quoi)];
  if (ids.length === 0) return { ok: false, erreur: "aucune ressource désignée" };
  const connus = new Set(f.catalogue.map((c) => c.id));
  const inconnus = ids.filter((id) => !connus.has(id));
  if (inconnus.length > 0) return { ok: false, erreur: `ressource inconnue du catalogue : ${inconnus.join(", ")}` };
  const designees = new Set(ids);
  const copie = structuredClone(f);
  copie.catalogue = copie.catalogue.map((c) => (designees.has(c.id) ? { ...c, verifie_le: le } : c));
  return { ok: true, valeur: { fichier: copie, marquees: ids } };
}

/** Lendemain d'un jour donné : départ par défaut du prompt. */
export function lendemain(jour: DateJour): DateJour {
  return ajouterJours(jour, 1);
}
