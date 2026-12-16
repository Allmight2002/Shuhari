import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { type MomentEvaluation, jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { Bouton } from '../composants/Bouton';
import { Quiz } from '../composants/Quiz';
import { maintenant } from '../horloge';
import {
  type BilanEvaluation,
  bilanEvaluation,
  evaluationAPasser,
  lireMoment,
  marque,
  nomEvaluation,
  phraseEvolution,
  raisonIndisponible,
  texteScore,
  transformationEvaluation,
} from '../logique/evaluation';
import type { Parcours } from '../parcours';
import { COULEURS, s } from '../theme';

/**
 * Évaluation de départ ou finale (paramètre `moment`) : quiz (Quiz.tsx)
 * enregistré par modifier(), puis le score ; après la finale, la comparaison
 * notion par notion que rend comparerEvaluations du moteur.
 */
export default function EvaluationEcran() {
  const router = useRouter();
  const params = useLocalSearchParams<{ moment?: string }>();
  const moment = lireMoment(params.moment);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [bilan, setBilan] = useState<BilanEvaluation | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const charger = useCallback(async () => {
    setParcours(await ouvrir());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void charger();
    }, [charger]),
  );

  const entete = <Stack.Screen options={{ title: moment ? nomEvaluation(moment) : 'Évaluation' }} />;
  const retour = (
    <Bouton second titre="Retour à Aujourd’hui" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
  );

  if (parcours === undefined) {
    return (
      <View style={[s.page, { justifyContent: 'center' }]}>
        {entete}
        <ActivityIndicator color={COULEURS.accent} />
      </View>
    );
  }

  if (!moment || !parcours) {
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {entete}
        <Text style={s.texte}>{parcours ? 'Évaluation inconnue.' : 'Aucun parcours en cours.'}</Text>
        {retour}
      </ScrollView>
    );
  }

  const envoyer = async (m: MomentEvaluation, reponses: number[]) => {
    if (envoi) return;
    setEnvoi(true);
    setErreur(null);
    let recu = null as BilanEvaluation | null;
    try {
      const r = await modifier(
        transformationEvaluation(m, reponses, (b) => {
          recu = b;
        }),
      );
      if (r.parcours) setParcours(r.parcours);
      if (r.erreur) setErreur(r.erreur);
      else if (recu) setBilan(recu);
    } catch {
      setErreur('L’évaluation n’a pas pu être enregistrée. Réessaie.');
    } finally {
      setEnvoi(false);
    }
  };

  // Résultat : celui qui vient d'être enregistré, ou celui d'une évaluation déjà passée.
  const resultat = bilan ?? bilanEvaluation(parcours, moment);
  if (resultat) {
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {entete}
        <Resultat bilan={resultat} />
        {retour}
      </ScrollView>
    );
  }

  const e = evaluationAPasser(parcours, moment, jourDe(maintenant()));
  if (!e) {
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {entete}
        <Text style={s.texte}>{raisonIndisponible(parcours, moment)}</Text>
        {erreur && <Text style={s.erreur}>{erreur}</Text>}
        {retour}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu}>
      {entete}
      <Text style={s.titre}>{nomEvaluation(moment)}</Text>
      <View style={s.carte}>
        <Text style={s.texte}>
          {moment === 'depart'
            ? 'Facultative. Réponds sans chercher : c’est un repère de départ, pas une note. Elle ne valide aucun jalon et ne change rien à ton parcours.'
            : 'Les mêmes notions qu’au départ, avec d’autres questions. Le résultat se compare à ton évaluation de départ ; il ne change rien à ton parcours.'}
        </Text>
        <Text style={s.petit}>Une seule fois : les réponses sont enregistrées dès que tu valides.</Text>
      </View>
      <Quiz
        key={moment}
        questions={e.questions}
        desactive={envoi}
        titreValider="Valider l’évaluation"
        onValider={(reponses) => void envoyer(moment, reponses)}
      />
      {erreur && <Text style={s.erreur}>{erreur}</Text>}
      {erreur && <Bouton second titre="Recharger" onPress={() => void charger().then(() => setErreur(null))} />}
      {retour}
    </ScrollView>
  );
}

function Resultat({ bilan }: { bilan: BilanEvaluation }) {
  const c = bilan.comparaison;
  const evolution = phraseEvolution(c);
  return (
    <>
      <Text style={s.titre}>{nomEvaluation(bilan.moment)} enregistrée</Text>
      <View style={s.carte}>
        <Text style={s.texte}>
          {bilan.score.bonnes} bonne{bilan.score.bonnes > 1 ? 's' : ''} réponse{bilan.score.bonnes > 1 ? 's' : ''} sur{' '}
          {bilan.score.total}.
        </Text>
        {bilan.moment === 'depart' && (
          <Text style={s.petit}>
            C’est ton point de départ. L’évaluation finale, à la fin du parcours, portera sur les mêmes notions.
          </Text>
        )}
      </View>
      {bilan.moment === 'finale' && (
        <>
          <View style={s.carte}>
            <Text style={s.texte}>
              <Text style={s.fort}>Départ :</Text> {texteScore(c.depart)}
            </Text>
            <Text style={s.texte}>
              <Text style={s.fort}>Fin :</Text> {texteScore(c.finale)}
            </Text>
            {evolution && <Text style={s.texte}>{evolution}</Text>}
          </View>
          <Text style={s.sous}>Notion par notion</Text>
          {c.notions.length === 0 ? (
            <Text style={s.petit}>Aucune notion à comparer.</Text>
          ) : (
            <View style={s.carte}>
              {c.notions.map((n, i) => (
                <Text key={i} style={s.texte}>
                  <Text style={s.fort}>{n.notion}</Text> · départ : {marque(n.depart)} · fin : {marque(n.finale)}
                </Text>
              ))}
            </View>
          )}
          {!c.depart && <Text style={s.petit}>L’évaluation de départ n’a pas été passée : seule la fin est connue.</Text>}
        </>
      )}
    </>
  );
}
