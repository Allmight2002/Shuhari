import { Link } from 'expo-router';
import { Text } from 'react-native';
import { MENU } from '../menu';
import { COULEURS, s } from '../theme';

/** Liens du registre menu.ts, dans le style du lien « Réglages » ; rien si le registre est vide. */
export function Menu() {
  return (
    <>
      {MENU.map((e) => (
        <Link key={e.route} href={e.route} asChild>
          <Text style={[s.texte, { color: COULEURS.accent, marginTop: 12 }]}>{e.libelle}</Text>
        </Link>
      ))}
    </>
  );
}
