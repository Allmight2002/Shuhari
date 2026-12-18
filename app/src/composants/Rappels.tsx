import { StyleSheet, Switch, View } from 'react-native';
import type { Reglages } from '../../../src/index.js';
import type { Indicateur } from '../logique/humeur';
import { avisHeureSeance } from '../logique/rappels';
import { avecHeureSeance } from '../logique/reglages';
import { type Profil, PRENOM_MAX, erreurPrenom } from '../profil';
import { ESPACE, MESURES, type Theme, useStyles, useTheme } from '../theme';
import { BoutonSecondaire, ChampTexte, Texte } from './ui';
import type { QuestionOuverte } from '../logique/rappels';
import type { ReponseHumeur } from '../logique/humeur';

/**
 * Morceaux d'écran des rappels légers (lot N, docs/spec-notifications.md, sections 4.7, 5, 7
 * et 8) : prénom, heure de la séance, interrupteurs, indicateur d'énergie et question du jour.
 * Fichier à part : le dossier ui/ est gelé.
 */

/** « Comment t'appelles-tu ? » (installation) ou « Ton prénom » (Réglages). */
export function ChampPrenom({ valeur, onChange, libelle = 'Comment t’appelles-tu ?' }: { valeur: string; onChange: (t: string) => void; libelle?: string }) {
  const st = useStyles(styles);
  return (
    <View style={st.bloc}>
      <ChampTexte
        libelle={libelle}
        valeur={valeur}
        onChange={onChange}
        erreur={erreurPrenom(valeur) ?? undefined}
        maxLength={PRENOM_MAX + 10}
        autoCapitalize="words"
        autoComplete="given-name"
        placeholder="Ton prénom"
      />
      <Texte variante="secondaire">Facultatif. Je l’utilise pour te saluer.</Texte>
    </View>
  );
}

/** « À quelle heure fais-tu ta séance ? » : l'heure d'envoi du moteur, rappelée le soir. */
export function ChampHeureSeance({
  valeur,
  onChange,
  libelle = 'À quelle heure fais-tu ta séance ?',
}: {
  valeur: Reglages;
  onChange: (r: Reglages) => void;
  libelle?: string;
}) {
  const st = useStyles(styles);
  const avis = avisHeureSeance(valeur);
  return (
    <View style={st.bloc}>
      <ChampTexte
        libelle={libelle}
        valeur={valeur.heureEnvoi ?? valeur.plage.debut}
        onChange={(t) => onChange(avecHeureSeance(valeur, t))}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        placeholder="18:00"
      />
      <Texte variante="secondaire">Je te la rappelle à cette heure-là, avec sa durée.</Texte>
      {avis && <Texte variante="secondaire">{avis}</Texte>}
    </View>
  );
}

function Interrupteur({ titre, effet, valeur, onChange }: { titre: string; effet: string; valeur: boolean; onChange: (v: boolean) => void }) {
  const st = useStyles(styles);
  const { theme } = useTheme();
  return (
    <View style={st.interrupteur}>
      <View style={st.flexible}>
        <Texte>{titre}</Texte>
        <Texte variante="secondaire">{effet}</Texte>
      </View>
      <Switch
        accessibilityLabel={titre}
        value={valeur}
        onValueChange={onChange}
        trackColor={{ true: theme.couleurs.accent, false: theme.couleurs.bord }}
      />
    </View>
  );
}

/** Les interrupteurs de Réglages > Messages (sections 6.4 et 8). */
export function InterrupteursRappels({ profil, onChange, plage }: { profil: Profil; onChange: (p: Profil) => void; plage: Reglages['plage'] }) {
  const st = useStyles(styles);
  return (
    <View style={st.bloc}>
      <Interrupteur
        titre="Mot du jour"
        effet="Le matin, un mot de ton étape à placer dans ta journée."
        valeur={profil.motDuJour}
        onChange={(v) => onChange({ ...profil, motDuJour: v })}
      />
      <Interrupteur
        titre="Petites questions"
        effet="Oui ou non, d’une touche. Ta séance s’adapte à ta journée."
        valeur={profil.questions}
        onChange={(v) => onChange({ ...profil, questions: v })}
      />
      <Interrupteur
        titre="Le saviez-vous ?"
        effet="Un jour sur deux, un fait surprenant sur ton étape."
        valeur={profil.saviezVous}
        onChange={(v) => onChange({ ...profil, saviezVous: v })}
      />
      <Interrupteur
        titre="Rappels de ton parcours"
        effet="Deux fois par semaine au plus, un mot sur ton chemin, tiré de Ma mémoire, sans jamais citer tes notes."
        valeur={profil.souvenirs !== false}
        onChange={(v) => onChange({ ...profil, souvenirs: v })}
      />
      <Texte variante="secondaire">
        {`Trois rappels par jour au plus, entre ${plage.debut} et ${plage.fin}, et parfois un « Le saviez-vous ? » ou un rappel de ton parcours, à sa place. Tout arrive sans son ni vibration, sauf le rappel de séance.`}
      </Texte>
    </View>
  );
}

/** Trois points et un mot, à droite de la salutation. */
export function IndicateurEnergie({ indicateur }: { indicateur: Indicateur }) {
  const st = useStyles(styles);
  return (
    <View style={st.indicateur} accessible accessibilityLabel={`Énergie ${indicateur.mot}`}>
      {[1, 2, 3].map((i) => (
        <View key={i} style={[st.point, i <= indicateur.points ? st.pointAllume : st.pointEteint]} />
      ))}
      <Texte variante="secondaire">{indicateur.mot}</Texte>
    </View>
  );
}

/** Une question du jour restée sans réponse, en tête de la feuille du jour. */
export function QuestionDuJour({ question, repondre }: { question: QuestionOuverte; repondre: (r: ReponseHumeur) => void }) {
  const st = useStyles(styles);
  return (
    <View style={st.question}>
      <Texte>{question.texte}</Texte>
      <View style={st.reponses}>
        {question.reponses.map((r) => (
          <BoutonSecondaire key={r.id} titre={r.titre} pleineLargeur={false} onPress={() => repondre(r.id)} />
        ))}
      </View>
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.xs },
    flexible: { flex: 1 },
    interrupteur: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.s, paddingVertical: ESPACE.xxs },
    indicateur: { flexDirection: 'row', alignItems: 'center', gap: ESPACE.xxs },
    point: { width: MESURES.puceContexte, height: MESURES.puceContexte, borderRadius: MESURES.puceContexte / 2 },
    pointAllume: { backgroundColor: t.couleurs.accent },
    pointEteint: { backgroundColor: t.couleurs.bord },
    question: { gap: ESPACE.xs, paddingBottom: ESPACE.xs, borderBottomWidth: MESURES.trait, borderBottomColor: t.couleurs.bord },
    reponses: { flexDirection: 'row', gap: ESPACE.xs, flexWrap: 'wrap' },
  });
