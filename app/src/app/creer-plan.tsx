import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { adaptationDe, jourDe, totalSeances, type TypeParcours } from '../../../src/index.js';
import { ApercuPlan } from '../composants/ApercuPlan';
import { ModifierAvantAdoption } from '../composants/EditeurPlan';
import { ChampsMotif } from '../composants/ChampsMotif';
import { BoutonPrincipal, BoutonSecondaire, CarteContexte, CarteOption, ChampTexte, Entete, LienAction, Page, Texte } from '../composants/ui';
import { lireMesParcours, lireResumes, rangerLectures, remplacerParcours } from '../actions';
import { maintenant } from '../horloge';
import { dixieme, historiqueAEnvoyer, parcoursProposes, phraseConsentement, type ResumeParcours, rythmePropose } from '../logique/historique';
import { avertissementCharge, rythmeParDefaut } from '../logique/mesParcours';
import {
  DIAGNOSTIC_PAR_DEFAUT,
  LIBELLES_TYPE,
  NOTE_APPRENTISSAGE_BORNE,
  PHRASES_TYPE,
  apprentissageBorne,
  autresTypes,
  type Diagnostic,
  type MotifEchec,
  PHRASE_CONSENTEMENT,
  QUESTIONS_DIAGNOSTIC as Q,
  TEXTES_RELECTURE as T,
  contexteDuDiagnostic,
  demandeDepuisDiagnostic,
  diagnosticPourRecalcul,
  detailPlan,
  erreurDiagnostic,
} from '../logique/plan-genere';
import type { SourcePlan, SourceComplete } from '../parcours';
import { chercherLecturesEnLigne, creerPlanEnLigne, deposerPlanCree, lireCodeInvitation, retenirCode } from '../planIA';
import { completerSavoirsEnLigne } from '../savoirs';
import { ESPACE, type Theme, useStyles, useTheme } from '../theme';

type Phase =
  | { nom: 'diagnostic' }
  | { nom: 'attente' }
  | { nom: 'apercu'; source: SourceComplete }
  | { nom: 'echec'; motif: MotifEchec; message: string };

/**
 * Créer mon plan avec l'IA (lot 3, docs/spec-plan-ia.md, section 3) : le diagnostic (F2), la
 * génération en ligne (F3), puis la relecture du plan entier avec « Demander une autre
 * version » (F4). Le plan retenu est déposé pour l'écran d'origine (installation ou
 * « Changer de parcours »), qui le reprend au retour et montre son aperçu habituel.
 *
 * Lot M (docs/spec-motif.md) : « Pourquoi ? » suit l'objectif, avec une date précise et un
 * niveau visé repliés. Avec `?recalcul=<id>`, l'écran recalcule le plan d'un parcours en cours :
 * le diagnostic est prérempli et « Utiliser ce plan » remplace ce parcours.
 */
export default function CreerPlan() {
  const router = useRouter();
  const { recalcul } = useLocalSearchParams<{ recalcul?: string }>();
  const st = useStyles(styles);
  const { theme } = useTheme();
  const [d, setD] = useState<Diagnostic>(DIAGNOSTIC_PAR_DEFAUT);
  const [phase, setPhase] = useState<Phase>({ nom: 'diagnostic' });
  const [code, setCode] = useState('');
  const [codeDemande, setCodeDemande] = useState(false);
  const [remarque, setRemarque] = useState('');
  const [remarqueOuverte, setRemarqueOuverte] = useState(false);
  // Le type deviné ne convient pas : celui que la personne choisit est imposé aux essais suivants.
  const [typeImpose, setTypeImpose] = useState<TypeParcours | null>(null);
  const [typeOuvert, setTypeOuvert] = useState(false);
  // Lot R4 : les parcours passés proposés à l'envoi (cochés par défaut), le rythme prérempli.
  const [proposes, setProposes] = useState<ResumeParcours[]>([]);
  const [decoches, setDecoches] = useState<ReadonlySet<string>>(new Set());
  const [noteRythme, setNoteRythme] = useState<string | null>(null);
  const [autre, setAutre] = useState<{ objectif: string; seancesParSemaine: number } | null>(null);
  const [aRemplacer, setARemplacer] = useState<{ id: string; seances: number } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const aujourdhui = jourDe(maintenant());
  const erreur = erreurDiagnostic(d, aujourdhui);
  const maj = (p: Partial<Diagnostic>) => {
    // Un autre objectif : le type est de nouveau à deviner.
    if (p.objectif !== undefined) setTypeImpose(null);
    setD((x) => ({ ...x, ...p }));
  };

  useEffect(() => {
    void (async () => {
      const resumes = await lireResumes();
      setProposes(parcoursProposes(resumes));
      const m = await lireMesParcours();
      // Lot M : en recalcul, le parcours recalculé n'est pas « l'autre » parcours, et il préremplit le diagnostic.
      const cible = recalcul ? m.enCours.find((x) => x.entree.id === recalcul) : undefined;
      const enCours = m.enCours.find((x) => x.entree.id !== recalcul);
      const autreRythme = enCours ? enCours.parcours.suivi.plan.rythme.seances_par_semaine : null;
      if (enCours && autreRythme !== null) setAutre({ objectif: enCours.entree.objectif, seancesParSemaine: autreRythme });
      const propose = rythmePropose(resumes);
      const souhaite = Math.min(5, Math.max(2, propose?.valeur ?? DIAGNOSTIC_PAR_DEFAUT.seances));
      const seances = Math.min(5, Math.max(2, rythmeParDefaut(autreRythme, souhaite)));
      if (cible) {
        const plan = cible.parcours.suivi.plan;
        setD(
          diagnosticPourRecalcul(
            {
              objectif: cible.entree.objectif,
              seancesParSemaine: plan.rythme.seances_par_semaine,
              dureesSeances: plan.competences.flatMap((c) => c.etapes.flatMap((e) => e.seances.map((x) => x.duree_min))),
              dateCible: plan.date_cible,
              echeanceFixe: plan.echeance === 'fixe',
            },
            {
              ...(cible.entree.niveau ? { niveau: cible.entree.niveau } : {}),
              ...(cible.parcours.reglages.motivation ? { motivation: cible.parcours.reglages.motivation } : {}),
              ...(cible.entree.niveauVise ? { niveauVise: cible.entree.niveauVise } : {}),
              ...(cible.entree.echeance ? { echeance: cible.entree.echeance } : {}),
            },
            jourDe(maintenant()),
          ),
        );
        setARemplacer({ id: cible.entree.id, seances: totalSeances(plan) });
        return;
      }
      if (propose || autreRythme !== null) setD((x) => ({ ...x, seances }));
      if (propose) setNoteRythme(propose.phrase);
    })();
  }, []);

  const coches = proposes.filter((r) => !decoches.has(r.id));
  const basculer = (id: string) =>
    setDecoches((x) => {
      const n = new Set(x);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const charge = avertissementCharge(autre, d.seances);

  /** `type` : absent, le type est celui imposé, ou deviné par l'IA. */
  const lancer = async (avecRemarque?: string, type: TypeParcours | null = typeImpose) => {
    setTypeOuvert(false);
    setPhase({ nom: 'attente' });
    // Un code déjà accepté une fois est repris du téléphone : pas besoin de le retaper.
    const codeAEnvoyer = code.trim() || (await lireCodeInvitation()) || '';
    const r = await creerPlanEnLigne(
      demandeDepuisDiagnostic(d, aujourdhui, avecRemarque, historiqueAEnvoyer(coches), type ?? 'auto'),
      codeAEnvoyer || undefined,
    );
    if (r.ok) {
      retenirCode(codeAEnvoyer);
      setRemarque('');
      setRemarqueOuverte(false);
      setPhase({ nom: 'apercu', source: r.source });
    } else {
      if (r.motif === 'acces_refuse') setCodeDemande(true);
      setPhase({ nom: 'echec', motif: r.motif, message: r.message });
    }
  };

  const utiliser = (source: SourceComplete) => {
    if (aRemplacer) return confirmerRemplacement(source, aRemplacer.id);
    deposerPlanCree(source, contexteDuDiagnostic(d), code || undefined);
    router.back();
  };

  /** Lot M : le nouveau plan remplace le parcours recalculé, après confirmation. */
  const confirmerRemplacement = (source: SourceComplete, id: string) => {
    Alert.alert(
      'Remplacer ton plan ?',
      'Ton plan actuel s’arrête aujourd’hui et passe dans « Terminés et arrêtés ». Ce que tu as validé reste dans ton profil. Le nouveau plan commence aujourd’hui.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Remplacer',
          onPress: () =>
            void (async () => {
              setOccupe(true);
              try {
                const contexte = contexteDuDiagnostic(d);
                const r = await remplacerParcours(id, source, contexte);
                if (r.erreur || !r.parcours?.id) {
                  setPhase({ nom: 'echec', motif: 'interne', message: r.erreur ?? 'Le nouveau plan n’a pas pu commencer.' });
                  return;
                }
                const nouveauId = r.parcours.id;
                retenirCode(code);
                void chercherLecturesEnLigne(r.parcours.suivi.plan, contexte.niveau).then((l) => (l && l.length > 0 ? rangerLectures(nouveauId, l) : null));
                void completerSavoirsEnLigne(nouveauId, contexte.niveau);
                router.replace('/');
              } finally {
                setOccupe(false);
              }
            })(),
        },
      ],
      { cancelable: true },
    );
  };

  const entete = <Entete titre={aRemplacer ? 'Recalculer mon plan' : 'Créer mon plan'} onRetour={phase.nom === 'attente' ? undefined : () => router.back()} />;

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
    const type = source.plan.type;
    return (
      <Page entete={entete} pied={<BoutonPrincipal titre={T.utiliser} occupe={occupe} onPress={() => utiliser(source)} />}>
        <Texte variante="surtitre">{T.surtitre}</Texte>
        <ApercuPlan source={source} aujourdhui={aujourdhui} />
        {type && (
          <View style={st.bloc}>
            <CarteContexte surtitre={typeImpose ? T.typeChoisi : T.typeDevine} phrase={PHRASES_TYPE[type]} />
            {apprentissageBorne(type, demandeDepuisDiagnostic(d, aujourdhui)) && <Texte variante="secondaire">{NOTE_APPRENTISSAGE_BORNE}</Texte>}
            {typeOuvert ? (
              autresTypes(type).map((t) => (
                <BoutonSecondaire
                  key={t}
                  titre={`Refaire avec « ${LIBELLES_TYPE[t]} »`}
                  onPress={() => {
                    setTypeImpose(t);
                    void lancer(undefined, t);
                  }}
                />
              ))
            ) : (
              <LienAction titre={T.autreType} onPress={() => setTypeOuvert(true)} />
            )}
          </View>
        )}
        {adaptationDe(source.plan) !== null && <CarteContexte surtitre={T.adaptation} phrase={adaptationDe(source.plan)!} />}
        <View style={st.detail}>
          {detailPlan(source).map((l, i) => (
            <Texte key={`${i}-${l.texte}`} variante={l.niveau === 2 ? 'secondaire' : 'corps'} style={{ marginLeft: l.niveau * ESPACE.m }}>
              {l.texte}
            </Texte>
          ))}
        </View>
        {/* Lot J9 : modifier le plan à la main, en plus de demander une autre version. */}
        <ModifierAvantAdoption source={source} onChange={(s) => setPhase({ nom: 'apercu', source: s })} />
        {remarqueOuverte ? (
          <View style={st.bloc}>
            <ChampTexte libelle={T.remarque} valeur={remarque} onChange={setRemarque} placeholder={T.aideRemarque} multiligne autoFocus />
            {/* Une autre version garde le type affiché. */}
            <BoutonSecondaire titre={T.envoyerRemarque} onPress={() => void lancer(remarque, type ?? null)} />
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
          <Texte variante="secondaire">{phraseConsentement(PHRASE_CONSENTEMENT, coches.length)}</Texte>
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

      <ChampsMotif
        valeur={{ pourquoi: d.pourquoi, niveauVise: d.niveauVise, dateVisee: d.dateVisee }}
        onChange={(m) => maj(m)}
        ouvert={aRemplacer !== null && (d.niveauVise !== '' || d.dateVisee !== '')}
      />

      {aRemplacer && (
        <CarteContexte
          surtitre="Recalcul"
          phrase="Le nouveau plan remplacera celui en cours, à partir d’aujourd’hui. Ce que tu as validé est envoyé plus bas, pour ne pas le refaire."
        />
      )}

      <Question titre={d.dateVisee.trim() ? `${Q.semaines.titre} (remplacé par ta date)` : Q.semaines.titre}>
        {Q.semaines.choix.map((c) => (
          <CarteOption key={c.valeur} titre={c.libelle} compacte selectionne={d.semaines === c.valeur} onPress={() => maj({ semaines: c.valeur })} />
        ))}
        <CarteOption titre={Q.semaines.dateImposee} compacte selectionne={d.dateImposee} onPress={() => maj({ dateImposee: !d.dateImposee })} />
        {!d.dateImposee && !d.dateVisee.trim() && <Texte variante="secondaire">{Q.semaines.detailSansFin}</Texte>}
      </Question>

      <Question titre={Q.seances.titre}>
        {noteRythme && <Texte variante="secondaire">{noteRythme}</Texte>}
        {Q.seances.choix.map((c) => (
          <CarteOption key={c.valeur} titre={c.libelle} compacte selectionne={d.seances === c.valeur} onPress={() => maj({ seances: c.valeur })} />
        ))}
        {charge && <Texte variante="secondaire">{charge}</Texte>}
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

      {proposes.length > 0 && (
        <View style={st.bloc}>
          <Texte variante="surtitre">Ce que j’envoie aussi</Texte>
          <Texte variante="secondaire">Ce que tu as fait avant, pour un plan qui en tient compte. Décoche ce que tu ne veux pas envoyer.</Texte>
          {proposes.map((r) => {
            const v = r.competences.filter((c) => c.validee).length;
            return (
              <CarteOption
                key={r.id}
                titre={r.objectif}
                effet={`${v} compétence${v > 1 ? 's' : ''} validée${v > 1 ? 's' : ''} sur ${r.competences.length} · ${dixieme(r.rythmeTenu)} séance${r.rythmeTenu >= 2 ? 's' : ''} par semaine`}
                compacte
                selectionne={!decoches.has(r.id)}
                onPress={() => basculer(r.id)}
              />
            );
          })}
        </View>
      )}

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
