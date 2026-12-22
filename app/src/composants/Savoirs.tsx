import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { lireUnParcours } from '../actions';
import { type BilanSavoirs, etapesACompleter } from '../logique/savoirs';
import type { Parcours } from '../parcours';
import { creationDisponible } from '../planIA';
import { completerSavoirsEnLigne } from '../savoirs';
import { ESPACE, useStyles } from '../theme';
import { BoutonSecondaire, Texte } from './ui';

const APRES: Record<BilanSavoirs, string> = {
  rien: 'Ton plan a déjà tout.',
  complet: 'C’est ajouté.',
  partiel: 'Une partie est ajoutée. Tu peux réessayer pour le reste.',
  echec: 'L’ajout n’a pas abouti. Réessaie plus tard.',
};

/**
 * Réglages > Messages : ajouter des faits et des mots à un plan qui en a peu (section 15).
 * `onAjoute` rend le parcours relu, pour que la liste des messages à venir suive.
 */
export function AjoutSavoirs({ parcours, onAjoute }: { parcours: Parcours; onAjoute: (p: Parcours) => void }) {
  const st = useStyles(styles);
  const [etat, setEtat] = useState<'repos' | 'en_cours' | BilanSavoirs>('repos');
  const id = parcours.id;
  const incomplet = etapesACompleter(parcours.suivi.plan).length > 0;
  if (!creationDisponible() || !id || (etat === 'repos' && !incomplet)) return null;

  const ajouter = async () => {
    setEtat('en_cours');
    const bilan = await completerSavoirsEnLigne(id);
    const p = await lireUnParcours(id);
    if (p) onAjoute(p);
    setEtat(bilan);
  };

  return (
    <View style={st.bloc}>
      <Texte variante="secondaire">
        {etat === 'repos'
          ? 'Pour que les messages se répètent moins, j’écris jusqu’à 10 faits et 5 mots par étape.'
          : etat === 'en_cours'
            ? 'J’écris les faits et les mots, étape par étape. Cela peut prendre quelques minutes.'
            : APRES[etat]}
      </Texte>
      {etat !== 'complet' && etat !== 'rien' && (
        <BoutonSecondaire titre="Ajouter des faits et des mots" desactive={etat === 'en_cours'} onPress={() => void ajouter()} />
      )}
    </View>
  );
}

const styles = () => StyleSheet.create({ bloc: { gap: ESPACE.xs } });
