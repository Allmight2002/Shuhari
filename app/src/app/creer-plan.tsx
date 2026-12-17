import { useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { ApercuPlan } from '../composants/ApercuPlan';
import { BoutonPrincipal, BoutonSecondaire, CarteContexte, CarteOption, ChampTexte, Entete, LienAction, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import {
  DIAGNOSTIC_PAR_DEFAUT,
  type Diagnostic,
  type MotifEchec,
  NOTE_LIENS_IA,
  PHRASE_CONSENTEMENT,
  QUESTIONS_DIAGNOSTIC as Q,
  TEXTES_RELECTURE as T,
  demandeDepuisDiagnostic,
  detailPlan,
  erreurDiagnostic,
} from '../logique/plan-genere';
import type { SourcePlan } from '../parcours';
import { creerPlanEnLigne, deposerPlanCree } from '../planIA';
import { ESPACE, type Theme, useStyles, useTheme } from '../theme';

type Phase =
  | { nom: 'diagnostic' }
  | { nom: 'attente' }
  | { nom: 'apercu'; source: Required<SourcePlan> }
  | { nom: 'echec'; motif: MotifEchec; message: string };

/**
 * Créer mon plan avec l'IA (lot 3, docs/spec-plan-ia.md, section 3) : le diagnostic (F2), la
 * génération en ligne (F3), puis la relecture du plan entier avec « Demander une autre
 * version » (F4). Le plan retenu est déposé pour l'écran d'origine (installation ou
 * « Changer de parcours »), qui le reprend au retour et montre son aperçu habituel.
 */
export default function CreerPlan() {
  const router = useRouter();
  const st = useStyles(styles);
  const { theme } = useTheme();
  const [d, setD] = useState<Diagnostic>(DIAGNOSTIC_PAR_DEFAUT);
  const [phase, setPhase] = useState<Phase>({ nom: 'diagnostic' });
  const [code, setCode] = useState('');
  const [codeDemande, setCodeDemande] = useState(false);
  const [remarque, setRemarque] = useState('');
  const [remarqueOuverte, setRemarqueOuverte] = useState(false);
  const aujourdhui = jourDe(maintenant());
  const erreur = erreurDiagnostic(d);
  const maj = (p: Partial<Diagnostic>) => setD((x) => ({ ...x, ...p }));

  const lancer = async (avecRemarque?: string) => {
    setPhase({ nom: 'attente' });
    const r = await creerPlanEnLigne(demandeDepuisDiagnostic(d, aujourdhui, avecRemarque), code);
    if (r.ok) {
      setRemarque('');
      setRemarqueOuverte(false);
      setPhase({ nom: 'apercu', source: r.source });
    } else {
      if (r.motif === 'acces_refuse') setCodeDemande(true);
      setPhase({ nom: 'echec', motif: r.motif, message: r.message });
    }
  };

  const utiliser = (source: Required<SourcePlan>) => {
    deposerPlanCree(source);
    router.back();
  };

  const entete = <Entete titre="Créer mon plan" onRetour={phase.nom === 'attente' ? undefined : () => router.back()} />;

  if (phase.nom === 'attente') {
    return (
      <Page entete={entete}>
        <View style={st.attente} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={theme.couleurs.accent} />
          <Texte centre>{T.attente}</Texte>
        </View>
      </Page>
    );
  }

  if (phase.nom === 'apercu') {
    const source = phase.source;
    return (
      <Page entete={entete} pied={<BoutonPrincipal titre={T.utiliser} onPress={() => utiliser(source)} />}>
        <Texte variante="surtitre">{T.surtitre}</Texte>
        <ApercuPlan source={source} aujourdhui={aujourdhui} />
        <View style={st.detail}>
          {detailPlan(source).map((l, i) => (
            <Texte key={`${i}-${l.texte}`} variante={l.niveau === 2 ? 'secondaire' : 'corps'} style={{ marginLeft: l.niveau * ESPACE.m }}>
              {l.texte}
            </Texte>
          ))}
        </View>
        <CarteContexte surtitre="À savoir" phrase={NOTE_LIENS_IA} />
        {remarqueOuverte ? (
          <View style={st.bloc}>
            <ChampTexte libelle={T.remarque} valeur={remarque} onChange={setRemarque} placeholder={T.aideRemarque} multiligne autoFocus />
            <BoutonSecondaire titre={T.envoyerRemarque} onPress={() => void lancer(remarque)} />
          </View>
        ) : (
          <LienAction titre={T.autreVersion} onPress={() => setRemarqueOuverte(true)} centre />
        )}
      </Page>
    );
  }

  return (
    <Page
      entete={entete}
      pied={
        <View style={st.bloc}>
          <Texte variante="secondaire">{PHRASE_CONSENTEMENT}</Texte>
          <BoutonPrincipal
            titre={phase.nom === 'echec' ? 'Réessayer' : 'Créer mon plan'}
            desactive={erreur !== null}
            onPress={() => void lancer()}
          />
        </View>
      }
    >
      {phase.nom === 'echec' && <CarteContexte surtitre="Pas de plan cette fois" puce="alerte" phrase={phase.message} />}

      <ChampTexte
        libelle={Q.objectif.titre}
        valeur={d.objectif}
        onChange={(objectif) => maj({ objectif })}
        placeholder={Q.objectif.aide}
        multiligne
      />

      <Question titre={Q.semaines.titre}>
        {Q.semaines.choix.map((c) => (
          <CarteOption key={c.valeur} titre={c.libelle} compacte selectionne={d.semaines === c.valeur} onPress={() => maj({ semaines: c.valeur })} />
        ))}
        <CarteOption titre={Q.semaines.dateImposee} compacte selectionne={d.dateImposee} onPress={() => maj({ dateImposee: !d.dateImposee })} />
      </Question>

      <Question titre={Q.seances.titre}>
        {Q.seances.choix.map((c) => (
          <CarteOption key={c.valeur} titre={c.libelle} compacte selectionne={d.seances === c.valeur} onPress={() => maj({ seances: c.valeur })} />
        ))}
      </Question>

      <Question titre={Q.duree.titre}>
        {Q.duree.choix.map((c) => (
          <CarteOption key={c.valeur} titre={c.libelle} compacte selectionne={d.duree === c.valeur} onPress={() => maj({ duree: c.valeur })} />
        ))}
      </Question>

      <Question titre={Q.niveau.titre}>
        {Q.niveau.choix.map((c) => (
          <CarteOption key={c.valeur} titre={c.libelle} compacte selectionne={d.niveau === c.valeur} onPress={() => maj({ niveau: c.valeur })} />
        ))}
      </Question>

      <ChampTexte
        libelle={Q.contraintes.titre}
        valeur={d.contraintes}
        onChange={(contraintes) => maj({ contraintes })}
        placeholder={Q.contraintes.aide}
        multiligne
      />

      {codeDemande && (
        <ChampTexte libelle="Code d’invitation" valeur={code} onChange={setCode} autoCapitalize="none" autoCorrect={false} />
      )}
      {erreur !== null && d.objectif.trim() !== '' && (
        <Texte variante="secondaire" couleur="alerte">
          {erreur}
        </Texte>
      )}
    </Page>
  );
}

function Question({ titre, children }: { titre: string; children: ReactNode }) {
  const st = useStyles(styles);
  return (
    <View style={st.bloc} accessibilityRole="radiogroup">
      <Texte variante="surtitre">{titre}</Texte>
      {children}
    </View>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    bloc: { gap: ESPACE.s },
    detail: { gap: ESPACE.xs },
    attente: { alignItems: 'center', gap: ESPACE.l, paddingVertical: ESPACE.xl },
  });
