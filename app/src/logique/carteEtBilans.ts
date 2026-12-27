import * as mots from './mots';
import { majuscule } from '../univers';
import { calculerEtat, type DateJour, pluriel } from '../../../src/index.js';
import { compagnonParDefaut } from '../compagnon-choisi';
import type { Parcours } from '../parcours';
import { type Couleurs, MESURES, OPACITES } from '../theme/themes';
import { capitale, jourEnLong, type OuEnEs, ouEnEs } from './aujourdhui';
import {
  type BilanCompetence,
  type BilanFinal,
  bilanFinal,
  raisonBilanFinalIndisponible,
  texteAvancePrevue,
  texteDuree,
  texteTentatives,
} from './bilan';
import { evaluationAPasser, marque, texteScore } from './evaluation';
import { type EtatAstre, etatEnClair, type Galaxie, type Planete, type Selection, type Soleil } from './galaxie';

/**
 * Onglets Carte et Bilans (lot V4d, docs/spec-visuel.md, sections 10.2 et 10.3) : ce que
 * montrent les écrans, en logique de présentation pure, sans React Native. Testé par
 * tests/app-v4d.test.ts. La logique et la disposition de la carte (lot A5, logique/galaxie.ts)
 * et le calcul des bilans (lot A7, logique/bilan.ts) ne changent pas : ce fichier les met en
 * mots et choisit les couleurs du thème.
 *
 * L'onglet s'appelle « Carte » : la galaxie n'est qu'une des représentations possibles de la
 * carte du parcours (sa vue « galaxie »). Les noms internes et la route /galaxie restent.
 */

// ---------------------------------------------------------------------------
// Mots
// ---------------------------------------------------------------------------

/** « 1 soleil allumé », « 2 soleils allumés » : accorde le nom et le participe. */
function accorde(n: number, nom: string, participe: string): string {
  return `${pluriel(n, nom)} ${participe}${n > 1 ? 's' : ''}`;
}

/** « 13 avril », avec l'année seulement si ce n'est pas celle de `reference` (section 9). */
export function jourCourt(jour: DateJour, reference: DateJour): string {
  // jourEnLong donne « jeudi 13 avril [2028] » : on retire le jour de la semaine.
  return jourEnLong(jour, reference).split(' ').slice(1).join(' ');
}

/** « 2,5 » : nombre décimal à la française. */
function decimal(n: number): string {
  return String(n).replace('.', ',');
}

// ---------------------------------------------------------------------------
// Carte : titre, résumé, astre sélectionné, légende
// ---------------------------------------------------------------------------

/** Titre de l'onglet et de l'écran (nom générique, demandé par le propriétaire du projet). */
export const TITRE_CARTE = 'Carte';

/** Ligne sous le titre : « 1 soleil allumé sur 3 · étape 5 sur 9 » (section 10.2). */
export function resumeCarte(g: Galaxie): string {
  const allumes = g.soleils.filter((s) => s.etat === 'acquise').length;
  const soleils = `${allumes} ${mots.competence(allumes > 1)} ${mots.allumeCompetence(allumes)} sur ${g.soleils.length}`;
  if (g.enCours === null) return `${soleils} · parcours terminé`;
  return `${soleils} · étape ${g.enCours + 1}${g.sansFin ? '' : ` sur ${g.planetes.length}`}`;
}

/** Contenu de la carte de l'astre sélectionné, sous le dessin. */
export interface CarteAstre {
  /** « Étape 5 · en cours ». */
  surtitre: string;
  titre: string;
  /** « Compétence : … » pour une planète, l'objectif pour le dernier soleil. */
  sousTitre: string | null;
  /** Une idée par ligne, deux au plus. */
  lignes: string[];
}

function lignesPlanete(p: Planete, aujourdhui: DateJour): string[] {
  const jalon = `Jalon prévu le ${jourCourt(p.jalon, aujourdhui)}.`;
  switch (p.etat) {
    case 'acquise':
      return ['Jalon validé.'];
    case 'en_cours':
      return p.seancesFaites >= p.seancesTotal
        ? ['Séances faites : l’épreuve du jalon est disponible.']
        : [`${accorde(p.seancesFaites, 'séance', 'faite')} sur ${p.seancesTotal}.`, jalon];
    case 'a_venir':
      return [`${pluriel(p.seancesTotal, 'séance')} à faire.`, jalon];
  }
}

function lignesSoleil(s: Soleil): string[] {
  switch (s.etat) {
    case 'acquise':
      return ['Toutes ses étapes sont validées.'];
    case 'en_cours':
      return [`${accorde(s.etapesAcquises, 'étape', 'validée')} sur ${s.etapesTotal}.`];
    case 'a_venir':
      return [`${pluriel(s.etapesTotal, 'étape')} à parcourir.`];
  }
}

/** Ce que dit la carte sous le dessin pour l'astre `sel` ; null s'il n'existe pas. */
export function carteAstre(g: Galaxie, sel: Selection, objectif: string, aujourdhui: DateJour): CarteAstre | null {
  if (sel.type === 'planete') {
    const p = g.planetes[sel.index];
    if (!p) return null;
    return {
      surtitre: `Étape ${p.numero} · ${etatEnClair(p.etat)}`,
      titre: p.titre,
      sousTitre: `Compétence : ${p.competenceTitre}`,
      lignes: lignesPlanete(p, aujourdhui),
    };
  }
  const s = g.soleils[sel.index];
  if (!s) return null;
  return {
    surtitre: `${s.objectif ? mots.Objectif() : `${mots.Competence()} ${s.index + 1}`} · ${etatEnClair(s.etat)}`,
    titre: s.titre,
    sousTitre: s.objectif ? `Ton objectif : ${objectif}` : null,
    lignes: lignesSoleil(s),
  };
}

/** Légende de la carte, ouverte à la demande dans une feuille du bas. */
export function legendeCarte(sobre: boolean, nom: string = compagnonParDefaut().nom): string[] {
  return [
    `${majuscule(mots.uneEtape())} est une étape. ${mots.ilEtape()} s’allume quand son jalon est validé.`,
    `${majuscule(mots.uneCompetence())} est une compétence. ${mots.ilCompetence()} brille quand elle est acquise.`,
    `Le ${mots.objectif()}, en pointillés, est ton objectif.`,
    'L’anneau plein marque ta place.',
    // Lot U2 (section 6.6) : « soi idéal » reste dans l'explication, avec le nom choisi.
    sobre ? 'Le cercle marque la position prévue par le plan.' : `${nom} est ton soi idéal.`,
  ];
}

// ---------------------------------------------------------------------------
// Carte : habillage par jetons (section 10.2)
// ---------------------------------------------------------------------------

/**
 * Habillage du dessin : couleurs tirées des jetons du thème, tailles en unités de la carte
 * (repère de GEOMETRIE.largeur unités, mis à l'échelle de l'écran). Pour rhabiller la carte
 * après le test Magicien d'Oz, on change cette fonction ; la disposition ne bouge pas.
 */
export function habillageCarte(c: Couleurs) {
  return {
    planete: {
      /** Petites : une étape. Les soleils (compétences) sont plus de deux fois plus gros. */
      rayon: 10,
      trait: MESURES.traitFort,
      remplissage: { a_venir: c.surface, en_cours: c.surfaceAlt, acquise: c.accent } satisfies Record<EtatAstre, string>,
      contour: { a_venir: c.bord, en_cours: c.accent, acquise: c.accent } satisfies Record<EtatAstre, string>,
    },
    soleil: {
      rayon: 24,
      rayonObjectif: 30,
      trait: MESURES.traitFort,
      remplissage: { a_venir: c.surface, en_cours: c.surfaceAlt, acquise: c.lueur } satisfies Record<EtatAstre, string>,
      /** Contour toujours `lueur` : la couleur chaude n'appartient qu'aux soleils (retour du 17 décembre 2026). */
      contour: { a_venir: c.lueur, en_cours: c.lueur, acquise: c.lueur } satisfies Record<EtatAstre, string>,
      /** Les rayons du soleil, tout autour : ce qui le distingue d'une planète au premier coup d'œil. */
      rayons: { nombre: 12, de: 4, a: 10, trait: MESURES.traitFort, couleur: c.lueur, opaciteAVenir: 0.5 },
      /** Nom de la compétence écrit à côté du soleil, sur deux lignes au plus. */
      libelle: { jeton: 'texte' as const, ecart: 6, largeurMax: 128, hauteur: 44, taille: 13, interligne: 17 },
      /** Halo d'un soleil allumé : « il brille ». */
      halo: { couleur: c.lueur, opacite: OPACITES.halo, ecart: 12 },
      /** Le dernier soleil, l'objectif, a un contour en pointillés `lueur` quel que soit son état. */
      objectif: { contour: c.lueur, pointilles: '2 4' },
    },
    /** Anneau plein autour de la planète en cours : la place de l'utilisateur. */
    utilisateur: { couleur: c.texte, ecart: 7, trait: MESURES.traitFort },
    /**
     * Anneau de la planète en cours : un segment par séance de l'étape, qui se remplit à chaque
     * « C'est fait » (retour du 18 décembre 2026 : la carte ne changeait pas).
     */
    progression: { faite: c.accent, aFaire: c.bord, trait: MESURES.traitFort + 1 },
    /** Anneau en pointillés autour d'un autre astre sélectionné. */
    selection: { couleur: c.texte, ecart: 5, trait: 1.5, pointilles: '3 3' },
    route: { parcourue: c.accent, aVenir: c.bord, epaisseur: MESURES.traitFort, pointilles: '4 6' },
    etoile: { couleur: c.texteDoux, rayon: 1.6 },
    /** Taille du compagnon, en unités de la carte. */
    compagnon: 40,
    /** Côté minimal d'une zone à toucher, en points d'écran (section 12). */
    cible: MESURES.toucher,
  };
}

export type HabillageCarte = ReturnType<typeof habillageCarte>;

// ---------------------------------------------------------------------------
// Bilans : l'onglet
// ---------------------------------------------------------------------------

export interface LigneCompetence {
  index: number;
  titre: string;
  etat: EtatAstre;
  /** Mot d'état visible : la couleur de la puce n'est jamais seule (section 12). */
  etiquette: string;
  /** Une compétence acquise ouvre son bilan. */
  ouvrable: boolean;
  /** Libellé du lecteur d'écran. */
  libelle: string;
}

/** Les compétences du plan, dans l'ordre, avec leur état (section 10.3). */
export function lignesCompetences(p: Parcours, aujourdhui: DateJour): LigneCompetence[] {
  const etat = calculerEtat(p.suivi, aujourdhui);
  return p.suivi.plan.competences.map((c, i) => {
    const e: EtatAstre =
      i < etat.competencesAcquises ? 'acquise' : etat.etapeCourante?.competence === i ? 'en_cours' : 'a_venir';
    const ouvrable = e === 'acquise';
    return {
      index: i,
      titre: c.titre,
      etat: e,
      etiquette: ouvrable ? 'Acquise · voir le bilan' : capitale(etatEnClair(e)),
      ouvrable,
      libelle: `${c.titre}, ${etatEnClair(e)}${ouvrable ? ', ouvrir son bilan' : ''}`,
    };
  });
}

export interface ResumeFinal {
  surtitre: string;
  titre: string;
  /** Trois lignes au plus : durée, évaluations, régularité. */
  lignes: string[];
}

/** Le bilan final en tête de l'onglet quand le parcours est terminé (section 10.3). */
export function resumeFinal(b: BilanFinal): ResumeFinal {
  const c = b.evaluations;
  const lignes = [`Terminé en ${texteDuree(b.jours)}, ${texteAvancePrevue(b.fin, b.dateVisee, 'la date visée')}.`];
  if (c.depart && c.finale) lignes.push(`Évaluations : ${texteScore(c.depart)} au départ, ${texteScore(c.finale)} à la fin.`);
  else if (c.finale) lignes.push(`Évaluation finale : ${texteScore(c.finale)}.`);
  lignes.push(`${decimal(b.regularite.seancesParSemaine)} séance${b.regularite.seancesParSemaine > 1 ? 's' : ''} par semaine en moyenne.`);
  return { surtitre: 'Parcours terminé', titre: b.objectif, lignes };
}

export interface VueBilans {
  /** Parcours terminé : le bilan final en tête, à la place de « Où tu en es ». */
  final: ResumeFinal | null;
  /** Évaluation finale encore à passer (elle complète le bilan final). */
  evaluationFinale: boolean;
  /** Carte « Où tu en es » : les chiffres retirés d'Aujourd'hui (V3), tant que le parcours court. */
  ouEnEs: OuEnEs | null;
  competences: LigneCompetence[];
  /** Pourquoi le bilan final n'est pas encore là ; null quand il l'est. */
  raisonFinal: string | null;
}

/** Tout ce que montre l'onglet Bilans, de haut en bas. */
export function vueBilans(p: Parcours, aujourdhui: DateJour): VueBilans {
  const b = bilanFinal(p, aujourdhui);
  return {
    final: b ? resumeFinal(b) : null,
    evaluationFinale: evaluationAPasser(p, 'finale', aujourdhui) !== null,
    ouEnEs: b ? null : ouEnEs(p, aujourdhui),
    competences: lignesCompetences(p, aujourdhui),
    raisonFinal: b ? null : raisonBilanFinalIndisponible(p, aujourdhui),
  };
}

// ---------------------------------------------------------------------------
// Bilans : le détail d'une compétence et le bilan final
// ---------------------------------------------------------------------------

export interface Section {
  titre: string;
  lignes: string[];
}

/** Le bilan d'une compétence, en sections courtes (une idée par ligne). */
export function sectionsBilanCompetence(b: BilanCompetence, aujourdhui: DateJour): Section[] {
  const sections: Section[] = [];
  if (b.capacites.length > 0) sections.push({ titre: 'Ce que tu sais faire', lignes: b.capacites });
  const periode = b.commencee
    ? `du ${jourCourt(b.commencee, aujourdhui)} au ${jourCourt(b.acquise, aujourdhui)}`
    : `acquise le ${jourCourt(b.acquise, aujourdhui)}`;
  sections.push({
    titre: 'En chiffres',
    lignes: [
      `${pluriel(b.seances, 'séance')} en ${texteDuree(b.jours)}, ${periode}.`,
      `Dernier jalon validé ${texteAvancePrevue(b.acquise, b.prevue)}.`,
    ],
  });
  sections.push({
    titre: 'Épreuves',
    lignes: b.epreuves.map((e) => `${e.etape} · ${texteTentatives(e.tentatives)}`),
  });
  return sections;
}

/** Le bilan final complet, en sections courtes. */
export function sectionsBilanFinal(b: BilanFinal, aujourdhui: DateJour): Section[] {
  const r = b.regularite;
  const c = b.evaluations;
  const parcours = [
    `Terminé en ${texteDuree(b.jours)}, du ${jourCourt(b.debut, aujourdhui)} au ${jourCourt(b.fin, aujourdhui)}.`,
    `Date visée le ${jourCourt(b.dateVisee, aujourdhui)} : fin ${texteAvancePrevue(b.fin, b.dateVisee, 'cette date')}.`,
  ];
  if (b.replanifications > 0) parcours.push(`Plan revu ${b.replanifications} fois en route.`);

  const evaluations = [`Départ : ${texteScore(c.depart)}.`, `Fin : ${texteScore(c.finale)}.`];
  if (b.evolution) evaluations.push(b.evolution);
  if (!c.depart && c.finale) evaluations.push('L’évaluation de départ n’a pas été passée : seule la fin est connue.');
  if (c.finale) for (const n of c.notions) evaluations.push(`${n.notion} · départ : ${marque(n.depart)} · fin : ${marque(n.finale)}`);

  return [
    { titre: 'Parcours', lignes: parcours },
    {
      titre: 'Régularité',
      lignes: [
        `${pluriel(b.seances, 'séance')}, soit ${decimal(r.seancesParSemaine)} par semaine en moyenne.`,
        r.semainesActives === r.semaines
          ? 'Au moins une séance chaque semaine.'
          : `Au moins une séance ${r.semainesActives} semaines sur ${r.semaines}.`,
        `Plus longue pause : ${pluriel(r.plusLonguePause, 'jour')}.`,
      ],
    },
    {
      titre: 'Épreuves et révisions',
      lignes: [
        `${pluriel(b.jalons, 'jalon')} en ${pluriel(b.tentatives, 'tentative')}, dont ${b.premierCoup} du premier coup.`,
        `${pluriel(b.revisions, 'révision')}.`,
      ],
    },
    { titre: 'Évaluations', lignes: evaluations },
    { titre: 'Compétences acquises', lignes: b.competences },
  ];
}
