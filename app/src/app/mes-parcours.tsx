import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { afficherParcours, arreterParcours, lireMesParcours, type MesParcours } from '../actions';
import { CarteOption, Chargement, Entete, LienAction, Page, Texte } from '../composants/ui';
import { jourEnClair, maintenant } from '../horloge';
import {
  competencesValidees,
  confirmationArret,
  ligneBut,
  ligneEnCours,
  lignePasse,
  peutCommencer,
  TEXTES_MES_PARCOURS as T,
} from '../logique/mesParcours';
import { ESPACE, useStyles } from '../theme';

/**
 * Mes parcours (lot R3, docs/spec-ressources-et-profil.md, section 6) : les parcours en cours
 * (deux au plus), « Commencer un parcours », les parcours terminés et arrêtés avec leur bilan,
 * et le lien vers « Ce que Shuhari sait de toi ».
 */
export default function MesParcoursEcran() {
  const router = useRouter();
  const st = useStyles(styles);
  const [m, setM] = useState<MesParcours | undefined>(undefined);

  const charger = useCallback(() => {
    void lireMesParcours().then(setM);
  }, []);
  useFocusEffect(charger);

  if (m === undefined) return <Chargement />;
  const aujourdhui = jourDe(maintenant());
  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const arreter = (id: string, objectif: string, n: number) => {
    const c = confirmationArret(objectif, n);
    Alert.alert(
      c.titre,
      c.message,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: c.bouton, style: 'destructive', onPress: () => void arreterParcours(id).then(charger) },
      ],
      { cancelable: true },
    );
  };

  const montrer = async (id: string) => {
    await afficherParcours(id);
    router.replace('/');
  };

  return (
    <Page entete={<Entete titre={T.titre} onRetour={retour} />}>
      {m.enCours.length > 0 && (
        <Section titre={T.enCours}>
          {m.enCours.map(({ entree, parcours }) => {
            const n = competencesValidees(parcours, aujourdhui).filter(Boolean).length;
            const affiche = m.index.affiche === entree.id;
            return (
              <View key={entree.id} style={st.carte}>
                <Texte variante="titreCarte">{entree.objectif}</Texte>
                <Texte variante="secondaire">{ligneEnCours(parcours, aujourdhui)}</Texte>
                {(() => {
                  const but = ligneBut(parcours.reglages.motivation, entree, jourEnClair);
                  return (
                    <>
                      {but && <Texte variante="secondaire">{but}</Texte>}
                      <LienAction titre={but ? T.but : T.ajouterBut} onPress={() => router.push(`/motif?id=${entree.id}`)} navigation />
                    </>
                  );
                })()}
                {affiche ? (
                  <Texte variante="secondaire">Montré sur la carte</Texte>
                ) : (
                  <LienAction titre={T.afficher} onPress={() => void montrer(entree.id)} navigation />
                )}
                <LienAction titre={T.arreter} discret onPress={() => arreter(entree.id, entree.objectif, n)} />
              </View>
            );
          })}
        </Section>
      )}

      {peutCommencer(m.index) ? (
        <CarteOption
          titre={T.commencer}
          effet={m.enCours.length === 0 ? 'Créer ton plan ou ouvrir un fichier de plan' : 'Un deuxième parcours, à côté de celui en cours'}
          onPress={() => router.push(m.enCours.length === 0 && m.index.parcours.length === 0 ? '/installation' : '/commencer-parcours')}
        />
      ) : (
        <Texte couleur="texteDoux">{T.complet}</Texte>
      )}

      <Section titre={T.passes}>
        {m.passes.length === 0 && <Texte variante="secondaire">{T.aucunPasse}</Texte>}
        {m.passes.map(({ entree, parcours }) => {
          const v = parcours ? competencesValidees(parcours, entree.fin ?? aujourdhui) : [];
          const final = entree.etat === 'termine' ? '&final=1' : '';
          return (
            <View key={entree.id} style={st.carte}>
              <Texte variante="titreCarte">{entree.objectif}</Texte>
              <Texte variante="secondaire">{lignePasse(entree, v.filter(Boolean).length, v.length, jourEnClair)}</Texte>
              {parcours && <LienAction titre={T.voirBilan} onPress={() => router.push(`/bilan?id=${entree.id}${final}`)} navigation />}
            </View>
          );
        })}
      </Section>

      <CarteOption titre={T.profil} effet={T.profilDetail} onPress={() => router.push('/profil')} />
    </Page>
  );
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  const st = useStyles(styles);
  return (
    <View style={st.section}>
      <Texte variante="surtitre" accessibilityRole="header">
        {titre}
      </Texte>
      {children}
    </View>
  );
}

const styles = () =>
  StyleSheet.create({
    section: { gap: ESPACE.s },
    carte: { gap: ESPACE.xxs, paddingVertical: ESPACE.xs },
  });
