import { type CompagnonChoisi, compagnonDe, compagnonParDefaut, erreurNom, nomRetenu } from '../compagnon-choisi';
import { personnage } from '../univers';
import * as Notifications from 'expo-notifications';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { jourDe, type Reglages } from '../../../src/index.js';
import { enregistrer, ouvrir } from '../actions';
import { ApercuTheme } from '../composants/ApercuTheme';
import { Autorisations } from '../composants/Autorisations';
import { ChampMotivation, ChampsPlage, ChoixCompagnon, ChoixTon } from '../composants/FormulaireReglages';
import { ChampHeureSeance, ChampPrenom, InterrupteursRappels } from '../composants/Rappels';
import { AjoutSavoirs } from '../composants/Savoirs';
import { type Profil, avecPrenom, erreurPrenom, profilDe, profilParDefaut } from '../profil';
import { BoutonPrincipal, BoutonSecondaire, CarteOption, Chargement, Entete, LienAction, Page, Texte } from '../composants/ui';
import { maintenant } from '../horloge';
import { messagesAVenir } from '../logique/aujourdhui';
import { libelleMessagesAVenir, NOTE_ENREGISTRE, OPTIONS_THEME, reglagesModifies } from '../logique/reglages';
import { type Parcours, erreursReglages } from '../parcours';
import { effacer } from '../stockage';
import { ESPACE, type Theme, useStyles, useTheme } from '../theme';

/**
 * Réglages (lots V4c, S et N, section 10.9) : six sections (lot N : « Toi » en tête) (la section « Plus » est devenue le
 * menu de l'accueil, lot S) séparées par un surtitre. Le thème
 * s'applique tout de suite ; les autres réglages s'enregistrent avec « Enregistrer », qui
 * n'apparaît en bas que lorsqu'il y a quelque chose à enregistrer.
 */
export default function ReglagesEcran() {
  const router = useRouter();
  const st = useStyles(styles);
  const { theme, choisirTheme } = useTheme();
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [reglages, setReglages] = useState<Reglages | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [messagesDeplies, setMessagesDeplies] = useState(false);
  /** Lot U2 : personnage choisi et nom tel qu'il est tapé. */
  const [compagnon, setCompagnon] = useState<CompagnonChoisi>(compagnonParDefaut());
  const [nom, setNom] = useState('');
  /** Lot N : le prénom tel qu'il est tapé et les interrupteurs des rappels. */
  const [prenom, setPrenom] = useState('');
  const [profil, setProfil] = useState<Profil>(profilParDefaut());

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then((p) => {
        setParcours(p);
        setReglages(p?.reglages ?? null);
        if (p) {
          setCompagnon(compagnonDe(p));
          setNom(compagnonDe(p).nom);
          setProfil(profilDe(p));
          setPrenom(profilDe(p).prenom ?? '');
        }
      });
    }, []),
  );

  if (parcours === undefined) return <Chargement />;
  if (parcours === null || reglages === null) return <Redirect href="/installation" />;

  const erreurs = erreursReglages(reglages);
  const choisi: CompagnonChoisi = { personnage: compagnon.personnage, nom: nomRetenu(nom, compagnon.personnage) };
  const avant = compagnonDe(parcours);
  const profilChoisi = avecPrenom(profil, prenom);
  const modifie =
    reglagesModifies(parcours.reglages, reglages) ||
    avant.personnage !== choisi.personnage ||
    avant.nom !== choisi.nom ||
    JSON.stringify(profilDe(parcours)) !== JSON.stringify(profilChoisi);
  const messages = messagesAVenir(parcours, jourDe(maintenant()));

  const changer = (r: Reglages) => {
    setNote(null);
    setReglages(r);
  };

  const sauver = async () => {
    setOccupe(true);
    try {
      // Changer de compagnon ne touche ni au journal ni au palier (section 6.2).
      const p = await enregistrer({ ...parcours, reglages, compagnon: choisi, profil: profilChoisi });
      setParcours(p);
      setReglages(p.reglages);
      setProfil(profilDe(p));
      setPrenom(profilDe(p).prenom ?? '');
      setNote(NOTE_ENREGISTRE);
    } catch {
      setNote('Les réglages n’ont pas pu être enregistrés. Réessaie.');
    } finally {
      setOccupe(false);
    }
  };

  const recommencer = () =>
    Alert.alert('Recommencer le parcours ?', 'Toutes tes séances déclarées seront effacées de ce téléphone.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Recommencer',
        style: 'destructive',
        onPress: () =>
          void (async () => {
            await Notifications.cancelAllScheduledNotificationsAsync();
            await effacer();
            router.replace('/installation');
          })(),
      },
    ]);

  const pied = modifie ? (
    <BoutonPrincipal titre="Enregistrer" desactive={erreurs.length > 0 || erreurNom(nom) !== null || erreurPrenom(prenom) !== null} occupe={occupe} onPress={() => void sauver()} />
  ) : note ? (
    <Texte variante="secondaire" centre accessibilityLiveRegion="polite">
      {note}
    </Texte>
  ) : undefined;

  return (
    <Page entete={<Entete titre="Réglages" onRetour={() => router.back()} />} pied={pied}>
      <Section titre="Toi">
        <ChampPrenom
          libelle="Ton prénom"
          valeur={prenom}
          onChange={(t) => {
            setNote(null);
            setPrenom(t);
          }}
        />
      </Section>

      <Section titre="Apparence">
        <View style={st.liste} accessibilityRole="radiogroup">
          {OPTIONS_THEME.map((o) => (
            <CarteOption
              key={o.nom}
              titre={o.titre}
              selectionne={theme.nom === o.nom}
              onPress={() => choisirTheme(o.nom)}
              apres={<ApercuTheme couleurs={o.apercu} />}
            />
          ))}
        </View>
      </Section>

      <Section titre="Compagnon">
        <ChoixTon valeur={reglages} onChange={changer} />
        <ChoixCompagnon
          valeur={reglages}
          compagnon={compagnon}
          nom={nom}
          onChange={(r, c) => {
            changer(r);
            // Le nom suit le personnage, sauf si l'utilisateur en avait donné un.
            if (nom.trim() === '' || nom.trim() === personnage(compagnon.personnage).nomParDefaut) setNom(c.nom);
            setCompagnon(c);
          }}
          onNom={(t) => {
            setNote(null);
            setNom(t);
          }}
        />
        <ChampMotivation valeur={reglages} onChange={changer} />
      </Section>

      <Section titre="Messages">
        <ChampHeureSeance libelle="Heure de ta séance" valeur={reglages} onChange={changer} />
        <ChampsPlage valeur={reglages} onChange={changer} />
        <InterrupteursRappels
          profil={profil}
          plage={reglages.plage}
          onChange={(x) => {
            setNote(null);
            setProfil(x);
          }}
        />
        <AjoutSavoirs key={parcours.id} parcours={parcours} onAjoute={setParcours} />
        <LienAction
          titre={libelleMessagesAVenir(messages.length, messagesDeplies)}
          icone={messagesDeplies ? 'moins' : 'plus'}
          desactive={messages.length === 0}
          onPress={() => setMessagesDeplies(!messagesDeplies)}
        />
        {messagesDeplies &&
          messages.map((m, i) => (
            <View key={`${m.quand}-${i}`} style={st.message}>
              <Texte variante="secondaire">{m.quand}</Texte>
              <Texte>{m.texte}</Texte>
            </View>
          ))}
      </Section>

      <Section titre="Autorisations">
        <Autorisations />
      </Section>

      <Section titre="Parcours">
        <BoutonSecondaire titre="Recommencer le parcours" onPress={recommencer} />
      </Section>
    </Page>
  );
}

/** Une section de Réglages : son surtitre, puis son contenu. */
function Section({ titre, children }: { titre: string; children: ReactNode }) {
  const st = useStyles(styles);
  return (
    <View style={st.section}>
      <Texte variante="surtitre" accessibilityRole="header">
        {titre}
      </Texte>
      {children}
    </View>
  );
}

const styles = (_t: Theme) =>
  StyleSheet.create({
    section: { gap: ESPACE.s },
    liste: { gap: ESPACE.s },
    message: { gap: ESPACE.xxs },
  });
