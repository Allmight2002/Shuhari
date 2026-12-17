import { useRouter } from 'expo-router';
import type { PropsCarte } from '../cartes';
import { BoutonPrincipal, CartePrincipale, Texte } from '../composants/ui';
import { contenuTermine } from '../logique/aujourdhui';

/** Carte principale « Parcours terminé » (section 10.1), une fois l'évaluation finale passée. */
export function Termine(_: PropsCarte) {
  const router = useRouter();
  const c = contenuTermine();
  return (
    <CartePrincipale>
      <Texte variante="titreCarte">{c.titre}</Texte>
      <BoutonPrincipal titre={c.bouton} onPress={() => router.push(c.route)} />
    </CartePrincipale>
  );
}
