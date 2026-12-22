/**
 * Limite du nombre de demandes envoyées à l'IA, par jour (UTC). L'adresse du service est dans
 * l'application : sans limite, un inconnu pourrait épuiser le crédit du fournisseur.
 *
 * Le compte doit être unique pour que le plafond tienne : un compteur en mémoire ne vaut que
 * pour une instance du Worker, et la limitation intégrée de Cloudflare est approximative et
 * propre à chaque centre de données. D'où un Durable Object (serveur/compteur.ts).
 *
 * Ce que la limite ne fait pas : elle ne distingue pas un inconnu d'une personne invitée
 * (c'est le rôle des codes d'invitation), et un inconnu qui change d'adresse peut atteindre
 * le plafond du jour et bloquer les autres jusqu'au lendemain.
 */

export interface Limites {
  /** Demandes acceptées par jour, tout le monde confondu : c'est ce qui protège le crédit. */
  parJour: number;
  /** Demandes acceptées par jour pour une même adresse, pour qu'une seule ne prenne pas tout. */
  parAdresse: number;
}

/**
 * Valeurs sans variables d'environnement. Créer un plan complet prend au plus 9 demandes
 * (le plan, les lectures, puis les faits et les mots de 20 étapes, 3 par 3).
 * Pour changer les limites en ligne : wrangler.jsonc, « vars ».
 */
export const LIMITES_PAR_DEFAUT: Limites = { parJour: 100, parAdresse: 40 };

/** Entier positif ou nul ; 0 ferme le service. Absent ou illisible : la valeur par défaut. */
function nombre(v: string | undefined, defaut: number): number {
  const t = v?.trim();
  return t && /^\d+$/.test(t) ? Number(t) : defaut;
}

export function limitesDepuis(env: (nom: string) => string | undefined): Limites {
  return {
    parJour: nombre(env("SHUHARI_LIMITE_JOUR"), LIMITES_PAR_DEFAUT.parJour),
    parAdresse: nombre(env("SHUHARI_LIMITE_ADRESSE"), LIMITES_PAR_DEFAUT.parAdresse),
  };
}

/** Les demandes acceptées pendant un jour ; une seule journée est gardée. */
export interface Compte {
  jour: string;
  total: number;
  adresses: Record<string, number>;
}

/** Le compte avec cette demande en plus, ou `null` si une limite est atteinte. */
export function compter(compte: Compte | undefined, jour: string, adresse: string, limites: Limites): Compte | null {
  const courant: Compte = compte?.jour === jour ? compte : { jour, total: 0, adresses: {} };
  const deja = courant.adresses[adresse] ?? 0;
  if (courant.total >= limites.parJour || deja >= limites.parAdresse) return null;
  return { jour, total: courant.total + 1, adresses: { ...courant.adresses, [adresse]: deja + 1 } };
}

/**
 * Ce qui est compté comme une même adresse : l'adresse IPv4 entière, ou le début d'une
 * adresse IPv6 (/64), dont le reste change librement chez un même abonné.
 */
export function reseauDe(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [debut = "", fin] = ip.toLowerCase().split("::");
  const groupes = debut === "" ? [] : debut.split(":");
  if (fin !== undefined) {
    const suite = fin === "" ? [] : fin.split(":");
    while (groupes.length + suite.length < 8) groupes.push("0");
    groupes.push(...suite);
  }
  return groupes
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":");
}
