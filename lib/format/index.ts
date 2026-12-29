/**
 * Formats d'affichage — Socle Commun §1.2 et §1.3, charte §9.
 *
 * L'API ne formate rien : elle renvoie des entiers de centimes et des
 * horodatages UTC. Toute mise en forme passe par ce module, et par lui
 * seul — c'est ce qui évite que deux écrans affichent le même montant
 * de deux façons différentes.
 */

import { texte } from "@/i18n/horsReact";
import { LANGUE_PAR_DEFAUT } from "@/i18n/langue";

/** Espace insécable — séparateur de milliers imposé par le Socle Commun §1.3. */
const INSECABLE = " ";

/**
 * Le nom d'un pays depuis son code ISO, par la plateforme.
 *
 * Même raisonnement que pour les mois : `Intl` connait les neuf pays de M8
 * dans toutes les langues, au caractère près. Ils étaient écrits en français
 * dans un tableau de libellés, hors de portée du garde-fou du Socle §1.1.
 */
const nomsDePays = new Intl.DisplayNames([LANGUE_PAR_DEFAUT], { type: "region" });

export function nomDePays(code: string): string {
  return nomsDePays.of(code) ?? code;
}

/** Marque d'absence de valeur. Jamais « 0 FCFA » pour dire « non renseigné ». */
export const ABSENT = "—";

// ---------------------------------------------------------------------------
// Montants
// ---------------------------------------------------------------------------

/**
 * Convertit des centimes de FCFA en francs.
 * Le FCFA n'a pas de subdivision à l'usage : on arrondit à l'entier.
 */
export function centimesEnFrancs(centimes: number): number {
  return Math.round(centimes / 100);
}

/**
 * Montant complet, pour un formulaire ou une fiche.
 * `87500000000` → « 875 000 000 FCFA »
 */
export function formaterMontant(
  centimes: number | null | undefined,
  options: { avecDevise?: boolean } = {},
): string {
  if (centimes === null || centimes === undefined) return ABSENT;

  const { avecDevise = true } = options;
  const francs = centimesEnFrancs(centimes);
  const nombre = new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 0,
  })
    .format(francs)
    .replace(/\s/g, INSECABLE);

  return avecDevise ? `${nombre}${INSECABLE}FCFA` : nombre;
}

/**
 * Montant abrégé, pour un tableau ou une tuile d'indicateur.
 * `87500000000` → « 875 M FCFA » · `120000000000` → « 1,2 Md FCFA »
 */
export function formaterMontantCourt(
  centimes: number | null | undefined,
  options: { avecDevise?: boolean } = {},
): string {
  if (centimes === null || centimes === undefined) return ABSENT;

  const { avecDevise = true } = options;

  const francs = centimesEnFrancs(centimes);
  const absolu = Math.abs(francs);
  const signe = francs < 0 ? "-" : "";

  const abreger = (valeur: number, unite: string): string => {
    const arrondi = Math.round(valeur * 10) / 10;
    const texte = Number.isInteger(arrondi)
      ? String(arrondi)
      : String(arrondi).replace(".", ",");
    // Sans devise, l'unité colle au nombre (« 10M ») : c'est la forme d'une
    // colonne dont l'en-tête porte déjà « FCFA ».
    return avecDevise
      ? `${signe}${texte}${INSECABLE}${unite}${INSECABLE}FCFA`
      : `${signe}${texte}${unite}`;
  };

  if (absolu >= 1_000_000_000 || Math.round((absolu / 1_000_000) * 10) >= 10_000) {
    return abreger(absolu / 1_000_000_000, "Md");
  }
  if (absolu >= 1_000_000 || Math.round((absolu / 1_000) * 10) >= 10_000) {
    return abreger(absolu / 1_000_000, "M");
  }
  if (absolu >= 1_000) return abreger(absolu / 1_000, "k");
  return formaterMontant(centimes, { avecDevise });
}

/**
 * Montant en milliers de FCFA, sans unité — pour une colonne dont l'en-tête
 * porte déjà « k FCFA ». `1500000000` → « 15 000 » · `45000000` → « 450 »
 */
export function formaterMilliers(centimes: number | null | undefined): string {
  if (centimes === null || centimes === undefined) return ABSENT;
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 })
    .format(centimesEnFrancs(centimes) / 1_000)
    .replace(/\s/g, INSECABLE);
}

/**
 * Montant en millions de FCFA, sans unité — pour une colonne dont l'en-tête
 * porte déjà « M FCFA ». `120000000000` → « 1 200 » · `48550000000` → « 485,5 »
 */
export function formaterMillions(centimes: number | null | undefined): string {
  if (centimes === null || centimes === undefined) return ABSENT;
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 })
    .format(centimesEnFrancs(centimes) / 1_000_000)
    .replace(/\s/g, INSECABLE);
}

/**
 * Formate une saisie brute en montant lisible avec séparateurs de milliers
 * (accepte optionnellement jusqu'à 2 décimales). Ex. `"1000000,5"` → `"1 000 000,5"`.
 */
export function formaterSaisieMontantDecimales(brut: string): string {
  const nettoye = brut.replace(/\s|\u00A0|\u202F/g, "");
  if (nettoye === "") return "";

  const negatif = nettoye.startsWith("-") ? "-" : "";
  const sansSigne = nettoye.replace(/^-/, "");

  const normalise = sansSigne.replace(/\./g, ",");
  const [partieEntiereBrute = "", ...reste] = normalise.split(",");
  const chiffresEntiers = partieEntiereBrute.replace(/\D/g, "");
  const entiereFormatee = chiffresEntiers
    ? chiffresEntiers.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, INSECABLE)
    : reste.length > 0
      ? "0"
      : "";
  if (reste.length === 0) return negatif + entiereFormatee;
  const decimales = reste.join("").replace(/\D/g, "").slice(0, 2);
  return `${negatif}${entiereFormatee},${decimales}`;
}

/**
 * Convertit une saisie formatée (`"1 000 000"` ou `"1 000 000,50"`) en nombre.
 * Renvoie `null` si vide ou invalide.
 */
export function parserSaisieMontant(saisie: string): number | null {
  const propre = saisie
    .replace(/\s|\u00A0|\u202F/g, "")
    .replace(",", ".")
    .trim();
  if (propre === "" || propre === "-" || propre === ".") return null;
  const valeur = Number(propre);
  return Number.isFinite(valeur) ? valeur : null;
}

/**
 * Saisie utilisateur → centimes. L'utilisateur tape « 875 000 000 ».
 * Renvoie `null` si la saisie ne contient aucun chiffre.
 */
export function saisieEnCentimes(saisie: string): number | null {
  const chiffres = saisie.replace(/[^\d-]/g, "");
  if (chiffres === "" || chiffres === "-") return null;
  return Number.parseInt(chiffres, 10) * 100;
}

/**
 * Saisie d'un montant entier, regroupée par milliers pendant la frappe :
 * « 1000000 » → « 1 000 000 ». Tout ce qui n'est pas un chiffre tombe, et
 * les zéros de tête avec. Une espace ordinaire, et non insécable : c'est ce
 * que `saisieEnCentimes` et les motifs de validation relisent.
 */
export function formaterSaisieMontant(saisie: string): string {
  const chiffres = saisie.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return chiffres.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

function versDate(valeur: string | Date | null | undefined): Date | null {
  if (!valeur) return null;
  const date = valeur instanceof Date ? valeur : new Date(valeur);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** `2026-03-01` → « 01/03/2026 » */
export function formaterDate(valeur: string | Date | null | undefined): string {
  const date = versDate(valeur);
  if (!date) return ABSENT;
  const jour = String(date.getDate()).padStart(2, "0");
  const mois = String(date.getMonth() + 1).padStart(2, "0");
  return `${jour}/${mois}/${date.getFullYear()}`;
}

const FORMAT_JOUR_MOIS = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  // Une date ISO courte est minuit UTC : lue en heure locale, elle reculerait
  // d'un jour à l'ouest de Greenwich.
  timeZone: "UTC",
});

/** `2026-07-01` → « 01 juil. » — pour une période dont l'année va de soi. */
export function formaterJourMois(valeur: string | null | undefined): string {
  const date = versDate(valeur);
  if (!date) return ABSENT;
  return FORMAT_JOUR_MOIS.format(date);
}

/** `2026-07-01` → « 01/07 » — une période serrée dans une colonne de tableau. */
export function formaterJourMoisNumerique(valeur: string | null | undefined): string {
  const date = versDate(valeur);
  if (!date) return ABSENT;
  // Lue en UTC, pour la même raison que `FORMAT_JOUR_MOIS`.
  const jour = String(date.getUTCDate()).padStart(2, "0");
  const mois = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${jour}/${mois}`;
}

const FORMAT_MOIS_COURT = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });

/** `2026-07-01` → « juil. » — une graduation de planning. */
export function formaterMoisCourt(valeur: string | null | undefined): string {
  const date = versDate(valeur);
  if (!date) return ABSENT;
  return FORMAT_MOIS_COURT.format(date);
}

/** `14500` → « 14 500 », `12.5` → « 12,5 » — une quantité, sans unité. */
export function formaterQuantite(valeur: number | null | undefined): string {
  if (valeur === null || valeur === undefined) return ABSENT;
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
    .format(valeur)
    .replace(/\s/g, INSECABLE);
}

/**
 * Une taille de fichier en octets → « 840 ko », « 2,4 Mo ». Les unités
 * viennent d'`Intl`, comme les noms de pays : rien à traduire à la main.
 */
export function formaterTailleFichier(octets: number): string {
  const [valeur, unite] =
    octets >= 1024 * 1024 ? [octets / (1024 * 1024), "megabyte"] : [Math.max(octets / 1024, 1), "kilobyte"];
  return new Intl.NumberFormat("fr-FR", { style: "unit", unit: unite, maximumFractionDigits: 1 })
    .format(valeur)
    .replace(/\s/g, INSECABLE);
}

/** `2026-08-25T07:12:04Z` → « 07:12 » (heure locale de l'utilisateur) */
export function formaterHeure(valeur: string | Date | null | undefined): string {
  const date = versDate(valeur);
  if (!date) return ABSENT;
  const heures = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${heures}:${minutes}`;
}

/** `2026-08-25T07:12:04Z` → « 25/08/2026 à 07:12 » */
export function formaterDateHeure(valeur: string | Date | null | undefined): string {
  const date = versDate(valeur);
  if (!date) return ABSENT;
  return texte("format.dateHeure", { date: formaterDate(date), heure: formaterHeure(date) });
}

const enumeration = new Intl.ListFormat(LANGUE_PAR_DEFAUT, { style: "long", type: "conjunction" });

/**
 * Une durée calendaire suivie de ses jours ouvrés → « 1 an et 3 mois
 * (284 jours ouvrés) », « 2 mois et 12 jours (52 jours ouvrés) ». Les jours
 * n'apparaissent que s'il en reste après le dernier mois plein : arrondir au
 * mois ferait mentir une durée de marché.
 */
export function formaterDuree(
  duree: { annees: number; mois: number; jours: number; joursOuvres: number } | null | undefined,
): string {
  if (!duree) return ABSENT;
  const parties = [
    duree.annees > 0 && texte("format.duree.annees", { n: duree.annees }),
    duree.mois > 0 && texte("format.duree.mois", { n: duree.mois }),
    duree.jours > 0 && texte("format.duree.jours", { n: duree.jours }),
  ].filter((partie): partie is string => Boolean(partie));
  return texte("format.duree.complete", {
    calendaire: enumeration.format(parties),
    ouvres: texte("format.duree.joursOuvres", { n: duree.joursOuvres }),
  });
}

/**
 * Formate une durée calendaire composée (années, mois, jours) sans jours ouvrés.
 * Renvoie `ABSENT` si la durée est nulle ou absente.
 */
export function formaterDureeCalendaire(
  duree: { annees: number; mois: number; jours: number } | null | undefined,
): string {
  if (!duree) return ABSENT;
  const parties = [
    duree.annees > 0 && texte("format.duree.annees", { n: duree.annees }),
    duree.mois > 0 && texte("format.duree.mois", { n: duree.mois }),
    duree.jours > 0 && texte("format.duree.jours", { n: duree.jours }),
  ].filter((partie): partie is string => Boolean(partie));
  return parties.length > 0 ? enumeration.format(parties) : ABSENT;
}

// ---------------------------------------------------------------------------
// Pourcentages & écarts d'avancement (SSOT : une seule unité « % » partout)
// ---------------------------------------------------------------------------

/** Unité officielle de tout avancement physique, théorique et de son écart. */
export const UNITE_AVANCEMENT = "%";

/**
 * L'API transporte les pourcentages en chaîne décimale (`"42.50"`)
 * pour qu'aucune couche ne les arrondisse en chemin.
 */
export function formaterPourcentage(
  valeur: string | number | null | undefined,
  unite = UNITE_AVANCEMENT,
): string {
  if (valeur === null || valeur === undefined) return ABSENT;
  const nombre = typeof valeur === "string" ? Number.parseFloat(valeur) : valeur;
  if (Number.isNaN(nombre)) return ABSENT;
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(nombre)}${INSECABLE}${unite}`;
}

/**
 * Formate un écart ou un retard d'avancement avec la même unité que l'avancement
 * physique/théorique (`%` par défaut, ou `unite` transmise par le serveur).
 * Exemples : `12.5` → « +12,5 % », `-4` → « -4 % », `0` → « 0 % ».
 */
export function formaterEcartAvancement(
  valeur: string | number | null | undefined,
  options: { signe?: boolean; absolu?: boolean; unite?: string } = {},
): string {
  if (valeur === null || valeur === undefined) return ABSENT;
  const brut = typeof valeur === "string" ? Number.parseFloat(valeur) : valeur;
  if (Number.isNaN(brut)) return ABSENT;
  const { signe = true, absolu = false, unite = UNITE_AVANCEMENT } = options;
  const arrondi = Math.round(brut * 10) / 10;
  const cible = absolu ? Math.abs(arrondi) : arrondi;
  const prefixe = !absolu && signe && cible > 0 ? "+" : "";
  const texteNombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(cible);
  return `${prefixe}${texteNombre}${INSECABLE}${unite}`;
}

export type TonEcartAvancement = "erreur" | "neutre" | "succes";

/**
 * Convertit l'écart envoyé par le serveur (`temporel - physique`, où > 0 signifie retard) en
 * écart signé uniforme `Physique - Temporel` (ex. `+12` retard → `-12`, `-4` avance → `+4`).
 */
export function ecartDepuisRetard(deltaRetard: string | number | null | undefined): number | null {
  if (deltaRetard === null || deltaRetard === undefined) return null;
  const brut = typeof deltaRetard === "string" ? Number.parseFloat(deltaRetard) : deltaRetard;
  if (!Number.isFinite(brut)) return null;
  return brut === 0 ? 0 : -brut;
}

/**
 * Ton visuel d'un écart signé `Physique - Temporel` :
 * `< -5 %` en rouge (`erreur`), `-5 % .. 0 %` neutre, `> 0 %` en vert (`succes`).
 */
export function tonEcartAvancement(ecartSigne: number | null): TonEcartAvancement {
  if (ecartSigne === null) return "neutre";
  if (ecartSigne < -5) return "erreur";
  if (ecartSigne > 0) return "succes";
  return "neutre";
}

export const SEUIL_SANTE_BON = 80;
export const SEUIL_SANTE_VIGILANCE = 50;

/** Indice de santé 0-100 → couleur sémantique de la charte (aligné sur le serveur). */
export function couleurIndiceSante(indice: number | null | undefined): "vert" | "orange" | "rouge" | "inconnu" {
  if (indice === null || indice === undefined) return "inconnu";
  if (indice >= SEUIL_SANTE_BON) return "vert";
  if (indice >= SEUIL_SANTE_VIGILANCE) return "orange";
  return "rouge";
}
