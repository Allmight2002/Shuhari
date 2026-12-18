import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { ajouterUneRessource, retirerUneRessource } from '../actionsRessources';
import { lireUnParcours, ouvrir } from '../actions';
import { EtatVide } from '../composants/EtatVide';
import { BoutonPrincipal, CarteOption, Chargement, ChampTexte, Entete, LienAction, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import {
  GENRES_RESSOURCE,
  type GenreRessource,
  LIBELLES_GENRE_RESSOURCE,
  LIEN_MAX,
  NOTE_MAX,
  type RessourcePerso,
  TEXTES_RESSOURCES as T,
  TITRE_MAX,
  champDeLErreur,
  type ChampErreur,
  competenceDuParametre,
  competenceEnCours,
  erreurSaisie,
  groupesRessources,
  lienOuvrable,
  ligneRessource,
  messageErreurRessource,
  resumeRessources,
} from '../logique/ressources';
import type { Parcours } from '../parcours';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';

/**
 * Mes ressources (lot J8, docs/spec-mes-ressources.md) : les ressources que la personne choisit,
 * rangées par compétence de son plan, plus « Tout le parcours ». Ajout, ouverture du lien
 * (http ou https seulement), retrait. Shuhari ne suit pas ce qui en est fait.
 * `?competence=<index>` : seulement cette compétence (depuis le bilan) ; `?ajout=1` ouvre le
 * formulaire, sur cette compétence si elle est donnée ; `?id=<parcours>` montre les ressources
 * d'un parcours terminé ou arrêté, en lecture seule.
 */
export default function Ressources() {
  const router = useRouter();
  const st = useStyles(styles);
  const params = useLocalSearchParams<{ competence?: string; ajout?: string; id?: string }>();
  const id = typeof params.id === 'string' && /^p\d{8}[a-z]+$/.test(params.id) ? params.id : null;
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [ajout, setAjout] = useState(!id && params.ajout === '1');
  const [competence, setCompetence] = useState<number | null | undefined>(undefined);
  const [genre, setGenre] = useState<GenreRessource>('cours');
  const [titre, setTitre] = useState('');
  const [lien, setLien] = useState('');
  const [note, setNote] = useState('');
  const [erreur, setErreur] = useState<{ champ: ChampErreur; message: string } | undefined>(undefined);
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
      <Page entete={<Entete titre={T.titre} onRetour={retour} />}>
        <EtatVide titre="Aucun parcours en cours" />
      </Page>
    );
  }

  const competences = parcours.suivi.plan.competences;
  const filtre = competenceDuParametre(params.competence, competences.length);
  const enCours = competenceEnCours(parcours, maintenant());
  // La compétence du formulaire : celle choisie, sinon celle du lien, sinon celle en cours.
  const choisie = competence !== undefined ? competence : filtre !== undefined ? filtre : enCours;

  const fermerAjout = () => {
    setAjout(false);
    setCompetence(undefined);
    setGenre('cours');
    setTitre('');
    setLien('');
    setNote('');
    setErreur(undefined);
  };

  if (ajout) {
    const saisie = { competence: choisie, genre, titre, lien, note };
    const enregistrer = async () => {
      const e = erreurSaisie(saisie, competences.length);
      if (e) return setErreur({ champ: champDeLErreur(e), message: messageErreurRessource(e) });
      setOccupe(true);
      const r = await ajouterUneRessource(saisie);
      setOccupe(false);
      if (r.erreur !== undefined) return setErreur({ champ: 'titre', message: r.erreur });
      setParcours(r.parcours);
      fermerAjout();
    };
    const changer = (f: (t: string) => void) => (t: string) => {
      f(t);
      setErreur(undefined);
    };
    return (
      <Page
        entete={<Entete titre={T.nouvelle} onRetour={fermerAjout} />}
        pied={<BoutonPrincipal titre="Enregistrer" occupe={occupe} onPress={() => void enregistrer()} />}
      >
        <ChampTexte
          libelle="Nom"
          valeur={titre}
          onChange={changer(setTitre)}
          maxLength={TITRE_MAX}
          erreur={erreur?.champ === 'titre' ? erreur.message : undefined}
        />
        <ChampTexte
          libelle="Adresse (facultatif)"
          valeur={lien}
          onChange={changer(setLien)}
          maxLength={LIEN_MAX}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          erreur={erreur?.champ === 'lien' ? erreur.message : undefined}
        />
        <ChampTexte
          libelle="Note (facultatif)"
          valeur={note}
          onChange={changer(setNote)}
          multiligne
          maxLength={NOTE_MAX}
          erreur={erreur?.champ === 'note' ? erreur.message : undefined}
        />
        <View style={st.bloc} accessibilityRole="radiogroup">
          <Texte variante="surtitre" accessibilityRole="header">
            Genre
          </Texte>
          <View style={st.options}>
            {GENRES_RESSOURCE.map((g) => (
              <View key={g} style={st.option}>
                <CarteOption titre={LIBELLES_GENRE_RESSOURCE[g]} compacte selectionne={genre === g} onPress={() => setGenre(g)} />
              </View>
            ))}
          </View>
        </View>
        <View style={st.bloc} accessibilityRole="radiogroup">
          <Texte variante="surtitre" accessibilityRole="header">
            Pour
          </Texte>
          {competences.map((c, i) => (
            <CarteOption
              key={i}
              titre={c.titre}
              effet={i === enCours ? T.enCours : undefined}
              compacte
              selectionne={choisie === i}
              onPress={() => setCompetence(i)}
            />
          ))}
          <CarteOption titre={T.toutLeParcours} compacte selectionne={choisie === null} onPress={() => setCompetence(null)} />
        </View>
        <Texte variante="secondaire">{T.confidentialite}</Texte>
      </Page>
    );
  }

  const groupes = groupesRessources(parcours, enCours, filtre);

  const retirer = (r: RessourcePerso) => {
    Alert.alert(
      'Retirer cette ressource ?',
      r.titre,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: T.retirer,
          style: 'destructive',
          onPress: () => void retirerUneRessource(r.id).then((x) => x.parcours && setParcours(x.parcours)),
        },
      ],
      { cancelable: true },
    );
  };

  return (
    <Page
      entete={<Entete titre={T.titre} onRetour={retour} />}
      pied={id ? undefined : <BoutonPrincipal titre={T.ajouter} onPress={() => setAjout(true)} />}
    >
      <View style={st.bloc}>
        <Texte>{T.intro}</Texte>
        <Texte variante="secondaire">{resumeRessources(parcours)}</Texte>
      </View>

      {groupes.map((g) => (
        <View key={g.competence ?? 'tout'} style={st.bloc}>
          <Texte variante="surtitre" accessibilityRole="header">
            {g.enCours ? `${g.titre} · ${T.enCours}` : g.titre}
          </Texte>
          {g.ressources.length === 0 ? (
            <Texte couleur="texteDoux">{T.videCompetence}</Texte>
          ) : (
            g.ressources.map((r) => (
              <View key={r.id} style={st.ressource}>
                <Texte variante="titreCarte">{r.titre}</Texte>
                <Texte variante="secondaire">{ligneRessource(r)}</Texte>
                {lienOuvrable(r.lien) && (
                  <LienAction titre={T.ouvrir} navigation onPress={() => void Linking.openURL(r.lien!).catch(() => undefined)} />
                )}
                {!id && <LienAction titre={T.retirer} discret onPress={() => retirer(r)} />}
              </View>
            ))
          )}
        </View>
      ))}

      {filtre !== undefined && (
        <LienAction titre={T.voirToutes} navigation onPress={() => router.replace(id ? `/ressources?id=${id}` : '/ressources')} />
      )}
    </Page>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xs },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.xs },
    option: { flexGrow: 0 },
    ressource: {
      gap: ESPACE.xxs,
      paddingVertical: ESPACE.s,
      paddingLeft: ESPACE.m,
      borderLeftWidth: MESURES.traitFort,
      borderLeftColor: t.couleurs.accent,
    },
  });
