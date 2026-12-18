import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { lireUnParcours, ouvrir } from '../actions';
import { noterDansMemoire, retirerDeMemoire } from '../actionsMemoire';
import { EtatVide } from '../composants/EtatVide';
import { BoutonPrincipal, CarteOption, Chargement, ChampTexte, Entete, LienAction, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import {
  AIDES_GENRE,
  type EntreeChronologie,
  FILTRES,
  type FiltreChronologie,
  GENRES,
  type GenreNote,
  LIBELLES_GENRE,
  PHRASE_VIDE,
  TEXTE_MAX,
  chronologie,
  erreurTexte,
  genreDuParametre,
  libelleFiltre,
  messageErreurNote,
  parJour,
  resumeMemoire,
  toutesLesNotes,
} from '../logique/memoire';
import type { Parcours } from '../parcours';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';

/**
 * Ma mémoire (lot J4, docs/spec-memoire.md) : la chronologie du parcours, la plus récente en
 * premier (notes, jalons, compétences acquises, plans revus, évaluations), filtrable par genre
 * de note, et l'ajout d'une note à tout moment, hors séance.
 * `?ajout=<genre>` ouvre le formulaire avec ce genre choisi (depuis « Je bloque » :
 * « difficulte ») ; `?id=<parcours>` montre la mémoire d'un parcours terminé ou arrêté, sans
 * ajout ni retrait. Les notes restent sur le téléphone et ne sont jamais envoyées à l'IA.
 */
export default function Memoire() {
  const router = useRouter();
  const st = useStyles(styles);
  const params = useLocalSearchParams<{ ajout?: string; id?: string }>();
  const id = typeof params.id === 'string' && /^p\d{8}[a-z]+$/.test(params.id) ? params.id : null;
  const genreDemande = id ? null : genreDuParametre(params.ajout);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [filtre, setFiltre] = useState<FiltreChronologie>('tout');
  const [ajout, setAjout] = useState<GenreNote | null>(genreDemande);
  const [texte, setTexte] = useState('');
  const [erreur, setErreur] = useState<string | undefined>(undefined);
  const [occupe, setOccupe] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void (id ? lireUnParcours(id) : ouvrir()).then(setParcours);
    }, [id]),
  );

  if (parcours === undefined) return <Chargement />;
  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (parcours === null) {
    return (
      <Page entete={<Entete titre="Ma mémoire" onRetour={retour} />}>
        <EtatVide titre="Aucun parcours en cours" />
      </Page>
    );
  }

  const fermerAjout = () => {
    setAjout(null);
    setTexte('');
    setErreur(undefined);
  };

  if (ajout !== null) {
    const enregistrer = async () => {
      const e = erreurTexte(texte);
      if (e) return setErreur(messageErreurNote(e));
      setOccupe(true);
      const r = await noterDansMemoire(ajout, texte);
      setOccupe(false);
      if (r.erreur !== undefined) return setErreur(r.erreur);
      setParcours(r.parcours);
      setFiltre('tout');
      fermerAjout();
    };
    return (
      <Page
        entete={<Entete titre="Nouvelle note" onRetour={fermerAjout} />}
        pied={<BoutonPrincipal titre="Enregistrer" occupe={occupe} onPress={() => void enregistrer()} />}
      >
        <View style={st.bloc} accessibilityRole="radiogroup">
          <Texte variante="surtitre" accessibilityRole="header">
            Genre
          </Texte>
          {GENRES.map((g) => (
            <CarteOption
              key={g}
              titre={LIBELLES_GENRE[g]}
              effet={AIDES_GENRE[g]}
              compacte
              selectionne={ajout === g}
              onPress={() => setAjout(g)}
            />
          ))}
        </View>
        <ChampTexte
          libelle="Ta note"
          valeur={texte}
          onChange={(t) => {
            setTexte(t);
            setErreur(undefined);
          }}
          multiligne
          maxLength={TEXTE_MAX}
          erreur={erreur}
        />
        <Texte variante="secondaire">Elle reste sur ce téléphone et dans ta sauvegarde. Elle n’est jamais envoyée à l’IA.</Texte>
      </Page>
    );
  }

  const aujourdhui = jourDe(maintenant());
  const aucuneNote = toutesLesNotes(parcours).length === 0;
  const groupes = parJour(chronologie(parcours, filtre), aujourdhui);

  const retirer = (e: EntreeChronologie) => {
    if (!e.idNote) return;
    const idNote = e.idNote;
    Alert.alert(
      'Retirer cette note ?',
      e.texte,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Retirer',
          style: 'destructive',
          onPress: () => void retirerDeMemoire(idNote).then((r) => r.parcours && setParcours(r.parcours)),
        },
      ],
      { cancelable: true },
    );
  };

  const voirBilan = (competence: number) => {
    const route = `/bilan?competence=${competence}`;
    router.push(id ? `${route}&id=${id}` : route);
  };

  return (
    <Page
      entete={<Entete titre="Ma mémoire" onRetour={retour} />}
      pied={id ? undefined : <BoutonPrincipal titre="Ajouter une note" onPress={() => setAjout(genreDemande ?? 'retiens')} />}
    >
      <View style={st.bloc}>
        <Texte variante="titreCarte">{parcours.suivi.plan.objectif}</Texte>
        <Texte variante="secondaire">{resumeMemoire(parcours)}</Texte>
      </View>
      {aucuneNote && <Texte>{PHRASE_VIDE}</Texte>}

      <View style={st.filtres} accessibilityRole="radiogroup" accessibilityLabel="Montrer">
        {FILTRES.map((f) => (
          <View key={f} style={st.filtre}>
            <CarteOption titre={libelleFiltre(f)} compacte selectionne={filtre === f} onPress={() => setFiltre(f)} />
          </View>
        ))}
      </View>

      {groupes.length === 0 ? (
        <Texte couleur="texteDoux">Aucune note de ce genre pour l’instant.</Texte>
      ) : (
        groupes.map((g) => (
          <View key={g.jour} style={st.bloc}>
            <Texte variante="surtitre" accessibilityRole="header">
              {g.titre}
            </Texte>
            {g.entrees.map((e) => (
              <View key={e.cle} style={[st.entree, e.type === 'note' ? st.entreeNote : st.entreeEvenement]}>
                <Texte variante="secondaire" couleur={e.type === 'note' ? 'accent' : 'texteDoux'}>
                  {e.surtitre}
                </Texte>
                <Texte>{e.texte}</Texte>
                {e.detail && <Texte variante="secondaire">{e.detail}</Texte>}
                {e.competence !== null && (
                  <LienAction titre="Voir le bilan" navigation onPress={() => voirBilan(e.competence!)} />
                )}
                {e.idNote && !id && <LienAction titre="Retirer" discret onPress={() => retirer(e)} />}
              </View>
            ))}
          </View>
        ))
      )}
    </Page>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xs },
    filtres: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.xs },
    filtre: { flexGrow: 0 },
    entree: { gap: ESPACE.xxs, paddingVertical: ESPACE.s, paddingLeft: ESPACE.m, borderLeftWidth: MESURES.traitFort },
    entreeNote: { borderLeftColor: t.couleurs.accent },
    entreeEvenement: { borderLeftColor: t.couleurs.bord },
  });
