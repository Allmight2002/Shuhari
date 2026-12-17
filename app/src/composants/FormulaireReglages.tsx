import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Reglages } from '../../../src/index.js';
import {
  type CompagnonChoisi,
  NOM_MAX,
  appliquerChoix,
  choixActuel,
  erreurNom,
  optionsCompagnon,
} from '../compagnon-choisi';
import { avecPlage, OPTIONS_TON } from '../logique/reglages';
import { erreursReglages } from '../parcours';
import { ESPACE, useStyles } from '../theme';
import { FigureCompagnon } from './Compagnon';
import { CarteOption, ChampTexte, LienAction, Texte } from './ui';

/**
 * Morceaux du formulaire des réglages (lot V4c, sections 10.8 et 10.9), partagés par
 * l'installation (une étape par écran) et l'écran Réglages (une section chacun).
 * Chaque morceau reçoit les réglages en cours et rend les réglages modifiés.
 */

interface Proprietes {
  valeur: Reglages;
  onChange: (r: Reglages) => void;
}

/** Ton des messages : deux CarteOption, un exemple de message chacune. */
export function ChoixTon({ valeur, onChange }: Proprietes) {
  const st = useStyles(styles);
  return (
    <View style={st.liste} accessibilityRole="radiogroup">
      {OPTIONS_TON.map((o) => (
        <CarteOption
          key={o.valeur}
          titre={o.titre}
          effet={o.effet}
          selectionne={valeur.ton === o.valeur}
          onPress={() => onChange({ ...valeur, ton: o.valeur })}
        />
      ))}
    </View>
  );
}

/**
 * Motivation facultative. `repliee` : cachée derrière « Ajouter une motivation » tant
 * qu'on ne l'a pas ouverte (installation) ; sinon le champ est toujours visible (Réglages).
 */
export function ChampMotivation({ valeur, onChange, repliee }: Proprietes & { repliee?: boolean }) {
  const [ouverte, setOuverte] = useState(Boolean(valeur.motivation));
  if (repliee && !ouverte) {
    return <LienAction titre="Ajouter une motivation" icone="plus" onPress={() => setOuverte(true)} />;
  }
  return (
    <ChampTexte
      libelle="Pourquoi tu veux apprendre (facultatif)"
      valeur={valeur.motivation ?? ''}
      onChange={(motivation) => onChange({ ...valeur, motivation })}
      placeholder="En une phrase"
      multiligne
      autoFocus={repliee}
    />
  );
}

/**
 * Plage horaire des messages : deux champs « HH:MM » côte à côte. L'erreur, quand il y en a
 * une, s'écrit en toutes lettres dessous (jamais le contour seul).
 */
export function ChampsPlage({ valeur, onChange }: Proprietes) {
  const st = useStyles(styles);
  const erreurs = erreursReglages(valeur);
  return (
    <View style={st.bloc}>
      <View style={st.ligne}>
        <View style={st.moitie}>
          <ChampTexte
            libelle="À partir de"
            valeur={valeur.plage.debut}
            onChange={(t) => onChange(avecPlage(valeur, t, valeur.plage.fin))}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="08:00"
          />
        </View>
        <View style={st.moitie}>
          <ChampTexte
            libelle="Jusqu’à"
            valeur={valeur.plage.fin}
            onChange={(t) => onChange(avecPlage(valeur, valeur.plage.debut, t))}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="21:00"
          />
        </View>
      </View>
      {erreurs.map((e) => (
        <Texte key={e} variante="secondaire" couleur="alerte" accessibilityLiveRegion="polite">
          {e}
        </Texte>
      ))}
      <Texte variante="secondaire">Un message par jour au plus, au début de la plage.</Texte>
    </View>
  );
}

const styles = () =>
  StyleSheet.create({
    liste: { gap: ESPACE.s },
    bloc: { gap: ESPACE.xs },
    ligne: { flexDirection: 'row', gap: ESPACE.s },
    moitie: { flex: 1 },
  });

/** Taille de l'image d'un personnage dans sa carte de choix. */
const FIGURE_CHOIX = 48;

/**
 * Le compagnon (lot U2, sections 6.1 et 6.2) : Mira, Rigel ou un simple cercle, puis son nom
 * (masqué pour le cercle). Partagé par l'installation et la section « Compagnon » des réglages.
 * `nom` est le texte du champ tel qu'il est tapé ; le nom retenu est calculé à l'enregistrement.
 */
export function ChoixCompagnon({
  valeur,
  compagnon,
  nom,
  onChange,
  onNom,
}: {
  valeur: Reglages;
  compagnon: CompagnonChoisi;
  nom: string;
  onChange: (r: Reglages, c: CompagnonChoisi) => void;
  onNom: (texte: string) => void;
}) {
  const st = useStyles(styles);
  const actuel = choixActuel(valeur.registre, compagnon);
  return (
    <View style={st.bloc}>
      <View style={st.liste} accessibilityRole="radiogroup">
        {optionsCompagnon().map((o) => (
          <CarteOption
            key={o.valeur}
            titre={o.titre}
            effet={o.effet}
            selectionne={actuel === o.valeur}
            onPress={() => {
              const r = appliquerChoix(valeur, compagnon, o.valeur);
              onChange(r.reglages, r.compagnon);
            }}
            apres={
              <FigureCompagnon
                palier={1}
                registre={o.valeur === 'cercle' ? 'sobre' : 'personnage'}
                compagnon={o.valeur === 'cercle' ? undefined : { personnage: o.valeur, nom: o.titre }}
                taille={FIGURE_CHOIX}
              />
            }
          />
        ))}
      </View>
      {actuel !== 'cercle' && (
        <ChampTexte
          libelle="Son nom"
          valeur={nom}
          onChange={onNom}
          erreur={erreurNom(nom) ?? undefined}
          maxLength={NOM_MAX + 10}
          autoCapitalize="words"
          placeholder={compagnon.nom}
        />
      )}
    </View>
  );
}
