import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { EtatVide } from '../composants/EtatVide';
import {
  BoutonPrincipal,
  CarteContexte,
  CarteOption,
  Chargement,
  Compteur,
  Entete,
  LienAction,
  Page,
  Texte,
} from '../composants/ui';
import { maintenant } from '../horloge';
import { nomCompagnon } from '../logique/compagnon';
import {
  type Choix,
  type OptionProposee,
  confirmation,
  optionsProposees,
  parcoursTermine,
  preselection,
  transformation,
} from '../logique/replanification';
import { ligneOption, questionReplanifier, raisonReplanifier, reglageCompteur, titreOption } from '../logique/revoirLePlan';
import type { Parcours } from '../parcours';
import { ESPACE, type Theme, useStyles } from '../theme';

/**
 * Revoir le plan (lots A4 et V4b, section 10.6, maquette Replanifier.png). Ouvrable avec
 * une option présélectionnée : `/replanifier?option=decaler|alleger|intensifier|refuser&valeur=<n>`
 * (voir routeReplanifier et preselection dans logique/replanification.ts).
 */
export default function Replanifier() {
  const router = useRouter();
  const st = useStyles(styles);
  const params = useLocalSearchParams<{ option?: string; valeur?: string }>();
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [choix, setChoix] = useState<Choix | null>(null);
  const [valeurs, setValeurs] = useState<Partial<Record<Choix, number>>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const preselectionLue = useRef(false);
  const { option: paramOption, valeur: paramValeur } = params;

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then((p) => {
        setParcours(p);
        // Présélection lue une fois, à la première ouverture.
        if (!p || preselectionLue.current) return;
        preselectionLue.current = true;
        const pre = preselection({ option: paramOption, valeur: paramValeur }, p.suivi, jourDe(maintenant()));
        if (!pre) return;
        setChoix(pre.choix);
        setValeurs((v) => ({ ...v, [pre.choix]: pre.valeur }));
      });
    }, [paramOption, paramValeur]),
  );

  if (parcours === undefined) return <Chargement />;

  const retour = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const entete = <Entete titre="Revoir le plan" onRetour={retour} />;

  if (parcours === null) {
    return (
      <Page entete={entete}>
        <EtatVide titre="Aucun parcours en cours" />
      </Page>
    );
  }

  const quand = maintenant();
  const aujourdhui = jourDe(quand);

  if (fait) {
    return (
      <Page entete={entete} pied={<BoutonPrincipal titre="Continuer" onPress={retour} />}>
        <EtatVide parcours={parcours} titre="C’est noté" phrase={fait} />
      </Page>
    );
  }

  if (parcoursTermine(parcours.suivi, aujourdhui)) {
    return (
      <Page entete={entete}>
        <EtatVide parcours={parcours} titre="Parcours terminé" phrase="Il n’y a plus rien à replanifier." />
      </Page>
    );
  }

  const options = optionsProposees(parcours.suivi, aujourdhui);
  const valeurDe = (o: OptionProposee) => valeurs[o.choix] ?? o.reglage?.parDefaut ?? 0;
  const choisie = options.find((o) => o.choix === choix);
  // Compteur sous les options, pour l'option sélectionnée seulement (section 10.6).
  const compteur =
    choisie?.disponible && choisie.reglage ? { option: choisie, reglage: choisie.reglage, ...reglageCompteur(choisie.reglage) } : null;

  const valider = async () => {
    if (!choisie) return;
    setEnvoi(true);
    const m = await modifier(transformation(choisie.choix, valeurDe(choisie)));
    setEnvoi(false);
    if (m.parcours) setParcours(m.parcours);
    if (m.erreur || !m.parcours) {
      setErreur(m.erreur ?? 'Action refusée.');
      return;
    }
    setErreur(null);
    setFait(confirmation(choisie.choix, m.parcours.suivi, nomCompagnon(m.parcours)));
  };

  return (
    <Page
      entete={entete}
      pied={
        <View style={st.pied}>
          <BoutonPrincipal titre="Appliquer" desactive={!choisie} occupe={envoi} onPress={() => void valider()} />
          <LienAction titre="Plus tard" discret centre onPress={retour} />
        </View>
      }
    >
      <View style={st.tete}>
        <Texte variante="titreEcran" accessibilityRole="header">
          {questionReplanifier(parcours.suivi, aujourdhui)}
        </Texte>
        <Texte couleur="texteDoux">{raisonReplanifier(parcours.suivi, aujourdhui, nomCompagnon(parcours))}</Texte>
      </View>

      <View style={st.options} accessibilityRole="radiogroup">
        {options.map((o) => {
          const ligne = ligneOption(parcours.suivi, o, valeurDe(o), quand);
          return (
            <CarteOption
              key={o.choix}
              titre={titreOption(o)}
              effet={ligne.texte}
              selectionne={o.choix === choix}
              desactive={!o.disponible || envoi}
              onPress={() => {
                setChoix(o.choix);
                setErreur(null);
              }}
            />
          );
        })}
      </View>

      {compteur && (
        <View style={st.compteur}>
          <Texte variante="secondaire" style={st.libelle}>
            {compteur.libelle}
          </Texte>
          <Compteur
            valeur={valeurDe(compteur.option)}
            min={compteur.reglage.min}
            max={compteur.reglage.max}
            pas={compteur.reglage.pas}
            format={compteur.format}
            libelleMoins={compteur.libelleMoins}
            libellePlus={compteur.libellePlus}
            onChange={(v) => setValeurs((vs) => ({ ...vs, [compteur.option.choix]: v }))}
          />
        </View>
      )}

      {erreur && <CarteContexte surtitre="Pas appliqué" puce="alerte" phrase={erreur} />}
    </Page>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    tete: { gap: ESPACE.m },
    options: { gap: ESPACE.s },
    compteur: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: ESPACE.s },
    libelle: { flexShrink: 1 },
    pied: { gap: ESPACE.xxs },
  });
