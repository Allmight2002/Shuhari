import { useRouter } from 'expo-router';
import type { PropsCarte } from '../cartes';
import { CarteContexte } from '../composants/ui';
import { contenuReplanification } from '../logique/aujourdhui';

/** Carte de contexte « Le plan glisse » : visible quand le moteur propose une replanification (A4). */
export function Retard({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const c = contenuReplanification(parcours, aujourdhui);
  if (!c) return null;
  return <CarteContexte surtitre={c.surtitre} puce={c.puce} phrase={c.phrase} lien={{ titre: c.lien, onPress: () => router.push(c.route) }} />;
}
