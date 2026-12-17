import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { type QuestionQuiz, jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { EtatVide } from '../composants/EtatVide';
import {
  BoutonPrincipal,
  CarteChoix,
  CarteContexte,
  CarteOption,
  Chargement,
  Entete,
  Etapes,
  Page,
  Texte,
} from '../composants/ui';
import { maintenant } from '../horloge';
import { dues, etapeDeNotion, phraseResultat, questionDeRevision, repondreQuestion, reviser } from '../logique/revision';
import {
  avancementRevision,
  boutonApresReponse,
  consigneSansQuestion,
  phraseSouvenir,
  prochainesRevisions,
} from '../logique/revisionEcran';
import type { Parcours, Transformation } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';

/** Police à chasse fixe du système, pour une question qui contient du code (comme Quiz). */
const CHASSE_FIXE = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** Notion qui vient d'être notée : l'écran la garde affichée, avec son résultat, jusqu'à « Notion suivante ». */
type Notee =
  | { notion: string; question: QuestionQuiz; choix: number; phrase: string }
  | { notion: string; question: null; phrase: string };

/**
 * Révision (lots A3 et V4b, section 10.5) : les notions dues, une par écran, de la plus en
 * retard à la moins en retard. Une question des quiz du plan sur la notion ; sans question
 * dans le plan, l'utilisateur dit s'il s'en souvient. Rien ne fait avancer le parcours.
 * Ouvert aussi depuis une notification de révision (route /revision inchangée).
 */
export default function RevisionEcran() {
  const router = useRouter();
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [choix, setChoix] = useState<number | null>(null);
  const [notee, setNotee] = useState<Notee | null>(null);
  const [faites, setFaites] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (parcours === undefined) return <Chargement />;

  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const entete = <Entete titre="Révision" onRetour={retour} />;

  if (parcours === null) {
    return (
      <Page entete={entete}>
        <EtatVide titre="Aucun parcours sur ce téléphone" />
      </Page>
    );
  }

  const aujourdhui = jourDe(maintenant());
  const aRevoir = dues(parcours, aujourdhui);
  const carte = aRevoir[0];
  const question = carte ? questionDeRevision(parcours.suivi, carte.notion) : null;

  /** Enregistre la révision sous le verrou de modifier() ; `phrase` est lue une fois la révision notée. */
  const enregistrer = async (f: Transformation, apres: () => Notee) => {
    setEnCours(true);
    const r = await modifier(f);
    setEnCours(false);
    if (r.parcours) setParcours(r.parcours);
    if (r.erreur) {
      setErreur(r.erreur);
      return;
    }
    setErreur(null);
    setFaites((n) => n + 1);
    setNotee(apres());
  };

  const valider = () => {
    if (!carte || !question || choix === null) return;
    let phrase = '';
    void enregistrer(
      (p, quand) => {
        const r = repondreQuestion(p, quand, question, choix);
        if (!r.ok) return r;
        phrase = phraseResultat(r.valeur.reussie, r.valeur.bonneReponse);
        return { ok: true, valeur: r.valeur.parcours };
      },
      () => ({ notion: carte.notion, question, choix, phrase }),
    );
  };

  const souvenir = (reussie: boolean) => {
    if (!carte) return;
    void enregistrer(
      (p, quand) => reviser(p, quand, carte.notion, reussie),
      () => ({ notion: carte.notion, question: null, phrase: phraseSouvenir(reussie) }),
    );
  };

  const suivante = () => {
    setNotee(null);
    setChoix(null);
    if (aRevoir.length === 0) retour();
  };

  const avancement = avancementRevision(faites, aRevoir.length, notee !== null);
  const etapes = avancement && <Etapes total={avancement.total} courante={avancement.courante} legende={avancement.legende} />;
  const erreurCarte = erreur && <CarteContexte surtitre="Pas enregistré" puce="alerte" phrase={erreur} />;

  // Notion notée : la question avec la réponse juste et la réponse donnée, puis la phrase de résultat.
  if (notee) {
    return (
      <Page entete={entete} pied={<BoutonPrincipal titre={boutonApresReponse(aRevoir.length)} onPress={suivante} />}>
        {etapes}
        <View style={st.bloc}>
          <Texte variante="surtitre">{`À revoir · ${notee.notion}`}</Texte>
          {notee.question ? (
            <>
              <TexteQuestion question={notee.question} />
              <View style={st.choix}>
                {notee.question.choix.map((c, i) => {
                  const juste = i === notee.question.reponse;
                  const donnee = i === notee.choix;
                  return (
                    <CarteChoix
                      key={i}
                      titre={c}
                      selectionne={donnee}
                      resultat={juste ? 'juste' : donnee ? 'faux' : undefined}
                      desactive
                      onPress={() => undefined}
                    />
                  );
                })}
              </View>
            </>
          ) : (
            <Texte variante="titreCarte">{`« ${notee.notion} »`}</Texte>
          )}
        </View>
        <Texte accessibilityLiveRegion="polite">{notee.phrase}</Texte>
      </Page>
    );
  }

  // Rien à revoir : la figure, une phrase, les cinq prochaines révisions.
  if (!carte) {
    const prochaines = prochainesRevisions(parcours.suivi, aujourdhui);
    return (
      <Page entete={entete}>
        <EtatVide
          parcours={parcours}
          titre="Rien à réviser aujourd’hui"
          phrase={prochaines.length > 0 ? undefined : 'Les notions d’une étape entrent en révision quand son épreuve est réussie.'}
        />
        {prochaines.length > 0 && (
          <View style={st.bloc}>
            <Texte variante="surtitre">Prochaines révisions</Texte>
            {prochaines.map((ligne) => (
              <Texte key={ligne} variante="secondaire">
                {ligne}
              </Texte>
            ))}
          </View>
        )}
      </Page>
    );
  }

  // Notion sans question dans le plan : deux options, chacune enregistre tout de suite.
  if (!question) {
    const etape = etapeDeNotion(parcours.suivi.plan, carte.notion);
    return (
      <Page entete={entete}>
        {etapes}
        <View style={st.bloc}>
          <Texte variante="surtitre">À revoir</Texte>
          <Texte variante="titreCarte" accessibilityRole="header">{`« ${carte.notion} »`}</Texte>
          {consigneSansQuestion(etape).map((phrase) => (
            <Texte key={phrase} couleur="texteDoux">
              {phrase}
            </Texte>
          ))}
        </View>
        <View style={st.choix}>
          <CarteOption titre="Je m’en souviens" effet="Elle reviendra plus tard" desactive={enCours} onPress={() => souvenir(true)} />
          <CarteOption titre="À revoir" effet="Elle revient bientôt" desactive={enCours} onPress={() => souvenir(false)} />
        </View>
        {erreurCarte}
      </Page>
    );
  }

  // Une question à choix : choisir, puis valider.
  return (
    <Page
      entete={entete}
      pied={<BoutonPrincipal titre="Valider" desactive={choix === null} occupe={enCours} onPress={valider} />}
    >
      {etapes}
      <View style={st.bloc}>
        <Texte variante="surtitre">{`À revoir · ${carte.notion}`}</Texte>
        <TexteQuestion question={question} />
      </View>
      <View style={st.choix} accessibilityRole="radiogroup">
        {question.choix.map((c, i) => (
          <CarteChoix key={i} titre={c} selectionne={choix === i} desactive={enCours} onPress={() => setChoix(i)} />
        ))}
      </View>
      {erreurCarte}
    </Page>
  );
}

/** Énoncé en `titreCarte` ; en chasse fixe quand il contient du code (plusieurs lignes). */
function TexteQuestion({ question }: { question: QuestionQuiz }) {
  const st = useStyles(styles);
  const code = question.question.includes('\n');
  return (
    <Texte variante={code ? 'corps' : 'titreCarte'} style={code ? st.code : undefined} accessibilityRole="header">
      {question.question}
    </Texte>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.s },
    choix: { gap: ESPACE.s },
    code: { fontFamily: CHASSE_FIXE },
  });
