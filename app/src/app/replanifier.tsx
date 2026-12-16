import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { Bouton } from '../composants/Bouton';
import { maintenant } from '../horloge';
import {
  type Choix,
  type OptionProposee,
  apercu,
  carteRetard,
  confirmation,
  optionsProposees,
  parcoursTermine,
  preselection,
  transformation,
} from '../logique/replanification';
import type { Parcours } from '../parcours';
import { COULEURS, s } from '../theme';

/**
 * Replanification (lot A4). Ouvrable avec une option présélectionnée :
 * `/replanifier?option=decaler|alleger|intensifier|refuser&valeur=<n>` (voir
 * routeReplanifier et preselection dans logique/replanification.ts).
 */
export default function Replanifier() {
  const router = useRouter();
  const params = useLocalSearchParams<{ option?: string; valeur?: string }>();
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [choix, setChoix] = useState<Choix | null>(null);
  const [valeurs, setValeurs] = useState<Partial<Record<Choix, number>>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const preselectionLue = useRef(false);
  const { option: paramOption, valeur: paramValeur } = params;

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then((p) => {
        setParcours(p);
        // Présélection lue une fois, à la première ouverture.
        if (!p || preselectionLue.current) return;
        preselectionLue.current = true;
        const pre = preselection({ option: paramOption, valeur: paramValeur }, p.suivi, jourDe(maintenant()));
        if (!pre) return;
        setChoix(pre.choix);
        setValeurs((v) => ({ ...v, [pre.choix]: pre.valeur }));
      });
    }, [paramOption, paramValeur]),
  );

  const titre = <Stack.Screen options={{ title: 'Revoir le plan' }} />;

  if (parcours === undefined) {
    return (
      <View style={[s.page, { justifyContent: 'center' }]}>
        {titre}
        <ActivityIndicator color={COULEURS.accent} />
      </View>
    );
  }

  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (parcours === null) {
    return (
      <View style={[s.page, s.contenu]}>
        {titre}
        <Text style={s.texte}>Aucun parcours en cours.</Text>
      </View>
    );
  }

  const quand = maintenant();
  const aujourdhui = jourDe(quand);
  const options = optionsProposees(parcours.suivi, aujourdhui);
  const carte = carteRetard(parcours.suivi, aujourdhui);
  const valeurDe = (o: OptionProposee) => valeurs[o.choix] ?? o.reglage?.parDefaut ?? 0;

  if (fait) {
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {titre}
        <Text style={s.texte}>{fait}</Text>
        <Bouton titre="Retour" onPress={retour} />
      </ScrollView>
    );
  }

  if (parcoursTermine(parcours.suivi, aujourdhui)) {
    return (
      <ScrollView style={s.page} contentContainerStyle={s.contenu}>
        {titre}
        <Text style={s.texte}>Le parcours est terminé : il n’y a plus rien à replanifier.</Text>
        <Bouton titre="Retour" onPress={retour} />
      </ScrollView>
    );
  }

  const valider = async () => {
    if (!choix) return;
    const option = options.find((o) => o.choix === choix);
    if (!option) return;
    setEnvoi(true);
    const m = await modifier(transformation(choix, valeurDe(option)));
    setEnvoi(false);
    if (m.parcours) setParcours(m.parcours);
    if (m.erreur || !m.parcours) {
      setErreur(m.erreur ?? 'Action refusée.');
      return;
    }
    setErreur(null);
    setFait(confirmation(choix, m.parcours.suivi));
  };

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
      {titre}
      {carte ? (
        <>
          <Text style={s.texte}>{carte.constat}</Text>
          <Text style={s.texte}>{carte.proposition}</Text>
        </>
      ) : (
        <Text style={s.texte}>Choisis comment adapter ton plan. Rien ne change tant que tu ne valides pas.</Text>
      )}

      {options.map((o) => {
        const choisi = o.choix === choix;
        const valeur = valeurDe(o);
        const effet = o.disponible ? apercu(parcours.suivi, o.choix, valeur, quand) : null;
        return (
          <Pressable
            key={o.choix}
            accessibilityRole="radio"
            accessibilityState={{ selected: choisi, disabled: !o.disponible }}
            disabled={!o.disponible}
            onPress={() => setChoix(o.choix)}
            style={[r.option, choisi && r.choisi, !o.disponible && r.indisponible]}
          >
            <Text style={s.fort}>{o.titre}</Text>
            <Text style={effet && !effet.ok ? s.erreur : s.texte}>
              {o.raison ?? (effet ? (effet.ok ? effet.valeur : effet.erreur) : '')}
            </Text>
            {choisi && o.reglage && (
              <View style={r.reglage}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Moins"
                  disabled={valeur <= o.reglage.min}
                  onPress={() =>
                    setValeurs({ ...valeurs, [o.choix]: Math.max(o.reglage!.min, valeur - o.reglage!.pas) })
                  }
                  style={[r.pas, valeur <= o.reglage.min && r.indisponible]}
                >
                  <Text style={s.fort}>−</Text>
                </Pressable>
                <Text style={[s.fort, r.valeur]}>
                  {valeur} {o.reglage.unite === 'jour' ? (valeur > 1 ? 'jours' : 'jour') : 'par semaine'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Plus"
                  disabled={valeur >= o.reglage.max}
                  onPress={() =>
                    setValeurs({ ...valeurs, [o.choix]: Math.min(o.reglage!.max, valeur + o.reglage!.pas) })
                  }
                  style={[r.pas, valeur >= o.reglage.max && r.indisponible]}
                >
                  <Text style={s.fort}>+</Text>
                </Pressable>
              </View>
            )}
          </Pressable>
        );
      })}

      <Bouton
        titre={choix === 'refuser' ? 'Garder le plan' : 'Appliquer ce choix'}
        desactive={!choix || envoi}
        onPress={() => void valider()}
      />
      {erreur && <Text style={s.erreur}>{erreur}</Text>}
      <Bouton second titre="Plus tard" onPress={retour} />
    </ScrollView>
  );
}

const r = StyleSheet.create({
  option: { padding: 12, borderRadius: 10, borderWidth: 1, borderColor: COULEURS.bord, gap: 6 },
  choisi: { borderColor: COULEURS.accent, backgroundColor: COULEURS.accentFond },
  indisponible: { opacity: 0.4 },
  reglage: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  pas: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: COULEURS.accent, alignItems: 'center', justifyContent: 'center' },
  valeur: { minWidth: 110, textAlign: 'center' },
});
