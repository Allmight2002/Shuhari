import type { Parcours } from '../parcours';
import { BlocCompagnon, FIGURE_ETAT_VIDE } from './BlocCompagnon';

/**
 * État vide (section 11) : la figure du compagnon, une phrase, au plus un lien ; sans
 * parcours, pas de figure. Depuis le lot C, un simple réglage de BlocCompagnon.
 */
export function EtatVide({
  parcours,
  titre,
  phrase,
  lien,
}: {
  parcours?: Parcours | null;
  /** Phrase principale, en grand (`titreEcran`). */
  titre: string;
  /** Précision facultative, en `corps`. */
  phrase?: string;
  lien?: { titre: string; onPress: () => void };
}) {
  return (
    <BlocCompagnon
      parcours={parcours ?? null}
      titre={titre}
      phrase={phrase}
      lien={lien}
      taille={FIGURE_ETAT_VIDE}
      sansParcours="aucune"
      etatVide
    />
  );
}
