import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { changerBut, lireMesParcours } from '../actions';
import { ChampsMotif } from '../composants/ChampsMotif';
import { BoutonPrincipal, BoutonSecondaire, CarteContexte, Chargement, Entete, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import { type SaisieMotif, dateEnSaisie, erreurMotif, lireDateSaisie } from '../logique/plan-genere';
import { creationDisponible } from '../planIA';
import { ESPACE, useStyles } from '../theme';

/**
 * Mon but (lot M, docs/spec-motif.md, section 4) : le pourquoi, la date précise et le niveau
 * visé d'un parcours en cours, modifiables à tout moment. « Enregistrer » ne touche pas au
 * plan ; « Recalculer mon plan » ouvre « Créer mon plan » prérempli, qui remplace le parcours.
 */
export default function MonBut() {
  const router = useRouter();
  const st = useStyles(styles);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [objectif, setObjectif] = useState<string | null | undefined>(undefined);
  const [m, setM] = useState<SaisieMotif>({ pourquoi: '', niveauVise: '', dateVisee: '' });
  const [occupe, setOccupe] = useState(false);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);

  useEffect(() => {
    void lireMesParcours().then((x) => {
      const c = x.enCours.find((e) => e.entree.id === id);
      if (!c) return setObjectif(null);
      setObjectif(c.entree.objectif);
      setM({
        pourquoi: c.parcours.reglages.motivation ?? '',
        niveauVise: c.entree.niveauVise ?? '',
        dateVisee: c.entree.echeance ? dateEnSaisie(c.entree.echeance) : '',
      });
    });
  }, [id]);

  const retour = () => (router.canGoBack() ? router.back() : router.replace('/mes-parcours'));
  if (objectif === undefined) return <Chargement />;
  if (objectif === null || !id) {
    return (
      <Page entete={<Entete titre="Mon but" onRetour={retour} />}>
        <Texte>Ce parcours n’est plus en cours.</Texte>
      </Page>
    );
  }

  // La date n'est vérifiée que dans sa forme ici : elle peut être proche ou passée, le plan en cours ne change pas.
  const erreur = erreurMotif(m);

  const enregistrer = async (puisRecalculer: boolean) => {
    setOccupe(true);
    setErreurEnvoi(null);
    try {
      const date = m.dateVisee.trim() ? lireDateSaisie(m.dateVisee) : null;
      const p = await changerBut(id, {
        motivation: m.pourquoi,
        niveauVise: m.niveauVise,
        ...(date ? { echeance: date } : {}),
      });
      if (!p) return setErreurEnvoi('Ton but n’a pas pu être enregistré. Réessaie.');
      if (puisRecalculer) router.replace(`/creer-plan?recalcul=${id}`);
      else retour();
    } finally {
      setOccupe(false);
    }
  };

  const aujourdhui = jourDe(maintenant());
  const dateHorsPlan = m.dateVisee.trim() !== '' && erreur === null && erreurMotif(m, aujourdhui) !== null;

  return (
    <Page
      entete={<Entete titre="Mon but" onRetour={retour} />}
      pied={
        <View style={st.pied}>
          <BoutonPrincipal titre="Enregistrer" occupe={occupe} desactive={erreur !== null} onPress={() => void enregistrer(false)} />
          {creationDisponible() && (
            <BoutonSecondaire
              titre="Enregistrer et recalculer mon plan"
              desactive={occupe || erreur !== null}
              accessibilityHint="Ouvre Créer mon plan, prérempli, pour écrire un plan qui tient compte de ce but."
              onPress={() => void enregistrer(true)}
            />
          )}
        </View>
      }
    >
      <Texte variante="titreEcran" accessibilityRole="header">
        {objectif}
      </Texte>
      <Texte variante="secondaire">
        Ton compagnon te rappelle ce but quand tu décroches. Pour que les séances en tiennent compte, recalcule ton plan.
      </Texte>
      {erreurEnvoi && <CarteContexte surtitre="Rien n’a changé" puce="alerte" phrase={erreurEnvoi} />}
      <ChampsMotif valeur={m} onChange={setM} />
      {erreur !== null && (
        <Texte variante="secondaire" couleur="alerte">
          {erreur}
        </Texte>
      )}
      {dateHorsPlan && (
        <Texte variante="secondaire">Cette date est trop proche ou trop lointaine pour un nouveau plan : elle sera gardée, mais pas reprise au recalcul.</Texte>
      )}
    </Page>
  );
}

const styles = () =>
  StyleSheet.create({
    pied: { gap: ESPACE.s },
  });
