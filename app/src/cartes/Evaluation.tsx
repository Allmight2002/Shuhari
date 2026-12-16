import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import type { PropsCarte } from '../cartes';
import { Bouton } from '../composants/Bouton';
import { evaluationProposee, nomEvaluation, routeEvaluation } from '../logique/evaluation';
import { s } from '../theme';

/**
 * Carte « évaluation » : affichée quand le moteur dit qu'une évaluation est
 * disponible (evaluationDisponible). Celle de départ se propose sans
 * s'imposer : la carte « séance » et « J'ai avancé » restent au-dessus.
 */
export function Evaluation({ parcours, aujourdhui }: PropsCarte) {
  const router = useRouter();
  const e = evaluationProposee(parcours, aujourdhui);
  if (!e) return null;
  const n = e.questions.length;
  return (
    <View style={s.carte}>
      <Text style={s.fort}>
        {nomEvaluation(e.moment)}
        {e.moment === 'depart' ? ' (facultative)' : ''}
      </Text>
      <Text style={s.texte}>
        {n} question{n > 1 ? 's' : ''}, quelques minutes, une seule fois.{' '}
        {e.moment === 'depart'
          ? 'Un repère pour mesurer tes progrès à la fin. Elle ne change rien à ton parcours.'
          : 'Les mêmes notions qu’au départ, avec d’autres questions, pour voir le chemin parcouru.'}
      </Text>
      {e.moment === 'depart' && (
        <Text style={s.petit}>Proposée seulement avant ta première séance : tu peux aussi commencer sans elle.</Text>
      )}
      <Bouton second={e.moment === 'depart'} titre="Passer l’évaluation" onPress={() => router.push(routeEvaluation(e.moment))} />
    </View>
  );
}
