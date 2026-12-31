/**
 * L'accès aux données du domaine Calendrier — `/calendrier/`.
 *
 * **C'est le seul fichier du domaine qui sait que le serveur existe.** Même méthode que
 * `features/projets/adaptateur.ts` : charges `snake_case` privées, traductions `vers*`,
 * fonctions exportées au verbe à l'infinitif.
 *
 * Le contrat vient de `apps/projets/views/calendrier.py` et de
 * `apps/projets/serializers/calendrier.py`.
 */

import { api } from "@/lib/api";

import {
  HEURE_DEBUT_CALENDRIER_DEFAUT,
  HEURE_FIN_CALENDRIER_DEFAUT,
  horairesParDefaut,
} from "./regles";
import { JOURS_SEMAINE } from "./types";
import type {
  Calendrier,
  CalendrierProjetConfig,
  CreationException,
  CycleRotationEquipeConfig,
  ExceptionCalendrier,
  HorairesSemaine,
  JourFerie,
  PlageHoraire,
  SemaineType,
} from "./types";

/* ------------------------------------------------------------------ *
 * Les charges utiles du serveur — la seule zone en `snake_case`.
 * ------------------------------------------------------------------ */

/** Les sept jours en clair et leurs horaires de travail, comme le serveur les nomme. */
type ChargeSemaineType = SemaineType & {
  horaires_travail?: Partial<Record<keyof SemaineType, Partial<PlageHoraire>>> | null;
};

interface ChargeJourFerie {
  date: string;
  libelle: string;
}

interface ChargeException {
  id: string;
  date: string;
  ouvre: boolean;
  motif: string;
}

interface ChargeCalendrier {
  pays?: string;
  semaine_type: ChargeSemaineType;
  feries_nationaux?: ChargeJourFerie[] | null;
  exceptions?: ChargeException[] | null;
}

interface ChargeCalendrierProjet {
  herite_entreprise: boolean;
  lundi: boolean;
  mardi: boolean;
  mercredi: boolean;
  jeudi: boolean;
  vendredi: boolean;
  samedi: boolean;
  dimanche: boolean;
  regime_rotation?: string;
  postes_travail?: {
    code: string;
    libelle: string;
    debut: string;
    fin: string;
    chevauche_minuit?: boolean;
  }[];
  postes_disponibles?: {
    code: string;
    libelle: string;
    debut: string;
    fin: string;
    chevauche_minuit?: boolean;
  }[];
  exceptions_locales?: { date: string; ouvre: boolean; motif: string }[];
}

interface ChargeCycleRotationEquipe {
  actif: boolean;
  poste_travail: string;
  heure_debut: string;
  heure_fin: string;
  chevauche_minuit?: boolean;
  jours_on: number;
  jours_off: number;
  date_reference?: string | null;
}

/* ------------------------------------------------------------------ *
 * Traductions — serveur vers domaine.
 * ------------------------------------------------------------------ */

function versSemaineType(charge: ChargeSemaineType): SemaineType {
  return {
    lundi: charge.lundi,
    mardi: charge.mardi,
    mercredi: charge.mercredi,
    jeudi: charge.jeudi,
    vendredi: charge.vendredi,
    samedi: charge.samedi,
    dimanche: charge.dimanche,
  };
}

function versHorairesTravail(charge: ChargeSemaineType): HorairesSemaine {
  const base = horairesParDefaut();
  const brut = charge.horaires_travail;
  if (!brut) return base;
  for (const jour of JOURS_SEMAINE) {
    const plage = brut[jour];
    if (plage) {
      base[jour] = {
        debut: plage.debut || HEURE_DEBUT_CALENDRIER_DEFAUT,
        fin: plage.fin || HEURE_FIN_CALENDRIER_DEFAUT,
      };
    }
  }
  return base;
}

function versJourFerie(charge: ChargeJourFerie): JourFerie {
  return { date: charge.date, libelle: charge.libelle };
}

function versException(charge: ChargeException): ExceptionCalendrier {
  return { id: charge.id, date: charge.date, ouvre: charge.ouvre, motif: charge.motif };
}

function versCalendrier(charge: ChargeCalendrier): Calendrier {
  return {
    pays: charge.pays,
    semaineType: versSemaineType(charge.semaine_type),
    horairesTravail: versHorairesTravail(charge.semaine_type),
    feriesNationaux: (charge.feries_nationaux ?? []).map(versJourFerie),
    exceptions: (charge.exceptions ?? []).map(versException),
  };
}

function versCalendrierProjet(c: ChargeCalendrierProjet): CalendrierProjetConfig {
  const postesTravail = (c.postes_travail ?? []).map((p) => ({
    code: p.code,
    libelle: p.libelle,
    debut: p.debut,
    fin: p.fin,
    chevaucheMinuit: Boolean(p.chevauche_minuit) || p.fin < p.debut,
  }));
  const postesDisponibles = (c.postes_disponibles ?? c.postes_travail ?? []).map((p) => ({
    code: p.code,
    libelle: p.libelle,
    debut: p.debut,
    fin: p.fin,
    chevaucheMinuit: Boolean(p.chevauche_minuit) || p.fin < p.debut,
  }));
  return {
    heriteEntreprise: c.herite_entreprise,
    lundi: c.lundi,
    mardi: c.mardi,
    mercredi: c.mercredi,
    jeudi: c.jeudi,
    vendredi: c.vendredi,
    samedi: c.samedi,
    dimanche: c.dimanche,
    regimeRotation: c.regime_rotation ?? "STANDARD",
    postesTravail,
    postesDisponibles,
    exceptionsLocales: c.exceptions_locales ?? [],
  };
}

function versCycleRotation(c: ChargeCycleRotationEquipe): CycleRotationEquipeConfig {
  return {
    actif: Boolean(c.actif),
    posteTravail: c.poste_travail || "JOUR",
    heureDebut: c.heure_debut || "07:30",
    heureFin: c.heure_fin || "17:00",
    chevaucheMinuit: Boolean(c.chevauche_minuit) || c.heure_fin < c.heure_debut,
    joursOn: c.jours_on ?? 5,
    joursOff: c.jours_off ?? 2,
    dateReference: c.date_reference ?? null,
  };
}

/* ------------------------------------------------------------------ *
 * Lectures et écritures.
 * ------------------------------------------------------------------ */

/**
 * Le calendrier sur une période (366 jours au plus : le serveur refuse davantage).
 * Les dates sont `AAAA-MM-JJ`.
 */
export async function lireCalendrier(
  debut: string,
  fin: string,
  signal?: AbortSignal,
): Promise<Calendrier> {
  return versCalendrier(await api.lire<ChargeCalendrier>("/calendrier/", { debut, fin }, signal));
}

/** `PATCH /calendrier/semaine-type/` — DG et AD ; une semaine sans jour est refusée (422). */
export async function modifierSemaineType(
  semaine: SemaineType,
  horairesTravail?: HorairesSemaine,
): Promise<{ semaineType: SemaineType; horairesTravail: HorairesSemaine }> {
  const charge = await api.modifier<ChargeSemaineType>("/calendrier/semaine-type/", {
    ...semaine,
    ...(horairesTravail ? { horaires_travail: horairesTravail } : {}),
  });
  return {
    semaineType: versSemaineType(charge),
    horairesTravail: versHorairesTravail(charge),
  };
}

/** `POST /calendrier/exceptions/` — une seule exception active par date (409 sinon). */
export async function creerException(creation: CreationException): Promise<ExceptionCalendrier> {
  return versException(
    await api.creer<ChargeException>("/calendrier/exceptions/", {
      date: creation.date,
      ouvre: creation.ouvre,
      motif: creation.motif,
    }),
  );
}

/** `DELETE /calendrier/exceptions/{id}/` — suppression logique côté serveur. */
export async function supprimerException(id: string): Promise<void> {
  await api.supprimer(`/calendrier/exceptions/${id}/`);
}

export async function lireCalendrierProjet(
  projetId: string,
  signal?: AbortSignal,
): Promise<CalendrierProjetConfig> {
  return versCalendrierProjet(
    await api.lire<ChargeCalendrierProjet>(`/projets/${projetId}/calendrier/`, undefined, signal),
  );
}

export async function modifierCalendrierProjet(
  projetId: string,
  config: Partial<CalendrierProjetConfig>,
): Promise<CalendrierProjetConfig> {
  const charge: Record<string, unknown> = {};
  if (config.heriteEntreprise !== undefined) charge.herite_entreprise = config.heriteEntreprise;
  for (const j of JOURS_SEMAINE) {
    if (config[j] !== undefined) charge[j] = config[j];
  }
  if (config.regimeRotation !== undefined) charge.regime_rotation = config.regimeRotation;
  if (config.postesTravail !== undefined) {
    charge.postes_travail = config.postesTravail.map((p) => ({
      code: p.code,
      libelle: p.libelle,
      debut: p.debut,
      fin: p.fin,
      chevauche_minuit: Boolean(p.chevaucheMinuit) || p.fin < p.debut,
    }));
  }
  if (config.exceptionsLocales !== undefined) {
    charge.exceptions_locales = config.exceptionsLocales;
  }
  return versCalendrierProjet(
    await api.modifier<ChargeCalendrierProjet>(`/projets/${projetId}/calendrier/`, charge),
  );
}

export async function lireRotationEquipe(
  projetId: string,
  equipeId: string,
  signal?: AbortSignal,
): Promise<CycleRotationEquipeConfig> {
  return versCycleRotation(
    await api.lire<ChargeCycleRotationEquipe>(
      `/projets/${projetId}/equipes/${equipeId}/rotation/`,
      undefined,
      signal,
    ),
  );
}

export async function modifierRotationEquipe(
  projetId: string,
  equipeId: string,
  config: Partial<CycleRotationEquipeConfig>,
): Promise<CycleRotationEquipeConfig> {
  const charge: Record<string, unknown> = {};
  if (config.actif !== undefined) charge.actif = config.actif;
  if (config.posteTravail !== undefined) charge.poste_travail = config.posteTravail;
  if (config.heureDebut !== undefined) charge.heure_debut = config.heureDebut;
  if (config.heureFin !== undefined) charge.heure_fin = config.heureFin;
  if (config.chevaucheMinuit !== undefined) charge.chevauche_minuit = config.chevaucheMinuit;
  if (config.joursOn !== undefined) charge.jours_on = config.joursOn;
  if (config.joursOff !== undefined) charge.jours_off = config.joursOff;
  if (config.dateReference !== undefined) charge.date_reference = config.dateReference;
  return versCycleRotation(
    await api.modifier<ChargeCycleRotationEquipe>(
      `/projets/${projetId}/equipes/${equipeId}/rotation/`,
      charge,
    ),
  );
}
