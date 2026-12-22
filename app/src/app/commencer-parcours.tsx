import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { commencerParcours, lireMesParcours, lireResumes, rangerLectures } from '../actions';
import { ApercuPlan } from '../composants/ApercuPlan';
import { ModifierAvantAdoption } from '../composants/EditeurPlan';
import { BoutonPrincipal, CarteContexte, CarteOption, Chargement, Entete, LienAction, Page, Texte } from '../composants/ui';
import { ouvrirFichierPlan } from '../fichierPlan';
import { chercherLecturesEnLigne, creationDisponible, reprendreContexte, reprendrePlanCree } from '../planIA';
import { completerSavoirsEnLigne } from '../savoirs';
import { maintenant } from '../horloge';
import { dejaValidees, phraseDejaValidees, type ResumeParcours } from '../logique/historique';
import { avertissementCharge, TEXTES_MES_PARCOURS, type IndexParcours } from '../logique/mesParcours';
import { CHOIX_PARCOURS } from '../logique/reglages';
import type { SourcePlan } from '../parcours';
import type { ContexteParcours } from '../logique/plan-genere';
import { ESPACE, useStyles } from '../theme';

type Choix = { source: SourcePlan; ia: boolean; contexte?: ContexteParcours };

/**
 * Commencer un parcours (lot R3, docs/spec-ressources-et-profil.md, section 6.6) : remplace
 * « Changer de parcours ». Le nouveau parcours s'ajoute à celui en cours, deux au plus, sans
 * rien effacer. Pour un plan écrit par l'IA, les lectures vérifiées sont cherchées ensuite ;
 * pour un plan importé, Shuhari signale ce que la personne a déjà validé ailleurs.
 */
export default function CommencerParcours() {
  const router = useRouter();
  const st = useStyles(styles);
  const [index, setIndex] = useState<IndexParcours | undefined>(undefined);
  const [autre, setAutre] = useState<{ objectif: string; seancesParSemaine: number } | null>(null);
  const [resumes, setResumes] = useState<ResumeParcours[]>([]);
  const [choix, setChoix] = useState<Choix | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void lireMesParcours().then((m) => {
        setIndex(m.index);
        const e = m.enCours[0];
        setAutre(e ? { objectif: e.entree.objectif, seancesParSemaine: e.parcours.suivi.plan.rythme.seances_par_semaine } : null);
      });
      void lireResumes().then(setResumes);
      // Retour de « Créer mon plan » avec le plan retenu.
      const cree = reprendrePlanCree();
      if (cree) {
        setErreur(null);
        setChoix({ source: cree, ia: true, contexte: reprendreContexte() });
      }
    }, []),
  );

  if (index === undefined) return <Chargement />;
  const aujourdhui = jourDe(maintenant());
  const retour = () => (router.canGoBack() ? router.back() : router.replace('/mes-parcours'));
  const complet = index.parcours.filter((p) => p.etat === 'en_cours').length >= 2;

  const choisirFichier = async () => {
    setErreur(null);
    setOccupe(true);
    try {
      const l = await ouvrirFichierPlan();
      if (l === null) return;
      if (!l.ok) return setErreur(l.raison);
      setChoix({ source: l.source, ia: false });
    } finally {
      setOccupe(false);
    }
  };

  const commencer = async (c: Choix) => {
    setOccupe(true);
    try {
      const r = await commencerParcours(c.source, c.contexte);
      if (r.erreur || !r.parcours) {
        setErreur(r.erreur ?? 'Le parcours n’a pas pu commencer.');
        return;
      }
      const p = r.parcours;
      // Faits et mots du jour d'un plan écrit par l'IA, puis lectures vérifiées : en arrière-plan.
      if (c.ia && p.id) void completerSavoirsEnLigne(p.id, c.contexte?.niveau);
      if (c.ia && p.id && !(p.lectures && p.lectures.length > 0)) {
        const id = p.id;
        void chercherLecturesEnLigne(p.suivi.plan, c.contexte?.niveau).then((l) => (l && l.length > 0 ? rangerLectures(id, l) : null));
      }
      router.replace('/');
    } finally {
      setOccupe(false);
    }
  };

  const charge = choix ? avertissementCharge(autre, choix.source.plan.rythme.seances_par_semaine) : null;
  const deja = choix && !choix.ia ? phraseDejaValidees(dejaValidees(choix.source.plan, resumes)) : null;

  return (
    <Page
      entete={<Entete titre={TEXTES_MES_PARCOURS.commencer} onRetour={retour} />}
      pied={
        choix && !complet ? <BoutonPrincipal titre="Commencer ce parcours" occupe={occupe} onPress={() => void commencer(choix)} /> : undefined
      }
    >
      {complet ? (
        <Texte>{TEXTES_MES_PARCOURS.complet}</Texte>
      ) : (
        <Texte>
          {autre
            ? 'Le nouveau parcours s’ajoute à celui en cours, qui ne change pas. Il commence aujourd’hui.'
            : 'Le nouveau parcours commence aujourd’hui. Ce que tu as validé avant reste dans ton profil.'}
        </Texte>
      )}

      {erreur && <CarteContexte surtitre="Rien n’a changé" puce="alerte" phrase={erreur} />}

      {!complet &&
        (choix ? (
          <>
            {charge && <CarteContexte surtitre="Ta semaine" phrase={charge} />}
            {deja && <CarteContexte surtitre="Déjà vu" phrase={deja} />}
            <ApercuPlan source={choix.source} aujourdhui={aujourdhui} />
            {/* Lot J9 : modifier le plan avant de le commencer. */}
            <ModifierAvantAdoption source={choix.source} onChange={(source) => setChoix({ ...choix, source })} />
            <LienAction titre={CHOIX_PARCOURS.autreFichier} onPress={() => void choisirFichier()} centre />
          </>
        ) : (
          <View style={st.options}>
            {creationDisponible() && (
              <CarteOption
                titre={CHOIX_PARCOURS.creer.titre}
                effet={CHOIX_PARCOURS.creer.effet}
                desactive={occupe}
                onPress={() => router.push('/creer-plan')}
              />
            )}
            <CarteOption
              titre={CHOIX_PARCOURS.importer.titre}
              effet={CHOIX_PARCOURS.importer.effet}
              desactive={occupe}
              accessibilityHint="Le fichier est vérifié, puis tu vois un aperçu avant de commencer."
              onPress={() => void choisirFichier()}
            />
          </View>
        ))}
    </Page>
  );
}

const styles = () =>
  StyleSheet.create({
    options: { gap: ESPACE.s },
  });
