import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ecrirePreferenceTheme, lirePreferenceTheme } from './preference';
import { type NomTheme, type Theme, THEME_PAR_DEFAUT, THEMES } from './themes';

interface ValeurTheme {
  theme: Theme;
  /** Change le thème tout de suite et l'enregistre (section 4.1). */
  choisirTheme: (nom: NomTheme) => void;
}

const Contexte = createContext<ValeurTheme>({ theme: THEMES[THEME_PAR_DEFAUT], choisirTheme: () => {} });

/** Thème courant et fonction pour en changer. Hors fournisseur : le thème par défaut. */
export function useTheme(): ValeurTheme {
  return useContext(Contexte);
}

/**
 * Lit le thème enregistré, le fournit à tous les écrans, et règle la barre d'état et le fond
 * de la barre de navigation du système (section 4.3). `onPret` est appelé une fois le thème lu.
 */
export function FournisseurTheme({ children, onPret }: { children: ReactNode; onPret?: () => void }) {
  const [nom, setNom] = useState<NomTheme | null>(null);

  useEffect(() => {
    let actif = true;
    void lirePreferenceTheme().then((n) => {
      if (actif) setNom(n);
    });
    return () => {
      actif = false;
    };
  }, []);

  useEffect(() => {
    if (nom !== null) onPret?.();
  }, [nom, onPret]);

  const theme = THEMES[nom ?? THEME_PAR_DEFAUT];

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.couleurs.fond).catch(() => {});
  }, [theme]);

  const choisirTheme = useCallback((n: NomTheme) => {
    setNom(n);
    void ecrirePreferenceTheme(n);
  }, []);

  const valeur = useMemo(() => ({ theme, choisirTheme }), [theme, choisirTheme]);

  return (
    <Contexte.Provider value={valeur}>
      <StatusBar style={theme.sombre ? 'light' : 'dark'} />
      {nom !== null && children}
    </Contexte.Provider>
  );
}

/**
 * Feuille de styles calculée à partir du thème courant, recalculée seulement quand le thème
 * change. Exemple : `const st = useStyles((t) => StyleSheet.create({ page: { backgroundColor: t.couleurs.fond } }))`.
 */
export function useStyles<T>(fabrique: (theme: Theme) => T): T {
  const { theme } = useTheme();
  // La fabrique est en général définie hors du composant : seule la valeur du thème compte.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => fabrique(theme), [theme]);
}
