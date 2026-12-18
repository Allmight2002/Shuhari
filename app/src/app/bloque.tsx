import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ouvrir } from '../actions';
import { EtatVide } from '../composants/EtatVide';
import { CarteOption, Chargement, Entete, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import { recours } from '../logique/bloque';
import { lectureSurCompetence, lecturesDe } from '../logique/lectures';
import { SECTIONS_BLOQUE, effetRenvoi } from '../logique/revoirLePlan';
import type { Parcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';

/**
 * « Je bloque » (lots A9, V4b et R) : alléger ou décaler via Revoir le plan (lot A4),
 * ouvert avec l'option présélectionnée, puis une lecture conseillée sur la compétence en
 * cours quand il y en a une. Shuhari ne fait plus ouvrir de ressource pendant la séance.
 * Pas de bouton principal : chaque option est une action. Cet écran n'écrit rien.
 * Lot J4 : « Noter cette difficulté » ouvre Ma mémoire avec le genre « difficulté » choisi.
 */
export default function Bloque() {
  const router = useRouter();
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (parcours === undefined) return <Chargement />;

  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const entete = <Entete titre="Je bloque" onRetour={retour} />;

  if (parcours === null) {
    return (
      <Page entete={entete}>
        <EtatVide titre="Aucun parcours en cours" />
      </Page>
    );
  }

  const quand = maintenant();
  const r = recours(parcours.suivi, quand);

  if (r.moment === 'termine') {
    return (
      <Page entete={entete}>
        <EtatVide parcours={parcours} titre="Parcours terminé" phrase="Il n’y a plus de séance ni d’épreuve en cours." />
      </Page>
    );
  }

  return (
    <Page entete={entete}>
      <Texte>{r.contexte}</Texte>

      <Section titre={SECTIONS_BLOQUE.adapter}>
        {r.replanifier.map((o) => (
          <CarteOption
            key={o.option}
            titre={o.titre}
            effet={effetRenvoi(parcours.suivi, o, quand)}
            accessibilityHint="Ouvre Revoir le plan avec ce choix"
            onPress={() => router.push(o.route)}
          />
        ))}
        {r.sansReplanification && <Texte couleur="texteDoux">{r.sansReplanification}</Texte>}
        {r.revoirLePlan && (
          <CarteOption
            titre="Revoir le plan"
            effet="Choisir un rythme pour ta date"
            accessibilityHint="Ouvre Revoir le plan"
            onPress={() => router.push(r.revoirLePlan!)}
          />
        )}
        <Texte variante="secondaire" style={st.note}>
          Rien ne change tant que tu ne valides pas ton choix.
        </Texte>
      </Section>

      <Section titre="Garder une trace">
        <CarteOption
          titre="Noter cette difficulté"
          effet="Dans Ma mémoire, pour voir plus tard le chemin parcouru"
          accessibilityHint="Ouvre Ma mémoire avec une note de difficulté"
          onPress={() => router.push('/memoire?ajout=difficulte')}
        />
      </Section>

      {lectureSurCompetence(lecturesDe(parcours), r.competence) && (
        <Section titre={SECTIONS_BLOQUE.lecture}>
          <CarteOption
            titre="Voir les lectures conseillées"
            effet="Des titres vérifiés sur cette compétence, à lire à ton rythme"
            accessibilityHint="Ouvre les lectures conseillées pour cette compétence"
            onPress={() => router.push(`/lectures?competence=${r.competence}`)}
          />
        </Section>
      )}
    </Page>
  );
}

/** Une section : un surtitre et ses options. */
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

const styles = (_t: Theme) =>
  StyleSheet.create({
    section: { gap: ESPACE.s },
    note: { paddingTop: ESPACE.xxs },
  });
