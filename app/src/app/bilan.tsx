import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { lireUnParcours, ouvrir } from '../actions';
import { FigureCompagnon } from '../composants/Compagnon';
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
import { compagnonDe } from '../compagnon-choisi';
import { maintenant } from '../horloge';
import { enTeteParcours } from '../logique/accueil';
import { bilanCompetence, bilanFinal, lireCible, raisonBilanFinalIndisponible, routeBilan as routeDuBilan } from '../logique/bilan';
import {
  type LigneCompetence,
  type ResumeFinal,
  type Section,
  sectionsBilanCompetence,
  sectionsBilanFinal,
  vueBilans,
} from '../logique/carteEtBilans';
import { etatCompagnon } from '../logique/compagnon';
import { evaluationAPasser, routeEvaluation } from '../logique/evaluation';
import { capacitesEnCours, sectionNotes } from '../logique/memoire';
import { sectionRessources } from '../logique/ressources';
import { type Parcours, vueDuJour } from '../parcours';
import { ESPACE, MESURES, OPACITES, type Theme, useStyles } from '../theme';

/** Taille de la figure du compagnon dans la carte « Où tu en es ». */
const FIGURE = 56;
/** Lot U2 (section 6.4) : la nouvelle image du compagnon, en grand, quand le palier change. */
const FIGURE_CHANGEMENT = 132;

/**
 * Mon parcours (lots A7, V4d et S ; docs/spec-simplification.md, section 7), ouvert depuis le
 * menu. Sans paramètre : en tête le bilan final quand le parcours est terminé, sinon la figure
 * du compagnon, deux lignes (séances, arrivée prévue) et son message ; puis la liste des
 * compétences, une ligne chacune.
 * `?competence=<index>` : le bilan d'une compétence ; `?final=1` : le bilan final complet,
 * tous deux avec un en-tête et un retour vers la liste. Cet écran n'écrit rien.
 */
export default function EcranBilans() {
  const router = useRouter();
  const params = useLocalSearchParams<{ competence?: string; final?: string; id?: string }>();
  const cible = lireCible(params);
  // Lot R3 : « Voir le bilan » d'un parcours terminé ou arrêté, depuis « Mes parcours ».
  const id = typeof params.id === 'string' && /^p\d{8}[a-z]+$/.test(params.id) ? params.id : null;
  const routeBilan = (c: Parameters<typeof routeDuBilan>[0]) => {
    const r = routeDuBilan(c);
    return id ? `${r}${r.includes('?') ? '&' : '?'}id=${id}` : r;
  };
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      void (id ? lireUnParcours(id) : ouvrir()).then(setParcours);
    }, [id]),
  );

  if (parcours === undefined) return <Chargement />;

  if (parcours === null) {
    return (
      <Page>
        <Texte variante="titreEcran" accessibilityRole="header">
          Mon parcours
        </Texte>
        <Texte>Aucun parcours en cours.</Texte>
      </Page>
    );
  }

  const aujourdhui = jourDe(maintenant());
  const retour = () => router.replace(routeBilan({ type: 'liste' }));

  if (cible.type === 'competence') {
    const b = bilanCompetence(parcours, cible.index, aujourdhui);
    return (
      <Page
        entete={<Entete titre="Bilan de compétence" onRetour={retour} />}
        pied={
          b?.derniere ? (
            <BoutonPrincipal titre="Voir le bilan final" onPress={() => router.push(routeBilan({ type: 'final' }))} />
          ) : undefined
        }
      >
        {b ? (
          <>
            <Tete titre={b.competence} phrase={b.texte} />
            {b.changement && (
              <View style={st.changement}>
                <FigureCompagnon
                  palier={b.changement.palier}
                  registre="personnage"
                  compagnon={compagnonDe(parcours)}
                  taille={FIGURE_CHANGEMENT}
                />
                <Texte centre>{b.changement.phrase}</Texte>
              </View>
            )}
            <Sections sections={sectionsBilanCompetence(b, aujourdhui)} />
            {/* Lot J4 : les notes de Ma mémoire rattachées à cette compétence. */}
            {(() => {
              const notes = sectionNotes(parcours, cible.index);
              return notes ? <Sections sections={[notes]} /> : null;
            })()}
            {/* Lot J8 : les ressources que la personne a rangées sous cette compétence. */}
            {(() => {
              const r = sectionRessources(parcours, cible.index);
              if (!r) return null;
              const route = `/ressources?competence=${cible.index}`;
              return (
                <>
                  <Sections sections={[r]} />
                  <LienAction titre="Mes ressources" navigation onPress={() => router.push(id ? `${route}&id=${id}` : route)} />
                </>
              );
            })()}
          </>
        ) : (
          <Texte>Ce bilan sera disponible quand toutes les étapes de la compétence seront validées.</Texte>
        )}
      </Page>
    );
  }

  if (cible.type === 'final') {
    const b = bilanFinal(parcours, aujourdhui);
    const finale = evaluationAPasser(parcours, 'finale', aujourdhui) !== null;
    return (
      <Page entete={<Entete titre="Bilan final" onRetour={retour} />}>
        {finale && !id && <EvaluationFinale ouvrir={() => router.push(routeEvaluation('finale'))} />}
        {b ? (
          <>
            <Tete titre={b.objectif} />
            <Sections sections={sectionsBilanFinal(b, aujourdhui)} />
          </>
        ) : (
          <Texte>{raisonBilanFinalIndisponible(parcours, aujourdhui)}</Texte>
        )}
      </Page>
    );
  }

  const v = vueBilans(parcours, aujourdhui);
  const compagnon = etatCompagnon(parcours, aujourdhui);
  const tete = enTeteParcours(vueDuJour(parcours, aujourdhui), aujourdhui);
  return (
    <Page entete={<Entete titre="Mon parcours" onRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
      {v.evaluationFinale && !id && <EvaluationFinale ouvrir={() => router.push(routeEvaluation('finale'))} />}
      {v.final && <CarteFinal resume={v.final} ouvrir={() => router.push(routeBilan({ type: 'final' }))} />}
      {v.ouEnEs && (
        <CarteOuEnEs
          lignes={tete.lignes}
          message={v.ouEnEs.message}
          figure={<FigureCompagnon palier={compagnon.palier} registre={compagnon.registre} compagnon={compagnon.compagnon} taille={FIGURE} />}
        />
      )}
      <Competences
        lignes={v.competences}
        ouvrir={(index) => router.push(routeBilan({ type: 'competence', index }))}
      />
      {/* Lot J4 : ce que la compétence en cours doit permettre de faire. */}
      {(() => {
        const c = capacitesEnCours(parcours, aujourdhui);
        return c ? <Sections sections={[{ titre: `À la fin de « ${c.competence} »`, lignes: c.capacites }]} /> : null;
      })()}
      <LienAction titre="Ma mémoire du parcours" navigation onPress={() => router.push(id ? `/memoire?id=${id}` : '/memoire')} />
      {/* Lot J8 */}
      <LienAction titre="Mes ressources" navigation onPress={() => router.push(id ? `/ressources?id=${id}` : '/ressources')} />
      {v.raisonFinal && (
        <View style={st.bloc}>
          <Texte variante="surtitre">Bilan final</Texte>
          <Texte variante="secondaire">{v.raisonFinal}</Texte>
        </View>
      )}
    </Page>
  );
}

/** En tête de Mon parcours (lot S, section 7) : la figure, deux lignes au plus, puis le message du compagnon. */
function CarteOuEnEs({ lignes, message, figure }: { lignes: string[]; message: string | null; figure: ReactNode }) {
  const st = useStyles(styles);
  return (
    <CartePrincipale>
      <View style={st.ligne}>
        {figure}
        <View style={[st.bloc, st.flexible]}>
          {lignes.map((l) => (
            <Texte key={l} couleur="texte">
              {l}
            </Texte>
          ))}
        </View>
      </View>
      {message && <Texte variante="secondaire">« {message} »</Texte>}
    </CartePrincipale>
  );
}

/** Le bilan final en tête de Mon parcours, quand le parcours est terminé. */
function CarteFinal({ resume, ouvrir }: { resume: ResumeFinal; ouvrir: () => void }) {
  const st = useStyles(styles);
  return (
    <CartePrincipale>
      <View style={st.bloc}>
        <Texte variante="surtitre">{resume.surtitre}</Texte>
        <Texte variante="titreCarte">{resume.titre}</Texte>
      </View>
      <View style={st.bloc}>
        {resume.lignes.map((l) => (
          <Texte key={l} variante="secondaire" couleur="texte">
            {l}
          </Texte>
        ))}
      </View>
      <LienAction titre="Voir le bilan complet" navigation onPress={ouvrir} />
    </CartePrincipale>
  );
}

/** L'évaluation finale, à passer pour compléter le bilan final. */
function EvaluationFinale({ ouvrir }: { ouvrir: () => void }) {
  return (
    <CarteContexte
      surtitre="Évaluation finale"
      puce="lueur"
      phrase="Elle complète ton bilan avec la comparaison depuis le départ."
      lien={{ titre: 'Passer l’évaluation', onPress: ouvrir }}
    />
  );
}

/** Les compétences du plan, une ligne chacune ; une compétence acquise ouvre son bilan. */
function Competences({ lignes, ouvrir }: { lignes: LigneCompetence[]; ouvrir: (index: number) => void }) {
  const st = useStyles(styles);
  return (
    <View style={st.bloc}>
      <Texte variante="surtitre" accessibilityRole="header">
        Compétences
      </Texte>
      <View>
        {lignes.map((l, i) => {
          const contenu = (
            <>
              <View style={[st.puce, l.etat === 'acquise' ? st.puceAcquise : st.puceAutre]} />
              <View style={st.flexible}>
                <Texte>{l.titre}</Texte>
                <Texte variante="secondaire" couleur={l.ouvrable ? 'accent' : 'texteDoux'}>
                  {l.etiquette}
                </Texte>
              </View>
            </>
          );
          const style = [st.competence, i < lignes.length - 1 && st.separateur];
          return l.ouvrable ? (
            <Pressable
              key={l.index}
              accessibilityRole="button"
              accessibilityLabel={l.libelle}
              onPress={() => ouvrir(l.index)}
              style={({ pressed }) => [...style, pressed && st.presse]}
            >
              {contenu}
            </Pressable>
          ) : (
            <View key={l.index} accessible accessibilityLabel={l.libelle} style={style}>
              {contenu}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Titre d'un bilan détaillé, et sa phrase d'ouverture. */
function Tete({ titre, phrase }: { titre: string; phrase?: string }) {
  const st = useStyles(styles);
  return (
    <View style={st.bloc}>
      <Texte variante="titreEcran" accessibilityRole="header">
        {titre}
      </Texte>
      {phrase && <Texte>{phrase}</Texte>}
    </View>
  );
}

/** Sections d'un bilan détaillé : un surtitre, une idée par ligne. */
function Sections({ sections }: { sections: Section[] }) {
  const st = useStyles(styles);
  return (
    <>
      {sections.map((s) => (
        <View key={s.titre} style={st.bloc}>
          <Texte variante="surtitre" accessibilityRole="header">
            {s.titre}
          </Texte>
          {s.lignes.map((l, i) => (
            <Texte key={i}>{l}</Texte>
          ))}
        </View>
      ))}
    </>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xs },
    changement: { alignItems: 'center', gap: ESPACE.m },
    ligne: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.m },
    flexible: { flex: 1 },
    competence: {
      minHeight: MESURES.toucher,
      flexDirection: 'row',
      alignItems: 'center',
      gap: ESPACE.s,
      paddingVertical: ESPACE.s,
    },
    separateur: { borderBottomWidth: MESURES.trait, borderBottomColor: t.couleurs.bord },
    puce: { width: MESURES.puceContexte, height: MESURES.puceContexte, borderRadius: MESURES.puceContexte / 2 },
    puceAcquise: { backgroundColor: t.couleurs.lueur },
    puceAutre: { backgroundColor: t.couleurs.bord },
    presse: { opacity: OPACITES.presse },
  });
