import { useRouter } from 'expo-router';
import { View } from 'react-native';
import type { PropsCarte } from '../cartes';
import { BoutonPrincipal, CarteContexte, CartePrincipale, Texte } from '../composants/ui';
import { contenuEvaluationDepart, contenuEvaluationFinale } from '../logique/aujourdhui';
import { ESPACE } from '../theme';

/** Carte principale « Évaluation finale » (A2) : parcours terminé, évaluation finale disponible. */
export function EvaluationFinale({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const c = contenuEvaluationFinale(parcours, aujourdhui);
  if (!c) return null;
  return (
    <CartePrincipale>
      <View style={{ gap: ESPACE.xxs }}>
        <Texte variante="titreCarte">{c.titre}</Texte>
        {c.ligne !== null && <Texte variante="secondaire">{c.ligne}</Texte>}
      </View>
      <BoutonPrincipal titre={c.bouton} onPress={() => router.push(c.route)} />
    </CartePrincipale>
  );
}

/** Carte de contexte « évaluation de départ » (A2) : facultative, proposée avant la première séance. */
export function EvaluationDepart({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const c = contenuEvaluationDepart(parcours, aujourdhui);
  if (!c) return null;
  return <CarteContexte surtitre={c.surtitre} puce={c.puce} phrase={c.phrase} lien={{ titre: c.lien, onPress: () => router.push(c.route) }} />;
}
