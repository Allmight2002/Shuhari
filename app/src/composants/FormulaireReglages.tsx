import { Text, TextInput, View } from 'react-native';
import type { Registre, Reglages, Ton } from '../../../src/index.js';
import { s } from '../theme';
import { Choix } from './Bouton';

/** Ton, registre, plage horaire et motivation : à l'installation comme dans les réglages. */
export function FormulaireReglages({ valeur, onChange }: { valeur: Reglages; onChange: (r: Reglages) => void }) {
  const plage = (debut: string, fin: string) => {
    const suite: Reglages = { ...valeur, plage: { debut, fin } };
    delete suite.heureEnvoi;
    onChange(suite);
  };
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.sous}>Ton des messages</Text>
      <Choix<Ton>
        valeur={valeur.ton}
        onChange={(ton) => onChange({ ...valeur, ton })}
        options={[
          { valeur: 'encourageant', titre: 'Encourageant' },
          { valeur: 'exigeant', titre: 'Exigeant, plus direct' },
        ]}
      />
      <Text style={s.sous}>Compagnon</Text>
      <Choix<Registre>
        valeur={valeur.registre ?? 'personnage'}
        onChange={(registre) => onChange({ ...valeur, registre })}
        options={[
          { valeur: 'personnage', titre: 'Un personnage qui me parle' },
          { valeur: 'sobre', titre: 'Un repère sobre, messages factuels' },
        ]}
      />
      <Text style={s.sous}>Heures des messages</Text>
      <Text style={s.petit}>Un message par jour au plus, envoyé au début de la plage.</Text>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Text style={s.texte}>De</Text>
        <TextInput
          style={[s.champ, { flex: 1 }]}
          value={valeur.plage.debut}
          onChangeText={(t) => plage(t, valeur.plage.fin)}
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          accessibilityLabel="Début de la plage horaire"
        />
        <Text style={s.texte}>à</Text>
        <TextInput
          style={[s.champ, { flex: 1 }]}
          value={valeur.plage.fin}
          onChangeText={(t) => plage(valeur.plage.debut, t)}
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          accessibilityLabel="Fin de la plage horaire"
        />
      </View>
      <Text style={s.sous}>Pourquoi tu veux apprendre</Text>
      <TextInput
        style={s.champ}
        value={valeur.motivation ?? ''}
        onChangeText={(motivation) => onChange({ ...valeur, motivation })}
        placeholder="En une phrase (facultatif)"
        placeholderTextColor="#6b6f90"
        multiline
      />
    </View>
  );
}
