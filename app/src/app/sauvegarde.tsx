import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { enregistrer, lireMesParcours, lireTousLesParcours, modifier, ouvrir, restaurerTout } from '../actions';
import { CarteContexte, CarteOption, Chargement, Entete, Page, Texte } from '../composants/ui';
import { jourEnClair, maintenant } from '../horloge';
import {
  TAILLE_MAX,
  confirmationRestauration,
  confirmationRestaurationComplete,
  fichierExport,
  lireFichier,
  lireTousLesParcours as tousDuFichier,
  type SauvegardeComplete,
  phraseResume,
  remplacerPar,
  resumer,
} from '../logique/sauvegarde';
import { ACTIONS_SAUVEGARDE } from '../logique/reglages';
import type { Parcours } from '../parcours';
import { ESPACE, useStyles } from '../theme';

/**
 * Sauvegarde du parcours (lot A8) : export du journal dans un fichier partagé,
 * import d'un fichier exporté, avec confirmation avant de remplacer le parcours.
 * Sans parcours (ouvert depuis l'installation, lot C), l'écran ne propose que la restauration.
 * Le contenu du journal n'est jamais journalisé ; les erreurs techniques ne
 * sont jamais affichées telles quelles.
 */

/** Dossier temporaire des exports : vidé à chaque export, il ne garde que le dernier fichier. */
const DOSSIER_EXPORT = 'sauvegarde';

async function partager(nom: string, texte: string): Promise<void> {
  const dossier = new Directory(Paths.cache, DOSSIER_EXPORT);
  if (dossier.exists) dossier.delete();
  dossier.create({ intermediates: true, idempotent: true });
  const fichier = new File(dossier, nom);
  fichier.create({ overwrite: true });
  await fichier.write(texte);
  await Sharing.shareAsync(fichier.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Enregistrer la sauvegarde Shuhari',
  });
}

export default function SauvegardeEcran() {
  const router = useRouter();
  const st = useStyles(styles);
  const [parcours, setParcours] = useState<Parcours | null | undefined>(undefined);
  const [note, setNote] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (parcours === undefined) return <Chargement />;
  const aujourdhui = jourDe(maintenant());

  const exporter = async () => {
    setNote(null);
    setErreur(null);
    if (!(await Sharing.isAvailableAsync())) {
      setErreur('Le partage de fichiers n’est pas disponible sur ce téléphone.');
      return;
    }
    setOccupe(true);
    try {
      // Relu sous le verrou, pour exporter le parcours tel qu'il est enregistré à cet instant.
      const p = (await ouvrir()) ?? parcours;
      if (!p) return;
      // Lot R : la sauvegarde contient tous les parcours, l'index et le profil (version 2).
      const f = fichierExport(p, maintenant(), await lireTousLesParcours(p));
      await partager(f.nom, f.texte);
      setNote(`Sauvegarde « ${f.nom} » prête. Garde-la hors du téléphone (Drive, mail, ordinateur).`);
    } catch {
      setErreur('L’export n’a pas pu se faire. Rien n’a été changé ; réessaie.');
    } finally {
      setOccupe(false);
    }
  };

  const remplacer = async (importe: Parcours) => {
    setOccupe(true);
    try {
      // Sans parcours en cours (depuis l'installation), le parcours importé est simplement enregistré.
      const r = parcours === null ? { parcours: await enregistrer(importe) } : await modifier(remplacerPar(importe));
      if (('erreur' in r && r.erreur) || !r.parcours) {
        setErreur('La restauration n’a pas pu se faire. Le parcours en cours n’a pas été changé.');
        return;
      }
      // Depuis l'installation, l'écran d'installation ne doit pas rester sous Aujourd'hui.
      if (parcours === null && router.canDismiss()) router.dismissAll();
      setParcours(r.parcours);
      router.replace('/');
    } catch {
      setErreur('La restauration n’a pas pu se faire. Réessaie avant de supprimer quoi que ce soit.');
    } finally {
      setOccupe(false);
    }
  };

  const restaurerComplete = async (c: SauvegardeComplete) => {
    setOccupe(true);
    try {
      const p = await restaurerTout(c);
      if (parcours === null && router.canDismiss()) router.dismissAll();
      setParcours(p);
      router.replace(p ? '/' : '/mes-parcours');
    } catch {
      setErreur('La restauration n’a pas pu se faire. Réessaie avant de supprimer quoi que ce soit.');
    } finally {
      setOccupe(false);
    }
  };

  const importer = async () => {
    setNote(null);
    setErreur(null);
    let texte: string;
    try {
      const choix = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
      if (choix.canceled) return;
      const asset = choix.assets[0];
      if (!asset) return;
      if (asset.size !== undefined && asset.size > TAILLE_MAX) {
        setErreur('Ce fichier est bien trop gros pour être une sauvegarde Shuhari. Rien n’a été changé.');
        return;
      }
      const fichier = new File(asset.uri);
      texte = await fichier.text();
      // La copie faite par le sélecteur contient le journal : elle n'a plus d'utilité une fois lue.
      // Seulement dans le cache de l'application : jamais le fichier d'origine de l'utilisateur.
      if (fichier.uri.startsWith(Paths.cache.uri)) {
        try {
          fichier.delete();
        } catch {
          // Copie déjà nettoyée : sans conséquence.
        }
      }
    } catch {
      setErreur('Le fichier n’a pas pu être lu. Rien n’a été changé.');
      return;
    }
    const lecture = lireFichier(texte, maintenant());
    if (!lecture.ok) {
      setErreur(lecture.raison);
      return;
    }
    // Lot R : une sauvegarde de version 2 remplace tous les parcours ; une plus ancienne, le seul
    // parcours affiché, comme avant.
    const complete = tousDuFichier(texte, lecture.parcours, maintenant());
    if (complete === false) {
      setErreur('Cette sauvegarde est abîmée : un de ses parcours ne peut pas être relu. Rien n’a été changé.');
      return;
    }
    if (complete) {
      const surLeTelephone = (await lireMesParcours()).index.parcours.length;
      const cc = confirmationRestaurationComplete(complete, surLeTelephone);
      Alert.alert(
        cc.titre,
        cc.message,
        [
          { text: 'Annuler', style: 'cancel' },
          { text: cc.bouton, style: surLeTelephone > 0 ? 'destructive' : 'default', onPress: () => void restaurerComplete(complete) },
        ],
        { cancelable: true },
      );
      return;
    }
    const actuel = parcours ? phraseResume(resumer(parcours, aujourdhui), jourEnClair) : null;
    const nouveau = phraseResume(lecture.resume, jourEnClair);
    const c = confirmationRestauration(lecture.resume.objectif, nouveau, actuel);
    Alert.alert(
      c.titre,
      c.message,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: c.bouton, style: actuel ? 'destructive' : 'default', onPress: () => void remplacer(lecture.parcours) },
      ],
      { cancelable: true },
    );
  };

  if (parcours === null) {
    return (
      <Page entete={<Entete titre="Restaurer" onRetour={() => router.back()} />}>
        <View style={st.intro}>
          <Texte>Choisis le fichier « shuhari-journal-….json » exporté depuis Shuhari.</Texte>
          <Texte>Ton parcours reprend là où il en était.</Texte>
        </View>
        {erreur && <CarteContexte surtitre="Rien n’a changé" puce="alerte" phrase={erreur} />}
        <CarteOption
          titre={ACTIONS_SAUVEGARDE.restaurer.titre}
          effet={ACTIONS_SAUVEGARDE.restaurer.effet}
          desactive={occupe}
          accessibilityHint="Le fichier est vérifié, puis tu confirmes."
          onPress={() => void importer()}
        />
      </Page>
    );
  }

  return (
    <Page entete={<Entete titre="Sauvegarde" onRetour={() => router.back()} />}>
      <View style={st.intro}>
        <Texte>Tes parcours n’existent que sur ce téléphone.</Texte>
        <Texte>Exporte-les pour les garder, ou pour les retrouver sur un autre téléphone. La sauvegarde contient tous tes parcours et ton profil.</Texte>
      </View>

      {erreur && <CarteContexte surtitre="Rien n’a changé" puce="alerte" phrase={erreur} />}
      {note && <CarteContexte surtitre="Sauvegarde prête" phrase={note} />}

      <View style={st.liste}>
        <CarteOption
          titre={ACTIONS_SAUVEGARDE.exporter.titre}
          effet={ACTIONS_SAUVEGARDE.exporter.effet}
          desactive={occupe}
          onPress={() => void exporter()}
        />
        <CarteOption
          titre={ACTIONS_SAUVEGARDE.importer.titre}
          effet={ACTIONS_SAUVEGARDE.importer.effet}
          desactive={occupe}
          accessibilityHint="Le fichier est vérifié, puis tu confirmes le remplacement."
          onPress={() => void importer()}
        />
      </View>

      <Texte variante="secondaire">Parcours en cours : {phraseResume(resumer(parcours, aujourdhui), jourEnClair)}</Texte>
    </Page>
  );
}

const styles = () =>
  StyleSheet.create({
    intro: { gap: ESPACE.xs },
    liste: { gap: ESPACE.s },
  });
