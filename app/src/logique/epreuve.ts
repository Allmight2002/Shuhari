import {
  type DateJour,
  type ErreurAction,
  type Evaluation,
  type Instant,
  type QuestionQuiz,
  type ReponseEpreuve,
  type Resultat,
  type ResultatsMesures,
  type UniteExercice,
  calculerEtat,
  dernieresMesures,
  indexerEtapes,
  jourDe,
  messageApresEpreuve,
  noterMessage,
  numeroTentative,
  passerEpreuve,
  questionsDeTentative,
} from '../../../src/index.js';
import { TEXTES } from '../moteur';
import { type Parcours, type Transformation, actualiser, messageErreur } from '../parcours';

/**
 * Épreuve du jalon (lot A1), sans React Native : ce que l'écran affiche et
 * l'enregistrement d'une tentative. Tout passe par passerEpreuve du moteur ;
 * une tentative refusée ne change rien.
 */

/**
 * Forme de la réponse attendue :
 * - quiz : une question par notion de l'étape, via Quiz.tsx ;
 * - sortie : la sortie du programme, recopiée dans un champ ;
 * - auto : épreuves « mesure » et « production », que l'utilisateur évalue
 *   lui-même face au critère du plan (règle P3 de regles-et-tests.md) ;
 * - mesures : le test d'un entraînement, un nombre par mesure.
 */
export type FormeEpreuve = 'quiz' | 'sortie' | 'auto' | 'mesures';

export interface MesureDemandee {
  nom: string;
  unite: UniteExercice;
  consigne: string | null;
  /** Dernier résultat retenu, ou null au premier test. */
  precedente: number | null;
}

export interface EpreuveDuJour {
  /** Index global de l'étape, à partir de 0. */
  etape: number;
  /** Numéro de l'étape pour l'affichage (étape 1 sur 12). */
  numero: number;
  total: number;
  titre: string;
  competence: string;
  forme: FormeEpreuve;
  consigne: string;
  critere: string;
  /** Tentatives déjà passées sur cette étape ; c'est aussi le numéro (à partir de 0) de la tentative à venir. */
  tentative: number;
  /** Questions de la tentative à venir (quiz seulement ; vide sinon). */
  questions: QuestionQuiz[];
  /** Mesures à saisir (entraînement seulement ; vide sinon). */
  mesures: MesureDemandee[];
}

/** L'épreuve à passer aujourd'hui, ou `null` si aucune n'est disponible (séances restantes, parcours terminé). */
export function epreuveDuJour(p: Parcours, aujourdhui: DateJour): EpreuveDuJour | null {
  const etat = calculerEtat(p.suivi, aujourdhui);
  const courante = etat.etapeCourante;
  if (!etat.epreuveDisponible || !courante) return null;
  const epreuve = courante.etape.jalon.epreuve;
  const forme: FormeEpreuve = epreuve.mesures ? 'mesures' : epreuve.type === 'quiz' || epreuve.type === 'sortie' ? epreuve.type : 'auto';
  const tentative = numeroTentative(p.suivi, courante.index);
  return {
    etape: courante.index,
    numero: courante.index + 1,
    total: indexerEtapes(p.suivi.plan).length,
    titre: courante.etape.titre,
    competence: p.suivi.plan.competences[courante.competence]?.titre ?? '',
    forme,
    consigne: epreuve.consigne,
    critere: epreuve.critere_reussite,
    tentative,
    questions: forme === 'quiz' ? questionsDeTentative(courante.etape, tentative) : [],
    mesures: mesuresDemandees(p, epreuve.mesures ?? []),
  };
}

/** Les mesures nommées, avec leur unité et le dernier résultat retenu. */
export function mesuresDemandees(p: Parcours, noms: readonly string[]): MesureDemandee[] {
  const dernieres = dernieresMesures(p.suivi.journal);
  return noms.map((nom) => {
    const m = p.suivi.plan.programme?.mesures.find((x) => x.nom === nom);
    return {
      nom,
      unite: m?.unite ?? 'repetitions',
      consigne: m?.consigne ?? null,
      precedente: Object.hasOwn(dernieres, nom) ? dernieres[nom]! : null,
    };
  });
}

const UNITES_SAISIE: Record<UniteExercice, string> = { repetitions: '', secondes: ' (en secondes)', minutes: ' (en minutes)' };
const UNITES_RESULTAT: Record<UniteExercice, string> = { repetitions: '', secondes: ' s', minutes: ' min' };

/** Le libellé d'un champ de saisie : « Gainage tenu (en secondes) ». */
export function libelleMesure(m: Pick<MesureDemandee, 'nom' | 'unite'>): string {
  return `${m.nom}${UNITES_SAISIE[m.unite]}`;
}

/** « 40 s », « 19 ». */
export function valeurMesure(valeur: number, unite: UniteExercice): string {
  return `${String(valeur).replace('.', ',')}${UNITES_RESULTAT[unite]}`;
}

/** Lit les champs saisis ; un champ vide ou illisible est laissé de côté. La virgule est acceptée. */
export function lireSaisies(saisies: Readonly<Record<string, string>>): ResultatsMesures {
  const r: ResultatsMesures = {};
  for (const [nom, texte] of Object.entries(saisies)) {
    const t = texte.trim().replace(',', '.');
    if (/^\d{1,5}(\.\d+)?$/.test(t)) r[nom] = Number(t);
  }
  return r;
}

/** Ce que l'écran montre après une tentative enregistrée. */
export interface BilanEpreuve {
  reussie: boolean;
  /** Quiz : bonnes réponses et nombre de questions. */
  bonnes?: number;
  total?: number;
  /** Notions à revoir avant la tentative suivante (vide si réussie). */
  notionsARevoir: string[];
  /** Réaction du compagnon, notée dans le journal ; `null` si aucune formulation n'a pu être remplie. */
  message: string | null;
  /** Après une réussite : l'étape suivante, ou `null` si le parcours est terminé. Après un échec : `null`. */
  etapeSuivante: string | null;
  /** Après un échec : numéro (à partir de 0) de la prochaine tentative. */
  prochaineTentative: number | null;
  /** Test d'un entraînement : une ligne par mesure, « Pompes d’affilée : 19 (+4) ». */
  mesures?: string[];
}

const ERREURS_EPREUVE: Partial<Record<ErreurAction, string>> = {
  epreuve_indisponible: 'Aucune épreuve n’est à passer pour l’instant.',
  reponses_invalides: 'Il manque une réponse, ou elle ne correspond pas à cette épreuve.',
};

/** Les questions affichées ne sont plus celles de la tentative en cours (tentative passée ailleurs entre-temps). */
export const ERREUR_TENTATIVE_PERIMEE =
  'Cette tentative a déjà été enregistrée entre-temps. Rien n’a été noté : recharge l’épreuve pour la suivante.';

/**
 * Enregistre une tentative. `tentativeAffichee` est le numéro de tentative des
 * questions que l'utilisateur a vues : si le journal a changé depuis, la
 * tentative est refusée sans rien écrire, pour ne pas évaluer des réponses
 * face à d'autres questions. La réaction du compagnon est notée dans le
 * journal, comme un message envoyé.
 */
export function tenterEpreuve(
  p: Parcours,
  quand: Instant,
  reponse: ReponseEpreuve,
  tentativeAffichee: number,
): Resultat<{ parcours: Parcours; bilan: BilanEpreuve }, string> {
  const base = actualiser(p, quand);
  const avant = epreuveDuJour(base, jourDe(quand));
  if (avant && avant.tentative !== tentativeAffichee) return { ok: false, erreur: ERREUR_TENTATIVE_PERIMEE };

  const r = passerEpreuve(base.suivi, quand, reponse);
  if (!r.ok) return { ok: false, erreur: ERREURS_EPREUVE[r.erreur] ?? messageErreur(r.erreur) };

  const evaluation: Evaluation = r.valeur.evaluation;
  let suivi = r.valeur.suivi;
  // Les messages du compagnon parlent de notions à revoir : ils ne valent pas pour un test chiffré.
  const message =
    reponse.type === 'mesures' ? null : messageApresEpreuve(suivi, base.reglages, evaluation.notionsARevoir, jourDe(quand), TEXTES);
  if (message) {
    const note = noterMessage(suivi, quand, message.cle, message.variante);
    if (note.ok) suivi = note.valeur;
  }
  const parcours = actualiser({ ...base, suivi }, quand);

  const etat = calculerEtat(suivi, jourDe(quand));
  const bilan: BilanEpreuve = {
    reussie: evaluation.reussie,
    ...(evaluation.bonnes !== undefined ? { bonnes: evaluation.bonnes } : {}),
    ...(evaluation.total !== undefined ? { total: evaluation.total } : {}),
    notionsARevoir: evaluation.notionsARevoir,
    message: message?.texte ?? null,
    etapeSuivante: evaluation.reussie ? (etat.etapeCourante?.etape.titre ?? null) : null,
    prochaineTentative: evaluation.reussie || !avant ? null : numeroTentative(suivi, avant.etape),
    ...(reponse.type === 'mesures' && avant ? { mesures: lignesResultats(avant.mesures, reponse.valeurs) } : {}),
  };
  return { ok: true, valeur: { parcours, bilan } };
}

/**
 * Transformation pour modifier() d'actions.ts : enregistre la tentative et
 * transmet son bilan à `recevoir` (appelée seulement si la tentative est acceptée).
 */
export function transformationEpreuve(
  reponse: ReponseEpreuve,
  tentativeAffichee: number,
  recevoir: (b: BilanEpreuve) => void,
): Transformation {
  return (p, quand) => {
    const r = tenterEpreuve(p, quand, reponse, tentativeAffichee);
    if (!r.ok) return r;
    recevoir(r.valeur.bilan);
    return { ok: true, valeur: r.valeur.parcours };
  };
}

function lignesResultats(demandees: readonly MesureDemandee[], valeurs: ResultatsMesures): string[] {
  return demandees.map((m) => {
    const v = valeurs[m.nom]!;
    if (m.precedente === null) return `${m.nom} : ${valeurMesure(v, m.unite)}`;
    const ecart = Math.round((v - m.precedente) * 100) / 100;
    const signe = ecart > 0 ? '+' : ecart < 0 ? '−' : '';
    const difference = ecart === 0 ? 'pareil' : `${signe}${valeurMesure(Math.abs(ecart), m.unite)}`;
    return `${m.nom} : ${valeurMesure(v, m.unite)} (${difference})`;
  });
}

/** Texte de la forme de l'épreuve, pour la carte d'Aujourd'hui. */
export function libelleForme(e: Pick<EpreuveDuJour, 'forme' | 'questions'>): string {
  switch (e.forme) {
    case 'quiz':
      return `Quiz de ${e.questions.length} question${e.questions.length > 1 ? 's' : ''}`;
    case 'sortie':
      return 'Lancer un programme et recopier sa sortie';
    case 'auto':
      return 'Réalisation à évaluer soi-même face au critère';
    case 'mesures':
      return 'Test : note tes résultats';
  }
}
