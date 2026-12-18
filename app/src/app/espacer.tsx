import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { enregistrer, ouvrir } from '../actions';
import { BoutonPrincipal, BoutonSecondaire, CarteContexte, Chargement, Entete, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import { type ChoixEspacer, choixEspacer, confirmationEspacer, definition, phraseEspacer, propositionPour, repondreEspacer } from '../logique/categoriesRappels';
import type { Parcours } from '../parcours';
import { profilDe } from '../profil';
import { ESPACE, useStyles } from '../theme';

/**
 * « On espace ? » (lot J6, docs/spec-notifications.md, section 13.3) : ouvert par la ligne
 * « à savoir » quand une catégorie de rappels reste souvent sans réponse. Espacer, couper ou
 * garder ; dans les trois cas, la proposition ne revient pas avant cinq nouveaux rappels.
 */
export default function Espacer() {
  const router = useRouter();
  const st = useStyles(styles);
  const { categorie } = useLocalSearchParams<{ categorie?: string }>();
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [occupe, setOccupe] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (parcours === undefined) return <Chargement />;
  const entete = <Entete titre="Tes rappels" onRetour={retour} />;
  const proposition = parcours ? propositionPour(profilDe(parcours), categorie) : null;

  if (note) {
    return (
      <Page entete={entete} pied={<BoutonPrincipal titre="Retour à la carte" onPress={retour} />}>
        <Texte accessibilityLiveRegion="polite">{note}</Texte>
      </Page>
    );
  }
  if (!parcours || !proposition) {
    return (
      <Page entete={entete}>
        <Texte>Rien à régler pour l’instant. Tous tes rappels se règlent dans Réglages.</Texte>
      </Page>
    );
  }

  const choisir = async (choix: ChoixEspacer) => {
    setOccupe(true);
    setErreur(null);
    try {
      const profil = repondreEspacer(profilDe(parcours), proposition.categorie, choix, jourDe(maintenant()));
      setParcours(await enregistrer({ ...parcours, profil }));
      setNote(confirmationEspacer(proposition.categorie, choix));
    } catch {
      setErreur('Le réglage n’a pas pu être enregistré. Réessaie.');
    } finally {
      setOccupe(false);
    }
  };

  const [premier, ...autres] = choixEspacer(proposition);
  return (
    <Page entete={entete}>
      <Texte variante="titreEcran" accessibilityRole="header">
        {`${definition(proposition.categorie).icone} ${definition(proposition.categorie).titre}`}
      </Texte>
      <Texte>{phraseEspacer(proposition)}</Texte>
      <Texte variante="secondaire">Tu choisis. Rien ne change sans ton accord, et tout se règle aussi dans Réglages.</Texte>
      {erreur && <CarteContexte surtitre="Rien n’a changé" puce="alerte" phrase={erreur} />}
      <View style={st.choix}>
        {premier && <BoutonPrincipal titre={premier.titre} occupe={occupe} onPress={() => void choisir(premier.choix)} />}
        {autres.map((c) => (
          <BoutonSecondaire key={c.choix} titre={c.titre} desactive={occupe} onPress={() => void choisir(c.choix)} />
        ))}
      </View>
    </Page>
  );
}

const styles = () =>
  StyleSheet.create({
    choix: { gap: ESPACE.s },
  });
