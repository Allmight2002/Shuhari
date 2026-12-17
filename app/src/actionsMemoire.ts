import { maintenant } from './horloge';
import { type GenreNote, ajouterNote, messageErreurNote, retirerNote } from './logique/memoire';
import type { Parcours } from './parcours';
import { ecrire, enSerie, lire } from './stockage';

/**
 * Ma mémoire (lot J4) : écrire et retirer une note du parcours affiché. Une note ne change ni le
 * journal du moteur ni les notifications : rien n'est reprogrammé, seule la mémoire est réécrite
 * (avec le reste du parcours, comme toute écriture du stockage).
 */

export type ResultatMemoire = { parcours: Parcours; erreur?: undefined } | { parcours: Parcours | null; erreur: string };

export async function noterDansMemoire(genre: GenreNote, texte: string): Promise<ResultatMemoire> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return { parcours: null, erreur: 'Parcours introuvable.' };
    const r = ajouterNote(l.parcours, genre, texte, maintenant());
    if (!r.ok) return { parcours: l.parcours, erreur: messageErreurNote(r.erreur) };
    return { parcours: await ecrire(r.valeur) };
  });
}

export async function retirerDeMemoire(id: string): Promise<ResultatMemoire> {
  return enSerie(async () => {
    const l = await lire();
    if (l.etat !== 'ok') return { parcours: null, erreur: 'Parcours introuvable.' };
    const suite = retirerNote(l.parcours, id);
    if (suite === l.parcours) return { parcours: l.parcours };
    return { parcours: await ecrire(suite) };
  });
}
