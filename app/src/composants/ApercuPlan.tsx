import { View } from 'react-native';
import type { DateJour } from '../../../src/index.js';
import { jourEnLong } from '../logique/aujourdhui';
import { apercuPlan, lignesApercu } from '../logique/plan-importe';
import type { SourcePlan } from '../parcours';
import { ESPACE } from '../theme';
import { Texte } from './ui';

/**
 * Aperçu d'un plan importé avant de commencer (lot P1, section 8.3) : l'objectif, le nombre
 * de compétences et de séances, le rythme, la durée moyenne calculée et l'arrivée visée.
 */
export function ApercuPlan({ source, aujourdhui }: { source: SourcePlan; aujourdhui: DateJour }) {
  const a = apercuPlan(source, aujourdhui);
  return (
    <View style={{ gap: ESPACE.s }} accessibilityLiveRegion="polite">
      <Texte variante="surtitre">Ton plan</Texte>
      <Texte variante="titreEcran" accessibilityRole="header">
        {a.objectif}
      </Texte>
      {lignesApercu(a, (j) => jourEnLong(j, aujourdhui)).map((l) => (
        <Texte key={l}>{l}</Texte>
      ))}
    </View>
  );
}
