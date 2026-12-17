import { useRouter } from 'expo-router';
import { entreesPlus } from '../logique/aujourdhui';
import { MENU } from '../menu';
import { CarteOption } from './ui';

/**
 * Section « Plus » des Réglages (sections 8 et 10.9) : les entrées du registre menu.ts que
 * les onglets ne couvrent pas (Sauvegarde, Je suis bloqué), une CarteOption chacune.
 * Le surtitre de la section est posé par l'écran qui l'affiche. Rien si aucune entrée.
 */
export function Menu() {
  const router = useRouter();
  return (
    <>
      {entreesPlus(MENU).map((e) => (
        <CarteOption key={e.route} titre={e.libelle} compacte onPress={() => router.push(e.route)} />
      ))}
    </>
  );
}
