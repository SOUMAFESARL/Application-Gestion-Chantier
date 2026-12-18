import { api } from "@/lib/api";

import type {
  DemandeClotureMobilisation,
  DemandeEquipement,
  DemandeIntervention,
  DemandeMobilisation,
  EquipementParc,
  EtatParcEquipements,
  InterventionEquipement,
  MobilisationEquipement,
  StatutEquipementParc,
  TypeDetentionEquipement,
  TypeEquipementParc,
  TypeInterventionEquipement,
} from "./types";

interface ChargeMobilisation {
  id: string;
  projet_id: string;
  projet_nom: string;
  element_id: string | null;
  element_libelle: string | null;
  date_debut: string | null;
  date_fin_prevue: string | null;
  date_fin_reelle: string | null;
  heures_cumulees: number;
  observation?: string;
  est_active: boolean;
  tarif_journalier_centimes?: number | null;
  cout_location_centimes?: number;
}

interface ChargeIntervention {
  id: string;
  type_intervention: string;
  date_intervention: string | null;
  description: string;
  cout_centimes?: number | null;
}

interface ChargeEquipement {
  id: string;
  code: string;
  type_equipement?: string;
  designation: string;
  categorie?: string;
  immatriculation_serie?: string;
  type_detention: string;
  loueur_id?: string | null;
  loueur_nom?: string;
  statut: string;
  projet_actuel_id?: string | null;
  projet_actuel_nom?: string;
  date_prochaine_revision?: string | null;
  observation?: string;
  est_actif?: boolean;
  tarif_journalier_centimes?: number | null;
  cout_location_cumule_centimes?: number;
  cout_entretien_cumule_centimes?: number;
  mobilisations?: ChargeMobilisation[];
  interventions?: ChargeIntervention[];
}

function versMobilisation(c: ChargeMobilisation): MobilisationEquipement {
  const mob: MobilisationEquipement = {
    id: c.id,
    projetId: c.projet_id,
    projetNom: c.projet_nom,
    elementId: c.element_id,
    elementLibelle: c.element_libelle,
    dateDebut: c.date_debut,
    dateFinPrevue: c.date_fin_prevue,
    dateFinReelle: c.date_fin_reelle,
    heuresCumulees: Number(c.heures_cumulees ?? 0),
    observation: c.observation ?? "",
    estActive: Boolean(c.est_active),
  };
  if ("tarif_journalier_centimes" in c) {
    mob.tarifJournalierCentimes = c.tarif_journalier_centimes ?? null;
  }
  if ("cout_location_centimes" in c && c.cout_location_centimes !== undefined) {
    mob.coutLocationCentimes = c.cout_location_centimes;
  }
  return mob;
}

function versIntervention(c: ChargeIntervention): InterventionEquipement {
  const inter: InterventionEquipement = {
    id: c.id,
    typeIntervention: (c.type_intervention === "PANNE"
      ? "PANNE"
      : "ENTRETIEN") as TypeInterventionEquipement,
    dateIntervention: c.date_intervention,
    description: c.description,
  };
  if ("cout_centimes" in c) {
    inter.coutCentimes = c.cout_centimes ?? null;
  }
  return inter;
}

function versEquipement(c: ChargeEquipement): EquipementParc {
  const eq: EquipementParc = {
    id: c.id,
    code: c.code,
    typeEquipement: (c.type_equipement === "MATERIEL"
      ? "MATERIEL"
      : "ENGIN") as TypeEquipementParc,
    designation: c.designation,
    categorie: c.categorie ?? "",
    immatriculationSerie: c.immatriculation_serie ?? "",
    typeDetention: (c.type_detention === "LOCATION"
      ? "LOCATION"
      : "PROPRE") as TypeDetentionEquipement,
    loueurId: c.loueur_id ?? null,
    loueurNom: c.loueur_nom ?? "",
    statut: (c.statut || "DISPONIBLE") as StatutEquipementParc,
    projetActuelId: c.projet_actuel_id ?? null,
    projetActuelNom: c.projet_actuel_nom ?? "",
    dateProchaineRevision: c.date_prochaine_revision ?? null,
    observation: c.observation ?? "",
    estActif: c.est_actif ?? true,
    mobilisations: (c.mobilisations ?? []).map(versMobilisation),
    interventions: (c.interventions ?? []).map(versIntervention),
  };
  if ("tarif_journalier_centimes" in c) {
    eq.tarifJournalierCentimes = c.tarif_journalier_centimes ?? null;
  }
  if ("cout_location_cumule_centimes" in c && c.cout_location_cumule_centimes !== undefined) {
    eq.coutLocationCumuleCentimes = c.cout_location_cumule_centimes;
  }
  if ("cout_entretien_cumule_centimes" in c && c.cout_entretien_cumule_centimes !== undefined) {
    eq.coutEntretienCumuleCentimes = c.cout_entretien_cumule_centimes;
  }
  return eq;
}

function versChargeEquipement(d: Partial<DemandeEquipement>): Record<string, unknown> {
  const corps: Record<string, unknown> = {};
  if (d.code !== undefined) corps.code = d.code.trim();
  if (d.typeEquipement !== undefined) corps.type_equipement = d.typeEquipement;
  if (d.designation !== undefined) corps.designation = d.designation.trim();
  if (d.categorie !== undefined) corps.categorie = d.categorie.trim();
  if (d.immatriculationSerie !== undefined) {
    corps.immatriculation_serie = d.immatriculationSerie.trim();
  }
  if (d.typeDetention !== undefined) corps.type_detention = d.typeDetention;
  if (d.loueurId !== undefined) corps.loueur_id = d.loueurId || null;
  if (d.tarifJournalierCentimes !== undefined) {
    corps.tarif_journalier_centimes = d.tarifJournalierCentimes;
  }
  if (d.statut !== undefined) corps.statut = d.statut;
  if (d.dateProchaineRevision !== undefined) {
    corps.date_prochaine_revision = d.dateProchaineRevision || null;
  }
  if (d.observation !== undefined) corps.observation = d.observation.trim();
  if (d.estActif !== undefined) corps.est_actif = d.estActif;
  return corps;
}

export async function listerEquipements(
  signal?: AbortSignal,
): Promise<EtatParcEquipements> {
  const res = await api.lire<{
    peut_voir_montants?: boolean;
    results?: ChargeEquipement[];
  }>("/equipements/", undefined, signal);
  return {
    peutVoirMontants: Boolean(res?.peut_voir_montants),
    equipements: (res?.results ?? []).map(versEquipement),
  };
}

export async function lireEquipement(
  id: string,
  signal?: AbortSignal,
): Promise<EquipementParc> {
  const res = await api.lire<ChargeEquipement>(`/equipements/${id}/`, undefined, signal);
  return versEquipement(res);
}

export async function creerEquipement(
  demande: DemandeEquipement,
): Promise<EquipementParc> {
  const res = await api.creer<ChargeEquipement>(
    "/equipements/",
    versChargeEquipement(demande),
  );
  return versEquipement(res);
}

export async function modifierEquipement(
  id: string,
  demande: Partial<DemandeEquipement>,
): Promise<EquipementParc> {
  const res = await api.modifier<ChargeEquipement>(
    `/equipements/${id}/`,
    versChargeEquipement(demande),
  );
  return versEquipement(res);
}

export async function supprimerEquipement(id: string): Promise<void> {
  await api.supprimer(`/equipements/${id}/`);
}

export async function mobiliserEquipement(
  equipementId: string,
  demande: DemandeMobilisation,
): Promise<EquipementParc> {
  const corps: Record<string, unknown> = {
    projet_id: demande.projetId,
    observation: (demande.observation ?? "").trim(),
  };
  if (demande.dateDebut) corps.date_debut = demande.dateDebut;
  if (demande.dateFinPrevue) corps.date_fin_prevue = demande.dateFinPrevue;
  if (demande.tarifJournalierCentimes !== undefined) {
    corps.tarif_journalier_centimes = demande.tarifJournalierCentimes;
  }
  const res = await api.creer<ChargeEquipement>(
    `/equipements/${equipementId}/mobilisations/`,
    corps,
  );
  return versEquipement(res);
}

export async function cloturerMobilisation(
  equipementId: string,
  mobilisationId: string,
  demande: DemandeClotureMobilisation,
): Promise<EquipementParc> {
  const corps: Record<string, unknown> = {};
  if (demande.dateFinReelle) corps.date_fin_reelle = demande.dateFinReelle;
  if (demande.heuresCumulees !== undefined && demande.heuresCumulees !== null) {
    corps.heures_cumulees = demande.heuresCumulees;
  }
  const res = await api.creer<ChargeEquipement>(
    `/equipements/${equipementId}/mobilisations/${mobilisationId}/cloturer/`,
    corps,
  );
  return versEquipement(res);
}

export async function declarerIntervention(
  equipementId: string,
  demande: DemandeIntervention,
): Promise<EquipementParc> {
  const corps: Record<string, unknown> = {
    type_intervention: demande.typeIntervention,
    description: demande.description.trim(),
  };
  if (demande.dateIntervention) corps.date_intervention = demande.dateIntervention;
  if (demande.coutCentimes !== undefined) corps.cout_centimes = demande.coutCentimes;
  const res = await api.creer<ChargeEquipement>(
    `/equipements/${equipementId}/interventions/`,
    corps,
  );
  return versEquipement(res);
}
