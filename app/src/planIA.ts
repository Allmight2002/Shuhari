import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import type { DemandePlan } from '../../ia/contrat.js';
import { type ContexteParcours, type ResultatCreation, creerPlan } from './logique/plan-genere';
import type { SourceComplete } from './parcours';
import type { Plan } from '../../src/index.js';
import type { Lecture } from '../../ia/lectures.js';
import { chercherLectures, demandeLecturesDe } from './logique/lectures';

/**
 * Branchement du plan sur mesure (lot 3, docs/spec-plan-ia.md, section 3) : l'adresse de la
 * fonction serveur vient de `expo.extra.generationPlan.url` dans app.json. Sans adresse,
 * l'entrée « Créer mon plan avec l'IA » n'apparaît pas. La clé du fournisseur n'est jamais
 * dans l'application : seule la fonction serveur la connaît.
 */

export function adresseService(): string | null {
  const extra = Constants.expoConfig?.extra as { generationPlan?: { url?: unknown } } | undefined;
  const url = extra?.generationPlan?.url;
  return typeof url === 'string' && url.startsWith('https://') ? url : null;
}

export const creationDisponible = (): boolean => adresseService() !== null;

export function creerPlanEnLigne(demande: DemandePlan, code?: string): Promise<ResultatCreation> {
  return creerPlan(adresseService(), demande, { fetch: globalThis.fetch.bind(globalThis), ...(code ? { code } : {}) });
}

// Le plan choisi sur l'écran « Créer mon plan » attend ici que l'écran d'origine (installation
// ou « Changer de parcours ») le reprenne, au retour.
let enAttente: SourceComplete | null = null;
/**
 * Lot R4 : la réponse « Ton niveau » du diagnostic, gardée avec le parcours pour le profil ;
 * lot M : le pourquoi, le niveau visé et la date précise.
 */
let contexteEnAttente: ContexteParcours = {};
/**
 * Le code d'invitation saisi, s'il y en a un : la recherche de lectures en a besoin aussi. Il est
 * gardé sur le téléphone, sinon « Chercher des lectures » se ferait refuser après un redémarrage
 * de l'application (et l'écran dirait à tort qu'aucun titre n'a été confirmé).
 */
let codeSaisi: string | undefined;
const CLE_CODE = 'shuhari.code-invitation';

function garderCode(code?: string): void {
  const c = code?.trim();
  if (!c) return;
  codeSaisi = c;
  void AsyncStorage.setItem(CLE_CODE, c).catch(() => undefined);
}

/** Le code d'invitation retenu : celui de cette session, sinon celui gardé sur le téléphone. */
export async function lireCodeInvitation(): Promise<string | undefined> {
  if (codeSaisi) return codeSaisi;
  try {
    const c = (await AsyncStorage.getItem(CLE_CODE))?.trim();
    if (c) codeSaisi = c;
  } catch {
    // Stockage illisible : la demande part sans code.
  }
  return codeSaisi;
}

export function deposerPlanCree(source: SourceComplete, contexte: ContexteParcours = {}, code?: string): void {
  enAttente = source;
  contexteEnAttente = { ...contexte };
  garderCode(code);
}

/** Rend le plan déposé, une seule fois. */
export function reprendrePlanCree(): SourceComplete | null {
  const s = enAttente;
  enAttente = null;
  return s;
}

/** Rend le contexte (niveau, pourquoi, niveau visé, date) du dernier plan déposé, une seule fois. */
export function reprendreContexte(): ContexteParcours {
  const c = contexteEnAttente;
  contexteEnAttente = {};
  return c;
}

/** Le code d'invitation saisi pendant cette session, s'il y en a un. */
export const codeInvitation = (): string | undefined => codeSaisi;

/** Lot M : retient le code d'invitation saisi sur « Créer mon plan » quand le plan ne repasse pas par un dépôt (recalcul). */
export function retenirCode(code?: string): void {
  garderCode(code);
}

/**
 * Lot R2 : cherche des lectures vérifiées pour un plan (fonction serveur « /lectures »). Rend
 * les lectures confirmées, ou `null` (pas de service, hors ligne, rien de confirmé).
 */
export async function chercherLecturesEnLigne(plan: Plan, niveau?: string): Promise<Lecture[] | null> {
  const demande = demandeLecturesDe(plan, niveau);
  if (!demande) return null;
  const code = await lireCodeInvitation();
  const r = await chercherLectures(adresseService(), demande, plan.competences.length, {
    fetch: globalThis.fetch.bind(globalThis),
    ...(code ? { code } : {}),
  });
  return r.ok && r.lectures.length > 0 ? r.lectures : null;
}
