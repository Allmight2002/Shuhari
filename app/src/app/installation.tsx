import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { type Reglages, jourDe } from '../../../src/index.js';
import { enregistrer } from '../actions';
import { Autorisations } from '../composants/Autorisations';
import { Bouton } from '../composants/Bouton';
import { FormulaireReglages } from '../composants/FormulaireReglages';
import { jourEnClair, maintenant } from '../horloge';
import { PLAN } from '../moteur';
import { REGLAGES_PAR_DEFAUT, erreursReglages, nouveauParcours } from '../parcours';
import { s } from '../theme';

export default function Installation() {
  const router = useRouter();
  const [reglages, setReglages] = useState<Reglages>(REGLAGES_PAR_DEFAUT);
  const [erreur, setErreur] = useState<string | null>(null);
  const aujourdhui = jourDe(maintenant());
  const apercu = nouveauParcours(reglages, aujourdhui);
  const seances = PLAN.competences.reduce((n, c) => n + c.etapes.reduce((m, e) => m + e.seances.length, 0), 0);

  const commencer = async () => {
    const r = nouveauParcours(reglages, aujourdhui);
    if (!r.ok) return setErreur(r.erreur);
    await enregistrer(r.valeur);
    router.replace('/');
  };

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
      <Text style={s.titre}>{PLAN.objectif}</Text>
      <Text style={s.texte}>
        Un plan de {seances} séances d’environ 30 minutes, {PLAN.rythme.seances_par_semaine} par semaine, avec des
        cours gratuits en français.
        {apercu.ok ? ` Départ aujourd’hui, arrivée visée le ${jourEnClair(apercu.valeur.suivi.plan.date_cible)}.` : ''}
      </Text>
      <Text style={s.texte}>
        Ton soi idéal suit le plan au rythme prévu. Tu déclares tes séances ; chaque jour, au plus un message te dit où
        vous en êtes, et tu peux y répondre sans ouvrir l’application.
      </Text>
      <FormulaireReglages valeur={reglages} onChange={setReglages} />
      <Autorisations />
      {erreursReglages(reglages).map((e) => (
        <Text key={e} style={s.erreur}>
          {e}
        </Text>
      ))}
      {erreur && <Text style={s.erreur}>{erreur}</Text>}
      <Bouton titre="Commencer" desactive={!apercu.ok} onPress={() => void commencer()} />
    </ScrollView>
  );
}
