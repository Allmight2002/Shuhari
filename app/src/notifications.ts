import * as Notifications from 'expo-notifications';
import { type Plan, jourDe } from '../../src/index.js';
import { dateDe, maintenant } from './horloge';
import { lireJourReporte } from './jourReporte';
import { noterQuestionsPassees } from './logique/humeur';
import { CANAL_LEGER, CANAL_REPONSES, CANAL_SAVOIR, CANAL_SOUVENIRS, CANAUX, apparence, categorieDeCle, categorieLegere } from './logique/categoriesRappels';
import { CATEGORIES_LEGERES, type ContexteRappels, PREFIXES_LEGERS, PREFIXE_SAVOIR, fileLegere, habillerMessage, noterFaitsPasses } from './logique/rappels';
import { type Expediteur, enMessage } from './logique/messagerie';
import { PREFIXE_SOUVENIR, fileCreux } from './logique/souvenirs';
import { type Parcours, actualiser } from './parcours';
import { enCours } from './logique/mesParcours';
import { fileCommune } from './logique/deuxParcours';
import { type CategorieNotification, REPONSES, habillage, registre } from './reponses';
import { ecrire, ecrireFaits, ecrireHumeur, lireAutresEnCours, lireFaits, lireHumeur, lireIndexStocke } from './stockage';

/**
 * Notifications locales : la file calculée par le moteur est programmée sur le
 * téléphone ; les boutons répondent sans ouvrir l'application (voir tache.ts).
 * Les catégories et leurs boutons viennent du registre reponses.ts.
 *
 * Chaque notification est un message (section 14) : le titre est le nom de qui écrit, le texte
 * son message, et la donnée « portrait » dit au module Android quelle photo montrer.
 */

/**
 * Lot J7 : un canal Android par catégorie (logique/categoriesRappels.ts). L'ancien canal
 * « shuhari-messages » ne garde que les « Noté ».
 */
export const CANAL = CANAL_REPONSES;
export { CANAL_LEGER, CANAL_SAVOIR, CANAL_SOUVENIRS };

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

/** Déclare les canaux (lot J7) et les catégories fixes du registre (libellés de 10 caractères au plus). */
export async function preparerNotifications(): Promise<void> {
  for (const c of CANAUX) {
    await Notifications.setNotificationChannelAsync(c.id, {
      name: c.nom,
      description: c.description,
      importance: c.haute ? Notifications.AndroidImportance.HIGH : Notifications.AndroidImportance.DEFAULT,
      ...(c.sonore ? {} : { sound: null, enableVibrate: false, vibrationPattern: null }),
      ...(c.couleur ? { lightColor: c.couleur } : {}),
    });
  }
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
  // Les faits retirés avant de partir restent à dire.
  const faits = noterFaitsPasses(await lireFaits(), maintenant());
  await ecrireFaits({ envoyes: faits.envoyes, programmes: [] });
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
      const a = apparence('seance', p);
      await planifier({
        identifier: `${PREFIXE}deux-${m.quand}`,
        content: {
          title: a.titre,
          color: a.couleur,
          body: `Deux séances aujourd’hui : ${m.objectifs.join(' et ')}. Ouvre Shuhari pour noter ce que tu as fait.`,
          data: { cle: CATEGORIE_DEUX_SEANCES, quand: m.quand, categorie: CATEGORIE_DEUX_SEANCES, portrait: a.portrait },
          categoryIdentifier: CATEGORIE_DEUX_SEANCES,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(m.quand), channelId: a.canal },
      });
      continue;
    }
    const { n, parcours: q } = m;
    const h = habillage(n, q);
    const texte = habillerMessage(n, h.texte, { ...contexte, parcours: q }, aujourdhui);
    // Les catégories des questions de révision sont déclarées pour le plan affiché seulement :
    // celles de l'autre parcours partent sans boutons (toucher ouvre l'application).
    const categorie = h.categorie && (q === p || fixes.has(h.categorie)) ? h.categorie : null;
    // Lot J7 : canal et couleur de la catégorie ; l'auteur est le compagnon du parcours.
    const a = apparence(categorieDeCle(n.cle), q);
    await planifier({
      identifier: `${PREFIXE}${q.id ? `${q.id}-` : ''}${n.quand}`,
      content: {
        title: a.titre,
        body: texte,
        color: a.couleur,
        // La catégorie est aussi dans les données : actions.ts aiguille la réponse avec elle.
        data: {
          ...h.donnees,
          cle: n.cle,
          quand: n.quand,
          portrait: a.portrait,
          ...(q.id ? { parcours: q.id } : {}),
          ...(categorie ? { categorie } : {}),
        },
        ...(categorie ? { categoryIdentifier: categorie } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: a.canal },
    });
  }
  for (const n of legers) {
    const a = apparence(categorieLegere(n), p);
    await planifier({
      identifier: n.identifiant,
      content: {
        title: a.titre,
        color: a.couleur,
        body: enMessage(n.titre, n.corps),
        data: { ...n.donnees, portrait: a.portrait, ...(n.categorie ? { categorie: n.categorie } : {}) },
        ...(n.categorie ? { categoryIdentifier: n.categorie } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: a.canal },
    });
  }
  // Le creux de la journée, hors du plafond de trois : un rappel qui se souvient (lot J5) ou,
  // les autres jours, un « Le saviez-vous ? ». Sans bouton, texte déplié par Android.
  const faits = noterFaitsPasses(await lireFaits(), quand);
  const creux = fileCreux(p, quand, 7, faits.envoyes);
  await ecrireFaits({ envoyes: faits.envoyes, programmes: creux.savoirs.map((n) => ({ quand: n.quand, fait: n.corps })) });
  for (const n of creux.souvenirs) {
    const a = apparence('souvenirs', p);
    await planifier({
      identifier: n.identifiant,
      content: { title: a.titre, body: n.corps, color: a.couleur, data: { souvenir: n.genre, portrait: a.portrait, ...(n.route ? { route: n.route } : {}) } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: a.canal },
    });
  }
  for (const n of creux.savoirs) {
    const a = apparence('saviezVous', p);
    await planifier({
      identifier: n.identifiant,
      content: { title: a.titre, body: enMessage(n.titre, n.corps), color: a.couleur, data: { savoir: true, portrait: a.portrait } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dateDe(n.quand), channelId: a.canal },
    });
  }
}

/**
 * Une notification ne prend qu'une réponse : elle est remplacée par une confirmation, sans
 * boutons, venant de la même personne (`auteur` ; sans lui, sous le titre « Noté »).
 * `legere` : sur le canal sans son (petites questions).
 */
export async function confirmer(identifiant: string, texte: string, auteur: Expediteur | null, legere = false): Promise<void> {
  await Notifications.dismissNotificationAsync(identifiant).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier: identifiant,
    content: auteur
      ? { title: auteur.nom, body: texte, data: { portrait: auteur.portrait } }
      : { title: 'Noté', body: texte },
    trigger: { channelId: legere ? CANAL_LEGER : CANAL },
  });
}

/** Retire de l'écran une petite question répondue dans l'application. */
export async function retirer(identifiant: string): Promise<void> {
  await Notifications.dismissNotificationAsync(identifiant).catch(() => undefined);
}
