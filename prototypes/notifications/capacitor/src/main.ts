import { Capacitor } from "@capacitor/core";
import { type ActionPerformed, LocalNotifications } from "@capacitor/local-notifications";
import { Preferences } from "@capacitor/preferences";

/**
 * Prototype du lot 2 : notifications locales interactives avec Capacitor.
 * Le même scénario existe dans le prototype Expo, pour comparer les deux.
 */

const CANAL = "shuhari-messages";
const CLE_JOURNAL = "journal";

interface Reponse {
  recue: string; // heure où l'application a reçu la réponse
  notification: string;
  action: string;
  texte?: string;
  /** « visible » si l'application était à l'écran ou s'est ouverte à la réception. */
  etat?: string;
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const heure = (d: Date) => d.toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

async function lireJournal(): Promise<Reponse[]> {
  const { value } = await Preferences.get({ key: CLE_JOURNAL });
  return value ? (JSON.parse(value) as Reponse[]) : [];
}

async function noter(r: Reponse) {
  const journal = await lireJournal();
  journal.unshift(r);
  await Preferences.set({ key: CLE_JOURNAL, value: JSON.stringify(journal) });
  await afficher();
}

const LIBELLES: Record<string, string> = {
  tap: "notification touchée",
  avance: "J'ai avancé",
  retiens: "Je retiens",
  demain: "Demain",
  r0: "réponse 3",
  r1: "réponse 3.5",
  r2: "réponse 4",
};

/**
 * Une notification ne prend qu'une réponse : dès qu'elle est reçue, la
 * notification est remplacée par une confirmation, sans boutons.
 */
async function confirmer(a: ActionPerformed) {
  const id = Number(a.notification?.id);
  if (!Number.isInteger(id)) return;
  const action = LIBELLES[a.actionId] ?? a.actionId;
  await LocalNotifications.removeDeliveredNotificationsById({ ids: [id] }).catch(() => undefined);
  if (a.actionId === "tap") return;
  await LocalNotifications.schedule({
    notifications: [
      {
        id,
        channelId: CANAL,
        smallIcon: "ic_stat_shuhari",
        title: "Noté",
        body: a.inputValue ? `${action} : « ${a.inputValue} »` : action,
        autoCancel: true,
      },
    ],
  });
}

async function surAction(a: ActionPerformed) {
  await confirmer(a);
  await noter({
    recue: heure(new Date()),
    notification: String(a.notification?.title ?? "?"),
    action: LIBELLES[a.actionId] ?? a.actionId,
    etat: document.visibilityState,
    ...(a.inputValue ? { texte: a.inputValue } : {}),
  });
}

async function preparer() {
  await LocalNotifications.createChannel({
    id: CANAL,
    name: "Messages du compagnon",
    description: "Un message par jour au plus",
    importance: 4,
    visibility: 1,
  });
  await LocalNotifications.registerActionTypes({
    types: [
      {
        id: "point",
        actions: [
          { id: "avance", title: "J'ai avancé" },
          { id: "retiens", title: "Je retiens", input: true },
          { id: "demain", title: "Demain" },
        ],
      },
      {
        id: "revision",
        actions: [
          { id: "r0", title: "3" },
          { id: "r1", title: "3.5" },
          { id: "r2", title: "4" },
        ],
      },
    ],
  });
}

function dans(minutes: number): Date {
  return new Date(Date.now() + minutes * 60_000);
}

function demainA(h: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return d;
}

async function lancerScenario() {
  await LocalNotifications.cancel({ notifications: [{ id: 1 }, { id: 2 }, { id: 3 }] });
  const commun = { channelId: CANAL, smallIcon: "ic_stat_shuhari" } as const;
  const r = await LocalNotifications.schedule({
    notifications: [
      {
        ...commun,
        id: 1,
        title: "Point du jour",
        body: "Séance faite aujourd'hui ? Réponds sans ouvrir l'application.",
        actionTypeId: "point",
        schedule: { at: dans(1), allowWhileIdle: true },
      },
      {
        ...commun,
        id: 2,
        title: "Révision · divisions",
        body: "Que vaut 7 // 2 en Python ?",
        actionTypeId: "revision",
        schedule: { at: dans(3), allowWhileIdle: true },
      },
      {
        ...commun,
        id: 3,
        title: "Point du lendemain",
        body: "Message programmé hier : arrivé à 8 h 00 ?",
        actionTypeId: "point",
        schedule: { at: demainA(8), allowWhileIdle: true },
      },
    ],
  });
  if (r.warning) alert(`Attention : ${r.warning.message}`);
  await afficher();
}

async function afficher() {
  const perm = await LocalNotifications.checkPermissions();
  let exact = "non applicable";
  try {
    exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm;
  } catch {
    /* Android < 12 ou web */
  }
  $("etat").innerHTML = `
    <div class="etat">Plateforme : ${Capacitor.getPlatform()}</div>
    <div class="etat">Notifications : ${perm.display}</div>
    <div class="etat">Alarmes exactes : ${exact}</div>`;

  const { notifications } = await LocalNotifications.getPending();
  $("prevues").innerHTML = notifications.length
    ? notifications
        .map((n) => `<div class="ligne"><b>${n.title}</b> · prévue ${n.schedule?.at ? heure(new Date(n.schedule.at)) : "?"}</div>`)
        .join("")
    : `<p>Aucune.</p>`;

  const journal = await lireJournal();
  $("journal").innerHTML = journal.length
    ? journal
        .map((r) => `<div class="ligne"><b>${r.action}</b>${r.texte ? ` · « ${r.texte} »` : ""}<br>${r.notification} · reçue ${r.recue}<br>état : ${r.etat === "visible" ? "à l'écran" : (r.etat ?? "?")}</div>`)
        .join("")
    : `<p>Aucune réponse pour l'instant.</p>`;
}

async function demarrer() {
  await LocalNotifications.addListener("localNotificationActionPerformed", surAction);
  await preparer();
  $("permissions").onclick = async () => {
    await LocalNotifications.requestPermissions();
    await afficher();
  };
  $("exact").onclick = async () => {
    await LocalNotifications.changeExactNotificationSetting();
    await afficher();
  };
  $("scenario").onclick = lancerScenario;
  $("annuler").onclick = async () => {
    await LocalNotifications.cancel({ notifications: [{ id: 1 }, { id: 2 }, { id: 3 }] });
    await Preferences.remove({ key: CLE_JOURNAL });
    await afficher();
  };
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void afficher();
  });
  await afficher();
}

void demarrer();
