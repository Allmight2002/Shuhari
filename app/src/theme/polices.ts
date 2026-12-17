import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { POLICES } from './themes';

/**
 * Fichiers des polices à charger avec expo-font (section 5). Seules les graisses listées
 * par la spécification sont importées, une par une, pour ne pas alourdir l'APK.
 */
export const FICHIERS_POLICES = {
  [POLICES.outfit400]: Outfit_400Regular,
  [POLICES.outfit600]: Outfit_600SemiBold,
  [POLICES.spaceGrotesk600]: SpaceGrotesk_600SemiBold,
  [POLICES.fraunces600]: Fraunces_600SemiBold,
  [POLICES.inter400]: Inter_400Regular,
  [POLICES.inter600]: Inter_600SemiBold,
};
