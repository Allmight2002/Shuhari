import * as Notifications from 'expo-notifications';
import { type Plan, jourDe } from '../../src/index.js';
import { dateDe, maintenant } from './horloge';
import { lireJourReporte } from './jourReporte';
import { noterQuestionsPassees } from './logique/humeur';
import { COULEUR_SAVOIR } from './theme/themes';
import { CATEGORIES_LEGERES, type ContexteRappels, PREFIXES_LEGERS, PREFIXE_SAVOIR, fileLegere, habillerMessage } from './logique/rappels';
import { PREFIXE_SOUVENIR, fileCreux } from './logique/souvenirs';
import { type Parcours, actualiser } from './parcours';
import { enCours } from './logique/mesParcours';
import { fileCommune } from './logique/deuxParcours';
import { type CategorieNotification, REPONSES, habillage, registre } from './reponses';
import { ecrire, ecrireHumeur, lireAutresEnCours, lireHumeur, lireIndexStocke } from './stockage';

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
/** Lot J5 : rappels qui se souviennent, canal à part et silencieux, que l'on peut couper seul. */
export const CANAL_SOUVENIRS = 'shuhari-souvenirs';

const PREFIXE = 'msg-';

/**
 * Lot R3 (docs/spec-ressources-et-profil.md, section 6.6) : deux parcours en cours qui ont
 * chacun un message le même jour tiennent dans une seule notification. Ses boutons ouvrent
 * l'application, puisqu'on ne sait pas quelle séance a été faite.
 */
export const CATEGORIE_DEUX_SEANCES = 'deux_seances';
const DEUX_SEANCES = {
  id: CATEGORIE_DEUX_SEANCES,
  boutons: [
    { id: 'deux_fait', titre: 'J’ai fait', ouvreApplication: true },
    { id: 'deux_demain', titre: 'Demain', ouvreApplication: true },
  ],
} as const;
const PREFIXES = [PREFIXE, ...Object.values(PREFIXES_LEGERS), PREFIXE_SAVOIR, PREFIXE_SOUVENIR];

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
  await Notifications.setNotificationChannelAsync(CANAL_SOUVENIRS, {
    name: 'Rappels de ton parcours',
    description: 'Deux par semaine au plus, à la place du « Le saviez-vous ? », sans son ni vibration',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
    vibrationPattern: null,
  });
  await declarer(REPONSES);
  await declarer(CATEGORIES_LEGERES);
  await declarer([DEUX_SEANCES]);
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

/** Retire toutes les notifications programmées par Shuhari (plus aucun parcours en cours). */
export async function toutRetirer(): Promise<void> {
  const deja = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    deja
      .filter((n) => PREFIXES.some((x) => n.identifier.startsWith(x)))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/**
 * Remplace toutes les notifications programmées : la file du moteur (rappel du soir et autres
 * messages) de chaque parcours en cours, puis les rappels légers du matin et de l'après-midi
 * (lot N), les « Le saviez-vous ? » et les rappels qui se souviennent (lot J5), calculés pour le parcours affiché. Les questions dont l'heure est passée sont
 * notées posées avant le calcul.
 *
 * Lot R3 : `p` est le parcours qui vient de changer ; l'autre parcours en cours, s'il y en a
 * un, est relu. Un jour où les deux ont un message, une seule notification part (section 6.6).
 */
export async function programmer(p: Parcours): Promise<void> {
  // Les notifications ne doivent jamais faire échouer ce qui les appelle : le parcours est déjà
  // enregistré quand on les programme (un refus du système ne doit pas afficher « pas enregistré »).
  try {
    const [index, lus] = await Promise.all([lireIndexStocke(), lireAutresEnCours(p.id)]);
    const autres = await actualiserAutres(lus);
    const affiche = (p.id && index.affiche !== p.id ? autres.find((x) => x.id === index.affiche) : undefined) ?? p;
    // Seuls les parcours en cours ont des notifications ; un parcours terminé affiché garde les siennes.
    const liste = [affiche, ...[p, ...autres].filter((x) => x !== affiche && (!x.id || enCours(index).some((e) => e.id === x.id)))];
    await programmerTous(affiche, liste);
  } catch (e) {
    console.warn('Shuhari : notifications non programmées', e);
  }
}

/**
 * Les autres parcours en cours, relus du stockage : leur file a été calculée à leur dernière
 * actualisation et peut dater de plusieurs jours. Ils sont actualisés comme le parcours affiché
 * (messages partis notés, file recalculée) et réécrits, pour que leur compteur de silence avance
 * et que leurs messages continuent après une semaine.
 */
async function actualiserAutres(lus: readonly Parcours[]): Promise<Parcours[]> {
  const quand = maintenant();
  const r: Parcours[] = [];
  for (const x of lus) {
    const a = actualiser(x, quand);
    try {
      r.push(await ecrire(a));
    } catch {
      r.push(a);
    }
  }
  return r;
}

/** Programme une notification ; un refus (date passée, autorisation retirée) n'arrête pas les suivantes. */
async function planifier(demande: Notifications.NotificationRequestInput): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync(demande);
  } catch (e) {
    console.warn(`Shuhari : notification ${demande.identifier ?? ''} refusée`, e);
  }
}

async function programmerTous(p: Parcours, liste: readonly Parcours[]): Promise<void> {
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
  const fixes = new Set(REPONSES.map((c) => c.id));
  for (const m of fileCommune(liste, quand)) {
    if (m.type === 'deux') {
      await planifier({
        identifier: `${PREFIXE}deux-${m.quand}`,
        content: {
          title: 'Deux séances aujourd’hui',
          body: `${m.objectifs.join(' et ')}. Ouvre Shuhari pour noter ce que tu as fait.`,
          data: { cle: CATEGORIE_DEUX_SEANCES, quand: m.quand, categorie: CATEGORIE_DEUX_SEANCES },
          categoryIdentifier: CATEGORIE_DEUX_SEANCES,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(m.quand), channelId: CANAL },
      });
      continue;
    }
    const { n, parcours: q } = m;
    const h = habillage(n, q);
    const texte = habillerMessage(n, h.texte, { ...contexte, parcours: q }, aujourdhui);
    // Les catégories des questions de révision sont déclarées pour le plan affiché seulement :
    // celles de l'autre parcours partent sans boutons (toucher ouvre l'application).
    const categorie = h.categorie && (q === p || fixes.has(h.categorie)) ? h.categorie : null;
    await planifier({
      identifier: `${PREFIXE}${q.id ? `${q.id}-` : ''}${n.quand}`,
      content: {
        title: texte.titre,
        body: texte.corps,
        // La catégorie est aussi dans les données : actions.ts aiguille la réponse avec elle.
        data: {
          ...h.donnees,
          cle: n.cle,
          quand: n.quand,
          ...(q.id ? { parcours: q.id } : {}),
          ...(categorie ? { categorie } : {}),
        },
        ...(categorie ? { categoryIdentifier: categorie } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: CANAL },
    });
  }
  for (const n of legers) {
    await planifier({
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
  // Le creux de la journée, hors du plafond de trois : un rappel qui se souvient (lot J5) ou,
  // les autres jours, un « Le saviez-vous ? ». Sans bouton, texte déplié par Android.
  const creux = fileCreux(p, quand);
  for (const n of creux.souvenirs) {
    await planifier({
      identifier: n.identifiant,
      content: { title: n.titre, body: n.corps, data: { souvenir: n.genre, ...(n.route ? { route: n.route } : {}) } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: CANAL_SOUVENIRS },
    });
  }
  for (const n of creux.savoirs) {
    await planifier({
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
