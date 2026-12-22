import { View } from 'react-native';
import { type MesureDemandee, libelleMesure, valeurMesure } from '../logique/epreuve';
import { ESPACE } from '../theme';
import { ChampTexte, Texte } from './ui';

/** Les champs d'un test d'entraînement : un nombre par mesure, avec le dernier résultat retenu. */
export function SaisieMesures({
  mesures,
  saisies,
  onChange,
  editable = true,
}: {
  mesures: readonly MesureDemandee[];
  saisies: Readonly<Record<string, string>>;
  onChange: (nom: string, texte: string) => void;
  editable?: boolean;
}) {
  return (
    <View style={{ gap: ESPACE.m }}>
      {mesures.map((m) => (
        <View key={m.nom} style={{ gap: ESPACE.xxs }}>
          <ChampTexte
            libelle={libelleMesure(m)}
            valeur={saisies[m.nom] ?? ''}
            onChange={(t) => onChange(m.nom, t)}
            keyboardType="decimal-pad"
            editable={editable}
          />
          {m.precedente !== null ? (
            <Texte variante="secondaire">Dernier test : {valeurMesure(m.precedente, m.unite)}</Texte>
          ) : (
            m.consigne !== null && <Texte variante="secondaire">{m.consigne}</Texte>
          )}
        </View>
      ))}
    </View>
  );
}
