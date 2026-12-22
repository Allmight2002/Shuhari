import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { declarer } from '../actions';
import { lireSaisies } from '../logique/epreuve';
import type { FeuilleDuJour as Contenu, LigneASavoir } from '../logique/accueil';
import type { Niveau, ReponseHumeur } from '../logique/humeur';
import { type QuestionOuverte, seanceAdaptee } from '../logique/rappels';
import { QuestionDuJour } from './Rappels';
import type { Parcours } from '../parcours';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';
import { BoutonPrincipal, BoutonSecondaire, ChampTexte, Compteur, FeuilleBas, LienAction, Texte } from './ui';
import { libelleDeclaration } from '../logique/accueil';
import { SaisieMesures } from './SaisieMesures';

/**
 * La feuille du jour (lot S, docs/spec-simplification.md, section 4), ouverte en touchant la
 * zone qui brille. Pour une séance : « C'est fait » (même action que l'ancien « J'ai avancé »,
 * avec la note facultative dépliée par « + Ce que je retiens ») et « Pas aujourd'hui » (rien
 * n'est écrit dans le parcours) ; sinon une seule action (épreuve, évaluation finale, bilan).
 * En bas, au plus deux lignes « à savoir », chacune avec son lien. Lot N : en tête, une
 * petite question restée sans réponse ; la séance peut être proposée en version allégée ou
 * courte selon le niveau d'humeur du jour (docs/spec-notifications.md, section 4.7).
 * Lot J2 : « J'en ai fait plusieurs » ouvre un compteur pour noter 2 ou 3 séances d'un coup,
 * sans dépasser l'épreuve de l'étape.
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
  /** Lot J2 : « J'en ai fait plusieurs » touché, et le nombre choisi. */
  const [plusieurs, setPlusieurs] = useState(false);
  const [nombre, setNombre] = useState(2);
  /** Test de départ d'un entraînement : ce qui est tapé dans les champs. */
  const [saisies, setSaisies] = useState<Record<string, string>>({});
  const { height } = useWindowDimensions();
  const exercices = contenu.type === 'seance' ? contenu.exercices : undefined;
  const mesuresDepart = contenu.type === 'seance' ? contenu.mesuresDepart : undefined;
  const declarables = contenu.type === 'seance' ? contenu.declarables : 0;
  const combien = plusieurs && declarables >= 2 ? Math.min(nombre, declarables) : 1;
  const adaptee = contenu.type === 'seance' && duree !== null ? seanceAdaptee(duree, niveau, normale, revisionsDues) : null;

  const aller = (route: string) => {
    fermer();
    router.push(route as never);
  };

  const declarerSeance = async () => {
    setOccupe(true);
    const mesures = mesuresDepart ? lireSaisies(saisies) : undefined;
    const r = await declarer(note, adaptee?.version ?? 'normale', combien, mesures);
    setOccupe(false);
    if (r.erreur) {
      setErreur(r.erreur);
      return;
    }
    setNote('');
    setAvecNote(false);
    setErreur(null);
    setNormale(false);
    setPlusieurs(false);
    setNombre(2);
    setSaisies({});
    if (r.parcours) fait(r.parcours);
  };

  return (
    <FeuilleBas ouverte={ouverte} onFermer={fermer} poigneeSeule={exercices !== undefined || mesuresDepart !== undefined}>
      {question && repondre && <QuestionDuJour question={question} repondre={(r) => repondre(question, r)} />}
      <View style={st.tete}>
        <Texte variante="surtitre">{adaptee?.surtitre ?? contenu.surtitre}</Texte>
        <Texte variante="titreCarte" accessibilityRole="header">
          {contenu.titre}
        </Texte>
        {contenu.type === 'action' && contenu.ligne && <Texte variante="secondaire">{contenu.ligne}</Texte>}
        {contenu.type === 'seance' && contenu.repere && <Texte variante="secondaire">{contenu.repere}</Texte>}
        {adaptee?.ligne && <Texte variante="secondaire">{adaptee.ligne}</Texte>}
        {adaptee?.lienNormale && (
          <View style={st.gauche}>
            <LienAction titre={adaptee.lienNormale} onPress={() => setNormale(true)} />
          </View>
        )}
      </View>

      {exercices && (
        <ScrollView style={{ maxHeight: height * 0.4 }} contentContainerStyle={st.exercices}>
          {exercices.map((x, i) => (
            <View key={`${i}-${x.nom}`} style={st.exercice} accessible>
              <View style={st.flexible}>
                <Texte>{x.nom}</Texte>
                {x.detail !== '' && <Texte variante="secondaire">{x.detail}</Texte>}
                {x.avant !== null && <Texte variante="secondaire">La semaine dernière : {x.avant}</Texte>}
              </View>
              <Texte variante="titreCarte" couleur="accent">
                {x.quantite}
              </Texte>
            </View>
          ))}
        </ScrollView>
      )}

      {mesuresDepart && (
        <ScrollView style={{ maxHeight: height * 0.4 }} keyboardShouldPersistTaps="handled">
          <View style={st.plusieurs}>
            <Texte variante="secondaire">Fais le maximum à chaque mesure et note-le : tes séries partiront de là.</Texte>
          </View>
          <SaisieMesures
            mesures={mesuresDepart}
            saisies={saisies}
            onChange={(nom, texte) => setSaisies((x) => ({ ...x, [nom]: texte }))}
          />
        </ScrollView>
      )}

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
          {plusieurs && declarables >= 2 && (
            <View style={st.plusieurs}>
              <Texte variante="secondaire">Séances faites depuis la dernière fois que tu l’as noté</Texte>
              <Compteur
                valeur={combien}
                min={1}
                max={declarables}
                onChange={setNombre}
                format={(v) => (v === 1 ? '1 séance' : `${v} séances`)}
                libelleMoins="Une séance de moins"
                libellePlus="Une séance de plus"
              />
            </View>
          )}
          {contenu.peutDeclarer && (
            <BoutonPrincipal titre={libelleDeclaration(combien)} occupe={occupe} onPress={() => void declarerSeance()} />
          )}
          <BoutonSecondaire titre="Pas aujourd’hui" onPress={reporte} />
          <View style={st.liens}>
            {!avecNote && contenu.peutDeclarer ? (
              <LienAction titre="+ Ce que je retiens" onPress={() => setAvecNote(true)} />
            ) : (
              <View />
            )}
            {!plusieurs && declarables >= 2 && <LienAction titre="J’en ai fait plusieurs" onPress={() => setPlusieurs(true)} />}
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
    plusieurs: { gap: ESPACE.xxs, alignItems: 'center' },
    exercices: { gap: ESPACE.s },
    exercice: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s },
    liens: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
    aSavoir: { borderTopWidth: MESURES.trait, borderTopColor: t.couleurs.bord, paddingTop: ESPACE.xs },
    ligne: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.xs },
    flexible: { flex: 1 },
    puce: { width: MESURES.puceContexte, height: MESURES.puceContexte, borderRadius: MESURES.puceContexte / 2 },
    puceAlerte: { backgroundColor: t.couleurs.alerte },
    puceLueur: { backgroundColor: t.couleurs.lueur },
  });
