import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { jourDe, type ReponseEpreuve } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { Bouton } from '../composants/Bouton';
import { Quiz } from '../composants/Quiz';
import { maintenant } from '../horloge';
import { type BilanEpreuve, epreuveDuJour, transformationEpreuve } from '../logique/epreuve';
import type { Parcours } from '../parcours';
import { COULEURS, s } from '../theme';

/**
 * Épreuve du jalon : quiz (Quiz.tsx), sortie de programme recopiée, ou
 * auto-évaluation face au critère. La tentative est enregistrée par
 * modifier() ; le résultat s'affiche ensuite, avec la suite.
 */
export default function EpreuveEcran() {
  const router = useRouter();
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [bilan, setBilan] = useState<BilanEpreuve | null>(null);
  const [sortie, setSortie] = useState('');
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

  const entete = <Stack.Screen options={{ title: 'Épreuve' }} />;

  if (parcours === undefined) {
    return (
      <View style={[s.page, { justifyContent: 'center' }]}>
        {entete}
        <ActivityIndicator color={COULEURS.accent} />
      </View>
    );
  }

  const e = parcours ? epreuveDuJour(parcours, jourDe(maintenant())) : null;

  const envoyer = async (reponse: ReponseEpreuve) => {
    if (!e || envoi) return;
    setEnvoi(true);
    setErreur(null);
    let recu = null as BilanEpreuve | null;
    try {
      const r = await modifier(
        transformationEpreuve(reponse, e.tentative, (b) => {
          recu = b;
        }),
      );
      if (r.parcours) setParcours(r.parcours);
      if (r.erreur) setErreur(r.erreur);
      else if (recu) {
        setBilan(recu);
        setSortie('');
      }
    } catch {
      setErreur('La tentative n’a pas pu être enregistrée. Réessaie.');
    } finally {
      setEnvoi(false);
    }
  };

  const retour = <Bouton second titre="Retour à Aujourd’hui" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;

  if (bilan) {
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {entete}
        <Text style={s.titre}>{bilan.reussie ? 'Épreuve réussie' : 'Pas encore'}</Text>
        <View style={s.carte}>
          {bilan.total !== undefined && (
            <Text style={s.texte}>
              {bilan.bonnes} bonne{(bilan.bonnes ?? 0) > 1 ? 's' : ''} réponse{(bilan.bonnes ?? 0) > 1 ? 's' : ''} sur{' '}
              {bilan.total}.
            </Text>
          )}
          {bilan.reussie ? (
            <Text style={s.texte}>
              {bilan.etapeSuivante
                ? `Jalon validé. Étape suivante : ${bilan.etapeSuivante}.`
                : 'Jalon validé : c’était le dernier, le parcours est terminé.'}
            </Text>
          ) : (
            <>
              <Text style={s.texte}>Aucune pénalité : le jalon reste à valider, tu peux retenter quand tu veux.</Text>
              {bilan.notionsARevoir.length > 0 && (
                <Text style={s.texte}>
                  À revoir : {bilan.notionsARevoir.map((n) => `« ${n} »`).join(', ')}.
                </Text>
              )}
              {bilan.prochaineTentative !== null && bilan.total !== undefined && (
                <Text style={s.petit}>
                  La tentative {bilan.prochaineTentative + 1} pose d’autres questions quand l’épreuve en a plusieurs par
                  notion.
                </Text>
              )}
            </>
          )}
        </View>
        {bilan.message && (
          <View style={s.carte}>
            <Text style={s.texte}>{bilan.message}</Text>
          </View>
        )}
        {!bilan.reussie && e && <Bouton titre="Nouvelle tentative" onPress={() => setBilan(null)} />}
        {retour}
      </ScrollView>
    );
  }

  if (!e) {
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {entete}
        <Text style={s.texte}>
          {parcours ? 'Aucune épreuve n’est à passer pour l’instant.' : 'Aucun parcours en cours.'}
        </Text>
        {retour}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
      {entete}
      <Text style={s.petit}>
        {e.competence} · jalon {e.numero} sur {e.total}
        {e.tentative > 0 ? ` · tentative ${e.tentative + 1}` : ''}
      </Text>
      <Text style={s.titre}>{e.titre}</Text>
      <View style={s.carte}>
        <Text style={s.texte}>{e.consigne}</Text>
        <Text style={s.petit}>Critère : {e.critere}</Text>
      </View>

      {e.forme === 'quiz' && (
        <Quiz
          key={`${e.etape}-${e.tentative}`}
          questions={e.questions}
          desactive={envoi}
          onValider={(reponses) => void envoyer({ type: 'quiz', reponses })}
        />
      )}

      {e.forme === 'sortie' && (
        <View style={{ gap: 10 }}>
          <TextInput
            style={[s.champ, { fontFamily: 'monospace', minHeight: 96, textAlignVertical: 'top' }]}
            value={sortie}
            onChangeText={setSortie}
            placeholder="Colle ici la sortie de ton programme"
            placeholderTextColor="#6b6f90"
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            editable={!envoi}
          />
          <Bouton
            titre="Valider"
            desactive={envoi || sortie.trim() === ''}
            onPress={() => void envoyer({ type: 'sortie', sortie })}
          />
        </View>
      )}

      {e.forme === 'auto' && (
        <View style={{ gap: 10 }}>
          <Text style={s.texte}>Compare ta réalisation au critère, puis réponds honnêtement.</Text>
          <Bouton titre="Critère atteint" desactive={envoi} onPress={() => void envoyer({ type: 'auto', reussie: true })} />
          <Bouton
            second
            titre="Pas encore atteint"
            desactive={envoi}
            onPress={() => void envoyer({ type: 'auto', reussie: false })}
          />
        </View>
      )}

      {erreur && <Text style={s.erreur}>{erreur}</Text>}
      {erreur && <Bouton second titre="Recharger l’épreuve" onPress={() => void charger().then(() => setErreur(null))} />}
      {retour}
    </ScrollView>
  );
}
