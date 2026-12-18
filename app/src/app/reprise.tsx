import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ouvrir } from '../actions';
import { EtatVide } from '../composants/EtatVide';
import { BoutonPrincipal, CarteOption, Chargement, Entete, LienAction, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import { repriseDuJour } from '../logique/reprise';
import type { Parcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';

/**
 * « On reprend » (lot J3, docs/spec-reprise.md) : ouvert une fois par l'accueil après une pause
 * de 4 jours ou plus. Dernière séance, dernière note de Ma mémoire, prochaine étape, et
 * proposition d'alléger le rythme (Revoir le plan, avec l'option présélectionnée). Cet écran
 * n'écrit rien dans le parcours.
 */
export default function Reprise() {
  const router = useRouter();
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (parcours === undefined) return <Chargement />;

  const reprendre = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const entete = <Entete titre="On reprend" onRetour={reprendre} />;
  const r = parcours ? repriseDuJour(parcours, maintenant()) : null;

  if (!r) {
    return (
      <Page entete={entete}>
        <EtatVide titre="Rien à reprendre" phrase="Aucun parcours n’est en cours." />
      </Page>
    );
  }

  return (
    <Page entete={entete} pied={<BoutonPrincipal titre="Reprendre" onPress={reprendre} accessibilityHint="Revient à la carte" />}>
      <View style={st.intro}>
        <Texte variante="titreCarte" accessibilityRole="header">
          {r.accueil}
        </Texte>
        <Texte variante="secondaire">{r.depuis}</Texte>
      </View>

      {r.derniereSeance && (
        <Bloc surtitre="Ta dernière séance">
          <Texte>{r.derniereSeance.titre}</Texte>
          <Texte variante="secondaire">{r.derniereSeance.detail}</Texte>
        </Bloc>
      )}

      {r.derniereNote && (
        <Bloc surtitre={`Ta dernière note · ${r.derniereNote.genre}`}>
          <Texte>« {r.derniereNote.texte} »</Texte>
          <Texte variante="secondaire">{r.derniereNote.jour}</Texte>
          <LienAction titre="Ouvrir Ma mémoire" onPress={() => router.push('/memoire')} navigation />
        </Bloc>
      )}

      {r.prochaine && (
        <Bloc surtitre="Ce qui vient ensuite">
          <Texte>{r.prochaine.titre}</Texte>
          <Texte variante="secondaire">{r.prochaine.detail}</Texte>
        </Bloc>
      )}

      {(r.alleger || r.revoirLePlan) && (
        <Bloc surtitre="Si le rythme était trop serré">
          {r.alleger && (
            <CarteOption
              titre={r.alleger.titre}
              effet={r.alleger.effet}
              accessibilityHint="Ouvre Revoir le plan avec ce choix"
              onPress={() => router.push(r.alleger!.route)}
            />
          )}
          {r.revoirLePlan && (
            <CarteOption
              titre="Revoir le plan"
              effet="Choisir un rythme pour ta date"
              accessibilityHint="Ouvre Revoir le plan"
              onPress={() => router.push(r.revoirLePlan!)}
            />
          )}
          <Texte variante="secondaire">Rien ne change tant que tu ne valides pas ton choix.</Texte>
        </Bloc>
      )}
    </Page>
  );
}

function Bloc({ surtitre, children }: { surtitre: string; children: ReactNode }) {
  const st = useStyles(styles);
  return (
    <View style={st.bloc}>
      <Texte variante="surtitre" accessibilityRole="header">
        {surtitre}
      </Texte>
      {children}
    </View>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    intro: { gap: ESPACE.xs },
    bloc: { gap: ESPACE.xs },
  });
