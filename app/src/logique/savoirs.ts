import { ENTETE_CODE } from '../../../ia/contrat.js';
import {
  type DemandeSavoirs,
  type SavoirsEtape,
  LIMITES_SAVOIRS,
  SAVOIRS_VISES,
  cleDe,
  lireReponseSavoirs,
  validerDemandeSavoirs,
} from '../../../ia/savoirs.js';
import { type Etape, type Plan, faitsDeLEtape, indexerEtapes, motsAPlacer } from '../../../src/index.js';

/**
 * Compléter un plan jusqu'à 10 faits et 5 mots par étape (docs/spec-notifications.md,
 * section 15), par lots d'étapes. Logique pure, sans React Native.
 */

const manque = (e: Etape): boolean => faitsDeLEtape(e).length < SAVOIRS_VISES.faits || motsAPlacer(e).length < SAVOIRS_VISES.mots;

/** Les étapes à compléter (rang dans tout le plan), dans l'ordre du parcours. */
export function etapesACompleter(plan: Plan): number[] {
  return indexerEtapes(plan).flatMap((x, i) => (manque(x.etape) ? [i] : []));
}

/** La demande pour quelques étapes du plan ; null si le plan ne s'y prête pas. */
export function demandeSavoirsDe(plan: Plan, rangs: readonly number[], niveau?: string): DemandeSavoirs | null {
  const L = LIMITES_SAVOIRS;
  const couper = (t: string) => [...t.trim()].slice(0, L.texte).join('').trim();
  const etapes = indexerEtapes(plan);
  const choisies = rangs.flatMap((i) => (etapes[i] ? [etapes[i]!.etape] : []));
  const v = validerDemandeSavoirs({
    objectif: couper(plan.objectif),
    ...(niveau && niveau.trim() !== '' ? { niveau: couper(niveau) } : {}),
    langue: 'fr',
    etapes: choisies.map((e) => ({
      titre: couper(e.titre),
      notions: [...new Set(e.notions.map(couper))].filter((n) => n !== '').slice(0, L.notions),
      faits: faitsDeLEtape(e),
      mots: motsAPlacer(e).map((m) => m.mot),
    })),
    autres: etapes
      .filter((_, i) => !rangs.includes(i))
      .map((x) => couper(x.etape.titre))
      .filter((t) => t !== '')
      .slice(0, L.autres),
  });
  return v.ok ? v.valeur : null;
}

/**
 * Le plan complété : les nouveaux faits et mots s'ajoutent à ceux de chaque étape, sans redite
 * et sans dépasser ce qui est visé. Une étape dont le titre a changé entre-temps n'est pas
 * touchée. Le plan reçu n'est pas modifié.
 */
export function ajouterSavoirs(plan: Plan, rangs: readonly number[], demande: DemandeSavoirs, savoirs: readonly SavoirsEtape[]): Plan {
  const titre = (t: string) => cleDe([...t.trim()].slice(0, LIMITES_SAVOIRS.texte).join(''));
  const faitsDits = new Set(indexerEtapes(plan).flatMap((x) => faitsDeLEtape(x.etape)).map(cleDe));
  let rang = -1;
  const competences = plan.competences.map((c) => ({
    ...c,
    etapes: c.etapes.map((e) => {
      rang += 1;
      const k = rangs.indexOf(rang);
      const nouveaux = savoirs[k];
      const demandee = demande.etapes[k];
      if (k < 0 || !nouveaux || !demandee || titre(demandee.titre) !== titre(e.titre)) return e;

      const faits = faitsDeLEtape(e);
      for (const f of nouveaux.faits) {
        if (faits.length >= SAVOIRS_VISES.faits) break;
        if (faitsDits.has(cleDe(f))) continue;
        faitsDits.add(cleDe(f));
        faits.push(f);
      }
      const mots = motsAPlacer(e);
      const motsDits = new Set(mots.map((m) => cleDe(m.mot)));
      for (const m of nouveaux.mots) {
        if (mots.length >= SAVOIRS_VISES.mots) break;
        if (motsDits.has(cleDe(m.mot))) continue;
        motsDits.add(cleDe(m.mot));
        mots.push(m);
      }
      return { ...e, ...(faits.length > 0 ? { faits } : {}), ...(mots.length > 0 ? { a_placer: mots } : {}) };
    }),
  }));
  return { ...plan, competences };
}

/**
 * Un écran resté ouvert pendant un ajout enregistre le plan qu'il avait lu avant : les faits et
 * les mots arrivés depuis sont repris de la version rangée, étape par étape.
 */
export function garderSavoirs(range: Plan, aEcrire: Plan): Plan {
  const avant = indexerEtapes(range);
  let rang = -1;
  let repris = false;
  const competences = aEcrire.competences.map((c) => ({
    ...c,
    etapes: c.etapes.map((e) => {
      rang += 1;
      const r = avant[rang]?.etape;
      if (!r || r.titre !== e.titre) return e;
      const faits = faitsDeLEtape(r);
      const mots = motsAPlacer(r);
      const plusDeFaits = faits.length > faitsDeLEtape(e).length;
      const plusDeMots = mots.length > motsAPlacer(e).length;
      if (!plusDeFaits && !plusDeMots) return e;
      repris = true;
      return { ...e, ...(plusDeFaits ? { faits } : {}), ...(plusDeMots ? { a_placer: mots } : {}) };
    }),
  }));
  return repris ? { ...aEcrire, competences } : aEcrire;
}

/** Un peu plus que le temps du serveur, pour le réseau. */
export const DELAI_SAVOIRS_MS = 115_000;

export type ResultatSavoirs = { ok: true; etapes: SavoirsEtape[] } | { ok: false };

/** Appelle `<adresse>/savoirs` ; ne lève jamais d'exception. */
export async function chercherSavoirs(
  adresse: string | null,
  demande: DemandeSavoirs,
  o: { fetch: typeof fetch; code?: string; delaiMs?: number },
): Promise<ResultatSavoirs> {
  if (!adresse) return { ok: false };
  const controle = new AbortController();
  const minuterie = setTimeout(() => controle.abort(), o.delaiMs ?? DELAI_SAVOIRS_MS);
  try {
    const reponse = await o.fetch(`${adresse.replace(/\/+$/, '')}/savoirs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(o.code?.trim() ? { [ENTETE_CODE]: o.code.trim() } : {}) },
      body: JSON.stringify(demande),
      signal: controle.signal,
    });
    const r = lireReponseSavoirs(await reponse.json(), demande.etapes.length);
    return r.ok ? { ok: true, etapes: r.etapes } : { ok: false };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(minuterie);
  }
}

/** « rien » : rien à ajouter ; « partiel » : des étapes ajoutées avant un échec. */
export type BilanSavoirs = 'rien' | 'complet' | 'partiel' | 'echec';

/**
 * Complète un plan lot par lot, en rangeant chaque lot dès qu'il arrive : une coupure ne perd
 * pas ce qui est déjà écrit. S'arrête au premier échec.
 */
export async function completerSavoirs(
  plan: Plan,
  o: {
    niveau?: string;
    chercher: (d: DemandeSavoirs) => Promise<ResultatSavoirs>;
    /** Range un lot et rend le plan à jour ; null : le parcours n'est plus là. */
    ranger: (rangs: number[], demande: DemandeSavoirs, savoirs: SavoirsEtape[]) => Promise<Plan | null>;
  },
): Promise<BilanSavoirs> {
  const rangs = etapesACompleter(plan);
  if (rangs.length === 0) return 'rien';
  let courant = plan;
  for (let debut = 0; debut < rangs.length; debut += LIMITES_SAVOIRS.etapes) {
    const lot = rangs.slice(debut, debut + LIMITES_SAVOIRS.etapes);
    const demande = demandeSavoirsDe(courant, lot, o.niveau);
    const r = demande ? await o.chercher(demande) : null;
    const suite = demande && r?.ok ? await o.ranger(lot, demande, r.etapes) : null;
    if (!suite) return debut > 0 ? 'partiel' : 'echec';
    courant = suite;
  }
  return 'complet';
}
