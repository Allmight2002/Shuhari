import * as Notifications from 'expo-notifications';
import { jourDe, type ResultatsMesures } from '../../src/index.js';
import { maintenant } from './horloge';
import { CATEGORIE_DEUX_SEANCES, confirmer, programmer, retirer, toutRetirer } from './notifications';
import {
  type Parcours,
  REGLAGES_PAR_DEFAUT,
  type SourcePlan,
  type Transformation,
  actualiser,
  appliquer,
  avancer,
  nouveauParcours,
} from './parcours';
import { type ResumeParcours, noterResume, resumerParcours } from './logique/historique';
import type { Lecture } from '../../ia/lectures.js';
import type { ContexteParcours } from './logique/plan-genere';
import {
  type EntreeParcours,
  type IndexParcours,
  type InfosEntree,
  TEXTES_MES_PARCOURS,
  afficher,
  arreter,
  entree,
  estTermine,
  noterBut,
  peutCommencer,
  retirer as retirerDeIndex,
  terminer,
} from './logique/mesParcours';
import { type Humeur, type Moment, type ReponseHumeur, repondreHumeur, reponsesPossibles } from './logique/humeur';
import {
  HEURE_SEANCE_PAR_DEFAUT,
  PREFIXES_LEGERS,
  type Version,
  confirmationApresMidi,
  confirmationMatin,
  momentDeCategorie,
  noteDeSeance,
} from './logique/rappels';
import { ACTION_TOUCHER, confirmationQuestionInconnue } from './logique/revision';
import { auteurDe } from './logique/messagerie';
import { lireJourReporte } from './jourReporte';
import { aiguiller, categorieDeReponse, categoriePourAction } from './reponses';
import {
  ajouterParcours,
  ajouterVues,
  ecrire,
  ecrireHistorique,
  ecrireHumeur,
  ecrireIndexStocke,
  effacerParcours,
  enSerie,
  lire,
  lireHistoriqueStocke,
  lireHumeur,
  lireIndexStocke,
  lireVues,
  marquerRepondue,
  remplacerTout,
} from './stockage';
import type { DemandeSavoirs, SavoirsEtape } from '../../ia/savoirs.js';
import { ajouterSavoirs, garderSavoirs } from './logique/savoirs';
import type { SauvegardeComplete, TousLesParcours } from './logique/sauvegarde';
import { erreursReglages } from './parcours';

/** Opérations de l'application : lire, appliquer une action du moteur, enregistrer, reprogrammer. */

/** Ligne « une fois » : la séance d'un parcours déjà installé est passée à 18 h (N-D6). */
export const VUE_HEURE_SEANCE = 'heure-seance';
const MIGRATION_HEURE = 'migration-heure-seance';

/**
 * Lot N, décision N-D6 : un parcours installé avant le lot N n'a pas d'heure de séance (le
 * rappel partait au début de la plage) ; il passe à 18:00, une seule fois, si 18:00 est dans
 * sa plage. Renvoie le parcours, changé ou non.
 */
async function migrerHeureSeance(p: Parcours): Promise<Parcours> {
  const vues = await lireVues();
  if (vues.includes(MIGRATION_HEURE)) return p;
  if (p.reglages.heureEnvoi !== undefined) {
    await ajouterVues([MIGRATION_HEURE, VUE_HEURE_SEANCE]);
    return p;
  }
  const reglages = { ...p.reglages, heureEnvoi: HEURE_SEANCE_PAR_DEFAUT };
  if (erreursReglages(reglages).length > 0) {
    await ajouterVues([MIGRATION_HEURE, VUE_HEURE_SEANCE]);
    return p;
  }
  await ajouterVues([MIGRATION_HEURE]);
  return { ...p, reglages };
}

export async function ouvrir(): Promise<Parcours | null> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return null;
    const p = await ecrire(actualiser(await migrerHeureSeance(l.parcours), maintenant()));
    await noterFin(p);
    await programmer(p);
    return p;
  });
}

/**
 * Lot R3 : un parcours en cours dont la dernière épreuve est validée passe à « terminé » ;
 * son résumé est écrit dans l'historique (section 6.4). Il reste affiché tant qu'aucun autre
 * parcours n'est en cours.
 */
async function noterFin(p: Parcours): Promise<void> {
  if (!p.id) return;
  const aujourdhui = jourDe(maintenant());
  const index = await lireIndexStocke();
  const e = entree(index, p.id);
  if (!e || e.etat !== 'en_cours' || !estTermine(p, aujourdhui)) return;
  const suite = terminer(index, p.id, aujourdhui);
  await ecrireIndexStocke(suite);
  await ecrireHistorique(noterResume(await lireHistoriqueStocke(), resumerParcours(p, entree(suite, p.id)!, aujourdhui)));
}

export async function enregistrer(p: Parcours, infos?: InfosEntree): Promise<Parcours> {
  return enSerie(async () => {
    const range = p.id ? await lire(p.id) : null;
    const complet =
      range?.etat === 'ok' ? { ...p, suivi: { ...p.suivi, plan: garderSavoirs(range.parcours.suivi.plan, p.suivi.plan) } } : p;
    const q = await ecrire(actualiser(complet, maintenant()), infos);
    await programmer(q);
    return q;
  });
}

// ---------------------------------------------------------------------------
// Lot R3 : plusieurs parcours
// ---------------------------------------------------------------------------

export interface MesParcours {
  index: IndexParcours;
  /** Parcours en cours, lus, dans l'ordre de l'index. */
  enCours: { entree: EntreeParcours; parcours: Parcours }[];
  /** Terminés et arrêtés ; `parcours` à null si son journal n'est plus lisible. */
  passes: { entree: EntreeParcours; parcours: Parcours | null }[];
  historique: ResumeParcours[];
}

export async function lireMesParcours(): Promise<MesParcours> {
  return enSerie(async () => {
    const index = await lireIndexStocke();
    const enCours: MesParcours['enCours'] = [];
    const passes: MesParcours['passes'] = [];
    for (const e of index.parcours) {
      const l = await lire(e.id);
      const parcours = l.etat === 'ok' ? l.parcours : null;
      if (e.etat === 'en_cours') {
        if (parcours) enCours.push({ entree: e, parcours });
      } else passes.push({ entree: e, parcours });
    }
    return { index, enCours, passes, historique: await lireHistoriqueStocke() };
  });
}

/**
 * Le profil mesuré (section 6.4) : les résumés de l'historique, puis ceux des parcours en
 * cours, calculés à la demande sans être stockés.
 */
export async function lireResumes(): Promise<ResumeParcours[]> {
  const m = await lireMesParcours();
  const aujourdhui = jourDe(maintenant());
  const enCours = m.enCours.map((x) => resumerParcours(x.parcours, x.entree, aujourdhui));
  return [...m.historique.filter((h) => !enCours.some((e) => e.id === h.id)), ...enCours];
}

/** Lot R2 : range les lectures vérifiées trouvées pour un parcours (rien d'autre ne change). */
export async function rangerLectures(id: string, lectures: Lecture[]): Promise<Parcours | null> {
  return enSerie(async () => {
    const l = await lire(id);
    if (l.etat !== 'ok' || lectures.length === 0) return null;
    return ecrire({ ...l.parcours, lectures });
  });
}

/** Range des faits et des mots écrits après le plan (section 15), puis reprogramme les messages. */
export async function rangerSavoirs(id: string, rangs: readonly number[], demande: DemandeSavoirs, savoirs: readonly SavoirsEtape[]): Promise<Parcours | null> {
  return enSerie(async () => {
    const l = await lire(id);
    if (l.etat !== 'ok') return null;
    const plan = ajouterSavoirs(l.parcours.suivi.plan, rangs, demande, savoirs);
    const p = await ecrire({ ...l.parcours, suivi: { ...l.parcours.suivi, plan } });
    await reprogrammer();
    return p;
  });
}

/** Un parcours lu sans rien écrire (bilan d'un parcours terminé ou arrêté). */
export async function lireUnParcours(id: string): Promise<Parcours | null> {
  const l = await lire(id);
  return l.etat === 'ok' ? l.parcours : null;
}

/**
 * Lot M : les réglages d'un nouveau parcours portent son propre « pourquoi » (celui du
 * diagnostic), jamais celui d'un autre parcours.
 */
export function avecMotivation(r: Parcours['reglages'], motivation: string | undefined): Parcours['reglages'] {
  const { motivation: _ancienne, ...reste } = r;
  return motivation?.trim() ? { ...reste, motivation: motivation.trim() } : reste;
}

const infosDe = (c: ContexteParcours | undefined): InfosEntree => ({
  ...(c?.niveau ? { niveau: c.niveau } : {}),
  ...(c?.niveauVise ? { niveauVise: c.niveauVise } : {}),
  ...(c?.echeance ? { echeance: c.echeance } : {}),
});

/**
 * Commence un parcours à côté de celui en cours (deux au plus) et l'affiche sur la carte.
 * Réglages et compagnon : ceux du parcours affiché, s'il y en a un, sauf le « pourquoi », qui
 * est celui du contexte (lot M).
 */
export async function commencerParcours(source: SourcePlan, contexte?: ContexteParcours): Promise<Modification> {
  return enSerie(async () => {
    const index = await lireIndexStocke();
    if (!peutCommencer(index)) return { parcours: null, erreur: TEXTES_MES_PARCOURS.complet };
    const l = await lire();
    const base = l.etat === 'ok' ? l.parcours : null;
    const quand = maintenant();
    const r = nouveauParcours(avecMotivation(base?.reglages ?? REGLAGES_PAR_DEFAUT, contexte?.motivation), jourDe(quand), source);
    if (!r.ok) return { parcours: null, erreur: r.erreur };
    const nouveau = actualiser(
      { ...r.valeur, ...(base?.compagnon ? { compagnon: base.compagnon } : {}), ...(base?.profil ? { profil: base.profil } : {}) },
      quand,
    );
    const p = await ajouterParcours(nouveau, infosDe(contexte));
    if (!p) return { parcours: null, erreur: TEXTES_MES_PARCOURS.complet };
    await programmer(p);
    return { parcours: p };
  });
}

/**
 * Lot M : recalcule un parcours en cours avec un nouveau plan. L'ancien parcours passe à
 * « arrêté » (ce qu'il a validé reste dans le profil et a été proposé à l'IA) ; le nouveau
 * commence aujourd'hui avec ses réglages, son compagnon et son profil, et prend sa place sur
 * la carte. Rien ne change si le nouveau plan ne peut pas commencer.
 */
export async function remplacerParcours(id: string, source: SourcePlan, contexte?: ContexteParcours): Promise<Modification> {
  return enSerie(async () => {
    const index = await lireIndexStocke();
    const e = entree(index, id);
    const l = await lire(id);
    if (!e || e.etat !== 'en_cours' || l.etat !== 'ok') return { parcours: null, erreur: 'Ce parcours n’est plus en cours.' };
    const ancien = l.parcours;
    const quand = maintenant();
    const aujourdhui = jourDe(quand);
    const r = nouveauParcours(avecMotivation(ancien.reglages, contexte?.motivation), aujourdhui, source);
    if (!r.ok) return { parcours: ancien, erreur: r.erreur };
    const nouveau = actualiser(
      { ...r.valeur, ...(ancien.compagnon ? { compagnon: ancien.compagnon } : {}), ...(ancien.profil ? { profil: ancien.profil } : {}) },
      quand,
    );
    const suite = arreter(index, id, aujourdhui);
    await ecrireIndexStocke(suite);
    await ecrireHistorique(noterResume(await lireHistoriqueStocke(), resumerParcours(ancien, entree(suite, id)!, aujourdhui)));
    const p = await ajouterParcours(nouveau, infosDe({ ...(e.niveau ? { niveau: e.niveau } : {}), ...contexte }));
    if (!p) return { parcours: null, erreur: TEXTES_MES_PARCOURS.complet };
    await programmer(p);
    return { parcours: p };
  });
}

/**
 * Lot M, « Mon but » dans Mes parcours : change le pourquoi (réglages du parcours), le niveau
 * visé et la date précise d'un parcours en cours, sans toucher à son plan.
 */
export async function changerBut(id: string, but: { motivation?: string } & Pick<InfosEntree, 'niveauVise' | 'echeance'>): Promise<Parcours | null> {
  return enSerie(async () => {
    const l = await lire(id);
    if (l.etat !== 'ok') return null;
    const p = await ecrire({ ...l.parcours, id, reglages: avecMotivation(l.parcours.reglages, but.motivation) });
    await ecrireIndexStocke(noterBut(await lireIndexStocke(), id, but));
    await reprogrammer();
    return p;
  });
}

/** Arrête un parcours en cours : son résumé va dans l'historique, ses notifications partent. */
export async function arreterParcours(id: string): Promise<void> {
  await enSerie(async () => {
    const aujourdhui = jourDe(maintenant());
    const index = await lireIndexStocke();
    const e = entree(index, id);
    if (!e || e.etat !== 'en_cours') return;
    const suite = arreter(index, id, aujourdhui);
    await ecrireIndexStocke(suite);
    const l = await lire(id);
    if (l.etat === 'ok') {
      await ecrireHistorique(noterResume(await lireHistoriqueStocke(), resumerParcours(l.parcours, entree(suite, id)!, aujourdhui)));
    }
    await reprogrammer();
  });
}

/** Montre un autre parcours en cours sur la carte. */
export async function afficherParcours(id: string): Promise<void> {
  await enSerie(async () => {
    await ecrireIndexStocke(afficher(await lireIndexStocke(), id));
    await reprogrammer();
  });
}

/** « Retirer ce parcours du profil » : son résumé, son bilan et son journal sont effacés. */
export async function retirerDuProfil(id: string): Promise<void> {
  await enSerie(async () => {
    const index = await lireIndexStocke();
    const e = entree(index, id);
    if (e?.etat === 'en_cours') return;
    await ecrireIndexStocke(retirerDeIndex(index, id));
    await ecrireHistorique((await lireHistoriqueStocke()).filter((h) => h.id !== id));
    await effacerParcours(id);
  });
}

/** Lot R : ce qu'une sauvegarde de version 2 ajoute au parcours affiché. */
export async function lireTousLesParcours(principal: Parcours): Promise<TousLesParcours> {
  const m = await lireMesParcours();
  const autres = [...m.enCours, ...m.passes].filter(
    (x): x is { entree: EntreeParcours; parcours: Parcours } => x.parcours !== null && x.entree.id !== principal.id,
  );
  return { index: m.index, autres, historique: m.historique };
}

/** Lot R : restaure une sauvegarde de version 2, qui remplace tous les parcours et l'historique. */
export async function restaurerTout(c: SauvegardeComplete): Promise<Parcours | null> {
  return enSerie(async () => {
    await remplacerTout(c.liste, c.affiche, c.historique);
    await toutRetirer();
    await reprogrammer();
    const l = await lire();
    return l.etat === 'ok' ? l.parcours : null;
  });
}

/** Reprogramme les notifications de tous les parcours en cours, ou les retire s'il n'y en a plus. */
async function reprogrammer(): Promise<void> {
  const l = await lire();
  if (l.etat === 'ok') await programmer(l.parcours);
  else await toutRetirer();
}

export interface Modification {
  /** Parcours après la modification ; en cas de refus, le parcours lu, inchangé ; `null` s'il n'y en a pas. */
  parcours: Parcours | null;
  /** Raison du refus, à afficher telle quelle ; rien n'a été écrit. */
  erreur?: string;
}

/**
 * Modification générique du parcours, sous le verrou enSerie : lit le parcours
 * enregistré, applique la transformation pure `f` (une action du moteur
 * enveloppée, qui rend un Resultat ou directement un parcours), puis enregistre
 * et reprogramme les notifications. Un refus n'écrit rien.
 */
export async function modifier(f: Transformation): Promise<Modification> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return { parcours: null, erreur: 'Parcours introuvable.' };
    const r = appliquer(l.parcours, f, maintenant());
    if (!r.ok) return { parcours: l.parcours, erreur: r.erreur };
    const p = await ecrire(r.valeur);
    await noterFin(p);
    await programmer(p);
    return { parcours: p };
  });
}

/**
 * « J'ai avancé » depuis l'écran. Lot N : une séance raccourcie compte comme une séance
 * entière, et sa note commence par « (version courte) » ou « (version allégée) ».
 */
export async function declarer(note: string, version: Version = 'normale', nombre = 1, mesures?: ResultatsMesures): Promise<Modification> {
  return modifier((p, quand) => avancer(p, quand, noteDeSeance(note, version), nombre, mesures));
}

/**
 * Réponse à une petite question (lot N), depuis la notification ou depuis l'application. Note
 * la réponse, recalcule le rappel du soir avec le nouveau score et rend la confirmation.
 * À appeler sous le verrou enSerie.
 */
async function noterReponseHumeur(jour: string, moment: Moment, reponse: ReponseHumeur, mot: string | null): Promise<{ humeur: Humeur; confirmation: string; parcours: Parcours | null }> {
  const quand = maintenant();
  const humeur = repondreHumeur(await lireHumeur(), jour, moment, reponse, quand);
  await ecrireHumeur(humeur);
  const l = await lire();
  if (l.etat !== 'ok') return { humeur, confirmation: confirmationMatin(reponse, mot), parcours: null };
  const p = actualiser(l.parcours, quand);
  await ecrire(p);
  const reporte = await lireJourReporte();
  const confirmation = moment === 'matin' ? confirmationMatin(reponse, mot) : confirmationApresMidi({ parcours: p, humeur, reporte }, jour);
  return { humeur, confirmation, parcours: p };
}

/** Réponse à une petite question depuis la feuille du jour : elle compte comme dans la notification. */
export async function repondreQuestion(jour: string, moment: Moment, reponse: ReponseHumeur): Promise<Humeur> {
  return enSerie(async () => {
    const identifiant = `${PREFIXES_LEGERS[moment]}${jour}`;
    await marquerRepondue(identifiant);
    const r = await noterReponseHumeur(jour, moment, reponse, null);
    await retirer(identifiant);
    if (r.parcours) await programmer(r.parcours);
    return r.humeur;
  });
}

/**
 * Réponse à une notification, depuis la tâche en arrière-plan ou depuis
 * l'application : aiguillée vers sa catégorie du registre reponses.ts.
 */
export async function traiterReponse(r: Notifications.NotificationResponse): Promise<void> {
  const contenu = r.notification.request.content;
  const donnees = contenu.data ?? {};
  const auteur = auteurDe(contenu.title, donnees);
  const categorie = categorieDeReponse(donnees, contenu.categoryIdentifier ?? null);
  // Toucher la notification elle-même ouvre l'application : aucune réponse à noter.
  if (r.actionIdentifier === ACTION_TOUCHER) return;
  // Lot R3 : deux séances le même jour, ses boutons ouvrent l'application, rien n'est noté ici.
  if (categorie === CATEGORIE_DEUX_SEANCES || contenu.categoryIdentifier === CATEGORIE_DEUX_SEANCES) return;
  // Lot N : petites questions du matin et de l'après-midi.
  const moment = momentDeCategorie(categorie);
  if (moment) {
    const reponse = r.actionIdentifier as ReponseHumeur;
    const jour = typeof donnees.jour === 'string' ? donnees.jour : null;
    if (!jour || !reponsesPossibles(moment).includes(reponse)) return;
    await enSerie(async () => {
      const identifiant = r.notification.request.identifier;
      if (!(await marquerRepondue(identifiant))) return;
      const mot = typeof donnees.mot === 'string' ? donnees.mot : null;
      const x = await noterReponseHumeur(jour, moment, reponse, mot);
      await confirmer(identifiant, x.confirmation, auteur, true);
      if (x.parcours) await programmer(x.parcours);
    });
    return;
  }
  // Lot R3 : la notification dit de quel parcours elle vient ; sans indication, le parcours affiché.
  const id = typeof donnees.parcours === 'string' ? donnees.parcours : undefined;
  await enSerie(async () => {
    const l = await lire(id);
    const identifiant = r.notification.request.identifier;
    if (l.etat !== 'ok') return;
    // Les catégories des questions viennent du plan du parcours enregistré (lot P1).
    if (!categoriePourAction(categorie, r.actionIdentifier, l.parcours.suivi.plan)) {
      // Question d'un ancien plan : rien n'est noté, la confirmation invite à ouvrir l'application.
      const texte = confirmationQuestionInconnue(categorie);
      if (texte && (await marquerRepondue(identifiant))) await confirmer(identifiant, texte, auteur);
      return;
    }
    // Une même réponse peut arriver deux fois (tâche et écran) : une notification ne prend qu'une réponse.
    if (!(await marquerRepondue(identifiant))) return;
    const quand = maintenant();
    const reponse = aiguiller(l.parcours, {
      categorie,
      action: r.actionIdentifier,
      quand,
      ...(r.userText !== undefined ? { texte: r.userText } : {}),
      donnees,
    });
    if (!reponse) return;
    const p = await ecrire(reponse.parcours);
    await noterFin(p);
    await confirmer(identifiant, reponse.confirmation, auteur);
    await programmer(p);
  });
}

export { jourDe };
