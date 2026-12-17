import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { declarer } from '../actions';
import type { PropsCarte } from '../cartes';
import { BoutonPrincipal, CartePrincipale, ChampTexte, FeuilleBas, LienAction, Texte } from '../composants/ui';
import { contenuSeance } from '../logique/aujourdhui';
import { ESPACE } from '../theme';

/**
 * Carte principale « Prochaine séance » : la séance, « J'ai avancé », la ressource et
 * « Je bloque ». « J'ai avancé » ouvre une feuille du bas avec la note facultative
 * « Ce que je retiens » (décision D3) ; la déclaration sans note reste possible en un
 * geste depuis la notification.
 */
export function Seance({ vue, changer }: PropsCarte) {
  const router = useRouter();
  const c = contenuSeance(vue);
  const [feuille, setFeuille] = useState(false);
  const [note, setNote] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const enregistrer = async () => {
    setOccupe(true);
    const r = await declarer(note);
    setOccupe(false);
    if (r.parcours) changer(r.parcours);
    if (r.erreur) {
      setErreur(r.erreur);
      return;
    }
    setNote('');
    setErreur(null);
    setFeuille(false);
    setConfirmation('Séance notée.');
  };

  return (
    <CartePrincipale>
      <View style={{ gap: ESPACE.xxs }}>
        <Texte variante="surtitre">{c.surtitre}</Texte>
        <Texte variante="titreCarte">{c.titre}</Texte>
        {c.details !== null && <Texte variante="secondaire">{c.details}</Texte>}
      </View>
      {c.peutAvancer && (
        <BoutonPrincipal
          titre="J’ai avancé"
          onPress={() => {
            setConfirmation(null);
            setErreur(null);
            setFeuille(true);
          }}
        />
      )}
      {confirmation !== null && (
        <Texte variante="secondaire" accessibilityLiveRegion="polite" centre>
          {confirmation}
        </Texte>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: ESPACE.xl }}>
        {c.url !== null && <LienAction titre="Ouvrir la ressource" navigation onPress={() => void Linking.openURL(c.url!)} />}
        <LienAction titre="Je bloque" navigation onPress={() => router.push('/bloque')} />
      </View>

      <FeuilleBas ouverte={feuille} onFermer={() => setFeuille(false)} titre="Séance faite">
        <ChampTexte
          libelle="Ce que je retiens (facultatif)"
          valeur={note}
          onChange={setNote}
          multiligne
          erreur={erreur ?? undefined}
        />
        <BoutonPrincipal titre="Enregistrer" occupe={occupe} onPress={() => void enregistrer()} />
      </FeuilleBas>
    </CartePrincipale>
  );
}
