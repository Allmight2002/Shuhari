import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { QuestionQuiz } from '../../../src/index.js';
import { COULEURS, s } from '../theme';
import { Bouton } from './Bouton';

/**
 * Affiche des questions à choix et rend les réponses choisies : l'index du
 * choix pour chaque question, dans l'ordre des questions. Aucune correction ni
 * score ici : c'est le moteur qui évalue (epreuves.ts, evaluations.ts).
 *
 * Les réponses sont gardées par le composant : pour reposer d'autres
 * questions, changer sa `key`.
 */
export function Quiz({
  questions,
  onValider,
  titreValider = 'Valider',
  desactive,
}: {
  questions: readonly QuestionQuiz[];
  /** Appelé quand chaque question a une réponse et que l'utilisateur valide. */
  onValider: (reponses: number[]) => void;
  titreValider?: string;
  /** Pendant l'enregistrement, par exemple. */
  desactive?: boolean;
}) {
  const [reponses, setReponses] = useState<(number | null)[]>(() => questions.map(() => null));
  const completes = reponses.length === questions.length && reponses.every((r) => r !== null);

  const choisir = (q: number, c: number) => setReponses((rs) => rs.map((r, i) => (i === q ? c : r)));

  return (
    <View style={{ gap: 12 }}>
      {questions.map((q, i) => (
        <View key={i} style={s.carte}>
          <Text style={s.petit}>
            Question {i + 1} sur {questions.length}
          </Text>
          <Text style={[s.texte, s.fort, q.question.includes('\n') && q_.code]}>{q.question}</Text>
          {q.choix.map((choix, c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ selected: reponses[i] === c, disabled: !!desactive }}
              disabled={desactive}
              onPress={() => choisir(i, c)}
              style={[q_.choix, reponses[i] === c && q_.choisi]}
            >
              <Text style={s.texte}>{choix}</Text>
            </Pressable>
          ))}
        </View>
      ))}
      <Bouton
        titre={titreValider}
        desactive={!completes || desactive}
        onPress={() => completes && onValider(reponses.map((r) => r ?? 0))}
      />
    </View>
  );
}

const q_ = StyleSheet.create({
  code: { fontFamily: 'monospace' },
  choix: { padding: 12, borderRadius: 10, borderWidth: 1, borderColor: COULEURS.bord },
  choisi: { borderColor: COULEURS.accent, backgroundColor: COULEURS.accentFond },
});
