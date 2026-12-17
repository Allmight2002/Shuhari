import { useFocusEffect } from 'expo-router';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../../src/index.js';
import { ouvrir } from '../../actions';
import { Galaxie } from '../../composants/Galaxie';
import { CartePrincipale, Chargement, FeuilleBas, LienAction, Page, Texte } from '../../composants/ui';
import { maintenant } from '../../horloge';
import { type CarteAstre, carteAstre, legendeCarte, resumeCarte, TITRE_CARTE } from '../../logique/carteEtBilans';
import { galaxie, type Selection, selectionParDefaut } from '../../logique/galaxie';
import type { Parcours } from '../../parcours';
import { ESPACE, type Theme, useStyles } from '../../theme';

/**
 * Onglet Carte (lots A5 et V4d, docs/spec-visuel.md, section 10.2) : la carte du parcours,
 * dans sa vue « galaxie ». Planète = étape, soleil = compétence, dernier soleil = objectif.
 * De haut en bas : le titre et une ligne de résumé, le dessin (qui défile, ouvert sur la
 * planète en cours), et, fixe en bas, la carte de l'astre sélectionné (par défaut l'étape en
 * cours). Toucher un astre le sélectionne. Cet écran n'écrit rien.
 *
 * La route reste /galaxie et les noms internes aussi : seul ce que voit l'utilisateur dit
 * « Carte », la galaxie n'étant qu'une des représentations possibles.
 */
export default function EcranCarte() {
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [largeur, setLargeur] = useState(0);
  const [hauteurVue, setHauteurVue] = useState(0);
  const [legende, setLegende] = useState(false);
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const place = useRef(false);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (parcours === undefined) return <Chargement />;

  if (parcours === null) {
    return (
      <Page sansBas>
        <Texte variante="titreEcran" accessibilityRole="header">
          {TITRE_CARTE}
        </Texte>
        <Texte>Aucun parcours en cours.</Texte>
      </Page>
    );
  }

  const aujourdhui = jourDe(maintenant());
  const carte = galaxie(parcours, aujourdhui);
  const choisie = selection ?? selectionParDefaut(carte);
  const astre = carteAstre(carte, choisie, parcours.suivi.plan.objectif, aujourdhui);

  // À l'ouverture, amène la planète en cours au milieu de la zone visible du dessin.
  const placer = (largeurDessin: number, hauteur: number) => {
    if (place.current || largeurDessin <= 0 || hauteur <= 0 || carte.enCours === null) return;
    const planete = carte.planetes[carte.enCours];
    if (!planete) return;
    place.current = true;
    const cible = planete.y * (largeurDessin / carte.largeur) - hauteur / 2;
    setTimeout(() => defilement.current?.scrollTo({ y: Math.max(0, cible), animated: false }), 0);
  };

  return (
    <Page sansBas sansDefilement pied={astre ? <Astre astre={astre} /> : undefined}>
      <View style={st.bloc}>
        <Texte variante="titreEcran" accessibilityRole="header">
          {TITRE_CARTE}
        </Texte>
        <Texte variante="secondaire">{resumeCarte(carte)}</Texte>
      </View>

      <ScrollView
        ref={defilement}
        style={st.plein}
        contentContainerStyle={st.defilement}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          setHauteurVue(h);
          placer(largeur, h);
        }}
      >
        <View
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            setLargeur(w);
            placer(w, hauteurVue);
          }}
        >
          {largeur > 0 && <Galaxie carte={carte} largeur={largeur} selection={choisie} choisir={setSelection} />}
        </View>
        <LienAction titre="Comment lire la carte" discret centre onPress={() => setLegende(true)} />
      </ScrollView>

      <FeuilleBas ouverte={legende} onFermer={() => setLegende(false)} titre="Lire la carte">
        <View style={st.bloc}>
          {legendeCarte(carte.compagnon.registre === 'sobre', carte.compagnon.compagnon.nom).map((l) => (
            <Texte key={l}>{l}</Texte>
          ))}
        </View>
      </FeuilleBas>
    </Page>
  );
}

/** Carte de l'astre sélectionné : surtitre, titre, compétence (ou objectif), une ou deux lignes. */
function Astre({ astre }: { astre: CarteAstre }) {
  const st = useStyles(styles);
  return (
    <CartePrincipale>
      <View style={st.bloc} accessibilityLiveRegion="polite">
        <Texte variante="surtitre">{astre.surtitre}</Texte>
        <Texte variante="titreCarte">{astre.titre}</Texte>
        {astre.sousTitre && <Texte couleur="texteDoux">{astre.sousTitre}</Texte>}
        {astre.lignes.map((l) => (
          <Texte key={l} variante="secondaire">
            {l}
          </Texte>
        ))}
      </View>
    </CartePrincipale>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xs },
    plein: { flex: 1 },
    defilement: { gap: ESPACE.s, paddingBottom: ESPACE.m },
  });
