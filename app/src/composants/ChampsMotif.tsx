import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { QUESTIONS_DIAGNOSTIC, type SaisieMotif, avecExemple, exempleChoisi } from '../logique/plan-genere';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';
import { ChampTexte, LienAction, Texte } from './ui';

const Q = QUESTIONS_DIAGNOSTIC;

/**
 * Lot M (docs/spec-motif.md) : le but d'un parcours. Une seule question en avant, « Pourquoi ? »,
 * avec quatre exemples à toucher ; la date précise et le niveau visé restent repliés derrière
 * un lien tant qu'ils sont vides, pour que créer un plan reste rapide. Servi par « Créer mon
 * plan » et par « Mon but » (Mes parcours).
 *
 * `sansDate` : la date précise n'est pas proposée (elle n'a de sens que pour écrire un plan).
 */
export function ChampsMotif({
  valeur,
  onChange,
  ouvert: ouvertAuDepart,
  sansDate,
}: {
  valeur: SaisieMotif;
  onChange: (m: SaisieMotif) => void;
  ouvert?: boolean;
  sansDate?: boolean;
}) {
  const st = useStyles(styles);
  const rempli = valeur.niveauVise.trim() !== '' || valeur.dateVisee.trim() !== '';
  const [ouvert, setOuvert] = useState(Boolean(ouvertAuDepart || rempli));
  // Un but prérempli après coup (recalcul, lecture du parcours) ouvre les champs repliés.
  useEffect(() => {
    if (rempli || ouvertAuDepart) setOuvert(true);
  }, [rempli, ouvertAuDepart]);
  const choisi = exempleChoisi(valeur.pourquoi);
  const maj = (p: Partial<SaisieMotif>) => onChange({ ...valeur, ...p });

  return (
    <View style={st.bloc}>
      <ChampTexte
        libelle={Q.pourquoi.titre}
        valeur={valeur.pourquoi}
        onChange={(pourquoi) => maj({ pourquoi })}
        placeholder={Q.pourquoi.aide}
        multiligne
      />
      <View style={st.puces}>
        {Q.pourquoi.exemples.map((e) => (
          <Puce key={e.valeur} texte={e.libelle} choisie={choisi === e.valeur} onPress={() => maj({ pourquoi: avecExemple(valeur.pourquoi, e.valeur) })} />
        ))}
      </View>
      <Texte variante="secondaire">{Q.pourquoi.detail}</Texte>
      {ouvert ? (
        <>
          {!sansDate && (
            <ChampTexte
              libelle={Q.dateVisee.titre}
              valeur={valeur.dateVisee}
              onChange={(dateVisee) => maj({ dateVisee })}
              placeholder={Q.dateVisee.aide}
              keyboardType="numbers-and-punctuation"
              autoCorrect={false}
            />
          )}
          {!sansDate && valeur.dateVisee.trim() !== '' && <Texte variante="secondaire">{Q.dateVisee.detail}</Texte>}
          <ChampTexte
            libelle={Q.niveauVise.titre}
            valeur={valeur.niveauVise}
            onChange={(niveauVise) => maj({ niveauVise })}
            placeholder={Q.niveauVise.aide}
          />
        </>
      ) : (
        <LienAction titre={sansDate ? 'Ajouter un niveau visé' : Q.pourquoi.preciser} icone="plus" onPress={() => setOuvert(true)} />
      )}
    </View>
  );
}

function Puce({ texte, choisie, onPress }: { texte: string; choisie: boolean; onPress: () => void }) {
  const st = useStyles(styles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: choisie }}
      onPress={onPress}
      style={({ pressed }) => [st.puce, choisie && st.choisie, pressed && st.presse]}
    >
      <Texte variante="secondaire" couleur="texte">
        {texte}
      </Texte>
    </Pressable>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.s },
    puces: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.s },
    puce: {
      minHeight: MESURES.toucher,
      justifyContent: 'center',
      paddingHorizontal: ESPACE.l,
      borderRadius: t.rayons.pilule,
      borderWidth: MESURES.traitFort,
      borderColor: t.couleurs.bord,
      backgroundColor: t.couleurs.surface,
    },
    choisie: { borderColor: t.couleurs.accent, backgroundColor: t.couleurs.surfaceAlt },
    presse: { opacity: 0.7 },
  });
