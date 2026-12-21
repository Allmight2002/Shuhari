import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { jourDe, mesuresCompletes, type ReponseEpreuve } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { BlocCompagnon } from '../composants/BlocCompagnon';
import { Quiz } from '../composants/Quiz';
import { SaisieMesures } from '../composants/SaisieMesures';
import {
  BoutonPrincipal,
  CarteContexte,
  CarteOption,
  CartePrincipale,
  ChampTexte,
  Chargement,
  Entete,
  LienAction,
  Page,
  Texte,
} from '../composants/ui';
import { maintenant } from '../horloge';
import { type BilanEpreuve, epreuveDuJour, lireSaisies, transformationEpreuve } from '../logique/epreuve';
import { resultatEpreuve, surtitreEpreuve } from '../logique/quiz';
import type { Parcours } from '../parcours';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';

/**
 * Épreuve du jalon (lots A1 et V4a, section 10.4) : quiz (une question par écran, Quiz.tsx),
 * sortie de programme recopiée, ou auto-évaluation face au critère. La tentative est
 * enregistrée par modifier() ; le résultat s'affiche ensuite, avec un seul bouton.
 */
export default function EpreuveEcran() {
  const router = useRouter();
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [bilan, setBilan] = useState<BilanEpreuve | null>(null);
  const [sortie, setSortie] = useState('');
  const [auto, setAuto] = useState<boolean | null>(null);
  const [saisies, setSaisies] = useState<Record<string, string>>({});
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
  const entete = <Entete titre="Épreuve" onRetour={retour} />;

  if (parcours === undefined) return <Chargement />;

  const e = parcours ? epreuveDuJour(parcours, jourDe(maintenant())) : null;

  const envoyer = async (reponse: ReponseEpreuve) => {
    if (!e || envoi) return;
    setEnvoi(true);
    setErreur(null);
    let recu = null as BilanEpreuve | null;
    try {
      const r = await modifier(
        transformationEpreuve(reponse, e.tentative, (b) => {
          recu = b;
        }),
      );
      if (r.parcours) setParcours(r.parcours);
      if (r.erreur) setErreur(r.erreur);
      else if (recu) {
        setBilan(recu);
        setSortie('');
        setAuto(null);
        setSaisies({});
      }
    } catch {
      setErreur('La tentative n’a pas pu être enregistrée. Réessaie.');
    } finally {
      setEnvoi(false);
    }
  };

  // État d'erreur (section 11) : la phrase de la logique, et de quoi recharger l'épreuve.
  const carteErreur = erreur && (
    <CarteContexte
      surtitre="Rien n’a été noté"
      puce="alerte"
      phrase={erreur}
      lien={{ titre: 'Recharger l’épreuve', navigation: false, onPress: () => void charger().then(() => setErreur(null)) }}
    />
  );

  if (bilan) {
    const r = resultatEpreuve(bilan, e !== null);
    return (
      <Page
        entete={entete}
        pied={<BoutonPrincipal titre={r.action.titre} onPress={r.action.type === 'nouvelle' ? () => setBilan(null) : retour} />}
      >
        <BlocCompagnon parcours={parcours} titre={r.titre} phrase={r.phrase}>
          {bilan.mesures && (
            <CartePrincipale>
              <Texte variante="surtitre">Tes résultats</Texte>
              {bilan.mesures.map((l) => (
                <Texte key={l}>{l}</Texte>
              ))}
            </CartePrincipale>
          )}
          {(r.score !== null || r.notions.length > 0) && (
            <CartePrincipale>
              {r.score !== null && <Texte variante="titreCarte">{r.score}</Texte>}
              {r.notions.length > 0 && (
                <View style={st.liste}>
                  <Texte variante="surtitre">À revoir</Texte>
                  {r.notions.map((n) => (
                    <View key={n} style={st.ligne}>
                      <View style={st.puce} />
                      <Texte style={st.flexible}>{n}</Texte>
                    </View>
                  ))}
                </View>
              )}
            </CartePrincipale>
          )}
          <Texte variante="secondaire" centre>
            {r.suite}
          </Texte>
        </BlocCompagnon>
      </Page>
    );
  }

  if (!e) {
    return (
      <Page entete={entete}>
        <BlocCompagnon
          parcours={parcours}
          phrase={parcours ? 'Aucune épreuve n’est à passer pour l’instant.' : 'Aucun parcours en cours.'}
        >
          <LienAction titre="Retour à Aujourd’hui" navigation centre onPress={retour} />
        </BlocCompagnon>
      </Page>
    );
  }

  if (e.forme === 'quiz') {
    return (
      <Quiz
        key={`${e.etape}-${e.tentative}`}
        surtitre={surtitreEpreuve(e)}
        questions={e.questions}
        desactive={envoi}
        occupe={envoi}
        onValider={(reponses) => void envoyer({ type: 'quiz', reponses })}
        disposition={({ contenu, action }) => (
          <Page entete={entete} pied={action}>
            {contenu}
            {carteErreur}
          </Page>
        )}
      />
    );
  }

  const valeurs = lireSaisies(saisies);
  const valider =
    e.forme === 'mesures'
      ? {
          possible: mesuresCompletes(e.mesures.map((m) => m.nom), valeurs),
          reponse: { type: 'mesures', valeurs } as ReponseEpreuve,
        }
      : e.forme === 'sortie'
        ? { possible: sortie.trim() !== '', reponse: { type: 'sortie', sortie } as ReponseEpreuve }
        : { possible: auto !== null, reponse: { type: 'auto', reussie: auto === true } as ReponseEpreuve };

  return (
    <Page
      entete={entete}
      pied={
        <BoutonPrincipal
          titre="Valider"
          desactive={!valider.possible}
          occupe={envoi}
          onPress={() => {
            if (valider.possible) void envoyer(valider.reponse);
          }}
        />
      }
    >
      <View style={st.tete}>
        <Texte variante="surtitre">{surtitreEpreuve(e)}</Texte>
        <Texte variante="titreCarte" accessibilityRole="header">
          {e.titre}
        </Texte>
      </View>
      <CartePrincipale>
        <Texte>{e.consigne}</Texte>
        <Texte variante="secondaire">Critère : {e.critere}</Texte>
      </CartePrincipale>

      {e.forme === 'sortie' && (
        <ChampTexte
          libelle="Sortie de ton programme"
          valeur={sortie}
          onChange={setSortie}
          placeholder="Colle ici la sortie de ton programme"
          autoCapitalize="none"
          autoCorrect={false}
          multiligne
          chasseFixe
          editable={!envoi}
        />
      )}

      {e.forme === 'mesures' && (
        <SaisieMesures
          mesures={e.mesures}
          saisies={saisies}
          onChange={(nom, texte) => setSaisies((x) => ({ ...x, [nom]: texte }))}
          editable={!envoi}
        />
      )}

      {e.forme === 'auto' && (
        <View style={st.options} accessibilityRole="radiogroup">
          <Texte variante="secondaire">Compare ta réalisation au critère, puis réponds honnêtement.</Texte>
          <CarteOption titre="Critère atteint" selectionne={auto === true} desactive={envoi} onPress={() => setAuto(true)} />
          <CarteOption
            titre="Pas encore atteint"
            selectionne={auto === false}
            desactive={envoi}
            onPress={() => setAuto(false)}
          />
        </View>
      )}

      {carteErreur}
    </Page>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    tete: { gap: ESPACE.xs },
    options: { gap: ESPACE.s },
    liste: { gap: ESPACE.xs },
    ligne: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
    puce: {
      width: MESURES.pucePastille,
      height: MESURES.pucePastille,
      borderRadius: MESURES.pucePastille / 2,
      backgroundColor: t.couleurs.lueur,
    },
    flexible: { flex: 1 },
  });
