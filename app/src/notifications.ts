import * as Notifications from 'expo-notifications';
import { type Plan, jourDe } from '../../src/index.js';
import { dateDe, maintenant } from './horloge';
import { lireJourReporte } from './jourReporte';
import { noterQuestionsPassees } from './logique/humeur';
import { COULEUR_SAVOIR } from './theme/themes';
import { CATEGORIES_LEGERES, type ContexteRappels, PREFIXES_LEGERS, PREFIXE_SAVOIR, fileLegere, fileSavoir, habillerMessage } from './logique/rappels';
import type { Parcours } from './parcours';
import { type CategorieNotification, REPONSES, habillage, registre } from './reponses';
import { ecrireHumeur, lireHumeur } from './stockage';

/**
 * Notifications locales : la file calculée par le moteur est programmée sur le
 * téléphone ; les boutons répondent sans ouvrir l'application (voir tache.ts).
 * Les catégories et leurs boutons viennent du registre reponses.ts.
 */

export const CANAL = 'shuhari-messages';
/** Lot N : canal des petites questions et du mot du jour, sans son ni vibration. */
export const CANAL_LEGER = 'shuhari-legers';
/** « Le saviez-vous ? » : canal à part, silencieux, que l'on peut couper seul (section 6.4). */
export const CANAL_SAVOIR = 'shuhari-saviez-vous';

const PREFIXE = 'msg-';
const PREFIXES = [PREFIXE, ...Object.values(PREFIXES_LEGERS), PREFIXE_SAVOIR];

async function declarer(categories: readonly Pick<CategorieNotification, 'id' | 'boutons'>[]): Promise<void> {
  for (const c of categories) {
    await Notifications.setNotificationCategoryAsync(
      c.id,
      c.boutons.map((b) => ({
        identifier: b.id,
        buttonTitle: b.titre,
        ...(b.saisie ? { textInput: { submitButtonTitle: b.saisie.envoyer, placeholder: b.saisie.indication } } : {}),
        options: { opensAppToForeground: b.ouvreApplication ?? false },
      })),
    );
  }
}

/** Déclare le canal et les catégories fixes du registre (libellés de 10 caractères au plus). */
export async function preparerNotifications(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CANAL, {
    name: 'Messages du compagnon',
    description: 'Un message par jour au plus',
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync(CANAL_LEGER, {
    name: 'Petites questions et mot du jour',
    description: 'Deux par jour au plus, sans son ni vibration',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
    vibrationPattern: null,
  });
  await Notifications.setNotificationChannelAsync(CANAL_SAVOIR, {
    name: 'Le saviez-vous ?',
    description: 'Un fait sur ce que tu apprends, un jour sur deux, sans son ni vibration',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
    vibrationPattern: null,
    lightColor: COULEUR_SAVOIR,
  });
  await declarer(REPONSES);
  await declarer(CATEGORIES_LEGERES);
}

/** Identifiants déjà déclarés pour le plan courant, pour ne pas tout redéclarer à chaque programmation. */
let declarees = '';

/**
 * Déclare les catégories des questions de révision du plan du parcours (lot P1, section
 * 8.2). Appelée avant chaque programmation : à l'ouverture, dans la tâche en arrière-plan
 * et après chaque changement de parcours (nouveau plan, restauration).
 */
export async function preparerCategories(plan: Plan): Promise<void> {
  const categories = registre(plan).slice(REPONSES.length);
  const signature = categories.map((c) => c.id).join(',');
  if (signature === declarees) return;
  await declarer(categories);
  declarees = signature;
}

/**
 * Remplace toutes les notifications programmées : la file du moteur (rappel du soir et autres
 * messages), puis les rappels légers du matin et de l'après-midi et les « Le saviez-vous ? »
 * (lot N). Les questions dont
 * l'heure est passée sont notées posées avant le calcul.
 */
export async function programmer(p: Parcours): Promise<void> {
  await preparerCategories(p.suivi.plan);
  const quand = maintenant();
  const [humeurLue, reporte] = await Promise.all([lireHumeur(), lireJourReporte()]);
  const humeur = noterQuestionsPassees(humeurLue, quand);
  const contexte: ContexteRappels = { parcours: p, humeur, reporte, maintenant: quand };
  const legers = fileLegere(contexte);
  await ecrireHumeur({
    ...humeur,
    programmees: legers.filter((n) => n.categorie !== null).map((n) => ({ jour: n.donnees.jour!, moment: n.moment, quand: n.quand })),
  });

  const deja = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    deja
      .filter((n) => PREFIXES.some((x) => n.identifier.startsWith(x)))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  const aujourdhui = jourDe(quand);
  for (const n of p.file) {
    const h = habillage(n, p);
    const texte = habillerMessage(n, h.texte, contexte, aujourdhui);
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIXE}${n.quand}`,
      content: {
        title: texte.titre,
        body: texte.corps,
        // La catégorie est aussi dans les données : actions.ts aiguille la réponse avec elle.
        data: { ...h.donnees, cle: n.cle, quand: n.quand, ...(h.categorie ? { categorie: h.categorie } : {}) },
        ...(h.categorie ? { categoryIdentifier: h.categorie } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: CANAL },
    });
  }
  for (const n of legers) {
    await Notifications.scheduleNotificationAsync({
      identifier: n.identifiant,
      content: {
        title: n.titre,
        ...(n.corps ? { body: n.corps } : {}),
        data: { ...n.donnees, ...(n.categorie ? { categorie: n.categorie } : {}) },
        ...(n.categorie ? { categoryIdentifier: n.categorie } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: CANAL_LEGER },
    });
  }
  // « Le saviez-vous ? » : sans bouton, texte déplié par Android, hors du plafond de trois.
  for (const n of fileSavoir(p, quand)) {
    await Notifications.scheduleNotificationAsync({
      identifier: n.identifiant,
      content: { title: n.titre, body: n.corps, color: COULEUR_SAVOIR, data: { savoir: true } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: CANAL_SAVOIR },
    });
  }
}

/**
 * Une notification ne prend qu'une réponse : elle est remplacée par une confirmation, sans
 * boutons. `legere` : sur le canal sans son (petites questions).
 */
export async function confirmer(identifiant: string, texte: string, legere = false): Promise<void> {
  await Notifications.dismissNotificationAsync(identifiant).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier: identifiant,
    content: { title: 'Noté', body: texte },
    trigger: { channelId: legere ? CANAL_LEGER : CANAL },
  });
}

/** Retire de l'écran une petite question répondue dans l'application. */
export async function retirer(identifiant: string): Promise<void> {
  await Notifications.dismissNotificationAsync(identifiant).catch(() => undefined);
}
