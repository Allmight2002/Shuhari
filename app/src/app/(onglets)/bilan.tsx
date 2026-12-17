import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { jourDe, pluriel } from '../../../../src/index.js';
import { ouvrir } from '../../actions';
import { Bouton } from '../../composants/Bouton';
import { jourEnClair, maintenant } from '../../horloge';
import {
  type BilanCompetence,
  type BilanFinal,
  bilanCompetence,
  bilanFinal,
  competencesAcquises,
  lireCible,
  raisonBilanFinalIndisponible,
  routeBilan,
  texteAvancePrevue,
  texteDuree,
  texteTentatives,
} from '../../logique/bilan';
import { evaluationAPasser, marque, routeEvaluation, texteScore } from '../../logique/evaluation';
import type { Parcours } from '../../parcours';
import { COULEURS, s } from '../../theme';

/**
 * Bilans (lot A7). Sans paramètre : la liste des compétences acquises et le
 * bilan final. `?competence=<index>` : le bilan d'une compétence.
 * `?final=1` : le bilan final. Cet écran n'écrit rien.
 */
export default function BilanEcran() {
  const router = useRouter();
  const params = useLocalSearchParams<{ competence?: string; final?: string }>();
  const cible = lireCible(params);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  const titre = cible.type === 'final' ? 'Bilan final' : cible.type === 'competence' ? 'Bilan de compétence' : 'Bilans';
  const entete = <Stack.Screen options={{ title: titre }} />;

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
        <Text style={s.texte}>Aucun parcours en cours.</Text>
      </View>
    );
  }

  const aujourdhui = jourDe(maintenant());

  if (cible.type === 'competence') {
    const b = bilanCompetence(parcours, cible.index, aujourdhui);
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {entete}
        {b ? (
          <Competence b={b} />
        ) : (
          <Text style={s.texte}>Ce bilan sera disponible quand toutes les étapes de la compétence seront validées.</Text>
        )}
        {b?.derniere && <Bouton titre="Voir le bilan final" onPress={() => router.push(routeBilan({ type: 'final' }))} />}
        <Bouton second titre="Tous les bilans" onPress={() => router.replace(routeBilan({ type: 'liste' }))} />
      </ScrollView>
    );
  }

  if (cible.type === 'final') {
    const b = bilanFinal(parcours, aujourdhui);
    const finale = evaluationAPasser(parcours, 'finale', aujourdhui);
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {entete}
        {b ? <Final b={b} /> : <Text style={s.texte}>{raisonBilanFinalIndisponible(parcours, aujourdhui)}</Text>}
        {finale && (
          <View style={s.carte}>
            <Text style={s.texte}>
              L’évaluation finale n’est pas encore passée. Elle complète ce bilan avec la comparaison depuis le départ.
            </Text>
            <Bouton titre="Passer l’évaluation finale" onPress={() => router.push(routeEvaluation('finale'))} />
          </View>
        )}
        <Bouton second titre="Tous les bilans" onPress={() => router.replace(routeBilan({ type: 'liste' }))} />
      </ScrollView>
    );
  }

  const acquises = competencesAcquises(parcours, aujourdhui);
  const competences = parcours.suivi.plan.competences;
  const final = bilanFinal(parcours, aujourdhui);
  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu}>
      {entete}
      <Text style={s.texte}>
        Un bilan s’ouvre à chaque compétence acquise : {acquises.length} sur {competences.length} pour l’instant.
      </Text>
      {competences.map((c, i) => (
        <View key={i} style={s.carte}>
          <Text style={s.fort}>{c.titre}</Text>
          {acquises.includes(i) ? (
            <Bouton second titre="Voir le bilan" onPress={() => router.push(routeBilan({ type: 'competence', index: i }))} />
          ) : (
            <Text style={s.petit}>Pas encore acquise.</Text>
          )}
        </View>
      ))}
      <Text style={s.sous}>Bilan final</Text>
      {final ? (
        <Bouton titre="Voir le bilan final" onPress={() => router.push(routeBilan({ type: 'final' }))} />
      ) : (
        <Text style={s.petit}>{raisonBilanFinalIndisponible(parcours, aujourdhui)}</Text>
      )}
    </ScrollView>
  );
}

function Competence({ b }: { b: BilanCompetence }) {
  return (
    <>
      <Text style={s.titre}>{b.competence}</Text>
      <Text style={s.texte}>{b.texte}</Text>
      {b.capacites.length > 0 && (
        <View style={s.carte}>
          <Text style={s.fort}>Ce que tu sais faire</Text>
          {b.capacites.map((c, i) => (
            <Text key={i} style={s.texte}>
              · {c}
            </Text>
          ))}
        </View>
      )}
      <View style={s.carte}>
        <Text style={s.texte}>
          {pluriel(b.seances, 'séance')} en {texteDuree(b.jours)}
          {b.commencee ? `, du ${jourEnClair(b.commencee)} au ${jourEnClair(b.acquise)}` : `, acquise le ${jourEnClair(b.acquise)}`}.
        </Text>
        <Text style={s.petit}>Dernier jalon validé {texteAvancePrevue(b.acquise, b.prevue)}.</Text>
      </View>
      <Text style={s.sous}>Épreuves</Text>
      <View style={s.carte}>
        {b.epreuves.map((e, i) => (
          <Text key={i} style={s.texte}>
            <Text style={s.fort}>{e.etape}</Text> · {texteTentatives(e.tentatives)}
          </Text>
        ))}
      </View>
    </>
  );
}

function Final({ b }: { b: BilanFinal }) {
  const r = b.regularite;
  const c = b.evaluations;
  return (
    <>
      <Text style={s.titre}>{b.objectif}</Text>
      <View style={s.carte}>
        <Text style={s.texte}>
          Parcours terminé en {texteDuree(b.jours)}, du {jourEnClair(b.debut)} au {jourEnClair(b.fin)}.
        </Text>
        <Text style={s.petit}>
          Date visée : {jourEnClair(b.dateVisee)}. Fin {texteAvancePrevue(b.fin, b.dateVisee, 'la date visée')}.
          {b.replanifications > 0 ? ` Plan revu ${b.replanifications} fois en route.` : ''}
        </Text>
      </View>
      <Text style={s.sous}>Régularité</Text>
      <View style={s.carte}>
        <Text style={s.texte}>
          {pluriel(b.seances, 'séance')}, soit {String(r.seancesParSemaine).replace('.', ',')} par semaine en moyenne.
        </Text>
        <Text style={s.texte}>
          Au moins une séance {r.semainesActives === r.semaines ? 'chaque semaine' : `${r.semainesActives} semaines sur ${r.semaines}`}.
        </Text>
        <Text style={s.texte}>Plus longue pause : {pluriel(r.plusLonguePause, 'jour')}.</Text>
      </View>
      <Text style={s.sous}>Épreuves et révisions</Text>
      <View style={s.carte}>
        <Text style={s.texte}>
          {pluriel(b.jalons, 'jalon')} en {pluriel(b.tentatives, 'tentative')}, dont {b.premierCoup} du premier coup.
        </Text>
        <Text style={s.texte}>{pluriel(b.revisions, 'révision')}.</Text>
      </View>
      <Text style={s.sous}>Évaluations</Text>
      <View style={s.carte}>
        <Text style={s.texte}>
          <Text style={s.fort}>Départ :</Text> {texteScore(c.depart)}
        </Text>
        <Text style={s.texte}>
          <Text style={s.fort}>Fin :</Text> {texteScore(c.finale)}
        </Text>
        {b.evolution && <Text style={s.texte}>{b.evolution}</Text>}
        {!c.depart && c.finale && <Text style={s.petit}>L’évaluation de départ n’a pas été passée : seule la fin est connue.</Text>}
      </View>
      {c.finale && c.notions.length > 0 && (
        <View style={s.carte}>
          {c.notions.map((n, i) => (
            <Text key={i} style={s.texte}>
              <Text style={s.fort}>{n.notion}</Text> · départ : {marque(n.depart)} · fin : {marque(n.finale)}
            </Text>
          ))}
        </View>
      )}
      <Text style={s.sous}>Compétences acquises</Text>
      <View style={s.carte}>
        {b.competences.map((t, i) => (
          <Text key={i} style={s.texte}>
            · {t}
          </Text>
        ))}
      </View>
    </>
  );
}
