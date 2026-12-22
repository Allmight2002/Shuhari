import { lireUnParcours, rangerSavoirs } from './actions';
import { type BilanSavoirs, chercherSavoirs, completerSavoirs } from './logique/savoirs';
import { adresseService, lireCodeInvitation } from './planIA';

/**
 * Lance l'ajout des faits et des mots d'un parcours (fonction serveur « /savoirs ») : en
 * arrière-plan après un plan écrit par l'IA, ou depuis Réglages > Messages.
 */

// Un seul ajout à la fois par parcours : deux appels écriraient les mêmes étapes, et se paieraient deux fois.
const enCours = new Map<string, Promise<BilanSavoirs>>();

export function completerSavoirsEnLigne(id: string, niveau?: string): Promise<BilanSavoirs> {
  const deja = enCours.get(id);
  if (deja) return deja;
  const ajout = ajouter(id, niveau)
    .catch((): BilanSavoirs => 'echec')
    .finally(() => enCours.delete(id));
  enCours.set(id, ajout);
  return ajout;
}

async function ajouter(id: string, niveau?: string): Promise<BilanSavoirs> {
  const adresse = adresseService();
  const p = await lireUnParcours(id);
  if (!adresse || !p) return 'echec';
  const code = await lireCodeInvitation();
  return completerSavoirs(p.suivi.plan, {
    ...(niveau ? { niveau } : {}),
    chercher: (d) => chercherSavoirs(adresse, d, { fetch: globalThis.fetch.bind(globalThis), ...(code ? { code } : {}) }),
    ranger: async (rangs, demande, savoirs) => (await rangerSavoirs(id, rangs, demande, savoirs))?.suivi.plan ?? null,
  });
}
