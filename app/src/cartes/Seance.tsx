import { useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import { declarer } from '../actions';
import type { PropsCarte } from '../cartes';
import { Bouton } from '../composants/Bouton';
import { s } from '../theme';

/** Carte « séance » : l'étape en cours, la prochaine séance et sa ressource, puis « J'ai avancé ». */
export function Seance({ vue: v, changer }: PropsCarte) {
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const avancer = async () => {
    const r = await declarer(note);
    if (r.parcours) changer(r.parcours);
    setMessage(r.erreur ?? 'Séance notée.');
    if (!r.erreur) setNote('');
  };

  return (
    <>
      {v.etape && (
        <View style={s.carte}>
          <Text style={s.petit}>
            {v.etape.competence} · étape {v.etape.numero} sur {v.etape.total}
          </Text>
          <Text style={s.fort}>{v.etape.titre}</Text>
          {v.prochaineSeance ? (
            <>
              <Text style={s.texte}>
                Séance {v.prochaineSeance.numero} sur {v.prochaineSeance.sur} : {v.prochaineSeance.titre} (
                {v.prochaineSeance.duree} min)
              </Text>
              <Text style={s.petit}>{v.prochaineSeance.ressource}</Text>
              {v.prochaineSeance.url && (
                <Bouton second titre="Ouvrir la ressource" onPress={() => void Linking.openURL(v.prochaineSeance!.url!)} />
              )}
            </>
          ) : (
            <Text style={s.texte}>
              L’épreuve du jalon arrive dans la prochaine version de l’application. En attendant, la suite du parcours
              reste bloquée à ce jalon.
            </Text>
          )}
        </View>
      )}

      {v.peutAvancer && (
        <View style={{ gap: 10 }}>
          <TextInput
            style={s.champ}
            value={note}
            onChangeText={setNote}
            placeholder="Ce que je retiens (facultatif)"
            placeholderTextColor="#6b6f90"
            multiline
          />
          <Bouton titre="J’ai avancé" onPress={() => void avancer()} />
        </View>
      )}
      {message && <Text style={s.texte}>{message}</Text>}
    </>
  );
}
