import { type ReactNode, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import type { QuestionQuiz } from '../../../src/index.js';
import {
  afficherEtapes,
  choisir,
  decouperQuestion,
  estDerniere,
  etatInitial,
  legendeQuestion,
  peutAvancer,
  precedente,
  reponsesFinales,
  suivante,
  titreAction,
} from '../logique/quiz';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';
import { BoutonPrincipal, CarteChoix, Etapes, LienAction, Texte } from './ui';

/** Police à chasse fixe du système, pour le code d'une question (même choix que ChampTexte). */
const CHASSE_FIXE = Platform.select({ ios: 'Menlo', default: 'monospace' });

/**
 * Questions à choix, une par écran (lot V4a, section 10.4) : surtitre, Etapes et
 * « Question 2 sur 5 », la question en titre de carte, les choix en CarteChoix, puis
 * « Question suivante » et le titre de validation à la dernière. Aucune correction ni score
 * ici : c'est le moteur qui évalue (epreuves.ts, evaluations.ts).
 *
 * Le contrat ne change pas : `onValider` reçoit d'un coup l'index du choix pour chaque
 * question, dans l'ordre des questions. La pagination est interne. Les réponses sont gardées
 * par le composant : pour reposer d'autres questions, changer sa `key`.
 *
 * `disposition` place la question et le bouton dans l'écran (par exemple le bouton dans le
 * pied de Page, comme sur la maquette) ; par défaut, l'un sous l'autre.
 */
export function Quiz({
  questions,
  onValider,
  titreValider = 'Valider',
  desactive,
  occupe,
  surtitre,
  disposition,
}: {
  questions: readonly QuestionQuiz[];
  /** Appelé quand chaque question a une réponse et que l'utilisateur valide. */
  onValider: (reponses: number[]) => void;
  titreValider?: string;
  /** Pendant l'enregistrement, par exemple. */
  desactive?: boolean;
  /** Enregistrement en cours : un indicateur remplace le texte du bouton de validation. */
  occupe?: boolean;
  /** Au-dessus des Etapes, par exemple « Épreuve · jalon 3 ». */
  surtitre?: string;
  disposition?: (parties: { contenu: ReactNode; action: ReactNode }) => ReactNode;
}) {
  const st = useStyles(styles);
  const [etat, setEtat] = useState(() => etatInitial(questions.length));
  const question = questions[etat.index];
  // Sans question, rien à poser (le moteur en donne toujours au moins une).
  if (!question) return disposition ? <>{disposition({ contenu: null, action: null })}</> : null;

  const { code, intitule } = decouperQuestion(question.question);
  const derniere = estDerniere(etat);
  const choixRetenu = etat.reponses[etat.index];

  const avancer = () => {
    if (!derniere) {
      setEtat(suivante);
      return;
    }
    const reponses = reponsesFinales(etat);
    if (reponses) onValider(reponses);
  };

  const contenu = (
    <View style={st.bloc}>
      {(surtitre !== undefined || afficherEtapes(etat)) && (
        <View style={st.tete}>
          {surtitre !== undefined && <Texte variante="surtitre">{surtitre}</Texte>}
          {afficherEtapes(etat) && (
            <Etapes total={questions.length} courante={etat.index + 1} legende={legendeQuestion(etat)} />
          )}
        </View>
      )}
      {code !== null && (
        <View style={st.code} accessible accessibilityLabel={`Programme : ${code}`}>
          <Texte style={st.texteCode}>{code}</Texte>
        </View>
      )}
      <Texte variante="titreCarte" accessibilityRole="header">
        {intitule}
      </Texte>
      <View style={st.choix} accessibilityRole="radiogroup">
        {question.choix.map((titre, c) => (
          <CarteChoix
            key={`${etat.index}-${c}`}
            titre={titre}
            selectionne={choixRetenu === c}
            desactive={desactive}
            onPress={() => setEtat((e) => choisir(e, c))}
          />
        ))}
      </View>
    </View>
  );

  const action = (
    <View style={st.action}>
      <BoutonPrincipal
        titre={titreAction(etat, titreValider)}
        desactive={!peutAvancer(etat) || Boolean(desactive && !occupe)}
        occupe={Boolean(derniere && occupe)}
        onPress={avancer}
      />
      {etat.index > 0 && (
        <LienAction titre="Question précédente" discret centre desactive={desactive} onPress={() => setEtat(precedente)} />
      )}
    </View>
  );

  if (disposition) return <>{disposition({ contenu, action })}</>;
  return (
    <View style={st.bloc}>
      {contenu}
      {action}
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xl },
    tete: { gap: ESPACE.s },
    choix: { gap: ESPACE.s },
    action: { gap: ESPACE.xxs },
    code: {
      backgroundColor: t.couleurs.surface,
      borderWidth: MESURES.trait,
      borderColor: t.couleurs.bord,
      borderRadius: t.rayons.champ,
      padding: ESPACE.m,
    },
    texteCode: { fontFamily: CHASSE_FIXE },
  });
