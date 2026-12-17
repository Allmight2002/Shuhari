import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { ouvrir } from '../actions';
import { Menu } from '../composants/Menu';
import { Entete, FeuilleBas, Page, Texte } from '../composants/ui';
import { legendeCarte } from '../logique/carteEtBilans';
import { etatCompagnon } from '../logique/compagnon';
import { jourDe } from '../../../src/index.js';
import { maintenant } from '../horloge';
import type { Parcours } from '../parcours';
import { ESPACE } from '../theme';

/**
 * Menu de l'accueil (lot S, docs/spec-simplification.md, section 6) : Mon parcours, Je bloque,
 * Comment lire la carte (une feuille du bas), Réglages, Sauvegarde, Changer de parcours.
 */
export default function EcranMenu() {
  const router = useRouter();
  const [legende, setLegende] = useState(false);
  const [parcours, setParcours] = useState<Parcours | null>(null);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  const compagnon = parcours ? etatCompagnon(parcours, jourDe(maintenant())) : null;

  return (
    <Page entete={<Entete titre="Menu" onRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
      <Menu lireLaCarte={() => setLegende(true)} />
      <FeuilleBas ouverte={legende} onFermer={() => setLegende(false)} titre="Lire la carte">
        <View style={{ gap: ESPACE.xs }}>
          {legendeCarte(compagnon?.registre === 'sobre', compagnon?.compagnon.nom).map((l) => (
            <Texte key={l}>{l}</Texte>
          ))}
        </View>
      </FeuilleBas>
    </Page>
  );
}
