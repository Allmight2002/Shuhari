import {
  type CleMessage,
  type DateJour,
  type Etat,
  type Palier,
  type Plan,
  type Registre,
  type Situation,
  type Suivi,
  type Ton,
  calculerEtat,
  ecartJours,
  indexerEtapes,
  jourDe,
  pluriel,
  tonEffectif,
} from '../../../src/index.js';
import { TEXTES } from '../moteur';
import { jourEnClair } from '../horloge';
import { type CompagnonChoisi, compagnonDe, compagnonParDefaut } from '../compagnon-choisi';
import type { Parcours, VueDuJour } from '../parcours';
import { descriptionAccessible, personnage } from '../univers';

/**
 * Compagnon (lot A6), sans React Native. Le compagnon est le « soi idéal » :
 * il suit la courbe prévue du plan (seancesCompagnon du moteur). Ce module
 * dit où il en est, où en est l'utilisateur par rapport à lui, son palier
 * d'apparence, et choisit un message dans la banque du moteur selon le ton
 * effectif et le registre.
 *
 * Registre « personnage » : le soi idéal parle à la première personne, avec
 * une silhouette qui change de palier. Registre « sobre » : plus de
 * personnage, un repère en cercle ; la même information en chiffres et en
 * phrases neutres, sans « soi idéal » ni première personne.
 *
 * Le lot A5 (galaxie) réutilise etatCompagnon, etapeDuCompagnon et
 * apparenceCompagnon pour afficher le personnage ailleurs.
 */

/** Situation du duo → clé de message du moteur. « termine » n'a pas de message dans la banque. */
const CLE_DE_SITUATION: Record<Situation, CleMessage | null> = {
  termine: null,
  epreuve_disponible: 'epreuve_disponible',
  absence: 'absence',
  attend: 'attend',
  retard: 'retard',
  en_avance: 'en_avance',
  ensemble: 'ensemble',
};

/** Position de l'utilisateur par rapport au compagnon (la courbe prévue). */
export type Position = 'ensemble' | 'devant' | 'derriere';

// ---------------------------------------------------------------------------
// État minimal du compagnon, réutilisable ailleurs (galaxie)
// ---------------------------------------------------------------------------

export interface EtatCompagnon {
  registre: Registre;
  palier: Palier;
  /** Séances que le plan prévoit à ce jour (position du compagnon), et celles de l'utilisateur. */
  seancesCompagnon: number;
  seancesUtilisateur: number;
  totalSeances: number;
  /** Séances du compagnon moins séances de l'utilisateur (positif : l'utilisateur est derrière). */
  ecart: number;
  position: Position;
  /** Index global (à partir de 0) de l'étape où se trouve le compagnon, ou null si le parcours est terminé. */
  etapeCompagnon: number | null;
  /** Le compagnon a fini les séances de l'étape en cours et attend au jalon. */
  auJalon: boolean;
  /** Personnage et nom choisis (lot U2) ; sans effet en registre sobre. */
  compagnon: CompagnonChoisi;
}

export function registreDe(p: Parcours): Registre {
  return p.reglages.registre ?? 'personnage';
}

/** Position lue sur l'écart du moteur : à une séance près, on avance ensemble (même seuil que la situation « ensemble »). */
export function positionDe(ecart: number): Position {
  if (ecart < 0) return 'devant';
  if (ecart >= 2) return 'derriere';
  return 'ensemble';
}

/**
 * Étape où se trouve le compagnon : celle qui contient sa prochaine séance
 * prévue, sans dépasser l'étape en cours (il ne franchit jamais un jalon que
 * l'utilisateur n'a pas validé ; au jalon, il reste sur l'étape en cours).
 * Il peut être sur une étape antérieure quand l'utilisateur est en avance.
 */
export function etapeDuCompagnon(plan: Plan, etat: Etat): number | null {
  if (etat.termine || !etat.etapeCourante) return null;
  const etapes = indexerEtapes(plan);
  const ici = etapes.find((e) => etat.seancesCompagnon < e.fin);
  if (!ici) return etat.etapeCourante.index;
  return Math.min(ici.index, etat.etapeCourante.index);
}

export function etatCompagnonDepuis(p: Parcours, etat: Etat): EtatCompagnon {
  return {
    registre: registreDe(p),
    palier: etat.palier,
    seancesCompagnon: etat.seancesCompagnon,
    seancesUtilisateur: etat.seancesUtilisateur,
    totalSeances: etat.totalSeances,
    ecart: etat.ecart,
    position: positionDe(etat.ecart),
    etapeCompagnon: etapeDuCompagnon(p.suivi.plan, etat),
    auJalon: etat.compagnonAuJalon,
    compagnon: compagnonDe(p),
  };
}

/** Ce que disent les phrases quand le registre est sobre : personne n'est nommé. */
export const SANS_NOM = 'Ton soi idéal';

/**
 * Le nom du compagnon dans les phrases à la troisième personne (lot U2, section 6.6) :
 * « Mira t'attend au jalon ». Le registre sobre ne nomme personne : « Ton soi idéal » reste.
 */
export function nomCompagnon(p: Parcours): string {
  return registreDe(p) === 'sobre' ? SANS_NOM : compagnonDe(p).nom;
}

/** État du compagnon un jour donné, pour l'afficher hors de l'écran Aujourd'hui. */
export function etatCompagnon(p: Parcours, aujourdhui: DateJour): EtatCompagnon {
  return etatCompagnonDepuis(p, calculerEtat(p.suivi, aujourdhui));
}

// ---------------------------------------------------------------------------
// Apparence provisoire (jusqu'au test Magicien d'Oz)
// ---------------------------------------------------------------------------

export interface Apparence {
  forme: 'personnage' | 'repere';
  palier: Palier;
  /** Rayon du corps, sur une boîte de 100 × 100. */
  rayon: number;
  /** Nombre de points en orbite autour du corps (un par palier atteint au-delà du premier). */
  satellites: number;
  /** Halo au dernier palier. */
  halo: boolean;
  /** Description pour l'accessibilité. */
  description: string;
  /** Personnage dessiné (lot U2) ; absent pour le repère sobre. */
  compagnon?: CompagnonChoisi;
}

const RAYONS: Record<Palier, number> = { 1: 18, 2: 21, 3: 24, 4: 27, 5: 30 };

/**
 * Forme simple par palier : le corps grandit, un point en orbite s'ajoute à
 * chaque palier, un halo au palier 5. En registre sobre, un cercle fixe, sans
 * visage ni palier : la progression se lit dans les chiffres.
 */
export function apparenceCompagnon(palier: Palier, registre: Registre, compagnon: CompagnonChoisi = compagnonParDefaut()): Apparence {
  if (registre === 'sobre') {
    return { forme: 'repere', palier, rayon: 22, satellites: 0, halo: false, description: 'Repère du plan' };
  }
  return {
    forme: 'personnage',
    palier,
    rayon: RAYONS[palier],
    satellites: palier - 1,
    halo: palier === 5,
    // Lot U2 : « Mira, apprentie mage des étoiles, palier 2 sur 5 : carnet d'étoiles ».
    description: descriptionAccessible(personnage(compagnon.personnage), palier, compagnon.nom),
    compagnon,
  };
}

// ---------------------------------------------------------------------------
// Message du jour sur la carte
// ---------------------------------------------------------------------------

type Variables = Record<string, string>;

/** Mêmes variables que le moteur (variablesDeBase de messages.ts, non exportée). */
function variables(etat: Etat, motivation: string | undefined): Variables {
  const v: Variables = { jours: pluriel(etat.joursSansActivite, 'jour') };
  if (etat.joursAttenteCompagnon >= 1) v['attente'] = pluriel(etat.joursAttenteCompagnon, 'jour');
  if (etat.ecart > 0) v['ecart'] = pluriel(etat.ecart, 'séance');
  if (etat.ecart < 0) v['avance'] = pluriel(-etat.ecart, 'séance');
  if (etat.etapeCourante) {
    v['etape'] = etat.etapeCourante.etape.titre;
    v['jalon'] = String(etat.etapeCourante.index + 1);
    v['restantes'] = pluriel(Math.max(0, etat.etapeCourante.fin - etat.seancesUtilisateur), 'séance');
  }
  if (motivation?.trim()) v['motivation'] = motivation.trim();
  return v;
}

/** Remplit les {variables} ; null si l'une manque (la formulation est alors sautée, comme dans le moteur). */
export function remplir(modele: string, v: Variables): string | null {
  let manquante = false;
  const texte = modele.replace(/\{(\w+)\}/g, (_, nom: string) => {
    const valeur = v[nom];
    if (valeur === undefined) manquante = true;
    return valeur ?? '';
  });
  return manquante ? null : texte;
}

export interface MessageCompagnon {
  cle: CleMessage;
  ton: Ton;
  registre: Registre;
  variante: number;
  texte: string;
}

/**
 * Message affiché sur la carte : la clé de la situation du jour, la série du
 * ton effectif (encourageant après 14 jours d'absence) ou la série sobre.
 * Si le message du jour est déjà parti en notification avec cette clé, la
 * carte reprend la même formulation ; sinon, la formulation tourne d'un jour
 * à l'autre et reste stable dans la journée. Ne note rien dans le journal :
 * la carte n'est pas un envoi (règles d'envoi inchangées).
 */
export function messageCompagnon(suivi: Suivi, reglages: Parcours['reglages'], etat: Etat): MessageCompagnon | null {
  const cle = CLE_DE_SITUATION[etat.situation];
  if (!cle) return null;
  const registre = reglages.registre ?? 'personnage';
  const ton = tonEffectif(reglages, etat);
  const modeles = TEXTES[cle][registre === 'sobre' ? 'sobre' : ton];
  if (modeles.length === 0) return null;
  const v = variables(etat, reglages.motivation);

  const envoye = [...suivi.journal]
    .reverse()
    .find((e) => e.type === 'message' && jourDe(e.quand) === etat.aujourdhui);
  const depart =
    envoye?.type === 'message' && envoye.cle === cle
      ? envoye.variante
      : Math.max(0, ecartJours(suivi.dateDebut, etat.aujourdhui));
  for (let pas = 0; pas < modeles.length; pas += 1) {
    const variante = (depart + pas) % modeles.length;
    const texte = remplir(modeles[variante] ?? '', v);
    if (texte !== null) return { cle, ton, registre, variante, texte };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Vue complète de la carte
// ---------------------------------------------------------------------------

export interface VueCompagnon extends EtatCompagnon {
  apparence: Apparence;
  /** Nom affiché : celui du compagnon (« Mira ») ou « Repère du plan ». */
  nom: string;
  /** Phrase de situation, neutre en registre sobre. */
  situation: string;
  message: MessageCompagnon | null;
  /** Lignes chiffrées : séances, jalons, compétences (et palier en registre personnage). */
  chiffres: string[];
  /** Avancement de 0 à 1 sur le total des séances, pour la piste. */
  partUtilisateur: number;
  partCompagnon: number;
}

function phraseSobre(etat: Etat): string {
  switch (etat.situation) {
    case 'termine':
      return 'Parcours terminé : tous les jalons sont validés.';
    case 'epreuve_disponible':
      return 'Séances de l’étape terminées : l’épreuve du jalon est disponible.';
    case 'absence':
      return `Aucune activité depuis ${pluriel(etat.joursSansActivite, 'jour')}.`;
    case 'attend':
      return `Le plan prévoyait le jalon il y a ${pluriel(etat.joursAttenteCompagnon, 'jour')}.`;
    case 'retard':
      return `${pluriel(etat.ecart, 'séance')} de retard sur le plan.`;
    case 'en_avance':
      return `${pluriel(-etat.ecart, 'séance')} d’avance sur le plan.`;
    case 'ensemble':
      return 'Rythme du plan tenu.';
  }
}

/**
 * Vue de la carte. En registre personnage, la phrase de situation est celle
 * de l'écran Aujourd'hui (vueDuJour) ; en registre sobre, une phrase neutre.
 */
export function vueCompagnon(p: Parcours, vue: VueDuJour): VueCompagnon {
  const { etat } = vue;
  const base = etatCompagnonDepuis(p, etat);
  const sobre = base.registre === 'sobre';
  const totalEtapes = indexerEtapes(p.suivi.plan).length;
  const totalCompetences = p.suivi.plan.competences.length;
  // Une routine n'a pas de total : les barres suivent le bloc en cours, jusqu'au prochain test.
  const bloc = etat.sansFin ? etat.etapeCourante : null;
  const debut = bloc ? bloc.debut : 0;
  const fin = bloc ? bloc.fin : etat.totalSeances;
  const part = (n: number) => (fin > debut ? Math.min(1, Math.max(0, (n - debut) / (fin - debut))) : 0);
  const auTotal = (texte: string) => (etat.sansFin ? '' : ` · ${texte}`);
  const seances = sobre
    ? `Séances : ${etat.seancesUtilisateur} faites · ${etat.seancesCompagnon} prévues à ce jour${auTotal(`${etat.totalSeances} au total`)}`
    : `Toi : ${etat.seancesUtilisateur} séances · ${base.compagnon.nom} : ${etat.seancesCompagnon}${auTotal(`sur ${etat.totalSeances}`)}`;
  const competences = `${etat.competencesAcquises} compétence${etat.competencesAcquises > 1 ? 's' : ''} acquise${etat.competencesAcquises > 1 ? 's' : ''} sur ${totalCompetences}`;
  return {
    ...base,
    apparence: apparenceCompagnon(etat.palier, base.registre, base.compagnon),
    nom: sobre ? 'Repère du plan' : base.compagnon.nom,
    situation: sobre ? phraseSobre(etat) : vue.situation,
    message: messageCompagnon(p.suivi, p.reglages, etat),
    chiffres: [
      seances,
      (etat.sansFin ? `Tests passés : ${etat.jalonsValides}` : `Jalons validés : ${etat.jalonsValides} sur ${totalEtapes}`) +
        (etat.dateProjetee ? ` · arrivée prévue au rythme actuel : ${jourEnClair(etat.dateProjetee)}` : ''),
      sobre ? `Compétences : ${competences}` : `Palier ${etat.palier} sur 5 · ${competences}`,
    ],
    partUtilisateur: part(etat.seancesUtilisateur),
    partCompagnon: part(etat.seancesCompagnon),
  };
}
