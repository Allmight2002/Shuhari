import { describe, expect, it } from "vitest";
import { REGLAGES_PAR_DEFAUT, avancer, nouveauParcours, vueDuJour, type Parcours } from "../app/src/parcours";
import { ajouterNote, type NoteMemoire } from "../app/src/logique/memoire";
import { fileSavoir, pourquoi } from "../app/src/logique/rappels";
import { ACTION_TOUCHER } from "../app/src/logique/revision";
import { ECART_SOUVENIRS, PREFIXE_SOUVENIR, fileCreux, fileSouvenirs, rangSouvenir, routeSouvenir } from "../app/src/logique/souvenirs";
import { avecReglage } from "../app/src/logique/categoriesRappels";
import { type Frequence, lireProfilStocke, profilDe, profilParDefaut, profilValide } from "../app/src/profil";
import { type DateJour, type Instant, ajouterJours, calculerEtat, ecartJours, jourDe } from "../src/index.js";
import { ok, reussir } from "./outils.js";

/**
 * Lot J5 (docs/spec-notifications.md, section 6.5) : rappels qui se souviennent, tirés de Ma
 * mémoire et du journal. Allusion sans citation (J5-a), deux par semaine au plus à la place du
 * « Le saviez-vous ? » (J5-b). Données fictives.
 */

const JOUR = "2026-12-17";
const p0 = (): Parcours => ok(nouveauParcours(REGLAGES_PAR_DEFAUT, JOUR));
const note = (p: Parcours, genre: NoteMemoire["genre"], texte: string, quand: Instant): Parcours =>
  ok(ajouterNote(p, genre, texte, quand));
const jour = (n: number): DateJour => ajouterJours(JOUR, n);
/** Le jour d'une notification, compté depuis le départ. */
const n = (x: { quand: Instant }): number => ecartJours(JOUR, jourDe(x.quand));

/** Horloge fictive : un jour plus tard à chaque appel, à 19 h. */
function horloge(debut: DateJour = JOUR) {
  let i = 0;
  return {
    suivant: (): Instant => `${ajouterJours(debut, i++)}T19:00`,
    jour: (): DateJour => ajouterJours(debut, Math.max(0, i - 1)),
  };
}

/** Avance (une séance ou une épreuve réussie par jour) jusqu'à `jalons` jalons validés. */
function valider(p: Parcours, h: ReturnType<typeof horloge>, jalons: number): Parcours {
  let q = p;
  for (let garde = 0; garde < 500; garde++) {
    if (calculerEtat(q.suivi, h.jour()).jalonsValides >= jalons) return q;
    q = vueDuJour(q, h.jour()).peutAvancer ? ok(avancer(q, h.suivant())) : { ...q, suivi: reussir(q.suivi, h.suivant()) };
  }
  throw new Error("jalons non validés");
}

/** Continue chaque soir (séance, ou épreuve quand elle est due) jusqu'au jour `jusqua` compris. */
function continuer(p: Parcours, h: ReturnType<typeof horloge>, jusqua: number): Parcours {
  let q = p;
  while (ecartJours(JOUR, h.jour()) < jusqua) {
    const d = ajouterJours(h.jour(), 1);
    q = vueDuJour(q, d).peutAvancer ? ok(avancer(q, h.suivant())) : { ...q, suivi: reussir(q.suivi, h.suivant()) };
  }
  return q;
}

/**
 * Une difficulté notée le premier soir, puis le premier jalon validé (le 6e jour, n = 5), puis
 * une séance chaque soir jusqu'au jour `jusqua` (pas d'absence pendant la période regardée).
 */
function difficulteSurmontee(jusqua = 8, texte = "Je confonds toujours print et return, c’est gênant"): Parcours {
  const h = horloge();
  let p = ok(avancer(p0(), h.suivant()));
  p = note(p, "difficulte", texte, `${JOUR}T21:00`);
  return continuer(valider(p, h, 1), h, jusqua);
}

describe("J5-1 · jours possibles : deux par semaine au plus", () => {
  it("les jours 1, 5, 9, 13… depuis le départ, tous des jours de « Le saviez-vous ? »", () => {
    expect(ECART_SOUVENIRS).toBe(4);
    const rangs = Array.from({ length: 14 }, (_, i) => rangSouvenir(JOUR, jour(i)));
    expect(rangs).toEqual([null, 0, null, null, null, 1, null, null, null, 2, null, null, null, 3]);
    expect(rangSouvenir(JOUR, jour(-3))).toBeNull();
    // Un jour possible est toujours un jour impair, celui du « Le saviez-vous ? ».
    for (let i = 0; i < 60; i++) if (rangSouvenir(JOUR, jour(i)) !== null) expect(i % 2).toBe(1);
  });

  it("jamais plus de deux sur sept jours glissants, sur plusieurs mois", () => {
    const jours = Array.from({ length: 200 }, (_, i) => i).filter((i) => rangSouvenir(JOUR, jour(i)) !== null);
    for (const d of jours) expect(jours.filter((x) => x >= d && x < d + 7).length).toBeLessThanOrEqual(2);
  });
});

describe("J5-2 · une difficulté notée puis surmontée", () => {
  it("rappelée au premier jour possible après le jalon, par allusion, sans citer la note", () => {
    const p = difficulteSurmontee();
    expect(p.suivi.journal.some((e) => e.type === "epreuve" && e.reussie && jourDe(e.quand) === jour(5))).toBe(true);
    const file = fileSouvenirs(p, `${jour(8)}T20:00`);
    expect(file).toHaveLength(1);
    const s = file[0]!;
    expect(n(s)).toBe(9);
    expect(s.genre).toBe("difficulte");
    expect(s.identifiant).toBe(`${PREFIXE_SOUVENIR}${jour(9)}`);
    expect(s.quand.endsWith("T11:30")).toBe(true);
    expect(s.titre).toBe("Ce qui résistait est passé");
    expect(s.corps).toContain("« Installer Python et lancer un programme »");
    expect(s.corps).toMatch(/Le jalon est validé depuis le 22 décembre\./);
    expect(s.corps).toMatch(/\n— Mira$/);
    expect(s.corps).not.toMatch(/print|return|gênant/);
    expect(s.route).toBe("/memoire");
  });

  it("prend la place du « Le saviez-vous ? » ce jour-là, pas les autres jours", () => {
    const p = difficulteSurmontee();
    const maintenant: Instant = `${jour(8)}T20:00`;
    const tous = fileSavoir(p, maintenant).map(n);
    expect(tous).toContain(9);
    const { souvenirs, savoirs } = fileCreux(p, maintenant);
    expect(souvenirs.map(n)).toEqual([9]);
    expect(savoirs.map(n)).toEqual(tous.filter((x) => x !== 9));
    // Le même creux de la journée : jamais deux notifications du creux le même jour.
    expect(new Set([...souvenirs, ...savoirs].map((x) => jourDe(x.quand))).size).toBe(souvenirs.length + savoirs.length);
  });

  it("le même jour d'une programmation à l'autre, et jamais rappelée une fois son jour passé", () => {
    const p = difficulteSurmontee(8);
    const plusTard = difficulteSurmontee(12);
    for (const [q, m] of [[p, `${jour(8)}T20:00`], [p, `${jour(9)}T07:00`], [plusTard, `${jour(9)}T07:00`]] as [Parcours, Instant][]) {
      expect(fileSouvenirs(q, m).filter((s) => s.genre === "difficulte").map(n)).toEqual([9]);
    }
    expect(fileSouvenirs(plusTard, `${jour(9)}T12:00`, 20).some((s) => s.genre === "difficulte")).toBe(false);
    expect(fileSouvenirs(plusTard, `${jour(12)}T20:00`, 20).some((s) => s.genre === "difficulte")).toBe(false);
  });

  it("plusieurs difficultés sur la même étape : un seul rappel", () => {
    const h = horloge();
    let p = ok(avancer(p0(), h.suivant()));
    p = note(p, "difficulte", "première", `${JOUR}T21:00`);
    p = note(p, "difficulte", "deuxième", `${JOUR}T21:30`);
    p = continuer(valider(p, h, 1), h, 8);
    expect(fileSouvenirs(p, `${jour(8)}T20:00`).filter((s) => s.genre === "difficulte")).toHaveLength(1);
  });

  it("une difficulté dont le jalon n'est pas passé n'est pas rappelée", () => {
    const h = horloge();
    let p = ok(avancer(p0(), h.suivant()));
    p = note(p, "difficulte", "les variables", `${JOUR}T21:00`);
    p = ok(avancer(p, h.suivant()));
    expect(fileSouvenirs(p, `${jour(2)}T08:00`, 7).some((s) => s.genre === "difficulte")).toBe(false);
  });
});

describe("J5-3 · une astuce notée sur l'étape d'avant", () => {
  it("rappelée pendant l'étape suivante de la même compétence, sans la citer", () => {
    const h = horloge();
    let p = ok(avancer(p0(), h.suivant()));
    p = note(p, "astuce", "Relire le message d’erreur à voix haute", `${JOUR}T21:00`);
    p = continuer(valider(p, h, 1), h, 8);
    // Jalon le 6e jour (n = 5) : l'astuce attend 3 jours, premier jour possible n = 9.
    const file = fileSouvenirs(p, `${jour(8)}T20:00`);
    const a = file.find((s) => s.genre === "astuce");
    expect(a).toBeDefined();
    expect(n(a!)).toBe(9);
    expect(a!.titre).toBe("Une astuce à toi");
    expect(a!.corps).toContain("elle t’attend dans Ma mémoire");
    expect(a!.corps).not.toMatch(/voix haute|erreur/);
  });

  it("pas d'astuce rappelée quand l'étape est la dernière de sa compétence", () => {
    const h = horloge();
    let p = valider(p0(), h, 2);
    // Étape 2 (« Texte et saisie ») : dernière de la compétence 1.
    p = note(p, "astuce", "écrire input() en premier", `${h.jour()}T21:00`);
    expect(p.memoire![0]!.etape).toBe(2);
    p = valider(p, h, 3);
    const jalon = ecartJours(JOUR, h.jour());
    p = continuer(p, h, jalon + 14);
    for (let d = jalon + 1; d <= jalon + 14; d++) expect(fileSouvenirs(p, `${jour(d)}T08:00`, 1).some((s) => s.genre === "astuce")).toBe(false);
  });

  it("une difficulté et une astuce qui tombent le même jour possible : la seconde prend le suivant", () => {
    const h = horloge();
    let p = ok(avancer(p0(), h.suivant()));
    p = note(p, "difficulte", "d", `${JOUR}T21:00`);
    p = note(p, "astuce", "a", `${JOUR}T21:30`);
    p = continuer(valider(p, h, 1), h, 12);
    expect(fileSouvenirs(p, `${jour(8)}T20:00`, 2).map((s) => [n(s), s.genre])).toEqual([[9, "difficulte"]]);
    expect(fileSouvenirs(p, `${jour(12)}T20:00`, 2).map((s) => [n(s), s.genre])).toEqual([[13, "astuce"]]);
  });
});

describe("J5-4 · le chemin parcouru et le pourquoi", () => {
  /** Une séance par jour (ou l'épreuve quand elle est due), du départ au jour `jusqua` compris. */
  function regulier(jusqua: number): Parcours {
    const h = horloge();
    return continuer(ok(avancer(p0(), h.suivant())), h, jusqua);
  }

  it("rien de général avant le 7e jour", () => {
    expect(fileSouvenirs(p0(), `${JOUR}T07:00`)).toEqual([]);
  });

  it("un jour possible sur deux, le chemin parcouru puis le pourquoi, en alternance", () => {
    // Jours possibles : n = 9 (rang 2, général), 13 (rang 3, rien), 17 (rang 4, général).
    const a = regulier(8);
    const chemin = fileSouvenirs(a, `${jour(8)}T20:00`, 2);
    expect(chemin.map(n)).toEqual([9]);
    expect(chemin[0]!.genre).toBe("chemin");
    expect(chemin[0]!.titre).toBe("Le chemin parcouru");
    expect(chemin[0]!.corps).toBe("Depuis le 17 décembre : 8 séances et 1 jalon validé. Pas à pas, ça s’additionne.\n— Mira");
    expect(chemin[0]!.route).toBe("/memoire");
    expect(fileSouvenirs(regulier(12), `${jour(12)}T20:00`, 2)).toEqual([]);
    const b = regulier(16);
    const pq = fileSouvenirs(b, `${jour(16)}T20:00`, 2);
    expect(pq.map(n)).toEqual([17]);
    expect(pq[0]!.genre).toBe("pourquoi");
    expect(pq[0]!.titre).toBe("Pourquoi tu as commencé");
    expect(pq[0]!.corps).toBe(`${pourquoi(b)}\n— Mira`);
    expect(pq[0]!.route).toBeNull();
    // Rang 6 (n = 25) : de nouveau le chemin.
    expect(fileSouvenirs(regulier(24), `${jour(24)}T20:00`, 2)[0]!.genre).toBe("chemin");
  });

  it("le pourquoi reprend la motivation, comme les rappels allégés", () => {
    const p = regulier(16);
    const q = { ...p, reglages: { ...p.reglages, motivation: "changer de métier." } };
    const pq = fileSouvenirs(q, `${jour(16)}T20:00`, 2).find((s) => s.genre === "pourquoi")!;
    expect(pq.corps).toBe("Tu fais ça pour changer de métier.\n— Mira");
  });

  it("moins de 3 séances : le pourquoi à la place du chemin", () => {
    const h = horloge();
    const p = ok(avancer(p0(), h.suivant()));
    // Une seule séance : l'absence commence au bout de quelques jours, on regarde avant.
    const file = fileSouvenirs(p, `${jour(8)}T08:00`, 2);
    for (const s of file) expect(s.genre).toBe("pourquoi");
  });
});

describe("J5-5 · quand ils se taisent", () => {
  it("interrupteur coupé : aucun, et le « Le saviez-vous ? » reste à sa place", () => {
    const p = difficulteSurmontee();
    const coupe = { ...p, profil: { ...profilParDefaut(), souvenirs: false } };
    expect(fileSouvenirs(coupe, `${jour(8)}T20:00`)).toEqual([]);
    expect(fileCreux(coupe, `${jour(8)}T20:00`).savoirs.map(n)).toEqual(fileSavoir(p, `${jour(8)}T20:00`).map(n));
  });

  it("le profil garde l'interrupteur coupé, et reste identique quand il est activé", () => {
    expect(profilParDefaut()).toEqual({ motDuJour: true, questions: true, saviezVous: true });
    expect(profilValide({ souvenirs: false }).souvenirs).toBe(false);
    expect("souvenirs" in profilValide({ souvenirs: true })).toBe(false);
    expect(lireProfilStocke(JSON.stringify({ souvenirs: false })).souvenirs).toBe(false);
  });

  it("pendant une absence : rien", () => {
    // Dernière séance le 8e jour, avant l'épreuve de l'étape 2 (qui passerait avant l'absence).
    const p = difficulteSurmontee(7);
    const absent = Array.from({ length: 60 }, (_, i) => jour(8 + i)).find((d) => calculerEtat(p.suivi, d).situation === "absence")!;
    expect(absent).toBeDefined();
    for (const s of fileSouvenirs(p, `${absent}T08:00`, 30)) expect(calculerEtat(p.suivi, jourDe(s.quand)).situation).not.toBe("absence");
    expect(fileSouvenirs(p, `${ajouterJours(absent, 1)}T08:00`, 7)).toEqual([]);
  });

  it("une fois le parcours terminé : rien", () => {
    const h = horloge();
    let p = ok(avancer(p0(), h.suivant()));
    p = note(p, "difficulte", "d", `${JOUR}T21:00`);
    p = valider(p, h, 12);
    expect(calculerEtat(p.suivi, h.jour()).termine).toBe(true);
    expect(fileSouvenirs(p, `${h.jour()}T20:00`, 30)).toEqual([]);
  });

  it("sans creux dans la plage : rien", () => {
    const p = difficulteSurmontee();
    const serre = { ...p, reglages: { ...p.reglages, plage: { debut: "17:30", fin: "18:30" }, heureEnvoi: "18:00" } };
    expect(fileSouvenirs(serre, `${jour(8)}T20:00`)).toEqual([]);
  });

  it("messages sans réaction : plus de rappel général, la difficulté surmontée reste", () => {
    const p = difficulteSurmontee();
    const messages = Array.from({ length: 3 }, (_, i) => ({ type: "message" as const, quand: `${jour(8)}T2${i}:00` as Instant, cle: "ensemble" as const, variante: 0 }));
    const ralenti = { ...p, suivi: { ...p.suivi, journal: [...p.suivi.journal, ...messages] } };
    expect(fileSouvenirs(p, `${jour(8)}T23:00`, 12).some((s) => s.genre !== "difficulte")).toBe(true);
    const file = fileSouvenirs(ralenti, `${jour(8)}T23:00`, 12);
    expect(file.map((s) => s.genre)).toEqual(["difficulte"]);
  });
});

describe("J5-6 · toucher la notification", () => {
  it("un rappel qui se souvient ouvre Ma mémoire ; le pourquoi et les autres, l'accueil", () => {
    expect(routeSouvenir({ souvenir: "difficulte", route: "/memoire" }, ACTION_TOUCHER)).toBe("/memoire");
    expect(routeSouvenir({ souvenir: "pourquoi" }, ACTION_TOUCHER)).toBeNull();
    expect(routeSouvenir({ souvenir: "astuce", route: "/ailleurs" }, ACTION_TOUCHER)).toBeNull();
    expect(routeSouvenir({ savoir: true }, ACTION_TOUCHER)).toBeNull();
    expect(routeSouvenir({ souvenir: "chemin", route: "/memoire" }, "autre")).toBeNull();
    expect(routeSouvenir(undefined, ACTION_TOUCHER)).toBeNull();
  });
});

describe("J5-7 · rien de privé sur l'écran verrouillé", () => {
  it("aucun texte de note dans aucun rappel, sur plusieurs semaines", () => {
    const secrets = ["SECRET-DIFF", "SECRET-ASTUCE", "SECRET-REUSSITE", "SECRET-RETIENS"];
    const h = horloge();
    let p = ok(avancer(p0(), h.suivant(), "SECRET-SEANCE"));
    p = note(p, "difficulte", secrets[0]!, `${JOUR}T21:00`);
    p = note(p, "astuce", secrets[1]!, `${JOUR}T21:10`);
    p = note(p, "reussite", secrets[2]!, `${JOUR}T21:20`);
    p = note(p, "retiens", secrets[3]!, `${JOUR}T21:30`);
    p = valider(p, h, 4);
    const toutes = [0, 5, 10, 20].flatMap((d) => fileSouvenirs(p, `${jour(d)}T08:00`, 30));
    expect(toutes.length).toBeGreaterThan(0);
    for (const s of toutes) for (const x of [...secrets, "SECRET-SEANCE"]) expect(`${s.titre} ${s.corps}`).not.toContain(x);
  });
});

describe("J5 avec le lot J6 · rappels de ton parcours réglables", () => {
  const regle = (p: Parcours, frequence: Frequence): Parcours => ({ ...p, profil: avecReglage(profilDe(p), "souvenirs", { frequence }) });

  it("espacés, ils ne gardent qu'un jour possible sur deux (sur quatre en « rare »)", () => {
    const h = horloge();
    const p = continuer(ok(avancer(p0(), h.suivant())), h, 30);
    const normale = fileSouvenirs(p, `${jour(0)}T08:00`, 31).map(n);
    const espacee = fileSouvenirs(regle(p, "espacee"), `${jour(0)}T08:00`, 31).map(n);
    const rare = fileSouvenirs(regle(p, "rare"), `${jour(0)}T08:00`, 31).map(n);
    expect(normale).toEqual([9, 17, 25]);
    expect(espacee).toEqual([17]);
    for (const d of espacee) expect((d - 1) % 8).toBe(0);
    for (const d of rare) expect((d - 1) % 16).toBe(0);
  });

  it("une difficulté surmontée attend le prochain jour gardé", () => {
    const p = difficulteSurmontee(8);
    expect(fileSouvenirs(p, `${jour(8)}T20:00`, 20).filter((s) => s.genre === "difficulte").map(n)).toEqual([9]);
    expect(fileSouvenirs(regle(p, "rare"), `${jour(8)}T20:00`, 20).filter((s) => s.genre === "difficulte").map(n)).toEqual([17]);
  });
});

