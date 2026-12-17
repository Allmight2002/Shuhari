import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { ApercuPlan } from '../composants/ApercuPlan';
import { BoutonPrincipal, CarteContexte, CarteOption, Chargement, Entete, LienAction, Page, Texte } from '../composants/ui';
import { ouvrirFichierPlan } from '../fichierPlan';
import { creationDisponible, reprendrePlanCree } from '../planIA';
import { jourEnClair, maintenant } from '../horloge';
import { AVERTISSEMENT_CHANGEMENT, changerDeParcours, confirmationChangement } from '../logique/plan-importe';
import { CHOIX_PARCOURS } from '../logique/reglages';
import { phraseResume, resumer } from '../logique/sauvegarde';
import type { Parcours, SourcePlan } from '../parcours';
import { ESPACE, useStyles } from '../theme';

/**
 * Changer de parcours (lot P1, docs/spec-plan-importe.md, section 8.4) : pour qui a installé
 * l'application avant de recevoir son plan. Avertit et propose d'abord une sauvegarde, ouvre
 * un fichier de plan avec le même aperçu qu'à l'installation, puis remplace le parcours après
 * une confirmation explicite. Les réglages sont gardés, les notifications reprogrammées.
 */
export default function ChangerParcours() {
  const router = useRouter();
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [source, setSource] = useState<SourcePlan | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
      // Lot 3 : retour de « Créer mon plan » avec le plan retenu.
      const cree = reprendrePlanCree();
      if (cree) {
        setErreur(null);
        setSource(cree);
      }
    }, []),
  );

  if (parcours === undefined) return <Chargement />;
  // Sans parcours, le choix du plan se fait à l'installation.
  if (parcours === null) return <Redirect href="/installation" />;
  const aujourdhui = jourDe(maintenant());

  const choisir = async () => {
    setErreur(null);
    setOccupe(true);
    try {
      const l = await ouvrirFichierPlan();
      if (l === null) return;
      if (!l.ok) return setErreur(l.raison);
      setSource(l.source);
    } finally {
      setOccupe(false);
    }
  };

  const remplacer = async (s: SourcePlan) => {
    setOccupe(true);
    try {
      const r = await modifier(changerDeParcours(s));
      if (r.erreur || !r.parcours) {
        setErreur('Le changement n’a pas pu se faire. Le parcours en cours n’a pas été changé.');
        return;
      }
      router.replace('/');
    } finally {
      setOccupe(false);
    }
  };

  const confirmer = () => {
    if (!source) return;
    const actuel = phraseResume(resumer(parcours, aujourdhui), jourEnClair);
    const c = confirmationChangement(source.plan.objectif, actuel);
    Alert.alert(
      c.titre,
      c.message,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: c.bouton, style: 'destructive', onPress: () => void remplacer(source) },
      ],
      { cancelable: true },
    );
  };

  return (
    <Page
      entete={<Entete titre="Changer de parcours" onRetour={() => router.back()} />}
      pied={source ? <BoutonPrincipal titre="Commencer ce parcours" occupe={occupe} onPress={confirmer} /> : undefined}
    >
      <View style={st.intro}>
        {AVERTISSEMENT_CHANGEMENT.map((p) => (
          <Texte key={p}>{p}</Texte>
        ))}
        <LienAction titre="Exporter une sauvegarde" onPress={() => router.push('/sauvegarde')} navigation />
      </View>

      {erreur && <CarteContexte surtitre="Rien n’a changé" puce="alerte" phrase={erreur} />}

      {source ? (
        <>
          <ApercuPlan source={source} aujourdhui={aujourdhui} />
          <LienAction titre={CHOIX_PARCOURS.autreFichier} onPress={() => void choisir()} centre />
        </>
      ) : (
        <>
          {creationDisponible() && (
            <CarteOption
              titre={CHOIX_PARCOURS.creer.titre}
              effet={CHOIX_PARCOURS.creer.effet}
              desactive={occupe}
              onPress={() => router.push('/creer-plan')}
            />
          )}
          <CarteOption
            titre={CHOIX_PARCOURS.importer.titre}
            effet={CHOIX_PARCOURS.importer.effet}
            desactive={occupe}
            accessibilityHint="Le fichier est vérifié, puis tu vois un aperçu avant de confirmer."
            onPress={() => void choisir()}
          />
        </>
      )}

      <Texte variante="secondaire">Parcours en cours : {parcours.suivi.plan.objectif}</Texte>
    </Page>
  );
}

const styles = () =>
  StyleSheet.create({
    intro: { gap: ESPACE.s },
  });
