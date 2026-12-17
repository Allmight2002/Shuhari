import { Redirect } from 'expo-router';

/**
 * Ancienne route de l'onglet Carte (lots A5, V4d). Depuis le lot S, la carte est l'écran
 * principal : /galaxie mène à l'accueil, pour que les anciens liens marchent encore.
 */
export default function AncienneCarte() {
  return <Redirect href="/" />;
}
