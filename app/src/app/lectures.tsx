import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { ouvrir, rangerLectures } from '../actions';
import { EtatVide } from '../composants/EtatVide';
import { BoutonSecondaire, Chargement, Entete, LienAction, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import { groupes, lecturesDe, lienVideo, ligneLecture, niveauActuel, TEXTES_LECTURES as T, texteACopier } from '../logique/lectures';
import type { Parcours } from '../parcours';
import { chercherLecturesEnLigne, creationDisponible } from '../planIA';
import { ESPACE, useStyles } from '../theme';

type Recherche = 'repos' | 'en_cours' | 'aucune';

/**
 * Lectures conseillées (lot R2, docs/spec-ressources-et-profil.md, section 5) : des livres,
 * vidéos et documentaires vérifiés, groupés par niveau Shu, Ha, Ri. Shuhari ne suit pas ce
 * que la personne lit : pas de case, pas de progression. `?competence=<index>` : seulement les
 * lectures de cette compétence (depuis « Je bloque »).
 */
export default function Lectures() {
  const router = useRouter();
  const st = useStyles(styles);
  const params = useLocalSearchParams<{ competence?: string }>();
  const competence = params.competence !== undefined && /^\d+$/.test(params.competence) ? Number(params.competence) : null;
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [copie, setCopie] = useState<string | null>(null);
  const [recherche, setRecherche] = useState<Recherche>('repos');

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (parcours === undefined) return <Chargement />;
  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const entete = <Entete titre={T.titre} onRetour={retour} />;

  if (parcours === null) {
    return (
      <Page entete={entete}>
        <EtatVide titre="Aucun parcours en cours" />
      </Page>
    );
  }

  const lectures = lecturesDe(parcours);
  const liste = groupes(lectures, niveauActuel(parcours, jourDe(maintenant())), competence);

  const copier = async (cle: string, texte: string) => {
    await Clipboard.setStringAsync(texte);
    setCopie(cle);
  };

  const chercher = async () => {
    setRecherche('en_cours');
    const l = await chercherLecturesEnLigne(parcours.suivi.plan);
    if (l && parcours.id) {
      const p = await rangerLectures(parcours.id, l);
      if (p) {
        setParcours(p);
        setRecherche('repos');
        return;
      }
    }
    setRecherche('aucune');
  };

  return (
    <Page entete={entete}>
      <Texte>{T.intro}</Texte>
      {competence !== null && <Texte variante="surtitre">{T.surCompetence}</Texte>}

      {liste.length === 0 ? (
        <View style={st.groupe}>
          <Texte couleur="texteDoux">{T.vide}</Texte>
          {competence === null && creationDisponible() && (
            <>
              {recherche === 'en_cours' && <Texte variante="secondaire">{T.recherche}</Texte>}
              {recherche === 'aucune' && <Texte variante="secondaire">{T.aucuneTrouvee}</Texte>}
              <BoutonSecondaire titre={T.chercher} desactive={recherche === 'en_cours'} onPress={() => void chercher()} />
            </>
          )}
          {competence !== null && <LienAction titre="Voir toutes les lectures" onPress={() => router.replace('/lectures')} navigation />}
        </View>
      ) : (
        liste.map((g) => (
          <View key={g.niveau} style={st.groupe}>
            <Texte variante="surtitre" accessibilityRole="header">
              {g.actuel ? `${g.titre} · ${T.tonNiveau}` : g.titre}
            </Texte>
            {g.lectures.map((l) => {
              const cle = `${g.niveau}-${l.titre}`;
              const video = lienVideo(l);
              return (
                <View key={cle} style={st.lecture}>
                  <Texte variante="titreCarte">{l.titre}</Texte>
                  <Texte variante="secondaire">{ligneLecture(l)}</Texte>
                  {video ? (
                    <LienAction titre={T.regarder} onPress={() => void Linking.openURL(video)} navigation />
                  ) : (
                    <LienAction titre={copie === cle ? T.copie : T.copier} onPress={() => void copier(cle, texteACopier(l))} />
                  )}
                </View>
              );
            })}
          </View>
        ))
      )}

      {liste.length > 0 && (
        <Texte variante="secondaire" style={st.note}>
          {T.verifie}
        </Texte>
      )}
      {competence !== null && liste.length > 0 && (
        <LienAction titre="Voir toutes les lectures" onPress={() => router.replace('/lectures')} navigation />
      )}
    </Page>
  );
}

const styles = () =>
  StyleSheet.create({
    groupe: { gap: ESPACE.s },
    lecture: { gap: ESPACE.xxs, paddingVertical: ESPACE.xs },
    note: { paddingTop: ESPACE.xs },
  });
