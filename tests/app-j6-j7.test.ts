import { describe, expect, it } from "vitest";
import { compagnonDe } from "../app/src/compagnon-choisi";
import {
  CANAL_LEGER,
  CANAL_SAVOIR,
  CANAUX,
  CATEGORIES,
  apparence,
  avecReglage,
  categorieDeCle,
  categorieLegere,
  choixEspacer,
  confirmationEspacer,
  ecartDe,
  filtreMoteur,
  jourPermis,
  libelleFrequence,
  phraseEspacer,
  propositionEspacer,
  propositionPour,
  rappelsIgnores,
  reglageDe,
  repondreEspacer,
} from "../app/src/logique/categoriesRappels";
import { type Humeur, humeurVide } from "../app/src/logique/humeur";
import { CLES_RAPPEL_SEANCE, TITRE_SAVOIR, faitDuJour, fileLegere, fileSavoir, lignesRappels } from "../app/src/logique/rappels";
import { fichierExport, profilDuFichier } from "../app/src/logique/sauvegarde";
import { JOURS_MESSAGES, type Parcours, REGLAGES_PAR_DEFAUT, actualiser, nouveauParcours } from "../app/src/parcours";
import { TEXTES as TEXTES_APP } from "../app/src/moteur";
import { CATEGORIES_RAPPEL, type Profil, lireProfilStocke, profilDe, profilParDefaut, profilValide } from "../app/src/profil";
import {
  type CleMessage,
  type Evenement,
  type Instant,
  ajouterJours,
  choisirMessageDuJour,
  ecartJours,
  fileDeNotifications,
  jourDe,
} from "../src/index.js";
import { ok } from "./outils.js";

const JOUR = "2026-12-17";
const depart = (profil?: Profil): Parcours => {
  const p = ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
  return profil ? { ...p, profil } : p;
};
const avec = (...changements: [Parameters<typeof avecReglage>[1], Parameters<typeof avecReglage>[2]][]): Profil =>
  changements.reduce((p, [c, r]) => avecReglage(p, c, r), profilParDefaut());

/** Ajoute des événements au journal du parcours, dans l'ordre. */
const journal = (p: Parcours, ...evenements: Evenement[]): Parcours => ({ ...p, suivi: { ...p.suivi, journal: [...p.suivi.journal, ...evenements] } });
const message = (quand: Instant, cle: CleMessage = "ensemble"): Evenement => ({ type: "message", quand, cle, variante: 0 });
const seance = (quand: Instant): Evenement => ({ type: "seance", quand });
/** Un message par jour à 18:00, du jour `debut` (compté depuis JOUR) pendant `n` jours. */
const messagesQuotidiens = (debut: number, n: number, cle: CleMessage = "ensemble"): Evenement[] =>
  Array.from({ length: n }, (_, i) => message(`${ajouterJours(JOUR, debut + i)}T18:00`, cle));

describe("J6 · réglage par catégorie", () => {
  it("par défaut, chaque catégorie est active à la fréquence normale, et le profil reste celui d'avant", () => {
    const p = profilParDefaut();
    for (const c of CATEGORIES_RAPPEL) expect(reglageDe(p, c)).toEqual({ actif: true, frequence: "normale" });
    // Revenir aux réglages par défaut efface les champs du lot J6.
    const allerRetour = avecReglage(avecReglage(avecReglage(p, "revision", { actif: false, frequence: "rare" }), "revision", { actif: true }), "revision", { frequence: "normale" });
    expect(allerRetour).toEqual(profilParDefaut());
  });

  it("les trois rappels légers gardent leur booléen ; les autres catégories vont dans « coupees »", () => {
    const p = avec(["motDuJour", { actif: false }], ["seance", { actif: false }], ["plan", { frequence: "espacee" }]);
    expect(p.motDuJour).toBe(false);
    expect(p.coupees).toEqual(["seance"]);
    expect(p.frequences).toEqual({ plan: "espacee" });
    expect(reglageDe(p, "seance").actif).toBe(false);
    expect(reglageDe(p, "plan")).toEqual({ actif: true, frequence: "espacee" });
  });

  it("le profil stocké et la sauvegarde gardent les réglages, et ignorent les valeurs inconnues", () => {
    const brut = { motDuJour: true, frequences: { revision: "rare", seance: "jamais", inconnue: "rare" }, coupees: ["plan", "autre"], espacerRepondu: { questions: "2026-12-10", plan: "hier" } };
    expect(profilValide(brut)).toEqual({ motDuJour: true, questions: true, saviezVous: true, frequences: { revision: "rare" }, coupees: ["plan"], espacerRepondu: { questions: "2026-12-10" } });
    expect(lireProfilStocke(JSON.stringify({ coupees: "seance" }))).toEqual(profilParDefaut());
    const profil = avec(["epreuve", { frequence: "espacee" }], ["compagnon", { actif: false }]);
    const { texte } = fichierExport(depart(profil), `${JOUR}T10:00`);
    expect(profilDuFichier(texte)).toEqual(profil);
  });

  it("libellés des fréquences", () => {
    expect(["normale", "espacee", "rare"].map((f) => libelleFrequence("seance", f as never))).toEqual(["Quand il faut", "Un jour sur deux", "Chaque semaine"]);
    expect(["normale", "espacee", "rare"].map((f) => libelleFrequence("saviezVous", f as never))).toEqual(["Un jour sur deux", "Un jour sur quatre", "Chaque semaine"]);
    expect(libelleFrequence("motDuJour", "normale")).toBe("Chaque jour");
    expect(ecartDe(avec(["saviezVous", { frequence: "espacee" }]), "saviezVous")).toBe(4);
  });
});

describe("J6 · messages du moteur filtrés", () => {
  const quand: Instant = `${JOUR}T07:00`;

  it("réglages par défaut : pas de filtre, la file est exactement celle d'avant", () => {
    expect(filtreMoteur(profilParDefaut())).toBeUndefined();
    const p = depart();
    expect(actualiser(p, quand).file).toEqual(fileDeNotifications(p.suivi, p.reglages, quand, TEXTES_APP, JOURS_MESSAGES));
  });

  it("le moteur passe au candidat suivant quand le filtre refuse un message", () => {
    const p = depart();
    const sans = choisirMessageDuJour(p.suivi, p.reglages, `${JOUR}T18:00`, TEXTES_APP);
    expect(sans?.cle).toBe("ensemble");
    expect(choisirMessageDuJour(p.suivi, p.reglages, `${JOUR}T18:00`, TEXTES_APP, (cle) => cle !== "ensemble")).toBeNull();
  });

  it("rappels de séance coupés : aucun ne part sur 30 jours", () => {
    const file = actualiser(depart(avec(["seance", { actif: false }])), quand).file;
    expect(file.filter((n) => CLES_RAPPEL_SEANCE.includes(n.cle))).toEqual([]);
    expect(file.every((n) => categorieDeCle(n.cle) !== "seance")).toBe(true);
  });

  it("rappels de séance espacés : un jour sur deux dans la file", () => {
    const file = actualiser(depart(avec(["seance", { frequence: "espacee" }])), quand).file.filter((n) => categorieDeCle(n.cle) === "seance");
    expect(file.length).toBeGreaterThan(1);
    for (let i = 1; i < file.length; i += 1) expect(ecartJours(jourDe(file[i - 1]!.quand), jourDe(file[i]!.quand))).toBeGreaterThanOrEqual(2);
  });

  it("l'écart part du dernier message de la catégorie, parti ou programmé ; les autres catégories n'attendent pas", () => {
    const filtre = filtreMoteur(avec(["seance", { frequence: "rare" }]))!;
    const p = journal(depart(), message(`${JOUR}T18:00`), message(`${ajouterJours(JOUR, 1)}T18:00`, "revision"));
    expect(filtre("ensemble", `${ajouterJours(JOUR, 6)}T18:00`, p.suivi)).toBe(false);
    expect(filtre("retard", `${ajouterJours(JOUR, 7)}T18:00`, p.suivi)).toBe(true);
    expect(filtre("revision", `${ajouterJours(JOUR, 2)}T18:00`, p.suivi)).toBe(true);
    expect(filtre("ensemble", `${JOUR}T18:00`, depart().suivi)).toBe(true);
  });

  it("chaque message du moteur a une catégorie", () => {
    const cles = Object.keys(TEXTES_APP) as CleMessage[];
    for (const c of cles) expect(CATEGORIES.some((x) => x.id === categorieDeCle(c) && x.cles.includes(c))).toBe(true);
  });
});

describe("J6 · rappels légers espacés", () => {
  const maintenant: Instant = `${JOUR}T06:00`;
  const contexte = (profil: Profil) => {
    const p = depart(profil);
    return { parcours: actualiser(p, maintenant), humeur: humeurVide(), reporte: null, maintenant };
  };

  it("jourPermis : un jour sur l'écart, compté depuis le début du parcours ; coupé, jamais", () => {
    const p = avec(["motDuJour", { frequence: "espacee" }]);
    expect([0, 1, 2, 3, 4].map((i) => jourPermis(p, "motDuJour", JOUR, ajouterJours(JOUR, i)))).toEqual([true, false, true, false, true]);
    expect(jourPermis(avec(["questions", { actif: false }]), "questions", JOUR, JOUR)).toBe(false);
    expect(jourPermis(profilParDefaut(), "questions", JOUR, ajouterJours(JOUR, 3))).toBe(true);
  });

  it("mot du jour seul, espacé : le matin un jour sur deux", () => {
    // Sur 4 jours : sans séance déclarée, le 5e jour est une absence (pas de matin).
    const file = fileLegere(contexte(avec(["questions", { actif: false }], ["motDuJour", { frequence: "espacee" }])), 4);
    const matins = file.filter((n) => n.moment === "matin").map((n) => ecartJours(JOUR, jourDe(n.quand)));
    expect(matins).toEqual([0, 2]);
  });

  it("questions espacées, mot du jour normal : le matin chaque jour, les boutons un jour sur deux", () => {
    const file = fileLegere(contexte(avec(["questions", { frequence: "espacee" }])), 4);
    const matins = file.filter((n) => n.moment === "matin");
    expect(matins).toHaveLength(4);
    expect(matins.map((n) => n.categorie !== null)).toEqual([true, false, true, false]);
    expect(file.filter((n) => n.moment === "apresmidi").every((n) => ecartJours(JOUR, jourDe(n.quand)) % 2 === 0)).toBe(true);
  });

  it("« Le saviez-vous ? » : un jour sur deux par défaut, un jour sur quatre ou sur sept espacé", () => {
    const p = depart();
    const jours = (ecart: number) => Array.from({ length: 22 }, (_, i) => i).filter((i) => faitDuJour(p, ajouterJours(JOUR, i), JOUR, ecart) !== null);
    expect(jours(2)).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21]);
    expect(jours(4)).toEqual([1, 5, 9, 13, 17, 21]);
    expect(jours(7)).toEqual([1, 8, 15]);
    expect(fileSavoir(depart(avec(["saviezVous", { actif: false }])), `${JOUR}T06:00`)).toEqual([]);
    expect(fileSavoir(depart(avec(["saviezVous", { frequence: "rare" }])), `${JOUR}T06:00`).map((n) => ecartJours(JOUR, jourDe(n.quand)))).toEqual([1]);
  });
});

describe("J6 · proposer d'espacer une catégorie souvent sans réponse", () => {
  const aujourdhui = ajouterJours(JOUR, 7);

  it("5 rappels de séance sans séance déclarée : la proposition « un jour sur deux »", () => {
    const p = journal(depart(), ...messagesQuotidiens(0, 5));
    expect(rappelsIgnores("seance", p.suivi, humeurVide(), aujourdhui, undefined)).toEqual([true, true, true, true, true]);
    expect(propositionEspacer(p, humeurVide(), aujourdhui)).toEqual({ categorie: "seance", frequence: "espacee" });
  });

  it("une réaction le jour même ou le lendemain compte comme une réponse ; trois réponses sur cinq, pas de proposition", () => {
    const [m0, m1, m2, m3, m4] = messagesQuotidiens(0, 5);
    const p = journal(depart(), m0!, seance(`${ajouterJours(JOUR, 1)}T09:00`), m1!, m2!, seance(`${ajouterJours(JOUR, 2)}T20:00`), m3!, m4!);
    expect(rappelsIgnores("seance", p.suivi, humeurVide(), aujourdhui, undefined)).toEqual([false, false, false, true, true]);
    expect(propositionEspacer(p, humeurVide(), aujourdhui)).toBeNull();
  });

  it("le dernier rappel ne compte qu'une fois son délai de réponse passé", () => {
    const p = journal(depart(), ...messagesQuotidiens(0, 5));
    // Le 5e message (jour 4) peut encore avoir une réponse le jour 5.
    expect(rappelsIgnores("seance", p.suivi, humeurVide(), ajouterJours(JOUR, 5), undefined)).toHaveLength(4);
    expect(propositionEspacer(p, humeurVide(), ajouterJours(JOUR, 5))).toBeNull();
  });

  it("après une réponse, seuls les rappels suivants comptent ; déjà au plus espacé ou coupé, rien", () => {
    const base = journal(depart(), ...messagesQuotidiens(0, 5));
    const garde = { ...base, profil: repondreEspacer(profilParDefaut(), "seance", "garder", ajouterJours(JOUR, 5)) };
    expect(propositionEspacer(garde, humeurVide(), aujourdhui)).toBeNull();
    const espace = { ...base, profil: avec(["seance", { frequence: "espacee" }]) };
    expect(propositionEspacer(espace, humeurVide(), aujourdhui)).toEqual({ categorie: "seance", frequence: "rare" });
    expect(propositionEspacer({ ...base, profil: avec(["seance", { frequence: "rare" }]) }, humeurVide(), aujourdhui)).toBeNull();
    expect(propositionEspacer({ ...base, profil: avec(["seance", { actif: false }]) }, humeurVide(), aujourdhui)).toBeNull();
  });

  it("petites questions laissées sans réponse : proposées aussi ; mot du jour et « Le saviez-vous ? » ne se mesurent pas", () => {
    const humeur: Humeur = {
      ...humeurVide(),
      posees: [0, 1, 2, 3, 4].map((i) => ({ jour: ajouterJours(JOUR, i), moment: "matin" as const, quand: `${ajouterJours(JOUR, i)}T08:00` })),
    };
    expect(propositionEspacer(depart(), humeur, aujourdhui)).toEqual({ categorie: "questions", frequence: "espacee" });
    expect(rappelsIgnores("motDuJour", depart().suivi, humeur, aujourdhui, undefined)).toBeNull();
    expect(rappelsIgnores("saviezVous", depart().suivi, humeur, aujourdhui, undefined)).toBeNull();
  });

  it("la ligne « à savoir » mène à l'écran « On espace ? », sans reproche", () => {
    const p = journal(depart(), ...messagesQuotidiens(0, 5, "revision"));
    const lignes = lignesRappels({ parcours: p, humeur: humeurVide(), reporte: null }, aujourdhui, ["prenom"], false);
    expect(lignes).toContainEqual({ id: "espacer", phrase: "Les rappels de révision restent souvent sans réponse. On les espace ?", lien: "Régler", route: "/espacer?categorie=revision", puce: "lueur" });
    for (const c of CATEGORIES) {
      const phrase = phraseEspacer({ categorie: c.id, frequence: "espacee" });
      expect(phrase).not.toMatch(/tu n.as|oubli|ignor/i);
    }
  });

  it("l'écran propose la fréquence suivante, la plus espacée, couper ou garder ; la réponse est notée", () => {
    const x = { categorie: "revision" as const, frequence: "espacee" as const };
    expect(choixEspacer(x).map((c) => c.titre)).toEqual(["Un jour sur deux", "Chaque semaine", "Ne plus les recevoir", "Garder comme ça"]);
    expect(choixEspacer({ categorie: "revision", frequence: "rare" }).map((c) => c.choix)).toEqual(["rare", "couper", "garder"]);
    const p = repondreEspacer(profilParDefaut(), "revision", "espacee", JOUR);
    expect(reglageDe(p, "revision")).toEqual({ actif: true, frequence: "espacee" });
    expect(p.espacerRepondu).toEqual({ revision: JOUR });
    expect(reglageDe(repondreEspacer(p, "revision", "couper", JOUR), "revision").actif).toBe(false);
    expect(confirmationEspacer("revision", "espacee")).toBe("Les rappels de révision : un jour sur deux. Tu peux changer ça dans Réglages.");
  });

  it("propositionPour : un cran plus espacé ; inconnue, coupée ou déjà rare, rien", () => {
    expect(propositionPour(profilParDefaut(), "epreuve")).toEqual({ categorie: "epreuve", frequence: "espacee" });
    expect(propositionPour(avec(["epreuve", { frequence: "espacee" }]), "epreuve")).toEqual({ categorie: "epreuve", frequence: "rare" });
    expect(propositionPour(profilParDefaut(), "inconnue")).toBeNull();
    expect(propositionPour(avec(["epreuve", { actif: false }]), "epreuve")).toBeNull();
    expect(propositionPour(profilParDefaut(), undefined)).toBeNull();
  });
});

describe("J7 · canal, couleur et icône par catégorie", () => {
  it("chaque catégorie du moteur a son canal ; mot du jour et questions partagent le canal léger", () => {
    const moteur = CATEGORIES.filter((c) => c.cles.length > 0);
    expect(new Set(moteur.map((c) => c.canal)).size).toBe(moteur.length);
    expect(CATEGORIES.find((c) => c.id === "motDuJour")!.canal).toBe(CANAL_LEGER);
    expect(CATEGORIES.find((c) => c.id === "questions")!.canal).toBe(CANAL_LEGER);
    expect(CATEGORIES.find((c) => c.id === "saviezVous")!.canal).toBe(CANAL_SAVOIR);
    for (const c of CATEGORIES) expect(CANAUX.some((x) => x.id === c.canal)).toBe(true);
    expect(new Set(CATEGORIES.map((c) => c.icone)).size).toBe(CATEGORIES.length);
    for (const c of CATEGORIES) expect(c.couleur).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it("seul le canal des rappels de séance est en importance haute ; légers et faits sans son", () => {
    expect(CANAUX.filter((c) => c.haute).map((c) => c.id)).toEqual(["shuhari-seance"]);
    expect(CANAUX.filter((c) => !c.sonore).map((c) => c.id)).toEqual([CANAL_LEGER, CANAL_SAVOIR, "shuhari-souvenirs", "shuhari-messages"]);
  });

  it("l'icône va devant le titre, une seule fois", () => {
    const p = depart();
    expect(apparence("seance", "Ta séance de 18 h · 30 min", p)).toEqual({ titre: "📘 Ta séance de 18 h · 30 min", canal: "shuhari-seance", couleur: "#5B7CFA" });
    expect(apparence("saviezVous", TITRE_SAVOIR, p).titre).toBe(TITRE_SAVOIR);
    expect(apparence("revision", "Révision", p).titre).toBe("🔁 Révision");
  });

  it("les messages relationnels portent le nom du compagnon ; en registre sobre, l'icône et le titre", () => {
    const p = depart();
    expect(apparence("compagnon", "On reprend ?", p).titre).toBe(compagnonDe(p).nom);
    const sobre = { ...p, reglages: { ...p.reglages, registre: "sobre" as const } };
    expect(apparence("compagnon", "On reprend ?", sobre).titre).toBe("✨ On reprend ?");
    expect(categorieDeCle("absence")).toBe("compagnon");
  });

  it("matin et après-midi : avec boutons, une petite question ; sans, le mot du jour", () => {
    expect(categorieLegere({ categorie: "matin" })).toBe("questions");
    expect(categorieLegere({ categorie: null })).toBe("motDuJour");
    expect(profilDe(depart())).toEqual(profilParDefaut());
  });
});

describe("J6 et J7 avec le lot J5 · rappels de ton parcours", () => {
  it("une neuvième catégorie, coupée seulement par `souvenirs: false`", () => {
    expect(CATEGORIES_RAPPEL).toContain("souvenirs");
    expect(CATEGORIES).toHaveLength(9);
    const p = profilParDefaut();
    expect(reglageDe(p, "souvenirs")).toEqual({ actif: true, frequence: "normale" });
    const coupe = avecReglage(p, "souvenirs", { actif: false });
    expect(coupe.souvenirs).toBe(false);
    expect(reglageDe(coupe, "souvenirs").actif).toBe(false);
    expect(avecReglage(coupe, "souvenirs", { actif: true })).toEqual(profilParDefaut());
  });

  it("trois fréquences dites en mots, sans réponse mesurée, sur leur canal silencieux", () => {
    expect(["normale", "espacee", "rare"].map((f) => libelleFrequence("souvenirs", f as "normale"))).toEqual([
      "Deux fois par semaine au plus",
      "Une fois par semaine au plus",
      "Deux fois par mois au plus",
    ]);
    expect(ecartDe(avecReglage(profilParDefaut(), "souvenirs", { frequence: "rare" }), "souvenirs")).toBe(16);
    expect(rappelsIgnores("souvenirs", depart().suivi, humeurVide(), JOUR, undefined)).toBeNull();
    const a = apparence("souvenirs", "Le chemin parcouru", depart());
    expect(a).toEqual({ titre: "🌱 Le chemin parcouru", canal: "shuhari-souvenirs", couleur: expect.stringMatching(/^#/) });
  });
});

