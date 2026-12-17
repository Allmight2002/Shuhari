import { useRouter } from 'expo-router';
import { View } from 'react-native';
import type { PropsCarte } from '../cartes';
import { BoutonPrincipal, CartePrincipale, Texte } from '../composants/ui';
import { contenuEpreuve } from '../logique/aujourdhui';
import { ESPACE } from '../theme';

/** Carte principale « épreuve » : toutes les séances de l'étape sont faites et son jalon reste à valider (A1). */
export function Epreuve({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const c = contenuEpreuve(parcours, aujourdhui);
  if (!c) return null;
  return (
    <CartePrincipale>
      <View style={{ gap: ESPACE.xxs }}>
        <Texte variante="surtitre">{c.surtitre}</Texte>
        <Texte variante="titreCarte">{c.titre}</Texte>
        <Texte variante="secondaire">{c.ligne}</Texte>
      </View>
      <BoutonPrincipal titre={c.bouton} onPress={() => router.push('/epreuve')} />
    </CartePrincipale>
  );
}
