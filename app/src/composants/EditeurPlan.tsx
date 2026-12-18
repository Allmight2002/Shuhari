import { type ReactNode, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import type { ModificationPlan, Plan } from '../../../src/index.js';
import {
  CAPACITE_MAX,
  DROITS_AVANT_ADOPTION,
  type Droits,
  SEANCES_ETAPE_MAX,
  TITRE_ETAPE_MAX,
  libelleInsertion,
  lignesEditeur,
  lireNotions,
  modifierApercu,
  resumeAjout,
  seancesParDefaut,
} from '../logique/modifierPlan';
import { ESPACE, MESURES, type Theme, useStyles } from '../theme';
import { BoutonPrincipal, BoutonSecondaire, ChampTexte, Compteur, LienAction, Texte } from './ui';

/**
 * Éditeur du plan (lot J9, docs/spec-modifier-plan.md) : les compétences, leurs capacités et
 * leurs étapes, avec renommer, retirer et ajouter. Utilisé dans l'aperçu avant l'adoption et
 * dans l'écran « Modifier mon plan » d'un parcours en cours. `onModifier` applique la
 * modification et renvoie la phrase du refus, ou null si elle est faite.
 */

type Formulaire =
  | { genre: 'renommer_etape'; competence: number; etape: number; texte: string }
  | { genre: 'renommer_capacite'; competence: number; capacite: number; texte: string }
  | { genre: 'ajouter_capacite'; competence: number; texte: string }
  | { genre: 'ajouter_etape'; competence: number; position: number; titre: string; notions: string; seances: number };

export function EditeurPlan({
  plan,
  droits,
  onModifier,
}: {
  plan: Plan;
  droits: Droits;
  onModifier: (m: ModificationPlan) => Promise<string | null>;
}) {
  const st = useStyles(styles);
  const [form, setForm] = useState<Formulaire | null>(null);
  const [erreur, setErreur] = useState<string | undefined>(undefined);
  const [occupe, setOccupe] = useState(false);

  const envoyer = async (m: ModificationPlan) => {
    setOccupe(true);
    const e = await onModifier(m);
    setOccupe(false);
    if (e) {
      setErreur(e);
      return e;
    }
    setErreur(undefined);
    setForm(null);
    return null;
  };

  const confirmerRetrait = (titre: string, texte: string, m: ModificationPlan) =>
    Alert.alert(titre, texte, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        // Le refus d'un retrait s'affiche dans une alerte : la liste n'a pas de place pour lui.
        onPress: () =>
          void envoyer(m).then((e) => {
            if (e) Alert.alert('Rien n’a changé', e);
          }),
      },
    ]);

  if (form) {
    const fermer = () => {
      setForm(null);
      setErreur(undefined);
    };
    let contenu: ReactNode;
    let valider: () => void;
    if (form.genre === 'ajouter_etape') {
      contenu = (
        <>
          <Texte variante="secondaire">{libelleInsertion(plan, form.competence, form.position)}</Texte>
          <ChampTexte
            libelle="Titre de l’étape"
            valeur={form.titre}
            onChange={(t) => setForm({ ...form, titre: t })}
            maxLength={TITRE_ETAPE_MAX}
          />
          <ChampTexte
            libelle="Notions travaillées, séparées par des virgules"
            valeur={form.notions}
            onChange={(t) => setForm({ ...form, notions: t })}
            multiligne
          />
          <Texte variante="secondaire">Séances</Texte>
          <Compteur
            valeur={form.seances}
            min={1}
            max={SEANCES_ETAPE_MAX}
            onChange={(v) => setForm({ ...form, seances: v })}
            libelleMoins="Une séance de moins"
            libellePlus="Une séance de plus"
          />
          <Texte variante="secondaire">{resumeAjout(plan, form.seances)}</Texte>
        </>
      );
      valider = () =>
        void envoyer({
          action: 'ajouter_etape',
          competence: form.competence,
          position: form.position,
          titre: form.titre,
          notions: lireNotions(form.notions),
          seances: form.seances,
        });
    } else {
      const libelle =
        form.genre === 'renommer_etape' ? 'Nouveau titre de l’étape' : form.genre === 'renommer_capacite' ? 'Capacité' : 'Nouvelle capacité';
      contenu = (
        <ChampTexte
          libelle={libelle}
          valeur={form.texte}
          onChange={(t) => setForm({ ...form, texte: t })}
          maxLength={form.genre === 'renommer_etape' ? TITRE_ETAPE_MAX : CAPACITE_MAX}
          multiligne={form.genre !== 'renommer_etape'}
        />
      );
      valider = () =>
        void envoyer(
          form.genre === 'renommer_etape'
            ? { action: 'renommer_etape', competence: form.competence, etape: form.etape, titre: form.texte }
            : form.genre === 'renommer_capacite'
              ? { action: 'renommer_capacite', competence: form.competence, capacite: form.capacite, texte: form.texte }
              : { action: 'ajouter_capacite', competence: form.competence, texte: form.texte },
        );
    }
    return (
      <View style={st.formulaire}>
        <Texte variante="titreCarte" accessibilityRole="header">
          {plan.competences[form.competence]?.titre}
        </Texte>
        {contenu}
        {erreur && (
          <Texte couleur="alerte" accessibilityLiveRegion="polite">
            {erreur}
          </Texte>
        )}
        <BoutonPrincipal titre="Enregistrer" occupe={occupe} onPress={valider} />
        <BoutonSecondaire titre="Annuler" onPress={fermer} />
      </View>
    );
  }

  return (
    <View style={st.liste}>
      {lignesEditeur(plan, droits).map((c) => (
        <View key={c.index} style={st.competence}>
          <Texte variante="surtitre">Compétence {c.index + 1}</Texte>
          <Texte variante="titreCarte" accessibilityRole="header">
            {c.titre}
          </Texte>

          <Texte variante="secondaire">Capacités</Texte>
          {c.capacites.map((k) => (
            <View key={k.index} style={st.ligne}>
              <Texte>{k.texte}</Texte>
              <View style={st.actions}>
                <LienAction
                  titre="Renommer"
                  discret
                  onPress={() => setForm({ genre: 'renommer_capacite', competence: c.index, capacite: k.index, texte: k.texte })}
                />
                {k.retirable && (
                  <LienAction
                    titre="Retirer"
                    discret
                    onPress={() =>
                      confirmerRetrait('Retirer cette capacité ?', k.texte, {
                        action: 'retirer_capacite',
                        competence: c.index,
                        capacite: k.index,
                      })
                    }
                  />
                )}
              </View>
            </View>
          ))}
          <LienAction titre="Ajouter une capacité" onPress={() => setForm({ genre: 'ajouter_capacite', competence: c.index, texte: '' })} />

          <Texte variante="secondaire">Étapes</Texte>
          {c.etapes.map((e) => (
            <View key={e.place} style={[st.ligne, e.etat !== 'libre' && st.ligneFigee]}>
              <Texte>{e.titre}</Texte>
              <Texte variante="secondaire">
                {e.seances} séance{e.seances > 1 ? 's' : ''}
                {e.mention ? ` · ${e.mention}` : ''}
              </Texte>
              <View style={st.actions}>
                <LienAction
                  titre="Renommer"
                  discret
                  onPress={() => setForm({ genre: 'renommer_etape', competence: c.index, etape: e.place, texte: e.titre })}
                />
                {e.retirable && (
                  <LienAction
                    titre="Retirer"
                    discret
                    onPress={() =>
                      confirmerRetrait('Retirer cette étape ?', `« ${e.titre} » et ses séances quittent le plan.`, {
                        action: 'retirer_etape',
                        competence: c.index,
                        etape: e.place,
                      })
                    }
                  />
                )}
              </View>
            </View>
          ))}
          {c.insertions.length > 0 && (
            <LienAction
              titre="Ajouter une étape"
              onPress={() =>
                setForm({
                  genre: 'ajouter_etape',
                  competence: c.index,
                  position: c.insertions[c.insertions.length - 1]!,
                  titre: '',
                  notions: '',
                  seances: seancesParDefaut(plan),
                })
              }
            />
          )}
          {c.insertions.length > 1 && (
            <View style={st.actions}>
              {c.insertions.slice(0, -1).map((place) => (
                <LienAction
                  key={place}
                  titre={place === 0 ? 'Ajouter au début' : `Ajouter après « ${c.etapes[place - 1]?.titre ?? ''} »`}
                  discret
                  onPress={() =>
                    setForm({ genre: 'ajouter_etape', competence: c.index, position: place, titre: '', notions: '', seances: seancesParDefaut(plan) })
                  }
                />
              ))}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    liste: { gap: ESPACE.xl },
    competence: { gap: ESPACE.xs },
    formulaire: { gap: ESPACE.s },
    ligne: { gap: ESPACE.xxs, paddingVertical: ESPACE.xs, paddingLeft: ESPACE.m, borderLeftWidth: MESURES.traitFort, borderLeftColor: t.couleurs.accent },
    ligneFigee: { borderLeftColor: t.couleurs.bord },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACE.m },
  });

/**
 * Avant l'adoption (lot J9) : « Modifier le plan » sous l'aperçu ouvre l'éditeur ; chaque
 * modification remplace le plan de la source, rien n'est noté. `onChange` reçoit la source modifiée.
 */
export function ModifierAvantAdoption<S extends { plan: Plan; depart: string }>({
  source,
  onChange,
}: {
  source: S;
  onChange: (source: S) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert) return <LienAction titre="Modifier le plan" onPress={() => setOuvert(true)} centre />;
  return (
    <View style={{ gap: ESPACE.m }}>
      <Texte variante="secondaire">
        Renomme, retire ou ajoute une étape ou une capacité avant de commencer. Une étape ajoutée se termine par une auto-évaluation.
      </Texte>
      <EditeurPlan
        plan={source.plan}
        droits={DROITS_AVANT_ADOPTION}
        onModifier={async (m) => {
          const r = modifierApercu(source.plan, source.depart, m);
          if (!r.ok) return r.erreur;
          onChange({ ...source, plan: r.valeur });
          return null;
        }}
      />
      <LienAction titre="Fermer les modifications" onPress={() => setOuvert(false)} centre />
    </View>
  );
}
