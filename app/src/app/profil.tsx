import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { lireResumes, retirerDuProfil } from '../actions';
import { Chargement, Entete, LienAction, Page, Texte } from '../composants/ui';
import { jourEnClair } from '../horloge';
import { confirmationRetrait, phraseRythme, type ResumeParcours, TEXTES_PROFIL as T } from '../logique/historique';
import { ESPACE, useStyles } from '../theme';

/**
 * « Ce que Shuhari sait de toi » (lot R4, docs/spec-ressources-et-profil.md, section 6.5) : les
 * compétences validées par parcours, le rythme tenu, la liste des parcours passés avec
 * « Retirer ce parcours du profil ». Seulement ce que l'application a mesuré.
 */
export default function Profil() {
  const router = useRouter();
  const st = useStyles(styles);
  const [resumes, setResumes] = useState<ResumeParcours[] | undefined>(undefined);

  const charger = useCallback(() => {
    void lireResumes().then(setResumes);
  }, []);
  useFocusEffect(charger);

  if (resumes === undefined) return <Chargement />;
  const retour = () => (router.canGoBack() ? router.back() : router.replace('/mes-parcours'));

  const acquis = resumes.filter((r) => r.competences.some((c) => c.validee));
  const avecRythme = resumes.filter((r) => r.seancesFaites > 0);
  const passes = resumes.filter((r) => r.issue !== 'en_cours');

  const retirer = (r: ResumeParcours) => {
    const c = confirmationRetrait(r.objectif);
    Alert.alert(
      c.titre,
      c.message,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: c.bouton, style: 'destructive', onPress: () => void retirerDuProfil(r.id).then(charger) },
      ],
      { cancelable: true },
    );
  };

  return (
    <Page entete={<Entete titre={T.titre} onRetour={retour} />}>
      <Texte>{T.intro}</Texte>

      <Section titre={T.acquis}>
        {acquis.length === 0 && <Texte variante="secondaire">{T.aucunAcquis}</Texte>}
        {acquis.map((r) => (
          <View key={r.id} style={st.bloc}>
            <Texte variante="titreCarte">{r.objectif}</Texte>
            {r.competences
              .filter((c) => c.validee)
              .map((c) => (
                <Texte key={c.titre} variante="secondaire">
                  {c.titre}
                </Texte>
              ))}
          </View>
        ))}
      </Section>

      {avecRythme.length > 0 && (
        <Section titre={T.rythme}>
          {avecRythme.map((r) => (
            <Texte key={r.id}>{phraseRythme(r)}</Texte>
          ))}
        </Section>
      )}

      <Section titre={T.parcours}>
        {passes.length === 0 && <Texte variante="secondaire">{T.aucunParcours}</Texte>}
        {passes.map((r) => (
          <View key={r.id} style={st.bloc}>
            <Texte variante="titreCarte">{r.objectif}</Texte>
            <Texte variante="secondaire">
              {r.issue === 'termine' ? 'Terminé' : 'Arrêté'}
              {r.fin ? ` le ${jourEnClair(r.fin)}` : ''}
              {r.niveauDeclare ? ` · niveau déclaré : ${r.niveauDeclare}` : ''}
            </Texte>
            <LienAction titre={T.retirer} discret onPress={() => retirer(r)} />
          </View>
        ))}
      </Section>

      <Texte variante="secondaire">{T.jamais}</Texte>
    </Page>
  );
}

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

const styles = () =>
  StyleSheet.create({
    section: { gap: ESPACE.s },
    bloc: { gap: ESPACE.xxs, paddingVertical: ESPACE.xs },
  });
