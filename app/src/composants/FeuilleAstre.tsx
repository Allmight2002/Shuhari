import { useRouter } from 'expo-router';
import { View } from 'react-native';
import type { FeuilleAstre as Contenu } from '../logique/accueil';
import { ESPACE } from '../theme';
import { BoutonPrincipal, FeuilleBas, Texte } from './ui';

/**
 * La feuille d'un autre astre (lot S, docs/spec-simplification.md, section 5) : en lecture
 * seule, son nom et son état en une ou deux lignes ; « Voir le bilan » pour un soleil allumé.
 */
export function FeuilleAstre({ contenu, fermer }: { contenu: Contenu | null; fermer: () => void }) {
  const router = useRouter();
  return (
    <FeuilleBas ouverte={contenu !== null} onFermer={fermer}>
      {contenu && (
        <>
          <View style={{ gap: ESPACE.xxs }}>
            <Texte variante="surtitre">{contenu.surtitre}</Texte>
            <Texte variante="titreCarte" accessibilityRole="header">
              {contenu.titre}
            </Texte>
          </View>
          {contenu.lignes.map((l) => (
            <Texte key={l} variante="secondaire">
              {l}
            </Texte>
          ))}
          {contenu.bilan && (
            <BoutonPrincipal
              titre="Voir le bilan"
              onPress={() => {
                const route = contenu.bilan!;
                fermer();
                router.push(route as never);
              }}
            />
          )}
        </>
      )}
    </FeuilleBas>
  );
}
