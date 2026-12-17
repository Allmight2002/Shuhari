import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { type MomentEvaluation, jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { BlocCompagnon } from '../composants/BlocCompagnon';
import { Quiz } from '../composants/Quiz';
import {
  BoutonPrincipal,
  CarteContexte,
  CartePrincipale,
  Chargement,
  Entete,
  LienAction,
  Page,
  Texte,
} from '../composants/ui';
import { maintenant } from '../horloge';
import {
  type BilanEvaluation,
  bilanEvaluation,
  evaluationAPasser,
  lireMoment,
  marque,
  nomEvaluation,
  raisonIndisponible,
  texteScore,
  transformationEvaluation,
} from '../logique/evaluation';
import { introEvaluation, phraseResultatEvaluation, texteScoreEvaluation } from '../logique/quiz';
import type { Parcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';

/**
 * Évaluation de départ ou finale (paramètre `moment`, lots A2 et V4a, section 10.4) : un
 * écran d'avant (elle ne se passe qu'une fois), le quiz une question par écran (Quiz.tsx)
 * enregistré par modifier(), puis le score ; après la finale, la comparaison notion par
 * notion que rend comparerEvaluations du moteur.
 */
export default function EvaluationEcran() {
  const router = useRouter();
  const st = useStyles(styles);
  const params = useLocalSearchParams<{ moment?: string }>();
  const moment = lireMoment(params.moment);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [bilan, setBilan] = useState<BilanEvaluation | null>(null);
  const [commence, setCommence] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const charger = useCallback(async () => {
    setParcours(await ouvrir());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void charger();
    }, [charger]),
  );

  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const entete = <Entete titre="Évaluation" onRetour={retour} />;
  const lienRetour = <LienAction titre="Retour à Aujourd’hui" navigation centre onPress={retour} />;

  if (parcours === undefined) return <Chargement />;

  if (!moment || !parcours) {
    return (
      <Page entete={entete}>
        <BlocCompagnon parcours={parcours} phrase={parcours ? 'Évaluation inconnue.' : 'Aucun parcours en cours.'}>
          {lienRetour}
        </BlocCompagnon>
      </Page>
    );
  }

  const envoyer = async (m: MomentEvaluation, reponses: number[]) => {
    if (envoi) return;
    setEnvoi(true);
    setErreur(null);
    let recu = null as BilanEvaluation | null;
    try {
      const r = await modifier(
        transformationEvaluation(m, reponses, (b) => {
          recu = b;
        }),
      );
      if (r.parcours) setParcours(r.parcours);
      if (r.erreur) setErreur(r.erreur);
      else if (recu) setBilan(recu);
    } catch {
      setErreur('L’évaluation n’a pas pu être enregistrée. Réessaie.');
    } finally {
      setEnvoi(false);
    }
  };

  // État d'erreur (section 11) : la phrase de la logique, et de quoi recharger.
  const carteErreur = erreur && (
    <CarteContexte
      surtitre="Rien n’a été noté"
      puce="alerte"
      phrase={erreur}
      lien={{ titre: 'Recharger', navigation: false, onPress: () => void charger().then(() => setErreur(null)) }}
    />
  );

  // Résultat : celui qui vient d'être enregistré, ou celui d'une évaluation déjà passée.
  const resultat = bilan ?? bilanEvaluation(parcours, moment);
  if (resultat) {
    return (
      <Page entete={entete} pied={<BoutonPrincipal titre="Continuer" onPress={retour} />}>
        <Resultat bilan={resultat} parcours={parcours} />
      </Page>
    );
  }

  const e = evaluationAPasser(parcours, moment, jourDe(maintenant()));
  if (!e) {
    return (
      <Page entete={entete}>
        <BlocCompagnon parcours={parcours} phrase={raisonIndisponible(parcours, moment)}>
          {carteErreur}
          {lienRetour}
        </BlocCompagnon>
      </Page>
    );
  }

  if (!commence) {
    const intro = introEvaluation(moment, e.questions.length);
    return (
      <Page entete={entete} pied={<BoutonPrincipal titre="Commencer" onPress={() => setCommence(true)} />}>
        <View style={st.tete}>
          <Texte variante="surtitre">{nomEvaluation(moment)}</Texte>
          <Texte variante="titreCarte" accessibilityRole="header">
            {intro.titre}
          </Texte>
        </View>
        <CartePrincipale>
          {intro.lignes.map((l) => (
            <Texte key={l}>{l}</Texte>
          ))}
        </CartePrincipale>
        <Texte variante="secondaire">{intro.avertissement}</Texte>
      </Page>
    );
  }

  return (
    <Quiz
      key={moment}
      surtitre={nomEvaluation(moment)}
      questions={e.questions}
      desactive={envoi}
      occupe={envoi}
      titreValider="Valider l’évaluation"
      onValider={(reponses) => void envoyer(moment, reponses)}
      disposition={({ contenu, action }) => (
        <Page entete={entete} pied={action}>
          {contenu}
          {carteErreur}
        </Page>
      )}
    />
  );
}

/** Résultat (section 10.4) : la figure, une phrase, le score, puis la comparaison après la finale. */
function Resultat({ bilan, parcours }: { bilan: BilanEvaluation; parcours: Parcours }) {
  const st = useStyles(styles);
  const c = bilan.comparaison;
  return (
    <BlocCompagnon
      parcours={parcours}
      titre={`${nomEvaluation(bilan.moment)} enregistrée`}
      phrase={phraseResultatEvaluation(bilan.moment, c)}
    >
      <CartePrincipale>
        <Texte variante="titreCarte">{texteScoreEvaluation(bilan.score)}</Texte>
        {bilan.moment === 'depart' ? (
          <Texte variante="secondaire">L’évaluation finale, à la fin du parcours, portera sur les mêmes notions.</Texte>
        ) : (
          <View style={st.scores}>
            <Texte variante="secondaire">Départ : {texteScore(c.depart)}</Texte>
            <Texte variante="secondaire">Fin : {texteScore(c.finale)}</Texte>
          </View>
        )}
      </CartePrincipale>
      {bilan.moment === 'finale' && (
        <>
          <Texte variante="surtitre">Notion par notion</Texte>
          {c.notions.length === 0 ? (
            <Texte variante="secondaire">Aucune notion à comparer.</Texte>
          ) : (
            <CartePrincipale>
              {c.notions.map((n, i) => (
                <View key={i} style={st.notion}>
                  <Texte>{n.notion}</Texte>
                  <Texte variante="secondaire">
                    Départ : {marque(n.depart)} · fin : {marque(n.finale)}
                  </Texte>
                </View>
              ))}
            </CartePrincipale>
          )}
          {!c.depart && (
            <Texte variante="secondaire">L’évaluation de départ n’a pas été passée : seule la fin est connue.</Texte>
          )}
        </>
      )}
    </BlocCompagnon>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    tete: { gap: ESPACE.xs },
    scores: { gap: ESPACE.xxs },
    notion: { gap: ESPACE.xxs },
  });
