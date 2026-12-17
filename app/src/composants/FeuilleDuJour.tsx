import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { declarer } from '../actions';
import type { FeuilleDuJour as Contenu, LigneASavoir } from '../logique/accueil';
import type { Niveau, ReponseHumeur } from '../logique/humeur';
import { type QuestionOuverte, seanceAdaptee } from '../logique/rappels';
import { QuestionDuJour } from './Rappels';
import type { Parcours } from '../parcours';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';
import { BoutonPrincipal, BoutonSecondaire, ChampTexte, FeuilleBas, LienAction, Texte } from './ui';

/**
 * La feuille du jour (lot S, docs/spec-simplification.md, section 4), ouverte en touchant la
 * zone qui brille. Pour une séance : « C'est fait » (même action que l'ancien « J'ai avancé »,
 * avec la note facultative dépliée par « + Ce que je retiens ») et « Pas aujourd'hui » (rien
 * n'est écrit dans le parcours) ; sinon une seule action (épreuve, évaluation finale, bilan).
 * En bas, au plus deux lignes « à savoir », chacune avec son lien. Lot N : en tête, une
 * petite question restée sans réponse ; la séance peut être proposée en version allégée ou
 * courte selon le niveau d'humeur du jour (docs/spec-notifications.md, section 4.7).
 */
export function FeuilleDuJour({
  ouverte,
  fermer,
  contenu,
  aSavoir,
  fait,
  reporte,
  question = null,
  repondre,
  duree = null,
  niveau = 'normal',
  revisionsDues = false,
}: {
  ouverte: boolean;
  fermer: () => void;
  contenu: Contenu;
  aSavoir: LigneASavoir[];
  /** Appelé avec le parcours après une déclaration réussie. */
  fait: (p: Parcours) => void;
  reporte: () => void;
  /** Lot N : une petite question du jour restée sans réponse. */
  question?: QuestionOuverte | null;
  repondre?: (q: QuestionOuverte, r: ReponseHumeur) => void;
  /** Lot N : durée prévue de la séance du jour, adaptée selon le niveau d'humeur. */
  duree?: number | null;
  niveau?: Niveau;
  revisionsDues?: boolean;
}) {
  const router = useRouter();
  const st = useStyles(styles);
  const [note, setNote] = useState('');
  const [avecNote, setAvecNote] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  /** Lot N : « Séance normale » touché, la séance reprend sa durée prévue. */
  const [normale, setNormale] = useState(false);
  const adaptee = contenu.type === 'seance' && duree !== null ? seanceAdaptee(duree, niveau, normale, revisionsDues) : null;

  const aller = (route: string) => {
    fermer();
    router.push(route as never);
  };

  const declarerSeance = async () => {
    setOccupe(true);
    const r = await declarer(note, adaptee?.version ?? 'normale');
    setOccupe(false);
    if (r.erreur) {
      setErreur(r.erreur);
      return;
    }
    setNote('');
    setAvecNote(false);
    setErreur(null);
    if (r.parcours) fait(r.parcours);
  };

  return (
    <FeuilleBas ouverte={ouverte} onFermer={fermer}>
      {question && repondre && <QuestionDuJour question={question} repondre={(r) => repondre(question, r)} />}
      <View style={st.tete}>
        <Texte variante="surtitre">{adaptee?.surtitre ?? contenu.surtitre}</Texte>
        <Texte variante="titreCarte" accessibilityRole="header">
          {contenu.titre}
        </Texte>
        {contenu.type === 'action' && contenu.ligne && <Texte variante="secondaire">{contenu.ligne}</Texte>}
        {adaptee?.ligne && <Texte variante="secondaire">{adaptee.ligne}</Texte>}
        {adaptee?.lienNormale && (
          <View style={st.gauche}>
            <LienAction titre={adaptee.lienNormale} onPress={() => setNormale(true)} />
          </View>
        )}
        {contenu.type === 'seance' && contenu.url !== null && (
          <View style={st.gauche}>
            <LienAction titre="Ouvrir la ressource" navigation onPress={() => void Linking.openURL(contenu.url!)} />
          </View>
        )}
      </View>

      {contenu.type === 'seance' ? (
        <>
          {avecNote && (
            <ChampTexte
              libelle="Ce que je retiens (facultatif)"
              valeur={note}
              onChange={setNote}
              multiligne
              erreur={erreur ?? undefined}
            />
          )}
          {!avecNote && erreur && (
            <Texte variante="secondaire" couleur="alerte" accessibilityLiveRegion="polite">
              {erreur}
            </Texte>
          )}
          {contenu.peutDeclarer && <BoutonPrincipal titre="C’est fait" occupe={occupe} onPress={() => void declarerSeance()} />}
          <BoutonSecondaire titre="Pas aujourd’hui" onPress={reporte} />
          <View style={st.liens}>
            {!avecNote && contenu.peutDeclarer ? (
              <LienAction titre="+ Ce que je retiens" onPress={() => setAvecNote(true)} />
            ) : (
              <View />
            )}
            <LienAction titre="Je bloque" navigation onPress={() => aller('/bloque')} />
          </View>
        </>
      ) : (
        <BoutonPrincipal titre={contenu.bouton} onPress={() => aller(contenu.route)} />
      )}

      {aSavoir.length > 0 && (
        <View style={st.aSavoir}>
          {aSavoir.map((l) => (
            <View key={l.id} style={st.ligne}>
              <View style={[st.puce, l.puce === 'alerte' ? st.puceAlerte : st.puceLueur]} />
              <Texte variante="secondaire" couleur="texte" style={st.flexible}>
                {l.phrase}
              </Texte>
              <LienAction titre={l.lien} navigation onPress={() => aller(l.route)} />
            </View>
          ))}
        </View>
      )}
    </FeuilleBas>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    tete: { gap: ESPACE.xxs },
    gauche: { alignItems: 'flex-start' },
    liens: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
    aSavoir: { borderTopWidth: MESURES.trait, borderTopColor: t.couleurs.bord, paddingTop: ESPACE.xs },
    ligne: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.xs },
    flexible: { flex: 1 },
    puce: { width: MESURES.puceContexte, height: MESURES.puceContexte, borderRadius: MESURES.puceContexte / 2 },
    puceAlerte: { backgroundColor: t.couleurs.alerte },
    puceLueur: { backgroundColor: t.couleurs.lueur },
  });
