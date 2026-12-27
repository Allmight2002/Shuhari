import { type DateJour, calculerEtat, estDateValide, totalSeances } from '../../../src/index.js';
import type { Parcours } from '../parcours';

/**
 * Plusieurs parcours (lot R3, docs/spec-ressources-et-profil.md, section 6) : l'index des
 * parcours du téléphone, leurs états et les textes de « Mes parcours ». Logique pure, sans
 * React Native ni stockage.
 *
 * Deux parcours en cours au plus. Un parcours terminé ou arrêté reste dans l'index, avec son
 * journal (pour « Voir le bilan »), jusqu'à ce que la personne le retire du profil (R-D7).
 */

export type EtatParcours = 'en_cours' | 'termine' | 'arrete';

export interface EntreeParcours {
  /** « p » + date de début + lettre, par exemple « p20261218a ». */
  id: string;
  etat: EtatParcours;
  objectif: string;
  debut: DateJour;
  fin: DateJour | null;
  /** Réponse « Ton niveau » du diagnostic, quand le plan a été écrit par l'IA (lot R4). */
  niveau?: string;
  /** Lot M : niveau visé à l'arrivée, tapé par la personne. Le « pourquoi » est dans les réglages du parcours. */
  niveauVise?: string;
  /** Lot M : date précise tapée par la personne (examen), pour préremplir un recalcul. */
  echeance?: DateJour;
}

/** Lot M : ce qu'une entrée garde du contexte d'un parcours, en plus de son objectif. */
export type InfosEntree = Pick<EntreeParcours, 'niveau' | 'niveauVise' | 'echeance'>;

/** Les infos non vides, prêtes à poser sur une entrée. */
export function infosPropres(i: InfosEntree | undefined): InfosEntree {
  const r: InfosEntree = {};
  if (i?.niveau?.trim()) r.niveau = i.niveau.trim();
  if (i?.niveauVise?.trim()) r.niveauVise = i.niveauVise.trim();
  if (i?.echeance && estDateValide(i.echeance)) r.echeance = i.echeance;
  return r;
}

/** Lot M : change le niveau visé et la date précise d'un parcours (« Mon but »). */
export function noterBut(index: IndexParcours, id: string, but: Pick<InfosEntree, 'niveauVise' | 'echeance'>): IndexParcours {
  const propres = infosPropres(but);
  return {
    parcours: index.parcours.map((p) => {
      if (p.id !== id) return p;
      const { niveauVise: _n, echeance: _e, ...reste } = p;
      return { ...reste, ...propres };
    }),
    affiche: index.affiche,
  };
}

export interface IndexParcours {
  parcours: EntreeParcours[];
  /** Parcours montré sur la carte : un parcours en cours, ou `null` s'il n'y en a pas. */
  affiche: string | null;
}

export const EN_COURS_MAX = 2;
export const INDEX_VIDE: IndexParcours = { parcours: [], affiche: null };

const RE_ID = /^p\d{8}[a-z]+$/;
/** Un identifiant de parcours bien formé (« p » + date + lettres). */
export const estIdParcours = (id: string): boolean => RE_ID.test(id);
const ETATS: readonly EtatParcours[] = ['en_cours', 'termine', 'arrete'];
const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lit l'index stocké ; `null` s'il est absent ou illisible (le stockage tente alors la migration). */
export function lireIndex(brut: string | null): IndexParcours | null {
  if (brut === null) return null;
  let d: unknown;
  try {
    d = JSON.parse(brut);
  } catch {
    return null;
  }
  if (!estObjet(d) || !Array.isArray(d.parcours)) return null;
  const parcours: EntreeParcours[] = [];
  for (const e of d.parcours) {
    if (!estObjet(e) || typeof e.id !== 'string' || !RE_ID.test(e.id) || parcours.some((x) => x.id === e.id)) continue;
    if (!(ETATS as readonly unknown[]).includes(e.etat) || typeof e.objectif !== 'string' || !estDateValide(e.debut)) continue;
    if (e.fin !== null && !estDateValide(e.fin)) continue;
    parcours.push({
      id: e.id,
      etat: e.etat as EtatParcours,
      objectif: e.objectif,
      debut: e.debut,
      fin: e.fin as DateJour | null,
      ...(typeof e.niveau === 'string' && e.niveau !== '' ? { niveau: e.niveau } : {}),
      ...(typeof e.niveauVise === 'string' && e.niveauVise.trim() !== '' ? { niveauVise: e.niveauVise.trim() } : {}),
      ...(estDateValide(e.echeance) ? { echeance: e.echeance } : {}),
    });
  }
  return normaliser({ parcours, affiche: typeof d.affiche === 'string' ? d.affiche : null });
}

/**
 * Le parcours affiché est un parcours en cours s'il y en a un. Sans parcours en cours, la carte
 * garde le dernier parcours terminé (son bilan reste à l'écran, comme avant le lot R) ; après
 * un arrêt, il n'y a plus de carte et l'accueil mène à « Mes parcours ».
 */
export function normaliser(index: IndexParcours): IndexParcours {
  const enCours = index.parcours.filter((p) => p.etat === 'en_cours');
  if (enCours.length > 0) {
    const affiche = enCours.some((p) => p.id === index.affiche) ? index.affiche : enCours[0]!.id;
    return { parcours: index.parcours, affiche };
  }
  const termines = index.parcours.filter((p) => p.etat === 'termine');
  const garde = termines.find((p) => p.id === index.affiche) ?? termines[termines.length - 1];
  return { parcours: index.parcours, affiche: garde?.id ?? null };
}

export const enCours = (index: IndexParcours): EntreeParcours[] => index.parcours.filter((p) => p.etat === 'en_cours');
export const passes = (index: IndexParcours): EntreeParcours[] => index.parcours.filter((p) => p.etat !== 'en_cours');
export const peutCommencer = (index: IndexParcours): boolean => enCours(index).length < EN_COURS_MAX;
export const entree = (index: IndexParcours, id: string): EntreeParcours | undefined => index.parcours.find((p) => p.id === id);

/** Identifiant d'un nouveau parcours : la date de début, puis la première lettre libre. */
export function nouvelId(index: IndexParcours, debut: DateJour): string {
  const base = `p${debut.replace(/-/g, '')}`;
  for (const lettre of 'abcdefghijklmnopqrstuvwxyz') {
    if (!index.parcours.some((p) => p.id === `${base}${lettre}`)) return `${base}${lettre}`;
  }
  let n = 1;
  while (index.parcours.some((p) => p.id === `${base}z${'z'.repeat(n)}`)) n += 1;
  return `${base}z${'z'.repeat(n)}`;
}

/** Ajoute un parcours en cours et l'affiche. Refusé au-delà de deux parcours en cours. */
export function ajouter(index: IndexParcours, e: EntreeParcours): IndexParcours | null {
  if (e.etat === 'en_cours' && !peutCommencer(index)) return null;
  return normaliser({ parcours: [...index.parcours.filter((p) => p.id !== e.id), e], affiche: e.etat === 'en_cours' ? e.id : index.affiche });
}

function changerEtat(index: IndexParcours, id: string, etat: EtatParcours, jour: DateJour): IndexParcours {
  return normaliser({
    parcours: index.parcours.map((p) => (p.id === id && p.etat === 'en_cours' ? { ...p, etat, fin: jour } : p)),
    affiche: index.affiche,
  });
}

export const arreter = (index: IndexParcours, id: string, jour: DateJour) => changerEtat(index, id, 'arrete', jour);
export const terminer = (index: IndexParcours, id: string, jour: DateJour) => changerEtat(index, id, 'termine', jour);

export function afficher(index: IndexParcours, id: string): IndexParcours {
  return normaliser({ parcours: index.parcours, affiche: id });
}

/** Retire un parcours terminé ou arrêté de l'index (« Retirer ce parcours du profil »). */
export function retirer(index: IndexParcours, id: string): IndexParcours {
  return normaliser({ parcours: index.parcours.filter((p) => p.id !== id || p.etat === 'en_cours'), affiche: index.affiche });
}

/** Un parcours en cours dont toutes les épreuves sont validées passe à « terminé ». */
export function estTermine(p: Parcours, aujourdhui: DateJour): boolean {
  return calculerEtat(p.suivi, aujourdhui).termine;
}

/** Index des compétences validées : toutes les épreuves de leurs étapes réussies. */
export function competencesValidees(p: Parcours, aujourdhui: DateJour): boolean[] {
  const jalons = calculerEtat(p.suivi, aujourdhui).jalonsValides;
  let cumul = 0;
  return p.suivi.plan.competences.map((c) => {
    cumul += c.etapes.length;
    return cumul <= jalons;
  });
}

// ---------------------------------------------------------------------------
// Textes
// ---------------------------------------------------------------------------

export const TEXTES_MES_PARCOURS = {
  titre: 'Mes parcours',
  enCours: 'En cours',
  commencer: 'Commencer un parcours',
  passes: 'Terminés et arrêtés',
  complet: 'Tu suis déjà deux parcours. Termine ou arrête l’un d’eux pour en commencer un autre.',
  arreter: 'Arrêter ce parcours',
  voirBilan: 'Voir le bilan',
  afficher: 'Voir sur la carte',
  profil: 'Ce que Shuhari sait de toi',
  profilDetail: 'Ce que tu as validé, ton rythme, tes parcours',
  aucunPasse: 'Pas encore de parcours terminé ou arrêté.',
  but: 'Mon but',
  ajouterBut: 'Dire pourquoi tu apprends',
} as const;

/**
 * Lot M : la ligne du but d'un parcours en cours, « Pour réussir le DELF · niveau visé B2 ·
 * date : 12 juin » ; null quand rien n'est noté.
 */
export function ligneBut(motivation: string | undefined, e: Pick<EntreeParcours, 'niveauVise' | 'echeance'>, enClair: (j: DateJour) => string): string | null {
  const morceaux: string[] = [];
  const m = motivation?.trim().replace(/[.!]+$/, '');
  if (m) morceaux.push(`Pour ${m}`);
  if (e.niveauVise) morceaux.push(`niveau visé : ${e.niveauVise}`);
  if (e.echeance) morceaux.push(`date : ${enClair(e.echeance)}`);
  if (morceaux.length === 0) return null;
  const t = morceaux.join(' · ');
  return t.charAt(0).toLocaleUpperCase('fr') + t.slice(1);
}

/** « 1 compétence validée », « 2 compétences validées ». */
const validees = (n: number) => (n > 1 ? `${n} compétences validées` : `${n} compétence validée`);

/** « Séance 12 sur 43 · 2 compétences validées sur 5 ». */
export function ligneEnCours(p: Parcours, aujourdhui: DateJour): string {
  const etat = calculerEtat(p.suivi, aujourdhui);
  const total = totalSeances(p.suivi.plan);
  const seance = Math.min(etat.seancesUtilisateur + 1, total);
  const n = competencesValidees(p, aujourdhui).filter(Boolean).length;
  const debut = etat.termine
    ? `${total} séances sur ${total}`
    : etat.sansFin
      ? `Séance ${etat.seancesUtilisateur + 1}`
      : `Séance ${seance} sur ${total}`;
  return `${debut} · ${validees(n)} sur ${p.suivi.plan.competences.length}`;
}

/** « Terminé le 3 mars · 4 compétences validées sur 4 ». */
export function lignePasse(e: EntreeParcours, n: number, total: number, enClair: (j: DateJour) => string): string {
  const quand = e.fin ? ` le ${enClair(e.fin)}` : '';
  const etat = e.etat === 'termine' ? `Terminé${quand}` : `Arrêté${quand}`;
  return `${etat} · ${validees(n)} sur ${total}`;
}

/** La confirmation avant d'arrêter : ce qui est gardé, ce qui est retiré. */
export function confirmationArret(objectif: string, n: number): { titre: string; message: string; bouton: string } {
  const garde =
    n === 0
      ? 'Ce parcours reste dans ton profil, avec ce que tu as fait.'
      : n === 1
        ? 'Ta compétence validée reste dans ton profil.'
        : `Tes ${n} compétences validées restent dans ton profil.`;
  return { titre: 'Arrêter ce parcours ?', message: `« ${objectif} »\n${garde} Les séances à venir sont retirées.`, bouton: 'Arrêter' };
}

// ---------------------------------------------------------------------------
// Pastilles de la carte (section 6.6)
// ---------------------------------------------------------------------------

export const PASTILLE_OBJECTIF_MAX = 18;

export interface Pastille {
  id: string;
  /** Objectif raccourci à 18 caractères. */
  libelle: string;
  /** « Séance 12/43 ». */
  progression: string;
  /** Une séance attend aujourd'hui dans ce parcours. */
  attend: boolean;
  affichee: boolean;
}

export function raccourcir(t: string, max: number = PASTILLE_OBJECTIF_MAX): string {
  const c = [...t.trim()];
  return c.length <= max ? t.trim() : `${c.slice(0, max - 1).join('').trimEnd()}…`;
}

/** Une pastille par parcours en cours ; aucune avec un seul parcours (l'écran ne change pas). */
export function pastilles(liste: readonly { id: string; parcours: Parcours }[], affiche: string | null, aujourdhui: DateJour): Pastille[] {
  if (liste.length < 2) return [];
  return liste.map(({ id, parcours }) => {
    const etat = calculerEtat(parcours.suivi, aujourdhui);
    const total = totalSeances(parcours.suivi.plan);
    const fait = parcours.suivi.journal.some((e) => e.type === 'seance' && e.quand.startsWith(aujourdhui));
    return {
      id,
      libelle: raccourcir(parcours.suivi.plan.objectif),
      progression: etat.sansFin ? `Séance ${etat.seancesUtilisateur + 1}` : `Séance ${Math.min(etat.seancesUtilisateur + 1, total)}/${total}`,
      attend: !etat.termine && !etat.epreuveDisponible && !fait,
      affichee: id === affiche,
    };
  });
}

/** Avertissement de charge au moment d'en commencer un second (section 6.6). */
export function avertissementCharge(autre: { objectif: string; seancesParSemaine: number } | null, nouveau: number): string | null {
  if (!autre) return null;
  return `Avec ${raccourcir(autre.objectif, 30)} (${autre.seancesParSemaine} par semaine), cela fera ${autre.seancesParSemaine + nouveau} séances par semaine.`;
}

/** Rythme proposé par défaut pour garder le total à 5 séances par semaine au plus. */
export function rythmeParDefaut(autre: number | null, souhaite: number): number {
  if (autre === null) return souhaite;
  return Math.max(1, Math.min(souhaite, 5 - autre));
}
