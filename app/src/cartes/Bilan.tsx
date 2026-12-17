import { useRouter } from 'expo-router';
import type { PropsCarte } from '../cartes';
import { CarteContexte } from '../composants/ui';
import { contenuBilan } from '../logique/aujourdhui';

/**
 * Carte de contexte « Soleil atteint » (A7) : le bilan de la dernière compétence acquise,
 * pendant quelques jours (nouveauBilan). Rien n'est enregistré quand on l'ouvre.
 */
export function Bilan({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const c = contenuBilan(parcours, aujourdhui);
  if (!c) return null;
  return <CarteContexte surtitre={c.surtitre} puce={c.puce} phrase={c.phrase} lien={{ titre: c.lien, onPress: () => router.push(c.route) }} />;
}
