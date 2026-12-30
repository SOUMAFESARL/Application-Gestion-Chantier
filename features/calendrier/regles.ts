/**
 * Les règles du calendrier de l'entreprise — pures, sans React.
 *
 * **Les trois couches de l'erratum E-4**, de la plus forte à la plus faible :
 *
 * 1. l'**exception** de l'entreprise (ouvré ou non ouvré, avec son motif) ;
 * 2. le **férié national** (non ouvré) ;
 * 3. la **semaine type** (les jours de la semaine travaillés).
 *
 * Une couche supérieure l'emporte sur les inférieures : un 1er mai travaillé
 * est une exception « ouvré » qui l'emporte sur le férié, un samedi travaillé
 * l'emporte sur une semaine type du lundi au vendredi.
 *
 * Les dates sont des chaînes `AAAA-MM-JJ`, calculées en UTC : un jour n'a pas
 * de fuseau, et une `Date` locale reculerait d'un jour à l'ouest de Greenwich.
 */

import { JOURS_SEMAINE } from "./types";
import type {
  Calendrier,
  CalendrierProjetConfig,
  HorairesSemaine,
  JourSemaine,
  PlageHoraire,
  PosteTravailProjet,
  SemaineType,
  StatutJour,
} from "./types";

/** Régimes de rotation pris en charge sur un chantier. */
export const REGIMES_ROTATION_PROJET = [
  "STANDARD",
  "2X8",
  "3X8",
  "CONTINU",
  "PERSONNALISE",
] as const;

export type RegimeRotationProjet = (typeof REGIMES_ROTATION_PROJET)[number];

/** Clés de libellés des postes générés automatiquement par régime de rotation. */
export type CleLibellePosteRegime =
  | "jour"
  | "matin"
  | "apresMidi"
  | "nuit"
  | "continuJour"
  | "continuNuit";

interface ModelePosteRegime {
  code: string;
  cleLibelle: CleLibellePosteRegime;
  debut: string;
  fin: string;
  chevaucheMinuit: boolean;
}

const MODELES_POSTES_PAR_REGIME: Record<
  Exclude<RegimeRotationProjet, "PERSONNALISE">,
  readonly ModelePosteRegime[]
> = {
  STANDARD: [
    {
      code: "JOUR",
      cleLibelle: "jour",
      debut: "07:30",
      fin: "17:00",
      chevaucheMinuit: false,
    },
  ],
  "2X8": [
    {
      code: "MATIN",
      cleLibelle: "matin",
      debut: "06:00",
      fin: "14:00",
      chevaucheMinuit: false,
    },
    {
      code: "APRES_MIDI",
      cleLibelle: "apresMidi",
      debut: "14:00",
      fin: "22:00",
      chevaucheMinuit: false,
    },
  ],
  "3X8": [
    {
      code: "MATIN",
      cleLibelle: "matin",
      debut: "06:00",
      fin: "14:00",
      chevaucheMinuit: false,
    },
    {
      code: "APRES_MIDI",
      cleLibelle: "apresMidi",
      debut: "14:00",
      fin: "22:00",
      chevaucheMinuit: false,
    },
    {
      code: "NUIT",
      cleLibelle: "nuit",
      debut: "22:00",
      fin: "06:00",
      chevaucheMinuit: true,
    },
  ],
  CONTINU: [
    {
      code: "CONTINU_JOUR",
      cleLibelle: "continuJour",
      debut: "06:00",
      fin: "18:00",
      chevaucheMinuit: false,
    },
    {
      code: "CONTINU_NUIT",
      cleLibelle: "continuNuit",
      debut: "18:00",
      fin: "06:00",
      chevaucheMinuit: true,
    },
  ],
};

/**
 * Construit automatiquement la liste des postes correspondant au régime choisi.
 * Retourne `null` pour `PERSONNALISE` afin de conserver les postes actuels sans écrasement.
 */
export function postesPourRegime(
  regime: string,
  libelles: Record<CleLibellePosteRegime, string>,
): PosteTravailProjet[] | null {
  if (regime === "PERSONNALISE") return null;
  const modeles = MODELES_POSTES_PAR_REGIME[regime as Exclude<RegimeRotationProjet, "PERSONNALISE">];
  if (!modeles) return null;
  return modeles.map((modele) => ({
    code: modele.code,
    libelle: libelles[modele.cleLibelle],
    debut: modele.debut,
    fin: modele.fin,
    chevaucheMinuit: modele.chevaucheMinuit,
  }));
}

/** Bornes prévisionnelles normalisées d'un chantier pour cadrer son calendrier. */
export interface PeriodeProjetBornee {
  debut: string | null;
  fin: string | null;
  etat: "COMPLETE" | "DEBUT_SEUL" | "FIN_SEULE" | "AUCUNE";
}

function isoCourtValide(valeur: string | null | undefined): string | null {
  if (!valeur) return null;
  const court = valeur.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(court) ? court : null;
}

/** Normalise les dates prévisionnelles de début et de fin d'un chantier. */
export function normaliserPeriodeProjet(
  dateDebutPrevue: string | null | undefined,
  dateFinPrevue: string | null | undefined,
): PeriodeProjetBornee {
  const debut = isoCourtValide(dateDebutPrevue);
  let fin = isoCourtValide(dateFinPrevue);
  if (debut && fin && fin < debut) {
    fin = debut;
  }
  if (debut && fin) return { debut, fin, etat: "COMPLETE" };
  if (debut) return { debut, fin: null, etat: "DEBUT_SEUL" };
  if (fin) return { debut: null, fin, etat: "FIN_SEULE" };
  return { debut: null, fin: null, etat: "AUCUNE" };
}

/** Compare deux mois affichés (`< 0` si `a` précède `b`, `0` si égaux, `> 0` sinon). */
export function comparerMois(a: MoisAffiche, b: MoisAffiche): number {
  return a.annee * 12 + a.mois - (b.annee * 12 + b.mois);
}

/** Vrai si `date` (`AAAA-MM-JJ`) appartient aux bornes prévisionnelles du chantier. */
export function dateDansPeriodeProjet(date: string, periode: PeriodeProjetBornee): boolean {
  if (periode.debut && date < periode.debut) return false;
  if (periode.fin && date > periode.fin) return false;
  return true;
}

/** Choisit le mois initial le plus pertinent dans la période prévisionnelle du chantier. */
export function moisInitialProjet(
  aujourdhui: string,
  periode: PeriodeProjetBornee,
): MoisAffiche {
  if (periode.debut && aujourdhui < periode.debut) {
    return moisDeLaDate(periode.debut);
  }
  if (periode.fin && aujourdhui > periode.fin) {
    return moisDeLaDate(periode.fin);
  }
  return moisDeLaDate(aujourdhui);
}

/** Vrai si l'utilisateur peut reculer au mois précédent sans sortir du début du chantier. */
export function peutAllerMoisPrecedent(
  affiche: MoisAffiche,
  periode: PeriodeProjetBornee,
): boolean {
  if (!periode.debut) return true;
  return comparerMois(affiche, moisDeLaDate(periode.debut)) > 0;
}

/** Vrai si l'utilisateur peut avancer au mois suivant sans dépasser la fin du chantier. */
export function peutAllerMoisSuivant(
  affiche: MoisAffiche,
  periode: PeriodeProjetBornee,
): boolean {
  if (!periode.fin) return true;
  return comparerMois(affiche, moisDeLaDate(periode.fin)) < 0;
}

/** Compte les jours ouvrés strictement compris dans la période prévisionnelle du chantier. */
export function compterOuvresDansPeriode(
  jours: StatutJour[],
  periode: PeriodeProjetBornee,
): number {
  return jours.filter((jour) => jour.ouvre && dateDansPeriodeProjet(jour.date, periode)).length;
}

/** Longueur maximale du motif d'une exception (`ExceptionCalendrier.motif`). */
export const MOTIF_EXCEPTION_MAX = 150;

/** Horaires de travail par défaut d'un jour ouvré (`HH:MM`). */
export const HEURE_DEBUT_CALENDRIER_DEFAUT = "07:30";
export const HEURE_FIN_CALENDRIER_DEFAUT = "17:00";

export function horairesParDefaut(): HorairesSemaine {
  return {
    lundi: { debut: HEURE_DEBUT_CALENDRIER_DEFAUT, fin: HEURE_FIN_CALENDRIER_DEFAUT },
    mardi: { debut: HEURE_DEBUT_CALENDRIER_DEFAUT, fin: HEURE_FIN_CALENDRIER_DEFAUT },
    mercredi: { debut: HEURE_DEBUT_CALENDRIER_DEFAUT, fin: HEURE_FIN_CALENDRIER_DEFAUT },
    jeudi: { debut: HEURE_DEBUT_CALENDRIER_DEFAUT, fin: HEURE_FIN_CALENDRIER_DEFAUT },
    vendredi: { debut: HEURE_DEBUT_CALENDRIER_DEFAUT, fin: HEURE_FIN_CALENDRIER_DEFAUT },
    samedi: { debut: HEURE_DEBUT_CALENDRIER_DEFAUT, fin: HEURE_FIN_CALENDRIER_DEFAUT },
    dimanche: { debut: HEURE_DEBUT_CALENDRIER_DEFAUT, fin: HEURE_FIN_CALENDRIER_DEFAUT },
  };
}

/** Le droit qui ouvre l'écriture : DG et AD (erratum E-4, point 5). */
export const PERMISSION_GERER_CALENDRIER = "administration.calendrier_gerer";

/** Le jour de la semaine d'une date ; `getUTCDay` compte depuis le dimanche. */
export function jourDeSemaine(date: string): JourSemaine {
  const [annee, mois, jour] = date.split("-").map(Number);
  const rang = new Date(Date.UTC(annee, mois - 1, jour)).getUTCDay();
  return JOURS_SEMAINE[(rang + 6) % 7];
}

/**
 * Le statut d'un jour **sans** l'exception : ce qu'il serait si l'entreprise n'avait rien
 * dérogé. Sert à savoir dans quel sens une exception aurait un effet.
 */
export function statutDeBase(date: string, calendrier: Calendrier): StatutJour {
  const ferie = calendrier.feriesNationaux.find((f) => f.date === date);
  if (ferie) {
    return { date, ouvre: false, raison: "FERIE", libelle: ferie.libelle, exception: null };
  }
  return {
    date,
    ouvre: calendrier.semaineType[jourDeSemaine(date)],
    raison: "SEMAINE_TYPE",
    libelle: null,
    exception: null,
  };
}

/** Ce jour est-il ouvré, et pourquoi ? Exception, puis férié national, puis semaine type. */
export function statutDuJour(date: string, calendrier: Calendrier): StatutJour {
  const exception = calendrier.exceptions.find((e) => e.date === date);
  if (exception) {
    return {
      date,
      ouvre: exception.ouvre,
      raison: "EXCEPTION",
      libelle: exception.motif,
      exception,
    };
  }
  return statutDeBase(date, calendrier);
}

/**
 * Le sens que prendrait une nouvelle exception sur ce jour : l'inverse de ce qu'il est sans elle.
 * Une exception qui répéterait le statut de base ne changerait rien — on ne la propose pas.
 */
export function sensNouvelleException(date: string, calendrier: Calendrier): boolean {
  return !statutDeBase(date, calendrier).ouvre;
}

/** Une semaine sans aucun jour travaillé est refusée (le serveur répond 422). */
export function semaineValide(semaine: SemaineType): boolean {
  return JOURS_SEMAINE.some((jour) => semaine[jour]);
}

export function semainesIdentiques(a: SemaineType, b: SemaineType): boolean {
  return JOURS_SEMAINE.every((jour) => a[jour] === b[jour]);
}

export function horairesIdentiques(a: HorairesSemaine, b: HorairesSemaine): boolean {
  return JOURS_SEMAINE.every(
    (jour) => a[jour].debut === b[jour].debut && a[jour].fin === b[jour].fin,
  );
}

const FORMAT_HEURE_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Vrai si la plage horaire est au format `HH:MM` (horaires de nuit autorisés, début ≠ fin). */
export function plageHoraireValide(plage: PlageHoraire): boolean {
  if (!FORMAT_HEURE_RE.test(plage.debut) || !FORMAT_HEURE_RE.test(plage.fin)) {
    return false;
  }
  return plage.fin !== plage.debut;
}

/** Retourne le premier jour ouvré dont les horaires sont invalides, ou `null` si tout est valide. */
export function premierJourHoraireInvalide(
  semaine: SemaineType,
  horaires: HorairesSemaine,
): JourSemaine | null {
  for (const jour of JOURS_SEMAINE) {
    if (semaine[jour] && !plageHoraireValide(horaires[jour])) {
      return jour;
    }
  }
  return null;
}

/** Applique la plage horaire source à tous les jours cochés comme ouvrés. */
export function appliquerHoraireAuxJoursOuvres(
  semaine: SemaineType,
  horaires: HorairesSemaine,
  plage: PlageHoraire,
): HorairesSemaine {
  const copie: HorairesSemaine = { ...horaires };
  for (const jour of JOURS_SEMAINE) {
    if (semaine[jour]) {
      copie[jour] = { debut: plage.debut, fin: plage.fin };
    }
  }
  return copie;
}

/** Le mois affiché : `mois` va de 1 à 12. */
export interface MoisAffiche {
  annee: number;
  mois: number;
}

function deuxChiffres(valeur: number): string {
  return String(valeur).padStart(2, "0");
}

export function dateIso(annee: number, mois: number, jour: number): string {
  return `${annee}-${deuxChiffres(mois)}-${deuxChiffres(jour)}`;
}

function joursDansLeMois({ annee, mois }: MoisAffiche): number {
  return new Date(Date.UTC(annee, mois, 0)).getUTCDate();
}

/** Le jour d'aujourd'hui sur le poste, en `AAAA-MM-JJ`. */
export function aujourdhuiIso(): string {
  const maintenant = new Date();
  return dateIso(maintenant.getFullYear(), maintenant.getMonth() + 1, maintenant.getDate());
}

/** Le mois qui contient cette date. */
export function moisDeLaDate(date: string): MoisAffiche {
  const [annee, mois] = date.split("-").map(Number);
  return { annee, mois };
}

/** La période demandée au serveur : du premier au dernier jour du mois affiché. */
export function periodeDuMois(affiche: MoisAffiche): { debut: string; fin: string } {
  return {
    debut: dateIso(affiche.annee, affiche.mois, 1),
    fin: dateIso(affiche.annee, affiche.mois, joursDansLeMois(affiche)),
  };
}

export function moisDecale({ annee, mois }: MoisAffiche, decalage: number): MoisAffiche {
  const rang = annee * 12 + (mois - 1) + decalage;
  return { annee: Math.floor(rang / 12), mois: (rang % 12) + 1 };
}

export function memeMois(a: MoisAffiche, b: MoisAffiche): boolean {
  return a.annee === b.annee && a.mois === b.mois;
}

const FORMAT_MOIS = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** `{ annee: 2026, mois: 10 }` → « Octobre 2026 » */
export function libelleDuMois({ annee, mois }: MoisAffiche): string {
  const brut = FORMAT_MOIS.format(new Date(Date.UTC(annee, mois - 1, 1)));
  return brut ? brut.charAt(0).toUpperCase() + brut.slice(1) : brut;
}

const NOMS_PAYS_FR =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["fr"], { type: "region" })
    : null;

/** Code ISO-2 (`CI`, `SN`…) → nom du pays en clair (`Côte d’Ivoire`, `Sénégal`…). */
export function libellePays(code: string): string {
  const propre = code.trim().toUpperCase();
  if (!propre) return "";
  try {
    return NOMS_PAYS_FR?.of(propre) ?? propre;
  } catch {
    return propre;
  }
}

const FORMAT_JOUR_LONG = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** `2026-11-07` → « samedi 7 novembre 2026 » */
export function libelleDuJour(date: string): string {
  const [annee, mois, jour] = date.split("-").map(Number);
  return FORMAT_JOUR_LONG.format(new Date(Date.UTC(annee, mois - 1, jour)));
}

/**
 * Les jours du mois, chacun avec son statut, et le nombre de cases vides à poser avant le
 * premier pour que la grille commence au lundi.
 */
export function joursDuMois(
  affiche: MoisAffiche,
  calendrier: Calendrier,
): { decalage: number; jours: StatutJour[] } {
  const total = joursDansLeMois(affiche);
  const premier = dateIso(affiche.annee, affiche.mois, 1);
  const decalage = JOURS_SEMAINE.indexOf(jourDeSemaine(premier));
  const jours = Array.from({ length: total }, (_, rang) =>
    statutDuJour(dateIso(affiche.annee, affiche.mois, rang + 1), calendrier),
  );
  return { decalage, jours };
}

/** Le nombre de jours ouvrés d'une liste de jours — le chiffre que le mois résume. */
export function compterOuvres(jours: StatutJour[]): number {
  return jours.filter((jour) => jour.ouvre).length;
}

/* ------------------------------------------------------------------ *
 * Règles du calendrier de chantier (hiérarchie 4 couches alignée serveur).
 * ------------------------------------------------------------------ */

/** Extrait la semaine type portée par la configuration d'un chantier. */
export function semaineDeConfigProjet(config: CalendrierProjetConfig): SemaineType {
  return {
    lundi: config.lundi,
    mardi: config.mardi,
    mercredi: config.mercredi,
    jeudi: config.jeudi,
    vendredi: config.vendredi,
    samedi: config.samedi,
    dimanche: config.dimanche,
  };
}

/** Semaine type effectivement appliquée au chantier (entreprise si héritée, sinon locale). */
export function semaineEffectiveProjet(
  config: CalendrierProjetConfig,
  entreprise: Calendrier,
): SemaineType {
  return config.heriteEntreprise ? entreprise.semaineType : semaineDeConfigProjet(config);
}

/**
 * Statut d'un jour sur le chantier **sans** son exception locale :
 * exception d'entreprise, puis férié national, puis semaine type effective.
 */
export function statutDeBaseProjet(
  date: string,
  entreprise: Calendrier,
  config: CalendrierProjetConfig,
): StatutJour {
  const exceptionEntreprise = entreprise.exceptions.find((e) => e.date === date);
  if (exceptionEntreprise) {
    return {
      date,
      ouvre: exceptionEntreprise.ouvre,
      raison: "EXCEPTION",
      libelle: exceptionEntreprise.motif,
      exception: exceptionEntreprise,
      exceptionLocale: null,
    };
  }
  const ferie = entreprise.feriesNationaux.find((f) => f.date === date);
  if (ferie) {
    return {
      date,
      ouvre: false,
      raison: "FERIE",
      libelle: ferie.libelle,
      exception: null,
      exceptionLocale: null,
    };
  }
  const semaine = semaineEffectiveProjet(config, entreprise);
  return {
    date,
    ouvre: semaine[jourDeSemaine(date)],
    raison: "SEMAINE_TYPE",
    libelle: null,
    exception: null,
    exceptionLocale: null,
  };
}

/**
 * Statut effectif d'un jour sur le chantier (hiérarchie exacte du serveur) :
 * 1. Exception locale du chantier ;
 * 2. Exception d'entreprise ;
 * 3. Férié national ;
 * 4. Semaine type du chantier (ou de l'entreprise si héritée).
 */
export function statutDuJourProjet(
  date: string,
  entreprise: Calendrier,
  config: CalendrierProjetConfig,
): StatutJour {
  const locale = config.exceptionsLocales.find((e) => e.date === date);
  if (locale) {
    return {
      date,
      ouvre: locale.ouvre,
      raison: "EXCEPTION_CHANTIER",
      libelle: locale.motif,
      exception: null,
      exceptionLocale: locale,
    };
  }
  return statutDeBaseProjet(date, entreprise, config);
}

/** Sens inversé d'une nouvelle exception locale par rapport au statut de base du chantier. */
export function sensNouvelleExceptionProjet(
  date: string,
  entreprise: Calendrier,
  config: CalendrierProjetConfig,
): boolean {
  return !statutDeBaseProjet(date, entreprise, config).ouvre;
}

/** Les jours du mois résolus pour un chantier (avec le décalage lundi → dimanche). */
export function joursDuMoisProjet(
  affiche: MoisAffiche,
  entreprise: Calendrier,
  config: CalendrierProjetConfig,
): { decalage: number; jours: StatutJour[] } {
  const total = joursDansLeMois(affiche);
  const premier = dateIso(affiche.annee, affiche.mois, 1);
  const decalage = JOURS_SEMAINE.indexOf(jourDeSemaine(premier));
  const jours = Array.from({ length: total }, (_, rang) =>
    statutDuJourProjet(dateIso(affiche.annee, affiche.mois, rang + 1), entreprise, config),
  );
  return { decalage, jours };
}

/** Compare deux listes de postes de travail (libellés, heures et ordre). */
export function postesIdentiques(
  a: readonly PosteTravailProjet[],
  b: readonly PosteTravailProjet[],
): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (p, idx) =>
      p.code === b[idx].code &&
      p.libelle.trim() === b[idx].libelle.trim() &&
      p.debut === b[idx].debut &&
      p.fin === b[idx].fin,
  );
}

/** Compare la semaine type, l'héritage, le régime et les postes (hors exceptions locales). */
export function configSemainePostesIdentique(
  a: CalendrierProjetConfig,
  b: CalendrierProjetConfig,
): boolean {
  return (
    a.heriteEntreprise === b.heriteEntreprise &&
    semainesIdentiques(semaineDeConfigProjet(a), semaineDeConfigProjet(b)) &&
    a.regimeRotation === b.regimeRotation &&
    postesIdentiques(a.postesTravail, b.postesTravail)
  );
}

/** Retourne l'index du premier poste invalide (libellé vide ou horaire incohérent), ou `null`. */
export function premierPosteInvalide(
  postes: readonly PosteTravailProjet[],
): { index: number; raison: "libelle" | "horaire" } | null {
  for (let i = 0; i < postes.length; i += 1) {
    const poste = postes[i];
    if (!poste.libelle.trim()) {
      return { index: i, raison: "libelle" };
    }
    if (!plageHoraireValide({ debut: poste.debut, fin: poste.fin })) {
      return { index: i, raison: "horaire" };
    }
  }
  return null;
}
