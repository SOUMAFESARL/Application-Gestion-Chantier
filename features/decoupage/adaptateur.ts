/**
 * L'accès aux données du domaine Découpage — le seul fichier du domaine qui sait que le serveur
 * existe (style de `features/projets/adaptateur.ts`).
 *
 * Routes servies par `apps/projets/views/decoupage.py` :
 *
 *   GET        /decoupage/listes/                    listes plateforme + entreprise
 *   GET        /decoupage/modeles/?type_projet=      modèles, ceux du type en tête
 *   GET/POST   /projets/{id}/decoupage/              tableau pré-rempli / application
 *   POST       /projets/{id}/decoupage/verifier/     vérification C-1 à C-7, sans écrire
 *   POST       /projets/{id}/decoupage/importer/     un fichier Excel ou CSV devient un tableau
 *   GET        /projets/{id}/decoupage/exporter/     l'arbre au format du tableau
 *   GET        /projets/{id}/arbre/                  l'arbre, filtré par périmètre
 *   GET        /projets/{id}/planning/               temporel et écart de chaque case active
 *   GET        /projets/{id}/courbe/?element=        courbe en S du projet ou d'une case
 *   POST/PATCH /projets/{id}/niveaux/[{niveau_id}/]  réglages des niveaux
 *   POST       /projets/{id}/elements/               ajouter une case
 *   PATCH      /elements/{id}/                       renommer, chiffrer, métrer
 *   DELETE     /elements/{id}/                       supprimer une case et ses descendants
 *   POST       /elements/{id}/planifier|mesure|cloturer|rouvrir|desactiver|reactiver/
 *
 * Les charges (`Charge*`) sont privées : elles décrivent un transport.
 */

import { api, ErreurApi } from "@/lib/api";

import { nouvelleCleLigne } from "./regles";
import type {
  ArbreProjet,
  CaseArbre,
  ConstatTableau,
  CourbeAvancement,
  CreationCase,
  DetailModele,
  EquipeCase,
  Mesure,
  ModeMesure,
  ModificationCase,
  ModificationNiveau,
  NiveauProjet,
  Planification,
  Prolongation,
  LigneTableau,
  ListeValeurs,
  ModeleApplique,
  NiveauGabarit,
  OrigineReference,
  ReferenceListe,
  RefusTableau,
  ResultatAjoutValeurs,
  ResultatApplication,
  ResumeModele,
  SaisieModele,
  TableauDemarrage,
  TableauImporte,
  UniteMesure,
  VerdictTableau,
} from "./types";
import { MODES_MESURE, UNITES_MESURE } from "./types";

/* ------------------------------------------------------------------ *
 * Les charges utiles du serveur — la seule zone en `snake_case`.
 * ------------------------------------------------------------------ */

interface ChargeListePaginee<T> {
  results?: T[];
}

interface ChargeReference {
  origine: OrigineReference;
  id: string;
  libelle?: string;
}

interface ChargeValeur {
  id: string;
  libelle: string;
  groupe?: string;
  origine: OrigineReference;
}

interface ChargeListeValeurs extends ChargeReference {
  libelle: string;
  description?: string;
  modifiable?: boolean;
  valeurs?: ChargeValeur[];
}

interface ChargeResumeModele {
  origine: OrigineReference;
  id: string;
  nom: string;
  nom_affiche?: string;
  description?: string;
  types_projet?: string[];
  par_defaut_pour?: string[];
  niveaux?: string[];
  nombre_lignes?: number;
  modifiable?: boolean;
  pour_ce_type?: boolean;
  par_defaut?: boolean;
  origine_plateforme_id?: string | null;
  est_personnalise?: boolean;
  original_modifie?: boolean;
  original_supprime?: boolean;
}

interface ChargeDetailModele extends Omit<ChargeResumeModele, "niveaux"> {
  niveaux?: ChargeNiveauGabarit[];
  lignes?: string[][];
}

interface ChargeNiveauGabarit {
  libelle: string;
  liste: ChargeReference | null;
  alerter?: boolean;
}

/** Une ligne : liste de cellules (modèle) ou objet avec les champs de la feuille (import). */
type ChargeLigne =
  | string[]
  | {
      cellules: string[];
      unite?: string | null;
      quantite?: number | string | null;
      montant?: number | string | null;
      date_debut?: string | null;
      date_fin?: string | null;
    };

interface ChargeTableau {
  modele: { origine: OrigineReference; id: string; nom: string } | null;
  niveaux: ChargeNiveauGabarit[];
  lignes: ChargeLigne[];
}

interface ChargeConstat {
  regle: string;
  ligne?: number;
  niveau?: number;
  discret?: boolean;
  message: string;
}

interface ChargeVerdict {
  bloquants: ChargeConstat[];
  avertissements: ChargeConstat[];
  apercu: { cases: number; feuilles: number; niveaux: number };
}

interface ChargeImport {
  niveaux: ChargeNiveauGabarit[];
  lignes: ChargeLigne[];
  verification: ChargeVerdict;
}

interface ChargeApplication {
  cases_creees: number;
  lignes_deja_presentes?: number[];
}

/* ------------------------------------------------------------------ *
 * Traductions — serveur vers domaine.
 * ------------------------------------------------------------------ */

function aPlat<T>(charge: T[] | ChargeListePaginee<T> | null | undefined): T[] {
  return Array.isArray(charge) ? charge : (charge?.results ?? []);
}

function versNombre(valeur: number | string | null | undefined): number | null {
  if (valeur === null || valeur === undefined || valeur === "") return null;
  const nombre = typeof valeur === "number" ? valeur : Number(valeur);
  return Number.isFinite(nombre) ? nombre : null;
}

function versUnite(valeur: string | null | undefined): UniteMesure | null {
  return (UNITES_MESURE as readonly string[]).includes(valeur ?? "") ? (valeur as UniteMesure) : null;
}

function versReference(charge: ChargeReference | null | undefined): ReferenceListe | null {
  if (!charge) return null;
  return { origine: charge.origine, id: charge.id, libelle: charge.libelle ?? "" };
}

function versListe(charge: ChargeListeValeurs): ListeValeurs {
  return {
    origine: charge.origine,
    id: charge.id,
    libelle: charge.libelle,
    description: charge.description ?? "",
    modifiable: charge.modifiable ?? false,
    valeurs: (charge.valeurs ?? []).map((valeur) => ({
      id: valeur.id,
      libelle: valeur.libelle,
      groupe: valeur.groupe ?? "",
      origine: valeur.origine,
    })),
  };
}

function versResumeModele(charge: ChargeResumeModele): ResumeModele {
  const originePlateformeId = charge.origine_plateforme_id ?? null;
  return {
    origine: charge.origine,
    id: charge.id,
    nom: charge.nom,
    nomAffiche: charge.nom_affiche ?? charge.nom,
    description: charge.description ?? "",
    typesProjet: charge.types_projet ?? [],
    parDefautPour: charge.par_defaut_pour ?? [],
    niveaux: charge.niveaux ?? [],
    nombreLignes: charge.nombre_lignes ?? 0,
    modifiable: charge.modifiable ?? charge.origine === "ENTREPRISE",
    pourCeType: charge.pour_ce_type ?? false,
    parDefaut: charge.par_defaut ?? false,
    originePlateformeId,
    estPersonnalise: charge.est_personnalise ?? originePlateformeId !== null,
    originalModifie: charge.original_modifie ?? false,
    originalSupprime: charge.original_supprime ?? false,
  };
}

function versDetailModele(charge: ChargeDetailModele): DetailModele {
  const niveaux = (charge.niveaux ?? []).map(versNiveauGabarit);
  const originePlateformeId = charge.origine_plateforme_id ?? null;
  return {
    origine: charge.origine,
    id: charge.id,
    nom: charge.nom,
    nomAffiche: charge.nom_affiche ?? charge.nom,
    description: charge.description ?? "",
    typesProjet: charge.types_projet ?? [],
    parDefautPour: charge.par_defaut_pour ?? [],
    niveaux,
    lignes: (charge.lignes ?? []).map((ligne) => ligne.map((c) => String(c ?? ""))),
    nombreLignes: charge.nombre_lignes ?? (charge.lignes ?? []).length,
    modifiable: charge.modifiable ?? charge.origine === "ENTREPRISE",
    pourCeType: charge.pour_ce_type ?? false,
    parDefaut: charge.par_defaut ?? false,
    originePlateformeId,
    estPersonnalise: charge.est_personnalise ?? originePlateformeId !== null,
    originalModifie: charge.original_modifie ?? false,
    originalSupprime: charge.original_supprime ?? false,
  };
}

function versChargeModele(saisie: SaisieModele) {
  return {
    nom: saisie.nom.trim(),
    description: saisie.description?.trim() ?? "",
    types_projet: saisie.typesProjet ?? [],
    par_defaut_pour: saisie.parDefautPour ?? [],
    niveaux: saisie.niveaux.map(versChargeNiveau),
    lignes: saisie.lignes,
  };
}

function versNiveauGabarit(charge: ChargeNiveauGabarit): NiveauGabarit {
  return { libelle: charge.libelle, liste: versReference(charge.liste), alerter: charge.alerter ?? false };
}

function versLigne(charge: ChargeLigne, largeur: number): LigneTableau {
  const objet = Array.isArray(charge) ? { cellules: charge } : charge;
  const cellules = objet.cellules.map((cellule) => String(cellule ?? "")).slice(0, largeur);
  while (cellules.length < largeur) cellules.push("");
  return {
    cle: nouvelleCleLigne(),
    cellules,
    unite: "unite" in objet ? versUnite(objet.unite) : null,
    quantite: "quantite" in objet ? versNombre(objet.quantite) : null,
    montant: "montant" in objet ? versNombre(objet.montant) : null,
    dateDebut: "date_debut" in objet ? (objet.date_debut ?? null) : null,
    dateFin: "date_fin" in objet ? (objet.date_fin ?? null) : null,
  };
}

function versConstat(charge: ChargeConstat): ConstatTableau {
  return {
    regle: charge.regle,
    ligne: charge.ligne ?? null,
    niveau: charge.niveau ?? null,
    discret: charge.discret ?? false,
    message: charge.message,
  };
}

function versVerdict(charge: ChargeVerdict): VerdictTableau {
  return {
    bloquants: (charge.bloquants ?? []).map(versConstat),
    avertissements: (charge.avertissements ?? []).map(versConstat),
    apercu: charge.apercu ?? { cases: 0, feuilles: 0, niveaux: 0 },
  };
}

/* ------------------------------------------------------------------ *
 * Traductions — domaine vers serveur.
 * ------------------------------------------------------------------ */

function versChargeNiveau(niveau: NiveauGabarit) {
  return {
    libelle: niveau.libelle.trim(),
    liste: niveau.liste ? { origine: niveau.liste.origine, id: niveau.liste.id } : null,
    alerter: niveau.alerter,
  };
}

function versChargeLigne(ligne: LigneTableau) {
  return {
    cellules: ligne.cellules,
    unite: ligne.unite,
    quantite: ligne.quantite,
    montant: ligne.montant === null ? null : Math.round(ligne.montant),
    date_debut: ligne.dateDebut || null,
    date_fin: ligne.dateFin || null,
  };
}

function versChargeTableau(tableau: Pick<TableauDemarrage, "niveaux" | "lignes">) {
  return {
    niveaux: tableau.niveaux.map(versChargeNiveau),
    lignes: tableau.lignes.map(versChargeLigne),
  };
}

/* ------------------------------------------------------------------ *
 * Listes et modèles.
 * ------------------------------------------------------------------ */

export async function listerListes(signal?: AbortSignal): Promise<ListeValeurs[]> {
  const charge = await api.lire<ChargeListeValeurs[] | ChargeListePaginee<ChargeListeValeurs>>(
    "/decoupage/listes/",
    undefined,
    signal,
  );
  return aPlat(charge).map(versListe);
}

interface ChargeResultatAjoutValeurs {
  ajoutees?: { id: string; libelle: string; groupe?: string }[];
  ignorees?: string[];
}

function versResultatAjoutValeurs(charge: ChargeResultatAjoutValeurs): ResultatAjoutValeurs {
  return {
    ajoutees: (charge.ajoutees ?? []).map((v) => ({
      id: v.id,
      libelle: v.libelle,
      groupe: v.groupe ?? "",
    })),
    ignorees: charge.ignorees ?? [],
  };
}

/** Crée une nouvelle liste de valeurs propre à l'entreprise. */
export async function creerListeValeurs(saisie: {
  libelle: string;
  description?: string;
  valeurs?: string[];
}): Promise<ListeValeurs> {
  const charge = await api.creer<ChargeListeValeurs>("/decoupage/listes/", {
    libelle: saisie.libelle.trim(),
    description: saisie.description?.trim() ?? "",
    valeurs: saisie.valeurs ?? [],
  });
  return versListe(charge);
}

/** Renomme ou décrit une liste créée par l'entreprise. */
export async function modifierListeValeurs(
  origine: OrigineReference,
  id: string,
  saisie: { libelle?: string; description?: string },
): Promise<ListeValeurs> {
  const charge = await api.modifier<ChargeListeValeurs>(`/decoupage/listes/${origine}/${id}/`, saisie);
  return versListe(charge);
}

/** Retire une liste créée par l'entreprise. */
export async function supprimerListeValeurs(
  origine: OrigineReference,
  id: string,
): Promise<void> {
  await api.supprimer(`/decoupage/listes/${origine}/${id}/`);
}

/** Ajoute une ou plusieurs valeurs (avec groupe optionnel) à une liste plateforme ou entreprise. */
export async function ajouterValeursListe(
  origine: OrigineReference,
  id: string,
  saisie: { valeurs: string[]; groupe?: string },
): Promise<ResultatAjoutValeurs> {
  const charge = await api.creer<ChargeResultatAjoutValeurs>(
    `/decoupage/listes/${origine}/${id}/valeurs/`,
    {
      valeurs: saisie.valeurs,
      groupe: saisie.groupe?.trim() ?? "",
    },
  );
  return versResultatAjoutValeurs(charge);
}

/** Importe un fichier Excel (.xlsx) ou CSV (Libellé | Groupe) dans une liste de valeurs. */
export async function importerValeursListe(
  origine: OrigineReference,
  id: string,
  fichier: File,
): Promise<ResultatAjoutValeurs> {
  const corps = new FormData();
  corps.append("fichier", fichier, fichier.name);
  const charge = await api.creer<ChargeResultatAjoutValeurs>(
    `/decoupage/listes/${origine}/${id}/valeurs/importer/`,
    corps,
  );
  return versResultatAjoutValeurs(charge);
}

/** Télécharge l'exemple type Excel (.xlsx) à remplir pour importer les valeurs d'une liste. */
export async function telechargerModeleExcelListe(): Promise<Blob> {
  return api.telecharger("/decoupage/listes/modele-excel/");
}

/** Retire une valeur ajoutée par l'entreprise. */
export async function retirerValeurListe(valeurId: string): Promise<void> {
  await api.supprimer(`/decoupage/valeurs/${valeurId}/`);
}

/** Les modèles, ceux du type de projet en tête et le modèle par défaut d'abord. */
export async function listerModeles(
  typeProjet: string | null,
  signal?: AbortSignal,
): Promise<ResumeModele[]> {
  const charge = await api.lire<ChargeResumeModele[] | ChargeListePaginee<ChargeResumeModele>>(
    "/decoupage/modeles/",
    typeProjet ? { type_projet: typeProjet } : undefined,
    signal,
  );
  return aPlat(charge).map(versResumeModele);
}

/** Lit un modèle de découpage complet (niveaux, listes associées et lignes types). */
export async function lireModele(
  origine: OrigineReference,
  id: string,
  signal?: AbortSignal,
): Promise<DetailModele> {
  const charge = await api.lire<ChargeDetailModele>(
    `/decoupage/modeles/${origine}/${id}/`,
    undefined,
    signal,
  );
  return versDetailModele(charge);
}

/** Crée un nouveau modèle de découpage propre à l'entreprise. */
export async function creerModele(saisie: SaisieModele): Promise<DetailModele> {
  const charge = await api.creer<ChargeDetailModele>(
    "/decoupage/modeles/",
    versChargeModele(saisie),
  );
  return versDetailModele(charge);
}

/** Met à jour un modèle de découpage propre à l'entreprise. */
export async function modifierModele(
  origine: OrigineReference,
  id: string,
  saisie: SaisieModele,
): Promise<DetailModele> {
  const charge = await api.modifier<ChargeDetailModele>(
    `/decoupage/modeles/${origine}/${id}/`,
    versChargeModele(saisie),
  );
  return versDetailModele(charge);
}

/** Supprime un modèle de découpage propre à l'entreprise. */
export async function supprimerModele(origine: OrigineReference, id: string): Promise<void> {
  await api.supprimer(`/decoupage/modeles/${origine}/${id}/`);
}

/** Crée une copie personnalisée d'un modèle de la plateforme dans l'espace de l'entreprise. */
export async function personnaliserModele(idPlateforme: string): Promise<DetailModele> {
  const charge = await api.creer<ChargeDetailModele>(
    `/decoupage/modeles/PLATEFORME/${idPlateforme}/personnaliser/`,
    {},
  );
  return versDetailModele(charge);
}

/* ------------------------------------------------------------------ *
 * Tableau de démarrage.
 * ------------------------------------------------------------------ */

/** Le tableau pré-rempli : le modèle demandé, sinon celui par défaut du type de projet. */
export async function lireTableauDemarrage(
  projetId: string,
  modele: Pick<ModeleApplique, "origine" | "id"> | null,
  signal?: AbortSignal,
): Promise<TableauDemarrage> {
  const charge = await api.lire<ChargeTableau>(
    `/projets/${projetId}/decoupage/`,
    modele ? { modele_origine: modele.origine, modele_id: modele.id } : undefined,
    signal,
  );
  const niveaux = (charge.niveaux ?? []).map(versNiveauGabarit);
  return {
    modele: charge.modele,
    niveaux,
    lignes: (charge.lignes ?? []).map((ligne) => versLigne(ligne, niveaux.length)),
  };
}

/** Le verdict du serveur sur le tableau (C-1 à C-7), sans rien écrire. */
export async function verifierTableau(
  projetId: string,
  tableau: Pick<TableauDemarrage, "niveaux" | "lignes">,
): Promise<VerdictTableau> {
  return versVerdict(
    await api.creer<ChargeVerdict>(
      `/projets/${projetId}/decoupage/verifier/`,
      versChargeTableau(tableau),
    ),
  );
}

/**
 * Un fichier Excel (.xlsx) ou CSV devient un tableau, vérifié ; rien n'est écrit.
 *
 * La colonne « Montant (FCFA) » du fichier est en francs ; le serveur la convertit en centimes à
 * la lecture (et en francs à l'export) : la réponse porte des centimes, comme le domaine.
 */
export async function importerFichier(projetId: string, fichier: File): Promise<TableauImporte> {
  const corps = new FormData();
  corps.append("fichier", fichier, fichier.name);
  const charge = await api.creer<ChargeImport>(`/projets/${projetId}/decoupage/importer/`, corps);
  const niveaux = (charge.niveaux ?? []).map(versNiveauGabarit);
  return {
    niveaux,
    lignes: (charge.lignes ?? []).map((ligne) => versLigne(ligne, niveaux.length)),
    verification: versVerdict(charge.verification),
  };
}

/** L'arbre d'un projet déjà découpé, au format du tableau (une ligne par tâche). */
export async function exporterArbre(projetId: string, format: "xlsx" | "csv"): Promise<Blob> {
  return api.telecharger(`/projets/${projetId}/decoupage/exporter/`, { type: format });
}

/**
 * Télécharge l'exemple type Excel (.xlsx) à remplir pour découper ce projet, adapté aux niveaux
 * du modèle choisi (ou du modèle par défaut du type de projet).
 */
export async function telechargerModeleExcelProjet(
  projetId: string,
  modele: Pick<ModeleApplique, "origine" | "id"> | null,
): Promise<Blob> {
  return api.telecharger(
    `/projets/${projetId}/decoupage/modele-excel/`,
    modele ? { modele_origine: modele.origine, modele_id: modele.id } : undefined,
  );
}

/** Télécharge un exemple type Excel (.xlsx) générique pour créer un modèle de découpage. */
export async function telechargerModeleExcelDecoupage(): Promise<Blob> {
  return api.telecharger("/decoupage/modeles/modele-excel/");
}

/** Extrait les niveaux et lignes types d'un fichier Excel (.xlsx) ou CSV pour un modèle. */
export async function importerFichierModele(
  fichier: File,
): Promise<{ niveaux: NiveauGabarit[]; lignes: string[][] }> {
  const corps = new FormData();
  corps.append("fichier", fichier, fichier.name);
  const charge = await api.creer<{ niveaux: ChargeNiveauGabarit[]; lignes: string[][] }>(
    "/decoupage/modeles/importer-fichier/",
    corps,
  );
  return {
    niveaux: (charge.niveaux ?? []).map(versNiveauGabarit),
    lignes: charge.lignes ?? [],
  };
}

/**
 * Le refus d'une application, s'il en est un : des bloquants, ou des avertissements à
 * confirmer (`confirmation_requise`). Toute autre erreur reste une `ErreurApi` ordinaire.
 */
export function refusTableau(erreur: unknown): RefusTableau | null {
  if (!(erreur instanceof ErreurApi) || erreur.code !== "regle_metier") return null;
  const details = erreur.details as unknown as {
    bloquants?: ChargeConstat[];
    avertissements?: ChargeConstat[];
    confirmation_requise?: boolean;
  };
  if (!details.bloquants && !details.avertissements) return null;
  return {
    bloquants: (details.bloquants ?? []).map(versConstat),
    avertissements: (details.avertissements ?? []).map(versConstat),
    confirmationRequise: details.confirmation_requise === true,
  };
}

/**
 * Applique le tableau : sur un projet sans découpage, crée le gabarit et l'arbre ; sur un
 * projet déjà découpé, ajoute les branches nouvelles (rapprochées par chemin).
 */
export async function appliquerTableau(
  projetId: string,
  tableau: Pick<TableauDemarrage, "niveaux" | "lignes">,
  confirmerAvertissements: boolean,
): Promise<ResultatApplication> {
  const charge = await api.creer<ChargeApplication>(`/projets/${projetId}/decoupage/`, {
    ...versChargeTableau(tableau),
    confirmer_avertissements: confirmerAvertissements,
  });
  return {
    casesCreees: charge.cases_creees,
    lignesDejaPresentes: charge.lignes_deja_presentes ?? [],
  };
}

/* ------------------------------------------------------------------ *
 * L'arbre et ses gestes.
 * ------------------------------------------------------------------ */

interface ChargeNiveauProjet {
  id: string;
  ordre: number;
  libelle: string;
  alerter?: boolean;
  liste: ChargeReference | null;
}

interface ChargeEquipeCase {
  affectation_id: string;
  equipe_id: string;
  nom: string;
  nature?: string;
}

/** Une case : les champs au-delà de `acces` manquent quand l'accès est `CHEMIN`. */
interface ChargeCase {
  id: string;
  parent_id: string | null;
  libelle: string;
  numero: string | null;
  niveau: { id: string; ordre: number | null; libelle: string | null };
  est_feuille: boolean;
  acces: "COMPLET" | "CHEMIN";
  code?: string;
  nature?: string | null;
  poids_nul?: boolean;
  suivre_au_journal?: boolean;
  suivie_au_journal_effective?: boolean;
  regime_rotation?: string;
  regime_rotation_effectif?: string;
  regime_rotation_herite_de?: string | null;
  postes_travail?: {
    code: string;
    libelle: string;
    debut: string;
    fin: string;
    chevauche_minuit?: boolean;
  }[];
  postes_travail_effectifs?: {
    code: string;
    libelle: string;
    debut: string;
    fin: string;
    chevauche_minuit?: boolean;
  }[];
  postes_autorises?: string[];
  postes_autorises_effectifs?: string[];
  postes_autorises_herites_de?: string | null;
  ordre?: number;
  est_actif?: boolean;
  statut?: string;
  suspendu?: boolean;
  cloture?: boolean;
  commence?: boolean;
  motif?: string;
  mode_mesure?: string | null;
  unite?: string | null;
  /** Des `DecimalField` : chaînes possibles. */
  quantite_initiale?: number | string | null;
  quantite_prevue?: number | string | null;
  quantite_realisee?: number | string | null;
  pourcentage_declare?: number | string | null;
  a_completer?: boolean;
  depassement?: number | null;
  a_cloturer?: boolean;
  taches_en_depassement?: number | null;
  avancement?: number | string | null;
  avancement_partiel?: boolean;
  avancement_disponible?: boolean;
  poids?: number | null;
  montant?: number | null;
  montant_initial?: number | null;
  enveloppe?: number | null;
  somme_enfants?: number | null;
  depasse_enveloppe?: boolean;
  date_debut_prevue?: string | null;
  date_fin_prevue?: string | null;
  date_debut_baseline?: string | null;
  date_fin_baseline?: string | null;
  date_debut_reelle?: string | null;
  date_fin_reelle?: string | null;
  dates_calculees?: boolean;
  jours_accordes?: number;
  date_fin_contractuelle?: string | null;
  mode_execution?: string;
  mode_execution_effectif?: string;
  type_bordereau?: string;
  type_bordereau_effectif?: string;
  titulaire_id?: string | null;
  titulaire_effectif_id?: string | null;
  titulaire_nom?: string | null;
  titulaire_effectif_nom?: string | null;
  equipes?: ChargeEquipeCase[];
  equipes_heritees_de?: string | null;
  enfants?: ChargeCase[];
}

interface ChargeArbre {
  projet_id: string;
  niveaux: ChargeNiveauProjet[];
  avancement: number | null;
  avancement_disponible?: boolean;
  avancement_partiel?: boolean;
  voit_tout?: boolean;
  cases: ChargeCase[];
}

/** Une case du planning du serveur : seuls le temporel et l'écart en sont repris. */
interface ChargeCasePlanning {
  id: string;
  avancement_temporel: number | null;
  delta_retard: number | null;
  enfants?: ChargeCasePlanning[];
}

interface ChargePlanningArbre {
  aujourdhui: string;
  cases: ChargeCasePlanning[];
}

interface ChargeProlongation {
  type: "PROJET" | "ELEMENT";
  id: string;
  libelle: string | null;
  date_debut_avant: string | null;
  date_fin_avant: string | null;
  date_debut_apres: string | null;
  date_fin_apres: string | null;
}

function versModeMesure(valeur: string | null | undefined): ModeMesure | null {
  return (MODES_MESURE as readonly string[]).includes(valeur ?? "") ? (valeur as ModeMesure) : null;
}

function versNiveauProjet(charge: ChargeNiveauProjet): NiveauProjet {
  return {
    id: charge.id,
    ordre: charge.ordre,
    libelle: charge.libelle,
    alerter: charge.alerter ?? false,
    liste: versReference(charge.liste),
  };
}

function versEquipeCase(charge: ChargeEquipeCase): EquipeCase {
  return {
    affectationId: charge.affectation_id,
    equipeId: charge.equipe_id,
    nom: charge.nom,
    nature: charge.nature ?? "",
  };
}

type Temporels = Map<string, { temporel: number | null; ecart: number | null }>;

function versCase(charge: ChargeCase, temporels: Temporels): CaseArbre {
  const temporel = temporels.get(charge.id);
  return {
    id: charge.id,
    parentId: charge.parent_id,
    libelle: charge.libelle,
    numero: charge.numero,
    niveau: charge.niveau,
    estFeuille: charge.est_feuille,
    acces: charge.acces,
    code: charge.code ?? "",
    nature: charge.nature === "ETUDE" ? "ETUDE" : "TRAVAUX",
    poidsNul: Boolean(charge.poids_nul),
    suivreAuJournal: charge.suivre_au_journal ?? true,
    suivieAuJournalEffective:
      charge.suivie_au_journal_effective ??
      ((charge.suivre_au_journal ?? true) && charge.nature !== "ETUDE"),
    regimeRotation: charge.regime_rotation ?? "",
    regimeRotationEffectif: charge.regime_rotation_effectif ?? "",
    regimeRotationHeriteDe: charge.regime_rotation_herite_de ?? null,
    postesTravail: (charge.postes_travail ?? []).map((p) => ({
      code: p.code,
      libelle: p.libelle,
      debut: p.debut,
      fin: p.fin,
      chevaucheMinuit: Boolean(p.chevauche_minuit) || p.fin < p.debut,
    })),
    postesTravailEffectifs: (charge.postes_travail_effectifs ?? []).map((p) => ({
      code: p.code,
      libelle: p.libelle,
      debut: p.debut,
      fin: p.fin,
      chevaucheMinuit: Boolean(p.chevauche_minuit) || p.fin < p.debut,
    })),
    postesAutorises: Array.isArray(charge.postes_autorises) ? charge.postes_autorises : [],
    postesAutorisesEffectifs: Array.isArray(charge.postes_autorises_effectifs)
      ? charge.postes_autorises_effectifs
      : [],
    postesAutorisesHeritesDe: charge.postes_autorises_herites_de ?? null,
    ordre: charge.ordre ?? 0,
    estActif: charge.est_actif ?? true,
    statut: charge.statut ?? "",
    suspendu: charge.suspendu ?? false,
    cloture: charge.cloture ?? false,
    commence: charge.commence ?? false,
    motif: charge.motif ?? "",
    modeMesure: versModeMesure(charge.mode_mesure),
    unite: versUnite(charge.unite),
    quantiteInitiale: versNombre(charge.quantite_initiale),
    quantitePrevue: versNombre(charge.quantite_prevue),
    quantiteRealisee: versNombre(charge.quantite_realisee),
    pourcentageDeclare: versNombre(charge.pourcentage_declare),
    aCompleter: charge.a_completer ?? false,
    depassement: charge.depassement ?? null,
    aCloturer: charge.a_cloturer ?? false,
    tachesEnDepassement: charge.taches_en_depassement ?? null,
    avancement: versNombre(charge.avancement),
    avancementPartiel: charge.avancement_partiel ?? false,
    avancementDisponible: charge.avancement_disponible ?? false,
    avancementTemporel: temporel?.temporel ?? null,
    ecart: temporel?.ecart ?? null,
    poids: charge.poids ?? null,
    montant: charge.montant ?? null,
    montantInitial: charge.montant_initial ?? null,
    enveloppe: charge.enveloppe ?? null,
    sommeEnfants: charge.somme_enfants ?? null,
    depasseEnveloppe: charge.depasse_enveloppe ?? false,
    dateDebutPrevue: charge.date_debut_prevue ?? null,
    dateFinPrevue: charge.date_fin_prevue ?? null,
    dateDebutBaseline: charge.date_debut_baseline ?? null,
    dateFinBaseline: charge.date_fin_baseline ?? null,
    dateDebutReelle: charge.date_debut_reelle ?? null,
    dateFinReelle: charge.date_fin_reelle ?? null,
    datesCalculees: charge.dates_calculees ?? false,
    joursAccordes: charge.jours_accordes ?? 0,
    dateFinContractuelle: charge.date_fin_contractuelle ?? null,
    modeExecution: charge.mode_execution ?? "",
    modeExecutionEffectif: charge.mode_execution_effectif ?? "",
    typeBordereau: charge.type_bordereau ?? "",
    typeBordereauEffectif: charge.type_bordereau_effectif ?? "",
    titulaireId: charge.titulaire_id ?? null,
    titulaireEffectifId: charge.titulaire_effectif_id ?? null,
    titulaireNom: charge.titulaire_nom ?? null,
    titulaireEffectifNom: charge.titulaire_effectif_nom ?? null,
    equipes: (charge.equipes ?? []).map(versEquipeCase),
    equipesHeriteesDe: charge.equipes_heritees_de ?? null,
    enfants: (charge.enfants ?? []).map((enfant) => versCase(enfant, temporels)),
  };
}

function aplatirTemporels(cases: ChargeCasePlanning[], dans: Temporels = new Map()): Temporels {
  for (const charge of cases) {
    dans.set(charge.id, { temporel: charge.avancement_temporel, ecart: charge.delta_retard });
    aplatirTemporels(charge.enfants ?? [], dans);
  }
  return dans;
}

function versProlongation(charge: ChargeProlongation): Prolongation {
  return {
    type: charge.type,
    id: charge.id,
    libelle: charge.libelle ?? "",
    dateDebutAvant: charge.date_debut_avant,
    dateFinAvant: charge.date_fin_avant,
    dateDebutApres: charge.date_debut_apres,
    dateFinApres: charge.date_fin_apres,
  };
}

/**
 * L'arbre du projet, imbriqué, tel que le périmètre de la personne le laisse voir.
 *
 * Le serveur ne porte le temporel et l'écart de chaque case que sur son planning : les deux
 * lectures partent ensemble et sont réunies ici. Un planning illisible ne fait pas échouer
 * l'arbre : ses deux colonnes restent vides.
 */
export async function lireArbre(projetId: string, signal?: AbortSignal): Promise<ArbreProjet> {
  const [arbre, planning] = await Promise.all([
    api.lire<ChargeArbre>(`/projets/${projetId}/arbre/`, undefined, signal),
    api
      .lire<ChargePlanningArbre>(`/projets/${projetId}/planning/`, undefined, signal)
      .catch((): ChargePlanningArbre | null => null),
  ]);
  const temporels = aplatirTemporels(planning?.cases ?? []);
  return {
    projetId: arbre.projet_id,
    niveaux: (arbre.niveaux ?? []).map(versNiveauProjet),
    avancement: arbre.avancement,
    avancementDisponible: arbre.avancement_disponible ?? arbre.avancement !== null,
    avancementPartiel: arbre.avancement_partiel ?? false,
    voitTout: arbre.voit_tout ?? true,
    cases: (arbre.cases ?? []).map((charge) => versCase(charge, temporels)),
  };
}

/** Le refus d'une planification qui déborde du parent : les cases à prolonger. */
export function prolongationsRequises(erreur: unknown): Prolongation[] | null {
  if (!(erreur instanceof ErreurApi) || erreur.code !== "prolongation_requise") return null;
  const details = erreur.details as unknown as { prolongations?: ChargeProlongation[] };
  return (details.prolongations ?? []).map(versProlongation);
}

function sansIndefinis(charge: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(charge).filter(([, valeur]) => valeur !== undefined));
}

export async function creerCase(projetId: string, creation: CreationCase): Promise<CaseArbre> {
  const charge = await api.creer<ChargeCase>(
    `/projets/${projetId}/elements/`,
    sansIndefinis({
      parent_id: creation.parentId,
      libelle: creation.libelle,
      code: creation.code,
      nature: creation.nature,
      poids_nul: creation.poidsNul,
      suivre_au_journal: creation.suivreAuJournal,
      regime_rotation: creation.regimeRotation,
      postes_travail: creation.postesTravail?.map((p) => ({
        code: p.code,
        libelle: p.libelle,
        debut: p.debut,
        fin: p.fin,
        chevauche_minuit: Boolean(p.chevaucheMinuit) || p.fin < p.debut,
      })),
      postes_autorises: creation.postesAutorises,
      mode_mesure: creation.modeMesure,
      unite: creation.unite,
      quantite_prevue: creation.quantitePrevue,
      montant: creation.montant,
      date_debut_prevue: creation.dateDebutPrevue,
      date_fin_prevue: creation.dateFinPrevue,
      motif: creation.motif,
    }),
  );
  return versCase(charge, new Map());
}

export async function modifierCase(caseId: string, modification: ModificationCase): Promise<CaseArbre> {
  const charge = await api.modifier<ChargeCase>(
    `/elements/${caseId}/`,
    sansIndefinis({
      libelle: modification.libelle,
      code: modification.code,
      nature: modification.nature,
      poids_nul: modification.poidsNul,
      suivre_au_journal: modification.suivreAuJournal,
      regime_rotation: modification.regimeRotation,
      postes_travail: modification.postesTravail?.map((p) => ({
        code: p.code,
        libelle: p.libelle,
        debut: p.debut,
        fin: p.fin,
        chevauche_minuit: Boolean(p.chevaucheMinuit) || p.fin < p.debut,
      })),
      postes_autorises: modification.postesAutorises,
      mode_mesure: modification.modeMesure,
      unite: modification.unite,
      quantite_prevue: modification.quantitePrevue,
      montant: modification.montant,
      enveloppe: modification.enveloppe,
      mode_execution: modification.modeExecution,
      motif: modification.motif,
    }),
  );
  return versCase(charge, new Map());
}

/**
 * La première saisie des dates d'une case. Des dates qui débordent du parent sont refusées
 * (`prolongation_requise`, voir `prolongationsRequises`) ; on confirme avec `prolonger`, un
 * motif de report et une justification.
 */
export async function planifierCase(
  caseId: string,
  planification: Planification,
): Promise<{ case: CaseArbre; prolongations: Prolongation[] }> {
  const charge = await api.creer<{ case: ChargeCase; prolongations?: ChargeProlongation[] }>(
    `/elements/${caseId}/planifier/`,
    sansIndefinis({
      date_debut_prevue: planification.dateDebutPrevue,
      date_fin_prevue: planification.dateFinPrevue,
      prolonger: planification.prolonger,
      motif_id: planification.motifId ?? undefined,
      justification: planification.justification,
    }),
  );
  return {
    case: versCase(charge.case, new Map()),
    prolongations: (charge.prolongations ?? []).map(versProlongation),
  };
}

export async function mesurerCase(caseId: string, mesure: Mesure): Promise<CaseArbre> {
  const charge = await api.creer<ChargeCase>(
    `/elements/${caseId}/mesure/`,
    sansIndefinis({
      quantite_realisee: mesure.quantiteRealisee,
      pourcentage_declare: mesure.pourcentageDeclare,
      atteint: mesure.atteint,
      commentaire: mesure.commentaire,
    }),
  );
  return versCase(charge, new Map());
}

export async function cloturerCase(caseId: string): Promise<CaseArbre> {
  return versCase(await api.creer<ChargeCase>(`/elements/${caseId}/cloturer/`, {}), new Map());
}

/**
 * Rouvrir une tâche clôturée : sa fin réelle s'efface, et ses parents puis le projet se rouvrent
 * avec elle. Motif de 10 caractères au moins.
 */
export async function rouvrirCase(caseId: string, motif: string): Promise<CaseArbre> {
  return versCase(
    await api.creer<ChargeCase>(`/elements/${caseId}/rouvrir/`, { motif }),
    new Map(),
  );
}

/**
 * Désactive une case (et sa branche active) : elle reste visible dans l'arbre avec son historique,
 * est exclue du planning, des calculs d'avancement et ses dépendances sont retirées.
 * Motif de 10 caractères au moins.
 */
export async function desactiverCase(elementId: string, motif: string): Promise<CaseArbre> {
  return versCase(
    await api.creer<ChargeCase>(`/elements/${elementId}/desactiver/`, { motif }),
    new Map(),
  );
}

/**
 * Réactive une case précédemment désactivée (et éventuellement ses descendants désactivés).
 */
export async function reactiverCase(
  elementId: string,
  inclureDescendants = false,
): Promise<CaseArbre> {
  return versCase(
    await api.creer<ChargeCase>(`/elements/${elementId}/reactiver/`, {
      inclure_descendants: inclureDescendants,
    }),
    new Map(),
  );
}

/**
 * Supprime définitivement une case et tous ses descendants.
 * Le serveur refuse l'opération si la case ou un descendant possède déjà des mesures,
 * rapports journaliers, affectations d'équipes ou opérations de stock.
 */
export async function supprimerCase(caseId: string): Promise<void> {
  await api.supprimer(`/elements/${caseId}/`);
}

export async function modifierNiveau(
  projetId: string,
  niveauId: string,
  modification: ModificationNiveau,
): Promise<NiveauProjet> {
  return versNiveauProjet(
    await api.modifier<ChargeNiveauProjet>(
      `/projets/${projetId}/niveaux/${niveauId}/`,
      sansIndefinis({
        libelle: modification.libelle,
        liste:
          modification.liste === undefined
            ? undefined
            : modification.liste && { origine: modification.liste.origine, id: modification.liste.id },
        alerter: modification.alerter,
      }),
    ),
  );
}

/** Ajoute un niveau à la fin du gabarit (A-3). */
export async function ajouterNiveauProjet(
  projetId: string,
  niveau: { libelle: string; liste: Pick<ReferenceListe, "origine" | "id"> | null; alerter: boolean },
): Promise<NiveauProjet> {
  return versNiveauProjet(
    await api.creer<ChargeNiveauProjet>(`/projets/${projetId}/niveaux/`, {
      libelle: niveau.libelle,
      liste: niveau.liste && { origine: niveau.liste.origine, id: niveau.liste.id },
      alerter: niveau.alerter,
    }),
  );
}

/* ------------------------------------------------------------------ *
 * La courbe en S.
 * ------------------------------------------------------------------ */

interface ChargeCourbe {
  element_id: string | null;
  debut: string | null;
  fin_prevue: string | null;
  fin_contractuelle: string | null;
  prevu: { date: string; valeur: number | null }[];
  reel: { date: string; valeur: number | null }[];
  rythme_par_semaine: number | null;
  fin_estimee: string | null;
  avancement_physique_pct?: number | null;
  avancement_partiel?: boolean;
  taux_delai_previsionnel_pct?: number | null;
  taux_delai_contractuel_pct?: number | null;
  ecart_physique_delai_pts?: number | null;
  jours_ouvres_ecoules?: number | null;
  jours_ouvres_totaux?: number | null;
  jours_restants?: number | null;
  jours_depassement?: number | null;
}

/** Le prévu, le réel et la fin estimée du projet, ou d'une case (`caseId`). */
export async function lireCourbe(
  projetId: string,
  caseId: string | null,
  signal?: AbortSignal,
): Promise<CourbeAvancement> {
  const charge = await api.lire<ChargeCourbe>(
    `/projets/${projetId}/courbe/`,
    caseId ? { element: caseId } : undefined,
    signal,
  );
  const pointFini = (p: { date: string; valeur: number | null }) => ({
    date: p.date,
    valeur: p.valeur !== null && Number.isFinite(p.valeur) ? p.valeur : null,
  });
  return {
    caseId: charge.element_id,
    debut: charge.debut,
    finPrevue: charge.fin_prevue,
    finContractuelle: charge.fin_contractuelle,
    prevu: (charge.prevu ?? []).map(pointFini),
    reel: (charge.reel ?? []).map(pointFini),
    rythmeParSemaine:
      charge.rythme_par_semaine !== null && Number.isFinite(charge.rythme_par_semaine)
        ? charge.rythme_par_semaine
        : null,
    finEstimee: charge.fin_estimee,
    avancementPhysiquePct:
      charge.avancement_physique_pct != null && Number.isFinite(charge.avancement_physique_pct)
        ? charge.avancement_physique_pct
        : null,
    avancementPartiel: Boolean(charge.avancement_partiel),
    tauxDelaiPrevisionnelPct:
      charge.taux_delai_previsionnel_pct != null &&
      Number.isFinite(charge.taux_delai_previsionnel_pct)
        ? charge.taux_delai_previsionnel_pct
        : null,
    tauxDelaiContractuelPct:
      charge.taux_delai_contractuel_pct != null &&
      Number.isFinite(charge.taux_delai_contractuel_pct)
        ? charge.taux_delai_contractuel_pct
        : null,
    ecartPhysiqueDelaiPts:
      charge.ecart_physique_delai_pts != null && Number.isFinite(charge.ecart_physique_delai_pts)
        ? charge.ecart_physique_delai_pts
        : null,
    joursOuvresEcoules: charge.jours_ouvres_ecoules ?? null,
    joursOuvresTotaux: charge.jours_ouvres_totaux ?? null,
    joursRestants: charge.jours_restants ?? null,
    joursDepassement: charge.jours_depassement ?? 0,
  };
}
