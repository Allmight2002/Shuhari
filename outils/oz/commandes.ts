import {
  type DateJour,
  type Instant,
  type MomentEvaluation,
  type OptionReplanification,
  type Plan,
  type QuestionQuiz,
  type Reglages,
  type ReponseEpreuve,
  type Resultat,
  type Suivi,
  type TextesMessages,
  ajouterJours,
  allegerRythme,
  calculerEtat,
  choisirMessageDuJour,
  comparerEvaluations,
  decalerDates,
  declarerSeance,
  demarrerSuivi,
  dureeEnMots,
  ecartJours,
  enregistrerRevision,
  estDansPlage,
  evaluationDisponible,
  indexerEtapes,
  intensifierRythme,
  jourDe,
  messageApresEpreuve,
  noterMessage,
  numeroTentative,
  optionsDeReplanification,
  passerEpreuve,
  passerEvaluation,
  questionsDeTentative,
  questionsEvaluation,
  questionsPourNotion,
  refuserReplanification,
  revisionsDues,
  rythmeNecessaire,
} from "../../src/index.js";

/**
 * Outil du test Magicien d'Oz : l'animateur saisit les déclarations des
 * testeurs, l'outil applique les règles du moteur et dit quoi envoyer.
 * Ces fonctions ne lisent ni n'écrivent aucun fichier (voir main.ts).
 */

export interface Testeur {
  id: string;
  prenom: string;
  reglages: Reglages;
  suivi: Suivi;
}

export type Sortie<T> = Resultat<T, string>;

const ERREURS: Record<string, string> = {
  date_invalide: "date ou heure invalide (format attendu : AAAA-MM-JJTHH:MM)",
  avant_le_depart: "cette date est avant le départ du testeur",
  ordre_chronologique: "cette date est avant le dernier événement noté : les saisies doivent suivre l'ordre du temps",
  parcours_termine: "le parcours est terminé",
  epreuve_requise: "l'épreuve de l'étape doit être réussie avant de déclarer une nouvelle séance",
  epreuve_indisponible: "aucune épreuve n'est disponible : il reste des séances à faire dans l'étape",
  notion_inconnue: "cette notion n'est pas à réviser (elle n'est pas encore validée)",
  valeur_invalide: "valeur refusée",
  option_indisponible: "cette option ne correspond pas à l'échéance du plan",
  evaluation_indisponible: "cette évaluation n'est pas disponible maintenant",
  reponses_invalides: "le nombre ou la forme des réponses ne correspond pas aux questions",
};

function traduire<T>(r: Resultat<T, string>): Sortie<T> {
  return r.ok ? r : { ok: false, erreur: ERREURS[r.erreur] ?? r.erreur };
}

/** Identifiant de fichier : minuscules, chiffres et tirets. */
export function idValide(id: string): boolean {
  return /^[a-z0-9-]{1,40}$/.test(id);
}

/** Décale toutes les dates d'un plan (jalons et date visée) de `jours`. */
export function decalerPlan(plan: Plan, jours: number): Plan {
  const copie = structuredClone(plan);
  for (const x of indexerEtapes(copie)) x.etape.jalon.date = ajouterJours(x.etape.jalon.date, jours);
  copie.date_cible = ajouterJours(copie.date_cible, jours);
  return copie;
}

export interface OptionsTesteur {
  /** Date de départ pour laquelle le plan a été écrit : ses dates sont décalées vers `dateDebut`. */
  departDuPlan: DateJour;
  reglages: Reglages;
  echeance?: "fixe" | "souple";
}

export function creerTesteur(
  id: string,
  prenom: string,
  plan: Plan,
  dateDebut: DateJour,
  options: OptionsTesteur,
): Sortie<Testeur> {
  if (!idValide(id)) return { ok: false, erreur: "identifiant : minuscules, chiffres et tirets seulement" };
  const decale = decalerPlan(plan, ecartJours(options.departDuPlan, dateDebut));
  if (options.echeance) decale.echeance = options.echeance;
  const suivi = traduire(demarrerSuivi(decale, dateDebut));
  if (!suivi.ok) return suivi;
  return { ok: true, valeur: { id, prenom, reglages: options.reglages, suivi: suivi.valeur } };
}

const avec = (t: Testeur, r: Resultat<Suivi, string>): Sortie<Testeur> =>
  r.ok ? { ok: true, valeur: { ...t, suivi: r.valeur } } : traduire(r);

/** Réponses « 1,3,2 » (numéros des choix, à partir de 1) → index à partir de 0. */
export function lireReponses(texte: string): number[] | null {
  const morceaux = texte.split(/[\s,;]+/).filter(Boolean);
  if (morceaux.length === 0 || !morceaux.every((m) => /^[1-9]$/.test(m))) return null;
  return morceaux.map((m) => Number(m) - 1);
}

export function seance(t: Testeur, quand: Instant, note?: string): Sortie<Testeur> {
  return avec(t, declarerSeance(t.suivi, quand, note));
}

export interface ResultatEpreuve {
  testeur: Testeur;
  compteRendu: string;
}

/**
 * Note une tentative d'épreuve. `reponse` : numéros des choix pour un quiz,
 * sortie du programme pour une épreuve « sortie », « ok » ou « ko » sinon.
 * Le message de réaction du compagnon est noté dans le journal.
 */
export function epreuve(t: Testeur, quand: Instant, reponse: string, textes: TextesMessages): Sortie<ResultatEpreuve> {
  const etat = calculerEtat(t.suivi, jourDe(quand));
  const courante = etat.etapeCourante;
  if (!etat.epreuveDisponible || !courante) return { ok: false, erreur: ERREURS["epreuve_indisponible"]! };
  const type = courante.etape.jalon.epreuve.type;
  let r: ReponseEpreuve;
  if (type === "quiz") {
    const reponses = lireReponses(reponse);
    if (!reponses) return { ok: false, erreur: "réponses attendues sous la forme 1,3,2 (numéro du choix pour chaque question)" };
    r = { type: "quiz", reponses };
  } else if (type === "sortie") {
    r = { type: "sortie", sortie: reponse };
  } else {
    if (reponse !== "ok" && reponse !== "ko") return { ok: false, erreur: "« ok » ou « ko » attendu pour une épreuve auto-évaluée" };
    r = { type: "auto", reussie: reponse === "ok" };
  }
  const passe = traduire(passerEpreuve(t.suivi, quand, r));
  if (!passe.ok) return passe;
  let suivi = passe.valeur.suivi;
  const ev = passe.valeur.evaluation;
  const lignes = [
    ev.reussie ? "Épreuve réussie : jalon validé." : "Épreuve non réussie : aucune pénalité.",
    ...(ev.total !== undefined ? [`Score : ${ev.bonnes} sur ${ev.total}.`] : []),
    ...(ev.notionsARevoir.length ? [`À revoir : ${ev.notionsARevoir.map((n) => `« ${n} »`).join(", ")}.`] : []),
  ];
  const message = messageApresEpreuve(suivi, t.reglages, ev.notionsARevoir, jourDe(quand), textes);
  if (message) {
    const note = noterMessage(suivi, quand, message.cle, message.variante);
    if (note.ok) suivi = note.valeur;
    lignes.push(`Message à envoyer maintenant : « ${message.texte} »`);
  }
  return { ok: true, valeur: { testeur: { ...t, suivi }, compteRendu: lignes.join("\n") } };
}

export function revision(t: Testeur, quand: Instant, notion: string, reussie: boolean): Sortie<Testeur> {
  return avec(t, enregistrerRevision(t.suivi, quand, notion, reussie));
}

export function evaluation(t: Testeur, quand: Instant, moment: MomentEvaluation, reponses: string): Sortie<Testeur> {
  const lues = lireReponses(reponses);
  if (!lues) return { ok: false, erreur: "réponses attendues sous la forme 1,3,2 (numéro du choix pour chaque question)" };
  return avec(t, passerEvaluation(t.suivi, quand, moment, lues));
}

export function replanifier(t: Testeur, quand: Instant, option: string, valeur: number): Sortie<Testeur> {
  const actions: Record<OptionReplanification, typeof decalerDates> = {
    decaler: decalerDates,
    alleger: allegerRythme,
    intensifier: intensifierRythme,
  };
  const action = actions[option as OptionReplanification];
  if (!action) return { ok: false, erreur: "option attendue : decaler, alleger ou intensifier" };
  return avec(t, action(t.suivi, quand, valeur));
}

export function refuser(t: Testeur, quand: Instant): Sortie<Testeur> {
  return avec(t, refuserReplanification(t.suivi, quand));
}

// ---------------------------------------------------------------------------
// Textes à copier dans WhatsApp ou dans un formulaire
// ---------------------------------------------------------------------------

export function questionEnTexte(q: QuestionQuiz, numero: number): string {
  const choix = q.choix.map((c, i) => `   ${i + 1}) ${c}`).join("\n");
  const enonce = q.question.split("\n").map((l, i) => (i === 0 ? l : `   ${l}`)).join("\n");
  return `${numero}. ${enonce}\n${choix}`;
}

/** Questions de l'épreuve en cours, pour la tentative à venir. */
export function questionsEpreuve(t: Testeur, jour: DateJour): string | null {
  const etat = calculerEtat(t.suivi, jour);
  const courante = etat.etapeCourante;
  if (!etat.epreuveDisponible || !courante) return null;
  const ep = courante.etape.jalon.epreuve;
  const tentative = numeroTentative(t.suivi, courante.index);
  const entete = `Épreuve du jalon ${courante.index + 1} « ${courante.etape.titre} », tentative ${tentative + 1}`;
  if (ep.type !== "quiz") return `${entete}\nConsigne : ${ep.consigne}\nCritère : ${ep.critere_reussite}`;
  const qs = questionsDeTentative(courante.etape, tentative).map((q, i) => questionEnTexte(q, i + 1));
  return [entete, `Critère : ${ep.critere_reussite}`, ...qs].join("\n");
}

export function questionsEnTexte(t: Testeur, moment: MomentEvaluation): string {
  const titre = moment === "depart" ? "Évaluation de départ (facultative)" : "Évaluation finale";
  return [titre, ...questionsEvaluation(t.suivi, moment).map((q, i) => questionEnTexte(q, i + 1))].join("\n");
}

/** Question de révision : on fait tourner les questions de la notion d'une révision à l'autre. */
function questionDeRevision(t: Testeur, notion: string): QuestionQuiz | null {
  const qs = questionsPourNotion(t.suivi.plan, notion);
  if (qs.length === 0) return null;
  const deja = t.suivi.journal.filter((e) => e.type === "revision" && e.notion === notion).length;
  return qs[deja % qs.length] ?? null;
}

const SITUATIONS: Record<string, string> = {
  termine: "parcours terminé",
  epreuve_disponible: "épreuve disponible",
  absence: "absent",
  attend: "le compagnon attend au jalon",
  retard: "en retard",
  en_avance: "en avance",
  ensemble: "au rythme du plan",
};

export interface Rapport {
  texte: string;
  testeur: Testeur;
}

/**
 * Ce qu'il faut envoyer aujourd'hui à un testeur. Avec `noter`, le message du
 * jour est noté dans le journal : ne noter qu'une fois le message réellement envoyé.
 */
export function rapportDuJour(t: Testeur, maintenant: Instant, textes: TextesMessages, noter: boolean): Rapport {
  const jour = jourDe(maintenant);
  const etat = calculerEtat(t.suivi, jour);
  const lignes: string[] = [];
  const etape = etat.etapeCourante;
  lignes.push(
    `## ${t.prenom} (${t.id})`,
    etape
      ? `Étape ${etape.index + 1} sur ${indexerEtapes(t.suivi.plan).length} « ${etape.etape.titre} » · séances ${etat.seancesUtilisateur} sur ${etat.totalSeances} · compagnon ${etat.seancesCompagnon}`
      : `Parcours terminé · ${etat.totalSeances} séances`,
    `Situation : ${SITUATIONS[etat.situation]}` +
      (etat.ecart > 0 ? ` · écart ${etat.ecart}` : "") +
      ` · dernière activité il y a ${dureeEnMots(etat.joursSansActivite)}` +
      (etat.dateProjetee ? ` · arrivée projetée ${etat.dateProjetee} (visée ${t.suivi.plan.date_cible})` : ""),
  );

  let suivi = t.suivi;
  const message = choisirMessageDuJour(suivi, t.reglages, maintenant, textes);
  if (message) {
    lignes.push(`Message à envoyer : « ${message.texte} »`);
    if (noter) {
      const note = noterMessage(suivi, maintenant, message.cle, message.variante);
      if (note.ok) {
        suivi = note.valeur;
        lignes.push("(message noté comme envoyé)");
      }
    }
  } else {
    const dejaEnvoye = suivi.journal.some((e) => e.type === "message" && jourDe(e.quand) === jour);
    lignes.push(
      !estDansPlage(maintenant, t.reglages.plage)
        ? `Aucun message : hors de la plage horaire ${t.reglages.plage.debut}-${t.reglages.plage.fin}.`
        : dejaEnvoye
          ? "Aucun message : un message a déjà été envoyé aujourd'hui."
          : "Aucun message aujourd'hui (séance déjà faite, ou rythme ralenti après des messages sans réponse).",
    );
  }

  const questions = questionsEpreuve(t, jour);
  if (questions) lignes.push("", questions);

  if (evaluationDisponible(t.suivi, "depart", jour)) lignes.push("", "Évaluation de départ disponible (facultative) : commande « evaluation " + t.id + " depart ».");
  if (evaluationDisponible(t.suivi, "finale", jour)) lignes.push("", "Évaluation finale disponible : commande « evaluation " + t.id + " finale ».");

  const dues = revisionsDues(t.suivi, jour);
  if (dues.length) {
    lignes.push("", `Révisions dues : ${dues.map((c) => `« ${c.notion} »`).join(", ")}`);
    const avecQuestion = dues.find((c) => questionDeRevision(t, c.notion) !== null);
    const q = avecQuestion ? questionDeRevision(t, avecQuestion.notion) : null;
    if (avecQuestion && q) lignes.push(`Question de révision sur « ${avecQuestion.notion} » :`, questionEnTexte(q, 1));
    else lignes.push("Pas de question dans le plan pour ces notions : proposer de relire la ressource de la séance.");
  }

  if (etat.replanificationProposee) {
    const options = optionsDeReplanification(t.suivi.plan);
    lignes.push("", `Replanification proposée : ${options.join(" ou ")}.`);
    if (options.includes("intensifier")) {
      const r = rythmeNecessaire(t.suivi, jour);
      if (r) lignes.push(`Rythme nécessaire pour tenir la date : ${r.seancesParSemaine} séances par semaine${r.tenable ? "" : " (intenable : au-delà de 14)"}.`);
    } else {
      lignes.push(`Rythme actuel : ${t.suivi.plan.rythme.seances_par_semaine} séances par semaine.`);
    }
    lignes.push(`Réponse du testeur : « replanifier ${t.id} <option> <valeur> » ou « refuser ${t.id} ».`);
  }
  return { texte: lignes.join("\n"), testeur: { ...t, suivi } };
}

/** Plan daté à envoyer au testeur (Markdown, à convertir en PDF si besoin). */
export function planEnTexte(t: Testeur): string {
  const p = t.suivi.plan;
  const lignes = [`# Plan de ${t.prenom}`, "", `Objectif : ${p.objectif}`, `Départ : ${t.suivi.dateDebut} · date visée : ${p.date_cible} · ${p.rythme.seances_par_semaine} séances par semaine`, ""];
  let numero = 0;
  for (const x of indexerEtapes(p)) {
    lignes.push(`## Étape ${x.index + 1} : ${x.etape.titre} (jalon le ${x.etape.jalon.date})`, "");
    for (const s of x.etape.seances) {
      numero += 1;
      lignes.push(`${numero}. ${s.titre} · ${s.duree_min} min · ressource ${s.ressource}`);
    }
    lignes.push("", `Épreuve : ${x.etape.jalon.epreuve.consigne}`, "");
  }
  lignes.push("Après chaque séance, envoie simplement : « séance faite ».");
  return lignes.join("\n");
}

/** Bilan d'un testeur : position et comparaison des évaluations. */
export function bilanEnTexte(t: Testeur, jour: DateJour): string {
  const etat = calculerEtat(t.suivi, jour);
  const c = comparerEvaluations(t.suivi);
  const score = (s: { bonnes: number; total: number } | null) => (s ? `${s.bonnes} sur ${s.total}` : "non passée");
  const marque = (v: boolean | null) => (v === null ? "·" : v ? "juste" : "faux");
  const compte = (type: string) => t.suivi.journal.filter((e) => e.type === type).length;
  return [
    `# Bilan de ${t.prenom} au ${jour}`,
    `Séances : ${etat.seancesUtilisateur} sur ${etat.totalSeances} · jalons validés : ${etat.jalonsValides} · compétences acquises : ${etat.competencesAcquises}`,
    `Tentatives d'épreuve : ${compte("epreuve")} · révisions : ${compte("revision")} · messages : ${compte("message")} · replanifications : ${compte("replanification")} · refus : ${compte("replanification_refusee")}`,
    `Évaluation de départ : ${score(c.depart)} · évaluation finale : ${score(c.finale)}`,
    ...c.notions.map((n) => `- ${n.notion} : départ ${marque(n.depart)}, fin ${marque(n.finale)}`),
  ].join("\n");
}
