import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { fileDeRevision, jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { Bouton } from '../composants/Bouton';
import { Quiz } from '../composants/Quiz';
import { jourEnClair, maintenant } from '../horloge';
import { dues, etapeDeNotion, phraseResultat, questionDeRevision, repondreQuestion, reviser } from '../logique/revision';
import type { Parcours, Transformation } from '../parcours';
import { COULEURS, s } from '../theme';

/**
 * Écran de révision : les notions dues, une à une, de la plus en retard à la
 * moins en retard. Une question des quiz du plan sur la notion ; sans question
 * dans le plan, l'utilisateur dit s'il s'en souvient. Rien ne fait avancer le parcours.
 */
export default function RevisionEcran() {
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [resultat, setResultat] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [enCours, setEnCours] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  const entete = <Stack.Screen options={{ title: 'Révision' }} />;

  if (parcours === undefined) {
    return (
      <View style={[s.page, { justifyContent: 'center' }]}>
        {entete}
        <ActivityIndicator color={COULEURS.accent} />
      </View>
    );
  }
  if (parcours === null) {
    return (
      <View style={[s.page, s.contenu]}>
        {entete}
        <Text style={s.texte}>Aucun parcours sur ce téléphone.</Text>
      </View>
    );
  }

  const aujourdhui = jourDe(maintenant());
  const aRevoir = dues(parcours, aujourdhui);
  const carte = aRevoir[0];
  const question = carte ? questionDeRevision(parcours.suivi, carte.notion) : null;
  const dejaVues = carte ? parcours.suivi.journal.filter((e) => e.type === 'revision' && e.notion === carte.notion).length : 0;

  /** Enregistre la révision sous le verrou de modifier() ; `succes` donne la phrase une fois la révision notée. */
  const enregistrer = async (f: Transformation, succes: () => string) => {
    setEnCours(true);
    const r = await modifier(f);
    setEnCours(false);
    if (r.parcours) setParcours(r.parcours);
    setResultat(r.erreur ? { texte: r.erreur, erreur: true } : { texte: succes(), erreur: false });
  };

  const repondre = (choix: number) => {
    if (!question) return;
    let phrase = '';
    void enregistrer(
      (p, quand) => {
        const r = repondreQuestion(p, quand, question, choix);
        if (!r.ok) return r;
        phrase = phraseResultat(r.valeur.reussie, r.valeur.bonneReponse);
        return { ok: true, valeur: r.valeur.parcours };
      },
      () => phrase,
    );
  };

  const souvenir = (reussie: boolean) => {
    if (!carte) return;
    void enregistrer(
      (p, quand) => reviser(p, quand, carte.notion, reussie),
      () => (reussie ? 'Révision notée.' : 'Révision notée, la notion revient bientôt.'),
    );
  };

  const prochaines = fileDeRevision(parcours.suivi)
    .filter((c) => c.echeance > aujourdhui)
    .sort((a, b) => (a.echeance < b.echeance ? -1 : a.echeance > b.echeance ? 1 : a.notion.localeCompare(b.notion)))
    .slice(0, 5);

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
      {entete}
      {resultat && <Text style={resultat.erreur ? s.erreur : s.texte}>{resultat.texte}</Text>}

      {carte ? (
        <>
          <Text style={s.petit}>
            {aRevoir.length === 1 ? 'Dernière notion à revoir aujourd’hui' : `${aRevoir.length} notions à revoir aujourd’hui`}
          </Text>
          <Text style={s.titre}>« {carte.notion} »</Text>
          {question ? (
            <Quiz
              key={`${carte.notion}-${dejaVues}`}
              questions={[question]}
              titreValider="Valider"
              desactive={enCours}
              onValider={(reponses) => repondre(reponses[0] ?? -1)}
            />
          ) : (
            <View style={s.carte}>
              <Text style={s.texte}>
                Pas de question dans le plan pour cette notion
                {etapeDeNotion(parcours.suivi.plan, carte.notion)
                  ? ` (étape « ${etapeDeNotion(parcours.suivi.plan, carte.notion)} »)`
                  : ''}
                . Repense à ce que tu as fait, relis la ressource si besoin, puis dis si tu t’en souviens.
              </Text>
              <Bouton titre="Je m’en souviens" desactive={enCours} onPress={() => souvenir(true)} />
              <Bouton second titre="À revoir" desactive={enCours} onPress={() => souvenir(false)} />
            </View>
          )}
        </>
      ) : (
        <>
          <Text style={s.titre}>Aucune révision due aujourd’hui</Text>
          {prochaines.length > 0 ? (
            <>
              <Text style={s.sous}>Prochaines révisions</Text>
              {prochaines.map((c) => (
                <Text key={c.notion} style={s.petit}>
                  <Text style={s.fort}>{jourEnClair(c.echeance)}</Text>
                  {` · « ${c.notion} »`}
                </Text>
              ))}
            </>
          ) : (
            <Text style={s.texte}>Les notions d’une étape entrent en révision quand son épreuve est réussie.</Text>
          )}
        </>
      )}
    </ScrollView>
  );
}
