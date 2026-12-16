import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';
import { jourDe } from '../../../src/index.js';
import { modifier, ouvrir } from '../actions';
import { Bouton } from '../composants/Bouton';
import { jourEnClair, maintenant } from '../horloge';
import { TAILLE_MAX, fichierExport, lireFichier, phraseResume, remplacerPar, resumer } from '../logique/sauvegarde';
import type { Parcours } from '../parcours';
import { s } from '../theme';

/**
 * Sauvegarde du parcours (lot A8) : export du journal dans un fichier partagé,
 * import d'un fichier exporté, avec confirmation avant de remplacer le parcours.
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
  const [parcours, setParcours] = useState<Parcours | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void ouvrir().then(setParcours);
    }, []),
  );

  if (!parcours) return null;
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
      const f = fichierExport(p, maintenant());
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
      const r = await modifier(remplacerPar(importe));
      if (r.erreur || !r.parcours) {
        setErreur('La restauration n’a pas pu se faire. Le parcours en cours n’a pas été changé.');
        return;
      }
      setParcours(r.parcours);
      router.replace('/');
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
    const actuel = phraseResume(resumer(parcours, aujourdhui), jourEnClair);
    const nouveau = phraseResume(lecture.resume, jourEnClair);
    Alert.alert(
      'Remplacer le parcours en cours ?',
      `Sauvegarde : ${lecture.resume.objectif}\n${nouveau}\n\nParcours en cours, qui sera effacé de ce téléphone :\n${actuel}\n\nExporte-le d’abord si tu veux le garder.`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Remplacer', style: 'destructive', onPress: () => void remplacer(lecture.parcours) },
      ],
      { cancelable: true },
    );
  };

  return (
    <ScrollView style={s.page} contentContainerStyle={s.contenu}>
      <Stack.Screen options={{ title: 'Sauvegarde' }} />
      <Text style={s.texte}>
        Ton parcours n’existe que sur ce téléphone. Pour le garder, ou le retrouver sur un autre téléphone, exporte-le
        dans un fichier et range ce fichier ailleurs.
      </Text>

      <Text style={s.sous}>Exporter</Text>
      <Text style={s.petit}>{phraseResume(resumer(parcours, aujourdhui), jourEnClair)}</Text>
      <Bouton titre="Exporter le journal" desactive={occupe} onPress={() => void exporter()} />

      <Text style={s.sous}>Restaurer</Text>
      <Text style={s.petit}>
        Choisis un fichier exporté par Shuhari. Il est vérifié avant tout : tu confirmes ensuite le remplacement du
        parcours en cours.
      </Text>
      <Bouton second titre="Importer une sauvegarde" desactive={occupe} onPress={() => void importer()} />

      {note && <Text style={s.texte}>{note}</Text>}
      {erreur && <Text style={s.erreur}>{erreur}</Text>}
    </ScrollView>
  );
}
