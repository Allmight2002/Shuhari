import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { ouvrir } from '../actions';
import { EtatVide } from '../composants/EtatVide';
import { CarteOption, Chargement, Entete, Icone, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import { type RessourceProposee, recours } from '../logique/bloque';
import { SECTIONS_BLOQUE, effetRenvoi, ligneRessource } from '../logique/revoirLePlan';
import { type Parcours, catalogueDe } from '../parcours';
import { ESPACE, MESURES, type Theme, useStyles, useTheme } from '../theme';

/**
 * « Je bloque » (lots A9 et V4b, section 10.7) : revoir la ressource, en essayer une autre
 * sur la même notion, puis alléger ou décaler via Revoir le plan (lot A4), ouvert avec
 * l'option présélectionnée. Pas de bouton principal : chaque option est une action. Cet
 * écran n'écrit rien.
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
  const r = recours(parcours.suivi, quand, catalogueDe(parcours));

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

      {r.aRevoir.length > 0 && (
        <Section titre={SECTIONS_BLOQUE.revoir}>
          {r.aRevoir.map((x) => (
            <OptionRessource key={x.id} r={x} />
          ))}
        </Section>
      )}

      {r.alternatives.length > 0 && (
        <Section titre={SECTIONS_BLOQUE.autreChose}>
          {r.alternatives.map((x) => (
            <OptionRessource key={x.id} r={x} />
          ))}
        </Section>
      )}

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

/** Une ressource du catalogue : toucher l'ouvre dans le navigateur. */
function OptionRessource({ r }: { r: RessourceProposee }) {
  const { theme } = useTheme();
  return (
    <CarteOption
      titre={r.titre}
      effet={ligneRessource(r)}
      accessibilityHint="Ouvre la ressource dans le navigateur"
      onPress={() => void Linking.openURL(r.url)}
      apres={<Icone nom="ressource" taille={MESURES.icone} couleur={theme.couleurs.texteDoux} />}
    />
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    section: { gap: ESPACE.s },
    note: { paddingTop: ESPACE.xxs },
  });
