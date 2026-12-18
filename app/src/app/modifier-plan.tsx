import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { type ModificationPlan, jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { EditeurPlan } from '../composants/EditeurPlan';
import { EtatVide } from '../composants/EtatVide';
import { Chargement, Entete, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import { confirmationModification, droitsDuParcours, transformationModification } from '../logique/modifierPlan';
import type { Parcours } from '../parcours';
import { ESPACE, useStyles } from '../theme';

/**
 * Modifier mon plan (lot J9, docs/spec-modifier-plan.md) : renommer, retirer ou ajouter une
 * étape ou une capacité dans le parcours en cours. Les étapes validées ou commencées se
 * renomment seulement ; chaque modification est notée dans le journal et dans Ma mémoire.
 */
export default function ModifierPlan() {
  const router = useRouter();
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [fait, setFait] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (parcours === undefined) return <Chargement />;
  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const entete = <Entete titre="Modifier mon plan" onRetour={retour} />;

  if (parcours === null) {
    return (
      <Page entete={entete}>
        <EtatVide titre="Aucun parcours en cours" />
      </Page>
    );
  }

  const onModifier = async (m: ModificationPlan): Promise<string | null> => {
    const r = await modifier(transformationModification(m));
    if (r.parcours) setParcours(r.parcours);
    if (r.erreur || !r.parcours) {
      setFait(null);
      return r.erreur ?? 'Cette modification n’a pas pu être faite. Rien n’a changé.';
    }
    setFait(confirmationModification(m));
    return null;
  };

  return (
    <Page entete={entete}>
      <View style={st.bloc}>
        <Texte variante="titreCarte">{parcours.suivi.plan.objectif}</Texte>
        <Texte variante="secondaire">
          Les étapes validées ou commencées gardent leur place : tu peux les renommer. Le reste se renomme, se retire ou s’ajoute.
        </Texte>
        {fait && (
          <Texte couleur="accent" accessibilityLiveRegion="polite">
            {fait}
          </Texte>
        )}
      </View>
      <EditeurPlan plan={parcours.suivi.plan} droits={droitsDuParcours(parcours, jourDe(maintenant()))} onModifier={onModifier} />
    </Page>
  );
}

const styles = () =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xs },
  });
