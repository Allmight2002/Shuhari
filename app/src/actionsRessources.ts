import { maintenant } from './horloge';
import { type SaisieRessource, ajouterRessource, messageErreurRessource, retirerRessource } from './logique/ressources';
import type { Parcours } from './parcours';
import { ecrire, enSerie, lire } from './stockage';

/**
 * Mes ressources (lot J8) : ajouter et retirer une ressource du parcours affiché. Une ressource ne
 * change ni le journal du moteur ni les notifications : rien n'est reprogrammé, seules les
 * ressources sont réécrites (avec le reste du parcours, comme toute écriture du stockage).
 */

export type ResultatRessources = { parcours: Parcours; erreur?: undefined } | { parcours: Parcours | null; erreur: string };

export async function ajouterUneRessource(s: SaisieRessource): Promise<ResultatRessources> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return { parcours: null, erreur: 'Parcours introuvable.' };
    const r = ajouterRessource(l.parcours, s, maintenant());
    if (!r.ok) return { parcours: l.parcours, erreur: messageErreurRessource(r.erreur) };
    return { parcours: await ecrire(r.valeur) };
  });
}

export async function retirerUneRessource(id: string): Promise<ResultatRessources> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return { parcours: null, erreur: 'Parcours introuvable.' };
    const suite = retirerRessource(l.parcours, id);
    if (suite === l.parcours) return { parcours: l.parcours };
    return { parcours: await ecrire(suite) };
  });
}
