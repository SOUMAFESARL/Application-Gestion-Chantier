/**
 * L'accès aux données du journal de chantier — couche d'adaptation HTTP ↔ domaine.
 *
 * Même contrat que `features/projets/adaptateur.ts` : les charges utiles `snake_case`
 * restent privées à ce fichier ; rien au-dessus ne connaît la forme HTTP.
 *
 * Le serveur refuse tout champ inconnu (`StrictSerializer`) : `ChargeSaisie` épouse
 * clé pour clé `SaisieJournalSerializer` côté Django.
 */

import type { ModeExecutionLot } from "@/features/projets/types";
import { api, ErreurApi } from "@/lib/api";

import { HEURE_ALERTE_NON_SOUMIS, HEURE_ESCALADE, cleAlerte, normaliserCodePoste } from "./regles";
import type {
  ActivitePreparee,
  AlerteImmediate,
  Appreciation,
  ArbitrageConflitRapport,
  BesoinRapport,
  Blocage,
  BlocageOuvert,
  BlocJournaliers,
  ConditionsMeteo,
  ConditionsTravail,
  Conformite,
  ConflitEquipeDetecte,
  DecideurIncident,
  DemandeSynthese,
  EntreeJournal,
  EtapeCircuit,
  EtapeSignable,
  EtatEquipement,
  EtatEtape,
  EtatSignataire,
  GraviteIncident,
  Incident,
  IncidentSaisi,
  Journal,
  LigneActivite,
  LigneEffectif,
  LigneEquipement,
  LigneMateriau,
  Livraison,
  LotJournal,
  Meteo,
  MeteoSuggeree,
  ModeMesureFeuille,
  MotifArret,
  NatureBlocage,
  NatureEvenement,
  NiveauBlocage,
  ObjectifSuivant,
  Photo,
  PosteFamilleJournal,
  PosteJournal,
  PreparationSaisie,
  PresenceEquipeRapport,
  Prevision,
  ProprieteEquipement,
  QualiteExecution,
  RapportExistant,
  RapportJournalier,
  RapportsProjet,
  RedactionSynthese,
  RoleSignataire,
  SaisieRapport,
  SectionSaisie,
  SituationRapport,
  StatutRapport,
  StatutSynthese,
  SuiviSynthese,
  SynthesePeriodique,
  TravauxLot,
  TypeIncident,
  TypePeriode,
} from "./types";

/* ------------------------------------------------------------------ *
 * Normalisations défensives (lecture d'enregistrements historiques).
 * ------------------------------------------------------------------ */

type RoleBrut = RoleSignataire | "CC" | "CT" | "CP";
type StatutBrut = StatutRapport | "VALIDE_CT" | "APPROUVE_CP";

function normaliserRole(role: RoleBrut): RoleSignataire {
  if (role === "CC") return "REDACTION";
  if (role === "CT") return "VALIDATION";
  if (role === "CP") return "APPROBATION";
  return role;
}

function normaliserEtapeSignable(etape: EtapeSignable | "CT" | "CP" | null | undefined): EtapeSignable | null {
  if (!etape) return null;
  if (etape === "CT") return "VALIDATION";
  if (etape === "CP") return "APPROBATION";
  return etape;
}

function normaliserStatut(statut: StatutBrut): StatutRapport {
  if (statut === "VALIDE_CT") return "VALIDE";
  if (statut === "APPROUVE_CP") return "APPROUVE";
  return statut;
}

function normaliserDecideur(decideur: string | null | undefined): DecideurIncident | "" {
  if (!decideur) return "";
  if (decideur === "CC") return "REDACTION";
  if (decideur === "CT") return "VALIDATION";
  if (decideur === "CP") return "APPROBATION";
  return decideur as DecideurIncident;
}

/* ------------------------------------------------------------------ *
 * Les charges utiles du serveur.
 * ------------------------------------------------------------------ */

interface ChargeLot {
  id: string;
  code: string;
  nom: string;
  mode_execution: ModeExecutionLot;
  mode_execution_libelle?: string;
  projet_id: string;
  projet_nom: string;
  projet_reference: string;
  redacteur_nom?: string;
  chef_chantier_nom?: string;
  date_debut?: string | null;
  date_fin?: string | null;
}

interface ChargeChantier {
  projet_id: string;
  projet_nom: string;
  projet_reference: string;
  redacteur_nom?: string;
  redacteur_id?: string | null;
  chef_chantier_nom?: string;
}

interface ChargeEtape {
  role: RoleBrut;
  signataire_nom: string;
  etat: EtatEtape;
  signe_le: string | null;
  echeance: string | null;
  commentaire?: string | null;
  signataires?: {
    utilisateur_id: string;
    nom: string;
    etat: EtatSignataire;
    signe_le: string | null;
    commentaire: string | null;
  }[];
  sans_signataire?: boolean;
}

interface ChargeEntree {
  id: string;
  reference: string | null;
  date: string;
  poste?: PosteJournal;
  poste_libelle?: string;
  poste_famille?: PosteFamilleJournal;
  chantier: ChargeChantier;
  lots: ChargeLot[];
  statut: StatutBrut | "NON_SOUMIS";
  effectif_present: number | null;
  effectif_prevu: number | null;
  avancement: number | null;
  avancement_theorique: number | null;
  nb_incidents: number | null;
  nb_blocages: number | null;
  nb_photos: number | null;
  soumis_le: string | null;
  dernier_rapport_le?: string | null;
  relance_le?: string | null;
  note_redacteur?: string | null;
  note_chef_chantier?: string | null;
  circuit: ChargeEtape[];
}

interface ChargeJournal {
  aujourdhui: string;
  est_jour_ouvre?: boolean;
  heure_alerte_non_soumis?: string | null;
  heure_escalade?: string | null;
  jours_saisissables?: string[];
  lu_le: string;
  resultats: ChargeEntree[];
}

interface ChargeIncident {
  numero: string;
  nature?: NatureEvenement;
  type: TypeIncident | "";
  heure_debut?: string;
  heure_fin?: string;
  description: string;
  gravite: GraviteIncident | "";
  decide_par: string;
  action: string;
  resolu: boolean;
}

interface ChargePrevision {
  activite_id?: string | null;
  equipe_id?: string | null;
  activite: string;
  equipe: string;
  objectif: string;
  prerequis: string;
}

interface ChargeConflitEquipe {
  personne_id: string;
  personne_nom: string;
  equipe_id?: string | null;
  equipe_nom?: string;
  type: "DOUBLE_POSTE" | "INTER_JOURNAUX" | "ENCHAINEMENT_NUIT_MATIN" | "JOUR_OFF_ROTATION";
  poste: PosteJournal;
  poste_libelle?: string;
  date_autre?: string | null;
  rapport_id: string | null;
  projet_id: string | null;
  projet_nom: string;
  equipe_autre_nom: string;
  confidentiel: boolean;
}

interface ChargeArbitrageConflit {
  requis?: boolean;
  acquitte?: boolean;
  conflits?: ChargeConflitEquipe[];
  motif_redacteur?: string;
  motif?: string;
  par_id?: string;
  par_nom?: string;
  arbitre_le?: string;
}

interface ChargeBlocJournaliers {
  actifs?: boolean;
  nombre?: number | null;
  heures?: number | null;
  corps_etat?: string;
  observation?: string;
}

function versConflitEquipe(charge: ChargeConflitEquipe): ConflitEquipeDetecte {
  return {
    personneId: charge.personne_id ?? "",
    personneNom: charge.personne_nom ?? "",
    equipeId: charge.equipe_id ?? null,
    equipeNom: charge.equipe_nom ?? "",
    type: charge.type ?? "INTER_JOURNAUX",
    poste: normaliserCodePoste(charge.poste),
    posteLibelle: charge.poste_libelle,
    dateAutre: charge.date_autre ?? null,
    rapportId: charge.rapport_id ?? null,
    projetId: charge.projet_id ?? null,
    projetNom: charge.projet_nom ?? "",
    equipeAutreNom: charge.equipe_autre_nom ?? "",
    confidentiel: Boolean(charge.confidentiel),
  };
}

function versArbitrageConflit(
  charge: ChargeArbitrageConflit | null | undefined,
): ArbitrageConflitRapport | null {
  if (!charge) return null;
  return {
    requis: Boolean(charge.requis),
    acquitte: Boolean(charge.acquitte),
    conflits: (charge.conflits ?? []).map(versConflitEquipe),
    motifRedacteur: charge.motif_redacteur,
    motif: charge.motif,
    parId: charge.par_id,
    parNom: charge.par_nom,
    arbitreLe: charge.arbitre_le,
  };
}

function versBlocJournaliers(charge: ChargeBlocJournaliers | null | undefined): BlocJournaliers {
  return {
    actifs: Boolean(charge?.actifs),
    nombre: charge?.nombre ?? null,
    heures: charge?.heures ?? null,
    corpsEtat: charge?.corps_etat ?? "",
    observation: charge?.observation ?? "",
  };
}

interface ChargeRapport extends ChargeEntree {
  localisation: string;
  validateurs_nom?: string;
  conducteur_travaux_nom?: string;
  approbateurs_nom?: string;
  chef_projet_nom?: string;
  heure_debut: string;
  heure_fin: string;
  arret?: { motif: MotifArret; precision: string } | null;
  meteo: {
    matin: ConditionsMeteo["matin"];
    apres_midi: ConditionsMeteo["apresMidi"];
    nuit?: ConditionsMeteo["nuit"];
    conditions: ConditionsMeteo["conditions"];
  };
  effectifs:
    | {
        categorie: string;
        prevus: number;
        presents: number;
        heures: number;
        observation?: string | null;
      }[]
    | null;
  equipes?: {
    equipe_id: string;
    nom: string;
    entreprise: string;
    presence: "PRESENT" | "PARTIEL" | "ABSENT";
    membres: number;
    presents: string[];
    absents: string[];
    retards: string[];
    manawas_presents?: boolean;
    nombre_manawas?: number | null;
    heures: number | null;
    qualite: QualiteExecution | null;
    observation: string;
  }[];
  journaliers?: ChargeBlocJournaliers | null;
  travaux: {
    lot: ChargeLot;
    avancement: number;
    avancement_theorique: number;
    observation?: string | null;
    activites: {
      activite_id?: string;
      libelle: string;
      mode_mesure?: ModeMesureFeuille;
      unite: string | null;
      quantite_prevue: number;
      cumul_veille: number;
      quantite_jour: number;
      pourcentage_veille?: number;
      pourcentage_jour?: number | null;
      jalon_atteint?: boolean;
      avancement_theorique: number;
      equipes_noms?: string[];
      journaliers_affectes?: boolean;
      localisation?: string;
      observation?: string | null;
    }[];
  }[];
  materiaux: {
    designation: string;
    unite: string;
    stock_debut: number | null;
    livre: number;
    utilise: number;
    seuil_alerte: number | null;
  }[];
  livraisons: {
    fournisseur: string;
    designation: string;
    quantite: number | null;
    unite?: string;
    bon_livraison: string;
    heure: string;
    conformite: Conformite;
    observation?: string | null;
  }[];
  besoins?: {
    nature: "RUPTURE" | "URGENT";
    designation: string;
    quantite: number | null;
    unite?: string;
    observation?: string | null;
  }[];
  equipements: {
    cle?: string;
    designation: string;
    reference: string;
    propriete: ProprieteEquipement | "";
    heures_utilisation?: number | null;
    usage?: string;
    operateur: string;
    etat: EtatEquipement | "";
    duree_arret?: number | null;
    observation?: string | null;
  }[];
  incidents: ChargeIncident[];
  blocages: {
    numero: string;
    cle?: string;
    blocage_id?: string | null;
    element_id?: string | null;
    element_libelle?: string | null;
    titre?: string;
    nature: NatureBlocage | "";
    niveau: NiveauBlocage;
    description: string;
    impact: string;
    escalade?: RoleBrut | null;
  }[];
  photos: {
    url?: string | null;
    element_id?: string | null;
    element_libelle?: string | null;
    legende: string;
    heure: string;
    latitude: number | null;
    longitude: number | null;
    gps_confirme: boolean;
  }[];
  pieces_jointes?: { nom: string; type_mime: string; taille: number; fichier?: string | null }[];
  previsions: ChargePrevision[];
  passation_sortante?: string;
  motif_conflit_equipes?: string;
  arbitrage_conflit?: ChargeArbitrageConflit | null;
  demarre_sous_derogation?: boolean;
}

interface ChargeObjectif {
  lot_code: string;
  activite: string;
  objectif: string;
  cible: number;
  prerequis: string;
}

interface ChargeSynthese {
  id: string | null;
  statut: StatutSynthese;
  redaction: { appreciation: string; objectifs: ChargeObjectif[] } | null;
  etape_a_signer: EtapeSignable | "CT" | "CP" | null;
  reference: string;
  type: TypePeriode;
  date_debut: string;
  date_fin: string;
  genere_le: string;
  projet_id: string;
  projet_nom: string;
  projet_reference: string;
  localisation: string;
  approbateurs_nom?: string;
  chef_projet_nom?: string;
  validateurs_nom?: string;
  conducteur_travaux_nom?: string;
  lots: ChargeLot[];
  chiffres: {
    jours_ouvres: number;
    rapports_attendus: number;
    rapports_recus: number;
    rapports_valides: number;
    effectifs_presents: number;
    effectifs_prevus: number;
    heures: number;
    livraisons: number;
    livraisons_partielles: number;
    incidents: number;
    incidents_majeurs: number;
    blocages: number;
  };
  progression: { debut: number; fin: number; gain: number; objectif: number; theorique: number };
  recapitulatif: ChargeEntree[];
  avancement: {
    lot: ChargeLot;
    activites: {
      libelle: string;
      mode_mesure?: ModeMesureFeuille;
      unite: string | null;
      quantite_prevue: number;
      avancement_debut: number;
      avancement_fin: number;
      objectif_gain: number;
    }[];
  }[];
  effectifs: {
    categorie: string;
    prevu_par_jour: number;
    presence_moyenne: number;
    heures: number;
    absences: number;
    observation?: string | null;
  }[];
  materiaux: {
    designation: string;
    unite: string;
    stock_debut: number | null;
    consomme: number;
    livre: number;
    stock_fin: number | null;
    seuil_alerte: number | null;
  }[];
  incidents: (ChargeIncident & { date: string })[];
  appreciation: { auteur_nom: string; redigee_le: string; texte: string } | null;
  objectifs: ChargeObjectif[];
  circuit: ChargeEtape[];
}

/* ------------------------------------------------------------------ *
 * Traductions de lecture.
 * ------------------------------------------------------------------ */

function versLot(charge: ChargeLot): LotJournal {
  return {
    id: charge.id,
    code: charge.code,
    nom: charge.nom,
    modeExecution: charge.mode_execution,
    modeExecutionLibelle: charge.mode_execution_libelle ?? "",
    projetId: charge.projet_id,
    projetNom: charge.projet_nom,
    projetReference: charge.projet_reference,
    redacteur: charge.redacteur_nom ?? charge.chef_chantier_nom ?? "",
    dateDebut: charge.date_debut ?? null,
    dateFin: charge.date_fin ?? null,
  };
}

function versEtape(charge: ChargeEtape): EtapeCircuit {
  return {
    role: normaliserRole(charge.role),
    signataire: charge.signataire_nom,
    etat: charge.etat,
    signeLe: charge.signe_le,
    echeance: charge.echeance,
    commentaire: charge.commentaire ?? null,
    signataires: (charge.signataires ?? []).map((ligne) => ({
      utilisateurId: ligne.utilisateur_id,
      nom: ligne.nom,
      etat: ligne.etat,
      signeLe: ligne.signe_le,
      commentaire: ligne.commentaire,
    })),
    sansSignataire: charge.sans_signataire ?? false,
  };
}

function versSituation(statut: ChargeEntree["statut"]): SituationRapport {
  if (statut === "BROUILLON" || statut === "NON_SOUMIS") return "NON_SOUMIS";
  const normalise = normaliserStatut(statut);
  return normalise === "BROUILLON" ? "NON_SOUMIS" : normalise;
}

function versEntree(charge: ChargeEntree): EntreeJournal {
  return {
    id: charge.id,
    reference: charge.reference,
    date: charge.date,
    poste: normaliserCodePoste(charge.poste),
    posteLibelle: charge.poste_libelle,
    posteFamille: charge.poste_famille,
    chantier: {
      projetId: charge.chantier.projet_id,
      projetNom: charge.chantier.projet_nom,
      projetReference: charge.chantier.projet_reference,
      redacteur: charge.chantier.redacteur_nom ?? charge.chantier.chef_chantier_nom ?? "",
      redacteurId: charge.chantier.redacteur_id ?? null,
    },
    lots: charge.lots.map(versLot),
    situation: versSituation(charge.statut),
    effectifPresent: charge.effectif_present,
    effectifPrevu: charge.effectif_prevu,
    avancement: charge.avancement,
    avancementTheorique: charge.avancement_theorique,
    incidents: charge.nb_incidents,
    blocages: charge.nb_blocages,
    photos: charge.nb_photos,
    soumisLe: charge.soumis_le,
    dernierRapportLe: charge.dernier_rapport_le ?? null,
    relanceLe: charge.relance_le ?? null,
    noteRedacteur: charge.note_redacteur ?? charge.note_chef_chantier ?? null,
    circuit: charge.circuit.map(versEtape),
  };
}

function versIncident(charge: ChargeIncident): Incident {
  return {
    numero: charge.numero,
    nature: charge.nature ?? "EVENEMENT_PARTICULIER",
    type: charge.type ?? "",
    heureDebut: charge.heure_debut ?? "",
    heureFin: charge.heure_fin ?? "",
    description: charge.description,
    gravite: charge.gravite ?? "",
    decidePar: normaliserDecideur(charge.decide_par),
    action: charge.action,
    resolu: charge.resolu,
  };
}

function versPrevision(charge: ChargePrevision): Prevision {
  return {
    activiteId: charge.activite_id ?? null,
    equipeId: charge.equipe_id ?? null,
    activite: charge.activite,
    equipe: charge.equipe,
    objectif: charge.objectif,
    prerequis: charge.prerequis,
  };
}

function versRapport(charge: ChargeRapport): RapportJournalier {
  const effectifs: LigneEffectif[] | null =
    charge.effectifs?.map((ligne) => ({ ...ligne, observation: ligne.observation ?? null })) ??
    null;

  const equipes: PresenceEquipeRapport[] = (charge.equipes ?? []).map((equipe) => ({
    equipeId: equipe.equipe_id,
    nom: equipe.nom,
    entreprise: equipe.entreprise,
    presence: equipe.presence,
    membres: equipe.membres,
    presents: equipe.presents,
    absents: equipe.absents,
    retards: equipe.retards,
    manawasPresents: Boolean(equipe.manawas_presents),
    nombreManawas: equipe.nombre_manawas ?? null,
    heures: equipe.heures,
    qualite: equipe.qualite,
    observation: equipe.observation,
  }));

  const travaux: TravauxLot[] = charge.travaux.map((bloc) => ({
    lot: versLot(bloc.lot),
    avancement: bloc.avancement,
    avancementTheorique: bloc.avancement_theorique,
    observation: bloc.observation ?? null,
    activites: bloc.activites.map(
      (ligne, index): LigneActivite => ({
        activiteId: ligne.activite_id ?? `${bloc.lot.id}-${index}`,
        libelle: ligne.libelle,
        modeMesure: ligne.mode_mesure ?? "QUANTITE",
        unite: ligne.unite,
        quantitePrevue: ligne.quantite_prevue,
        cumulVeille: ligne.cumul_veille,
        quantiteJour: ligne.quantite_jour,
        pourcentageVeille: ligne.pourcentage_veille ?? 0,
        pourcentageJour: ligne.pourcentage_jour ?? null,
        jalonAtteint: ligne.jalon_atteint ?? false,
        avancementTheorique: ligne.avancement_theorique,
        equipesNoms: ligne.equipes_noms ?? [],
        journaliersAffectes: Boolean(ligne.journaliers_affectes),
        localisation: ligne.localisation ?? "",
        observation: ligne.observation ?? null,
      }),
    ),
  }));

  const materiaux: LigneMateriau[] = charge.materiaux.map((ligne) => ({
    designation: ligne.designation,
    unite: ligne.unite,
    stockDebut: ligne.stock_debut,
    livre: ligne.livre,
    utilise: ligne.utilise,
    seuilAlerte: ligne.seuil_alerte,
  }));

  const livraisons: Livraison[] = charge.livraisons.map((ligne) => ({
    fournisseur: ligne.fournisseur,
    designation: ligne.designation,
    quantite: ligne.quantite,
    unite: ligne.unite ?? "",
    bonLivraison: ligne.bon_livraison,
    heure: ligne.heure,
    conformite: ligne.conformite || "CONFORME",
    observation: ligne.observation ?? null,
  }));

  const besoins: BesoinRapport[] = (charge.besoins ?? []).map((besoin) => ({
    nature: besoin.nature,
    designation: besoin.designation,
    quantite: besoin.quantite,
    unite: besoin.unite ?? "",
    observation: besoin.observation ?? null,
  }));

  const equipements: LigneEquipement[] = charge.equipements.map((ligne, index) => ({
    cle: ligne.cle ?? `eq-${index}`,
    designation: ligne.designation,
    reference: ligne.reference,
    propriete: ligne.propriete,
    heuresUtilisation: ligne.heures_utilisation ?? null,
    usage: ligne.usage ?? "",
    operateur: ligne.operateur,
    etat: ligne.etat,
    dureeArret: ligne.duree_arret ?? null,
    observation: ligne.observation ?? null,
  }));

  const blocages: Blocage[] = charge.blocages.map((ligne, index) => ({
    numero: ligne.numero,
    cle: ligne.cle ?? `blc-${index}`,
    blocageId: ligne.blocage_id ?? null,
    elementId: ligne.element_id ?? null,
    elementLibelle: ligne.element_libelle ?? null,
    titre: ligne.titre ?? "",
    nature: ligne.nature ?? "",
    niveau: ligne.niveau,
    description: ligne.description,
    impact: ligne.impact,
    escalade: ligne.escalade ? normaliserRole(ligne.escalade) : null,
  }));

  const photos: Photo[] = charge.photos.map((photo) => ({
    url: photo.url ?? null,
    elementId: photo.element_id ?? null,
    elementLibelle: photo.element_libelle ?? null,
    legende: photo.legende,
    heure: photo.heure,
    latitude: photo.latitude,
    longitude: photo.longitude,
    gpsConfirme: photo.gps_confirme,
  }));

  const redacteur = charge.chantier.redacteur_nom ?? charge.chantier.chef_chantier_nom ?? "";

  return {
    ...versEntree(charge),
    localisation: charge.localisation,
    intervenants: {
      redacteur,
      validateurs: charge.validateurs_nom ?? charge.conducteur_travaux_nom ?? "",
      approbateurs: charge.approbateurs_nom ?? charge.chef_projet_nom ?? "",
    },
    heureDebut: charge.heure_debut,
    heureFin: charge.heure_fin,
    arret: charge.arret ?? null,
    meteo: {
      matin: charge.meteo.matin ?? "",
      apresMidi: charge.meteo.apres_midi ?? "",
      nuit: charge.meteo.nuit ?? "",
      conditions: charge.meteo.conditions ?? "",
    },
    effectifs,
    equipes,
    journaliers: versBlocJournaliers(charge.journaliers),
    travaux,
    materiaux,
    livraisons,
    besoins,
    equipements,
    listeIncidents: charge.incidents.map(versIncident),
    listeBlocages: blocages,
    listePhotos: photos,
    documents: (charge.pieces_jointes ?? []).map((piece) => ({
      nom: piece.nom,
      type: piece.type_mime,
      taille: piece.taille,
      url: piece.fichier ?? null,
    })),
    previsions: charge.previsions.map(versPrevision),
    passationSortante: charge.passation_sortante ?? "",
    motifConflitEquipes: charge.motif_conflit_equipes ?? "",
    arbitrageConflit: versArbitrageConflit(charge.arbitrage_conflit),
    demarreSousDerogation: Boolean(charge.demarre_sous_derogation),
  };
}

function versSynthese(charge: ChargeSynthese): SynthesePeriodique {
  const appreciation: Appreciation | null = charge.appreciation
    ? {
        auteur: charge.appreciation.auteur_nom,
        redigeeLe: charge.appreciation.redigee_le,
        texte: charge.appreciation.texte,
      }
    : null;
  const chiffres = charge.chiffres;
  return {
    id: charge.id,
    statut: charge.statut,
    etapeASigner: normaliserEtapeSignable(charge.etape_a_signer),
    redaction: charge.redaction
      ? {
          appreciation: charge.redaction.appreciation,
          objectifs: charge.redaction.objectifs.map(versObjectif),
        }
      : null,
    reference: charge.reference,
    type: charge.type,
    debut: charge.date_debut,
    fin: charge.date_fin,
    genereLe: charge.genere_le,
    projetId: charge.projet_id,
    projetNom: charge.projet_nom,
    projetReference: charge.projet_reference,
    localisation: charge.localisation,
    approbateurs: charge.approbateurs_nom ?? charge.chef_projet_nom ?? "",
    validateurs: charge.validateurs_nom ?? charge.conducteur_travaux_nom ?? "",
    lots: charge.lots.map(versLot),
    chiffres: {
      joursOuvres: chiffres.jours_ouvres,
      rapportsAttendus: chiffres.rapports_attendus,
      rapportsRecus: chiffres.rapports_recus,
      rapportsValides: chiffres.rapports_valides,
      effectifsPresents: chiffres.effectifs_presents,
      effectifsPrevus: chiffres.effectifs_prevus,
      heures: chiffres.heures,
      livraisons: chiffres.livraisons,
      livraisonsPartielles: chiffres.livraisons_partielles,
      incidents: chiffres.incidents,
      incidentsMajeurs: chiffres.incidents_majeurs,
      blocages: chiffres.blocages,
    },
    progression: charge.progression,
    recapitulatif: charge.recapitulatif.map(versEntree),
    avancement: charge.avancement.map((bloc) => ({
      lot: versLot(bloc.lot),
      activites: bloc.activites.map((activite) => ({
        libelle: activite.libelle,
        modeMesure: activite.mode_mesure ?? "QUANTITE",
        unite: activite.unite,
        quantitePrevue: activite.quantite_prevue,
        avancementDebut: activite.avancement_debut,
        avancementFin: activite.avancement_fin,
        objectifGain: activite.objectif_gain,
      })),
    })),
    effectifs: charge.effectifs.map((ligne) => ({
      categorie: ligne.categorie,
      prevuParJour: ligne.prevu_par_jour,
      presenceMoyenne: ligne.presence_moyenne,
      heures: ligne.heures,
      absences: ligne.absences,
      observation: ligne.observation ?? null,
    })),
    materiaux: charge.materiaux.map((ligne) => ({
      designation: ligne.designation,
      unite: ligne.unite,
      stockDebut: ligne.stock_debut,
      consomme: ligne.consomme,
      livre: ligne.livre,
      stockFin: ligne.stock_fin,
      seuilAlerte: ligne.seuil_alerte,
    })),
    incidents: charge.incidents.map((incident) => ({
      ...versIncident(incident),
      date: incident.date,
    })),
    appreciation,
    objectifs: charge.objectifs.map(versObjectif),
    circuit: charge.circuit.map(versEtape),
  };
}

function versObjectif(charge: ChargeObjectif): ObjectifSuivant {
  return {
    lotCode: charge.lot_code,
    activite: charge.activite,
    objectif: charge.objectif,
    cible: charge.cible,
    prerequis: charge.prerequis,
  };
}

/* ------------------------------------------------------------------ *
 * Lectures et circuit de signatures.
 * ------------------------------------------------------------------ */

export const SYNTHESE_DISPONIBLE = true;

export interface OptionsLectureJournal {
  dateDebut?: string;
  dateFin?: string;
  projetId?: string;
}

export async function lireJournal(
  signal?: AbortSignal,
  options?: OptionsLectureJournal,
): Promise<Journal> {
  const parametres: Record<string, string> = {};
  if (options?.dateDebut) parametres.date_debut = options.dateDebut;
  if (options?.dateFin) parametres.date_fin = options.dateFin;
  if (options?.projetId) parametres.projet = options.projetId;
  const charge = await api.lire<ChargeJournal>(
    "/chantier/journal/",
    Object.keys(parametres).length > 0 ? parametres : undefined,
    signal,
  );
  return {
    aujourdhui: charge.aujourdhui,
    estJourOuvre: charge.est_jour_ouvre ?? true,
    heureAlerteNonSoumis: charge.heure_alerte_non_soumis || HEURE_ALERTE_NON_SOUMIS,
    heureEscalade: charge.heure_escalade || HEURE_ESCALADE,
    joursSaisissables: charge.jours_saisissables ?? [],
    luLe: charge.lu_le,
    entrees: charge.resultats.map(versEntree),
  };
}

export async function lireRapport(id: string, signal?: AbortSignal): Promise<RapportJournalier> {
  return versRapport(await api.lire<ChargeRapport>(`/chantier/rapports/${id}/`, undefined, signal));
}

export async function validerRapport(
  id: string,
  commentaire: string,
  arbitrageConflit = "",
): Promise<RapportJournalier> {
  return versRapport(
    await api.creer<ChargeRapport>(`/chantier/rapports/${id}/valider/`, {
      commentaire,
      ...(arbitrageConflit.trim() ? { arbitrage_conflit: arbitrageConflit.trim() } : {}),
    }),
  );
}

export async function approuverRapport(
  id: string,
  commentaire: string,
  arbitrageConflit = "",
): Promise<RapportJournalier> {
  return versRapport(
    await api.creer<ChargeRapport>(`/chantier/rapports/${id}/approuver/`, {
      commentaire,
      ...(arbitrageConflit.trim() ? { arbitrage_conflit: arbitrageConflit.trim() } : {}),
    }),
  );
}

export async function rejeterRapport(id: string, motif: string): Promise<RapportJournalier> {
  return versRapport(await api.creer<ChargeRapport>(`/chantier/rapports/${id}/rejeter/`, { motif }));
}

export async function relancer(id: string): Promise<{ relanceLe: string }> {
  const charge = await api.creer<{ relance_le: string }>(`/chantier/journal/${id}/relancer/`, {});
  return { relanceLe: charge.relance_le };
}

/* ------------------------------------------------------------------ *
 * Synthèse périodique.
 * ------------------------------------------------------------------ */

function versPeriode(demande: DemandeSynthese) {
  return {
    projet: demande.projetId,
    type: demande.type,
    date_debut: demande.debut,
    date_fin: demande.fin,
  };
}

export async function lireSynthese(
  demande: DemandeSynthese,
  signal?: AbortSignal,
): Promise<SynthesePeriodique> {
  return versSynthese(
    await api.lire<ChargeSynthese>("/chantier/syntheses/", versPeriode(demande), signal),
  );
}

function versChargeRedaction(demande: DemandeSynthese, redaction: RedactionSynthese) {
  return {
    ...versPeriode(demande),
    appreciation: redaction.appreciation,
    objectifs: redaction.objectifs.map((objectif) => ({
      lot_code: objectif.lotCode,
      activite: objectif.activite,
      objectif: objectif.objectif,
      cible: objectif.cible,
      prerequis: objectif.prerequis,
    })),
  };
}

export async function enregistrerSynthese(
  demande: DemandeSynthese,
  redaction: RedactionSynthese,
): Promise<SynthesePeriodique> {
  return versSynthese(
    await api.creer<ChargeSynthese>(
      "/chantier/syntheses/redaction/",
      versChargeRedaction(demande, redaction),
    ),
  );
}

export async function soumettreSynthese(
  demande: DemandeSynthese,
  redaction: RedactionSynthese,
): Promise<SynthesePeriodique> {
  return versSynthese(
    await api.creer<ChargeSynthese>(
      "/chantier/syntheses/soumettre/",
      versChargeRedaction(demande, redaction),
    ),
  );
}

export async function approuverSynthese(
  id: string,
  commentaire: string,
): Promise<SynthesePeriodique> {
  return versSynthese(
    await api.creer<ChargeSynthese>(`/chantier/syntheses/${id}/approuver/`, { commentaire }),
  );
}

export async function rejeterSynthese(id: string, motif: string): Promise<SynthesePeriodique> {
  return versSynthese(
    await api.creer<ChargeSynthese>(`/chantier/syntheses/${id}/rejeter/`, { motif }),
  );
}

interface ChargeSuiviSynthese {
  id: string;
  projet_id: string;
  type: TypePeriode;
  date_debut: string;
  date_fin: string;
  statut: StatutSynthese;
}

export async function lireSuiviSyntheses(signal?: AbortSignal): Promise<SuiviSynthese[]> {
  const charge = await api.lire<{ resultats: ChargeSuiviSynthese[] }>(
    "/chantier/syntheses/suivi/",
    undefined,
    signal,
  );
  return charge.resultats.map((ligne) => ({
    id: ligne.id,
    projetId: ligne.projet_id,
    type: ligne.type,
    debut: ligne.date_debut,
    fin: ligne.date_fin,
    statut: ligne.statut,
  }));
}

/* ------------------------------------------------------------------ *
 * Préparation et écriture de la saisie du rapport journalier.
 * ------------------------------------------------------------------ */

interface ChargeSaisie {
  projet_id: string;
  date: string;
  poste?: PosteJournal;
  heure_debut: string;
  heure_fin: string;
  arret: { motif: MotifArret; precision: string } | null;
  meteo: {
    matin: Meteo | "";
    apres_midi: Meteo | "";
    nuit?: Meteo | "";
    conditions: ConditionsTravail | "";
  };
  equipes: {
    equipe_id: string;
    presents: string[];
    retards: string[];
    manawas_presents?: boolean;
    nombre_manawas?: number | null;
    heures: number | null;
    qualite: QualiteExecution | "";
    observation: string;
  }[];
  journaliers?: {
    actifs: boolean;
    nombre: number | null;
    heures: number | null;
    corps_etat: string;
    observation: string;
  };
  lots_travailles: { lot_id: string; observation: string }[];
  activites: {
    activite_id: string;
    equipe_ids: string[];
    journaliers_affectes?: boolean;
    quantite_jour: number | null;
    pourcentage_jour: number | null;
    jalon_atteint: boolean;
    localisation: string;
    observation: string;
  }[];
  materiaux: {
    article_id?: string | null;
    designation: string;
    quantite_consommee: number | null;
    unite: string;
  }[];
  livraisons: {
    fournisseur: string;
    designation: string;
    quantite: number | null;
    unite: string;
    bon_livraison: string;
    heure: string;
    conformite: Conformite | "";
    observation: string;
  }[];
  besoins: {
    nature: "RUPTURE" | "URGENT";
    article_id?: string | null;
    designation: string;
    quantite: number | null;
    unite: string;
    observation: string;
  }[];
  equipements: {
    cle: string;
    equipement_id?: string | null;
    hors_parc?: boolean;
    designation: string;
    reference: string;
    propriete: ProprieteEquipement | "";
    heures_utilisation: number | null;
    usage: string;
    operateur: string;
    etat: EtatEquipement | "";
    duree_arret: number | null;
    observation: string;
  }[];
  incidents: {
    cle: string;
    nature: IncidentSaisi["nature"];
    type: IncidentSaisi["type"];
    heure_debut: string;
    heure_fin: string;
    gravite: IncidentSaisi["gravite"];
    decide_par: DecideurIncident | "";
    description: string;
    action_entreprise: string;
  }[];
  blocages: {
    cle: string;
    blocage_id: string | null;
    element_id: string | null;
    titre: string;
    niveau: NiveauBlocage;
    nature: NatureBlocage | "";
    description: string;
    impact: string;
  }[];
  photos: {
    cle: string;
    element_id: string | null;
    fichier: string;
    legende: string;
    horodatage_utc: string;
    latitude: number | null;
    longitude: number | null;
  }[];
  pieces_jointes: {
    cle: string;
    fichier: string;
    nom: string;
    type_mime: string;
    taille: number;
  }[];
  previsions: {
    activite_id: string | null;
    equipe_id: string | null;
    activite: string;
    equipe: string;
    objectif: string;
    prerequis: string;
  }[];
  note_redacteur: string;
  passation_sortante?: string;
  motif_conflit_equipes?: string;
}

interface ChargeRapportExistant {
  id: string;
  poste?: PosteJournal;
  poste_libelle?: string;
  poste_famille?: PosteFamilleJournal;
  statut: StatutBrut;
  saisie: ChargeSaisie;
  enregistre_le: string;
  commentaire_rejet: string | null;
  alertes_envoyees: string[];
  arbitrage_conflit?: ChargeArbitrageConflit | null;
}

interface ChargePosteTravailJournal {
  code: string;
  poste_journal?: PosteFamilleJournal;
  libelle: string;
  debut: string;
  fin: string;
  chevauche_minuit?: boolean;
  ordre?: number;
}

function normaliserFamillePoste(brut: ChargePosteTravailJournal): PosteFamilleJournal {
  if (
    brut.poste_journal === "JOURNEE" ||
    brut.poste_journal === "MATIN" ||
    brut.poste_journal === "SOIR" ||
    brut.poste_journal === "NUIT"
  ) {
    return brut.poste_journal;
  }
  const code = (brut.code || "").trim().toUpperCase();
  if (code === "MATIN") return "MATIN";
  if (code === "SOIR" || code === "APRES_MIDI") return "SOIR";
  if (code === "NUIT" || code === "CONTINU_NUIT") return "NUIT";
  if (code === "JOUR" || code === "JOURNEE" || code === "CONTINU_JOUR") return "JOURNEE";
  const chevauche = Boolean(brut.chevauche_minuit) || brut.fin < brut.debut;
  if (chevauche || brut.debut >= "20:00" || brut.debut < "04:00") return "NUIT";
  if (brut.debut >= "13:00") return "SOIR";
  if (brut.fin <= "15:00") return "MATIN";
  return "JOURNEE";
}

function versPostesTravailJournal(
  liste?: ChargePosteTravailJournal[],
): NonNullable<PreparationSaisie["postesTravail"]> {
  return (liste ?? []).map((p, idx) => ({
    code: normaliserCodePoste(p.code),
    posteJournal: normaliserFamillePoste(p),
    libelle: (p.libelle || "").trim(),
    debut: p.debut,
    fin: p.fin,
    chevaucheMinuit: Boolean(p.chevauche_minuit) || p.fin < p.debut,
    ordre: p.ordre ?? idx,
  }));
}

interface ChargePreparation {
  aujourdhui: string;
  est_jour_ouvre: boolean;
  poste?: PosteJournal;
  poste_libelle?: string;
  poste_famille?: PosteFamilleJournal;
  regime_rotation?: string;
  postes_travail?: ChargePosteTravailJournal[];
  horaires_defaut?: {
    heure_debut?: string;
    heure_fin?: string;
  } | null;
  jours_saisissables: string[];
  /** Le premier jour qui attend un rapport (début du chantier ou enregistrement). */
  premier_jour?: string;
  meteo_suggeree: {
    matin: Meteo;
    apres_midi: Meteo;
    conditions: ConditionsTravail;
    source_auto: boolean;
  } | null;
  previsions_veille: ChargePrevision[];
  passation_entrante?: {
    texte: string;
    poste: PosteJournal;
    poste_libelle?: string;
    poste_famille?: PosteFamilleJournal;
    date: string;
    auteur: string;
  } | null;
  conflits_equipes?: ChargeConflitEquipe[];
  peut_arbitrer_conflits?: boolean;
  verrou_etudes?: {
    est_marche_public: boolean;
    bloque_global: boolean;
    elements_bloques_ids?: string[];
    dossiers_bloquants?: {
      id: string;
      reference: string;
      titre: string;
      statut: string;
      etape_courante: string;
      portee_verrou: "GLOBALE" | "CIBLEE";
      elements_bloques_ids?: string[];
    }[];
    demarre_sous_derogation: boolean;
  };
  blocages_ouverts: {
    id: string;
    titre: string;
    severite: string;
    statut: string;
    element_id: string | null;
    element_libelle: string | null;
    ouvert_le: string;
  }[];
  projet: {
    id: string;
    nom: string;
    reference: string;
    redacteur_nom?: string;
    chef_chantier_nom?: string;
  };
  lots: ChargeLot[];
  sections: SectionSaisie[];
  activites: {
    activite_id: string;
    lot_id: string;
    mode_mesure: ModeMesureFeuille;
    code: string;
    libelle: string;
    chemin_libelle: string;
    unite: ActivitePreparee["unite"];
    quantite_prevue: number;
    cumul_veille: number;
    pourcentage_veille: number;
    avancement_theorique: number;
    equipes_affectees: string[];
    attendue_ce_jour: boolean;
    postes_autorises?: string[];
    postes_autorises_libelles?: string[];
    correspond_au_poste?: boolean;
    date_debut?: string | null;
    date_fin?: string | null;
  }[];
  materiaux: {
    materiau_id: string;
    code?: string;
    designation: string;
    categorie?: string;
    unite: string;
    stock_debut: number;
    stock_en_attente_reception?: number;
    en_attente_validation_reception?: boolean;
    seuil_alerte: number;
  }[];
  catalogue_articles?: {
    materiau_id: string;
    code?: string;
    designation: string;
    categorie?: string;
    unite: string;
    stock_debut: number;
    stock_en_attente_reception?: number;
    en_attente_validation_reception?: boolean;
    seuil_alerte: number;
  }[];
  equipements_parc?: {
    equipement_id: string;
    code: string;
    designation: string;
    type_equipement: string;
    categorie?: string;
    propriete: ProprieteEquipement;
    statut: string;
    projet_actuel_id?: string | null;
    projet_actuel_nom?: string;
    est_affecte_ici: boolean;
  }[];
  reprises: {
    equipements: {
      equipement_id?: string | null;
      hors_parc?: boolean;
      designation: string;
      reference: string;
      propriete: ProprieteEquipement | "";
      operateur: string;
      usage?: string;
    }[];
    equipes?: { equipe_id: string; presents: string[] }[];
  };
  equipes?: {
    equipe_id: string;
    nom: string;
    nature?: string;
    entreprise?: string;
    corps_etat?: string;
    activites: string[];
    presence: boolean;
    attendue: boolean;
    qualite: boolean;
    en_jour_off?: boolean;
    correspond_au_poste?: boolean;
    poste_travail?: string;
    poste_travail_libelle?: string;
    heure_debut?: string;
    heure_fin?: string;
    chevauche_minuit?: boolean;
    membres: { personne_id: string; nom: string; fonction: string; fonction_libelle?: string; est_chef: boolean }[];
  }[];
  rapport: ChargeRapportExistant | null;
}

function versChargeSaisie(saisie: SaisieRapport): ChargeSaisie {
  return {
    projet_id: saisie.projetId,
    date: saisie.date,
    poste: saisie.poste,
    heure_debut: saisie.heureDebut,
    heure_fin: saisie.heureFin,
    arret: saisie.arret,
    meteo: {
      matin: saisie.meteo.matin,
      apres_midi: saisie.meteo.apresMidi,
      nuit: saisie.meteo.nuit,
      conditions: saisie.meteo.conditions,
    },
    equipes: saisie.equipes.map((ligne) => ({
      equipe_id: ligne.equipeId,
      presents: ligne.presents,
      retards: ligne.retards,
      manawas_presents: ligne.manawasPresents,
      nombre_manawas: ligne.nombreManawas,
      heures: ligne.heures,
      qualite: ligne.qualite,
      observation: ligne.observation,
    })),
    journaliers: {
      actifs: saisie.journaliers.actifs,
      nombre: saisie.journaliers.nombre,
      heures: saisie.journaliers.heures,
      corps_etat: saisie.journaliers.corpsEtat,
      observation: saisie.journaliers.observation,
    },
    lots_travailles: saisie.lotsTravailles.map((point) => ({
      lot_id: point.lotId,
      observation: point.observation,
    })),
    activites: saisie.activites.map((ligne) => ({
      activite_id: ligne.activiteId,
      equipe_ids: ligne.equipeIds,
      journaliers_affectes: ligne.journaliersAffectes,
      quantite_jour: ligne.quantiteJour,
      pourcentage_jour: ligne.pourcentageJour,
      jalon_atteint: ligne.jalonAtteint,
      localisation: ligne.localisation,
      observation: ligne.observation,
    })),
    materiaux: saisie.materiaux.map((ligne) => ({
      article_id: ligne.articleId || null,
      designation: ligne.designation,
      quantite_consommee: ligne.quantite,
      unite: ligne.unite,
    })),
    livraisons: saisie.livraisons.map((ligne) => ({
      fournisseur: ligne.fournisseur,
      designation: ligne.designation,
      quantite: ligne.quantite,
      unite: ligne.unite,
      bon_livraison: ligne.bonLivraison,
      heure: ligne.heure,
      conformite: ligne.conformite,
      observation: ligne.observation,
    })),
    besoins: saisie.besoins.map((besoin) => ({
      nature: besoin.nature,
      article_id: besoin.articleId || null,
      designation: besoin.designation,
      quantite: besoin.quantite,
      unite: besoin.unite,
      observation: besoin.observation,
    })),
    equipements: saisie.equipements.map((ligne) => ({
      cle: ligne.cle,
      equipement_id: ligne.horsParc ? null : (ligne.equipementId || null),
      hors_parc: Boolean(ligne.horsParc),
      designation: ligne.designation,
      reference: ligne.reference,
      propriete: ligne.propriete,
      heures_utilisation: ligne.heuresUtilisation,
      usage: ligne.usage,
      operateur: ligne.operateur,
      etat: ligne.etat,
      duree_arret: ligne.dureeArret,
      observation: ligne.observation,
    })),
    incidents: saisie.incidents.map((incident) => ({
      cle: incident.cle,
      nature: incident.nature,
      type: incident.type,
      heure_debut: incident.heureDebut,
      heure_fin: incident.heureFin,
      gravite: incident.gravite,
      decide_par: incident.decidePar,
      description: incident.description,
      action_entreprise: incident.action,
    })),
    blocages: saisie.blocages.map((blocage) => ({
      cle: blocage.cle,
      blocage_id: blocage.blocageId || null,
      element_id: blocage.elementId || null,
      titre: blocage.titre,
      niveau: blocage.niveau,
      nature: blocage.nature,
      description: blocage.description,
      impact: blocage.impact,
    })),
    photos: saisie.photos.map((photo) => ({
      cle: photo.cle,
      element_id: photo.elementId || null,
      fichier: photo.url,
      legende: photo.legende,
      horodatage_utc: photo.priseLe,
      latitude: photo.latitude,
      longitude: photo.longitude,
    })),
    pieces_jointes: saisie.piecesJointes.map((piece) => ({
      cle: piece.cle,
      fichier: piece.url,
      nom: piece.nom,
      type_mime: piece.type,
      taille: piece.taille,
    })),
    previsions: saisie.previsions.map((prevision) => ({
      activite_id: prevision.activiteId || null,
      equipe_id: prevision.equipeId || null,
      activite: prevision.activite,
      equipe: prevision.equipe,
      objectif: prevision.objectif,
      prerequis: prevision.prerequis,
    })),
    note_redacteur: saisie.noteRedacteur,
    passation_sortante: saisie.passationSortante,
    motif_conflit_equipes: saisie.motifConflitEquipes,
  };
}

function versSaisieDomaine(charge: ChargeSaisie): SaisieRapport {
  return {
    projetId: charge.projet_id,
    date: charge.date,
    poste: charge.poste ?? "JOURNEE",
    heureDebut: charge.heure_debut ?? "",
    heureFin: charge.heure_fin ?? "",
    arret: charge.arret ?? null,
    meteo: {
      matin: charge.meteo?.matin ?? "",
      apresMidi: charge.meteo?.apres_midi ?? "",
      nuit: charge.meteo?.nuit ?? "",
      conditions: charge.meteo?.conditions ?? "",
    },
    equipes: (charge.equipes ?? []).map((ligne) => ({
      equipeId: ligne.equipe_id,
      presents: ligne.presents ?? [],
      retards: ligne.retards ?? [],
      manawasPresents: Boolean(ligne.manawas_presents),
      nombreManawas: ligne.nombre_manawas ?? null,
      heures: ligne.heures ?? null,
      qualite: ligne.qualite ?? "",
      observation: ligne.observation ?? "",
    })),
    journaliers: versBlocJournaliers(charge.journaliers),
    lotsTravailles: (charge.lots_travailles ?? []).map((point) => ({
      lotId: point.lot_id,
      observation: point.observation ?? "",
    })),
    activites: (charge.activites ?? []).map((ligne) => ({
      activiteId: ligne.activite_id,
      equipeIds: ligne.equipe_ids ?? [],
      journaliersAffectes: Boolean(ligne.journaliers_affectes),
      quantiteJour: ligne.quantite_jour ?? null,
      pourcentageJour: ligne.pourcentage_jour ?? null,
      jalonAtteint: ligne.jalon_atteint ?? false,
      localisation: ligne.localisation ?? "",
      observation: ligne.observation ?? "",
    })),
    materiaux: (charge.materiaux ?? []).map((ligne) => ({
      articleId: ligne.article_id ?? null,
      designation: ligne.designation ?? "",
      quantite: ligne.quantite_consommee ?? null,
      unite: ligne.unite ?? "",
    })),
    livraisons: (charge.livraisons ?? []).map((ligne) => ({
      fournisseur: ligne.fournisseur ?? "",
      designation: ligne.designation ?? "",
      quantite: ligne.quantite ?? null,
      unite: ligne.unite ?? "",
      bonLivraison: ligne.bon_livraison ?? "",
      heure: ligne.heure ?? "",
      conformite: (ligne.conformite || "CONFORME") as Conformite,
      observation: ligne.observation ?? "",
    })),
    besoins: (charge.besoins ?? []).map((besoin) => ({
      nature: besoin.nature,
      articleId: besoin.article_id ?? null,
      designation: besoin.designation ?? "",
      quantite: besoin.quantite ?? null,
      unite: besoin.unite ?? "",
      observation: besoin.observation ?? "",
    })),
    equipements: (charge.equipements ?? []).map((ligne, index) => ({
      cle: ligne.cle || `eq-${index}`,
      equipementId: ligne.equipement_id ?? null,
      horsParc: Boolean(ligne.hors_parc),
      designation: ligne.designation ?? "",
      reference: ligne.reference ?? "",
      propriete: ligne.propriete ?? "",
      heuresUtilisation: ligne.heures_utilisation ?? null,
      usage: ligne.usage ?? "",
      operateur: ligne.operateur ?? "",
      etat: ligne.etat ?? "",
      dureeArret: ligne.duree_arret ?? null,
      observation: ligne.observation ?? "",
    })),
    incidents: (charge.incidents ?? []).map((incident, index) => ({
      cle: incident.cle || `inc-${index}`,
      nature: incident.nature ?? "EVENEMENT_PARTICULIER",
      type: incident.type ?? "",
      heureDebut: incident.heure_debut ?? "",
      heureFin: incident.heure_fin ?? "",
      gravite: incident.gravite ?? "",
      decidePar: normaliserDecideur(incident.decide_par),
      description: incident.description ?? "",
      action: incident.action_entreprise ?? "",
    })),
    blocages: (charge.blocages ?? []).map((blocage, index) => ({
      cle: blocage.cle || `blc-${index}`,
      blocageId: blocage.blocage_id ?? null,
      elementId: blocage.element_id ?? null,
      titre: blocage.titre ?? "",
      niveau: blocage.niveau,
      nature: blocage.nature ?? "",
      description: blocage.description ?? "",
      impact: blocage.impact ?? "",
    })),
    photos: (charge.photos ?? []).map((photo, index) => ({
      cle: photo.cle || `ph-${index}`,
      elementId: photo.element_id ?? null,
      url: photo.fichier,
      legende: photo.legende ?? "",
      priseLe: photo.horodatage_utc ?? "",
      latitude: photo.latitude ?? null,
      longitude: photo.longitude ?? null,
    })),
    piecesJointes: (charge.pieces_jointes ?? []).map((piece, index) => ({
      cle: piece.cle || `pj-${index}`,
      url: piece.fichier,
      nom: piece.nom,
      type: piece.type_mime,
      taille: piece.taille,
    })),
    previsions: (charge.previsions ?? []).map(versPrevision),
    noteRedacteur: charge.note_redacteur ?? "",
    passationSortante: charge.passation_sortante ?? "",
    motifConflitEquipes: charge.motif_conflit_equipes ?? "",
  };
}

function versRapportExistant(charge: ChargeRapportExistant): RapportExistant {
  return {
    id: charge.id,
    poste: normaliserCodePoste(charge.poste ?? charge.saisie.poste),
    posteLibelle: charge.poste_libelle,
    posteFamille: charge.poste_famille,
    statut: normaliserStatut(charge.statut),
    saisie: versSaisieDomaine(charge.saisie),
    enregistreLe: charge.enregistre_le,
    commentaireRejet: charge.commentaire_rejet,
    alertesEnvoyees: charge.alertes_envoyees ?? [],
    arbitrageConflit: versArbitrageConflit(charge.arbitrage_conflit),
  };
}

function versPreparation(charge: ChargePreparation): PreparationSaisie {
  const meteoSuggeree: MeteoSuggeree | null = charge.meteo_suggeree
    ? {
        matin: charge.meteo_suggeree.matin,
        apresMidi: charge.meteo_suggeree.apres_midi,
        conditions: charge.meteo_suggeree.conditions,
        sourceAuto: charge.meteo_suggeree.source_auto,
      }
    : null;

  const blocagesOuverts: BlocageOuvert[] = (charge.blocages_ouverts ?? []).map((b) => ({
    id: b.id,
    titre: b.titre,
    severite: b.severite,
    statut: b.statut,
    elementId: b.element_id,
    elementLibelle: b.element_libelle,
    ouvertLe: b.ouvert_le,
  }));

  return {
    aujourdhui: charge.aujourdhui,
    estJourOuvre: charge.est_jour_ouvre ?? true,
    poste: normaliserCodePoste(charge.poste),
    posteLibelle: charge.poste_libelle,
    posteFamille: charge.poste_famille,
    regimeRotation: charge.regime_rotation,
    postesTravail: versPostesTravailJournal(charge.postes_travail),
    horairesDefaut:
      charge.horaires_defaut?.heure_debut && charge.horaires_defaut?.heure_fin
        ? {
            heureDebut: charge.horaires_defaut.heure_debut,
            heureFin: charge.horaires_defaut.heure_fin,
          }
        : null,
    joursSaisissables: charge.jours_saisissables ?? [],
    premierJour: charge.premier_jour ?? null,
    meteoSuggeree,
    previsionsVeille: (charge.previsions_veille ?? []).map(versPrevision),
    passationEntrante: charge.passation_entrante
      ? {
          texte: charge.passation_entrante.texte,
          poste: normaliserCodePoste(charge.passation_entrante.poste),
          posteLibelle: charge.passation_entrante.poste_libelle,
          posteFamille: charge.passation_entrante.poste_famille,
          date: charge.passation_entrante.date,
          auteur: charge.passation_entrante.auteur,
        }
      : null,
    conflitsEquipes: (charge.conflits_equipes ?? []).map(versConflitEquipe),
    peutArbitrerConflits: Boolean(charge.peut_arbitrer_conflits),
    verrouEtudes: charge.verrou_etudes
      ? {
          estMarchePublic: Boolean(charge.verrou_etudes.est_marche_public),
          bloqueGlobal: Boolean(charge.verrou_etudes.bloque_global),
          elementsBloquesIds: charge.verrou_etudes.elements_bloques_ids ?? [],
          dossiersBloquants: (charge.verrou_etudes.dossiers_bloquants ?? []).map((d) => ({
            id: d.id,
            reference: d.reference,
            titre: d.titre,
            statut: d.statut,
            etapeCourante: d.etape_courante,
            porteeVerrou: d.portee_verrou,
            elementsBloquesIds: d.elements_bloques_ids ?? [],
          })),
          demarreSousDerogation: Boolean(charge.verrou_etudes.demarre_sous_derogation),
        }
      : undefined,
    blocagesOuverts,
    projet: {
      id: charge.projet.id,
      nom: charge.projet.nom,
      reference: charge.projet.reference,
      redacteur: charge.projet.redacteur_nom ?? charge.projet.chef_chantier_nom ?? "",
    },
    lots: charge.lots.map(versLot),
    sections: charge.sections,
    activites: charge.activites.map((activite) => ({
      activiteId: activite.activite_id,
      lotId: activite.lot_id,
      modeMesure: activite.mode_mesure ?? "QUANTITE",
      code: activite.code,
      libelle: activite.libelle,
      cheminLibelle: activite.chemin_libelle ?? activite.libelle,
      unite: activite.unite,
      quantitePrevue: activite.quantite_prevue,
      cumulVeille: activite.cumul_veille,
      pourcentageVeille: activite.pourcentage_veille ?? 0,
      avancementTheorique: activite.avancement_theorique,
      equipesAffectees: activite.equipes_affectees ?? [],
      attendueCeJour: activite.attendue_ce_jour ?? true,
      postesAutorises: activite.postes_autorises ?? [],
      postesAutorisesLibelles: activite.postes_autorises_libelles ?? [],
      correspondAuPoste: activite.correspond_au_poste !== false,
      dateDebut: activite.date_debut ?? null,
      dateFin: activite.date_fin ?? null,
    })),
    materiaux: charge.materiaux.map((materiau) => ({
      materiauId: materiau.materiau_id,
      code: materiau.code ?? "",
      designation: materiau.designation,
      categorie: materiau.categorie ?? "",
      unite: materiau.unite,
      stockDebut: materiau.stock_debut,
      stockEnAttenteReception: materiau.stock_en_attente_reception ?? 0,
      enAttenteValidationReception: Boolean(materiau.en_attente_validation_reception),
      seuilAlerte: materiau.seuil_alerte,
    })),
    catalogueArticles: (charge.catalogue_articles ?? charge.materiaux).map((materiau) => ({
      materiauId: materiau.materiau_id,
      code: materiau.code ?? "",
      designation: materiau.designation,
      categorie: materiau.categorie ?? "",
      unite: materiau.unite,
      stockDebut: materiau.stock_debut,
      stockEnAttenteReception: materiau.stock_en_attente_reception ?? 0,
      enAttenteValidationReception: Boolean(materiau.en_attente_validation_reception),
      seuilAlerte: materiau.seuil_alerte,
    })),
    equipementsParc: (charge.equipements_parc ?? []).map((eq) => ({
      equipementId: eq.equipement_id,
      code: eq.code,
      designation: eq.designation,
      typeEquipement: eq.type_equipement === "MATERIEL" ? "MATERIEL" : "ENGIN",
      categorie: eq.categorie ?? "",
      propriete: eq.propriete,
      statut: eq.statut,
      projetActuelId: eq.projet_actuel_id ?? null,
      projetActuelNom: eq.projet_actuel_nom ?? "",
      estAffecteIci: Boolean(eq.est_affecte_ici),
    })),
    reprises: {
      equipements: (charge.reprises.equipements ?? []).map((equipement) => ({
        equipementId: equipement.equipement_id ?? null,
        horsParc: Boolean(equipement.hors_parc),
        designation: equipement.designation,
        reference: equipement.reference,
        propriete: equipement.propriete,
        operateur: equipement.operateur,
        usage: equipement.usage ?? "",
      })),
      equipes: (charge.reprises.equipes ?? []).map((ligne) => ({
        equipeId: ligne.equipe_id,
        presents: ligne.presents,
      })),
    },
    equipes: (charge.equipes ?? []).map((equipe) => ({
      equipeId: equipe.equipe_id,
      nom: equipe.nom,
      nature: equipe.nature ?? "",
      entreprise: equipe.entreprise ?? "",
      corpsEtat: equipe.corps_etat ?? "",
      activites: equipe.activites,
      presence: equipe.presence,
      attendue: equipe.attendue,
      qualite: equipe.qualite,
      enJourOff: Boolean(equipe.en_jour_off),
      correspondAuPoste: equipe.correspond_au_poste !== false,
      posteTravail: equipe.poste_travail,
      posteTravailLibelle: equipe.poste_travail_libelle,
      heureDebut: equipe.heure_debut,
      heureFin: equipe.heure_fin,
      chevaucheMinuit: equipe.chevauche_minuit,
      membres: equipe.membres.map((membre) => ({
        personneId: membre.personne_id,
        nom: membre.nom,
        fonction: membre.fonction,
        fonctionLibelle: membre.fonction_libelle,
        estChef: membre.est_chef,
      })),
    })),
    rapport: charge.rapport ? versRapportExistant(charge.rapport) : null,
  };
}

interface ChargeRapportsProjet {
  aujourdhui: string;
  est_jour_ouvre?: boolean;
  regime_rotation?: string;
  postes_travail?: ChargePosteTravailJournal[];
  jours_saisissables?: string[];
  resultats: {
    id: string;
    date: string;
    poste?: PosteJournal;
    poste_libelle?: string;
    poste_famille?: PosteFamilleJournal;
    statut: StatutBrut;
    enregistre_le: string;
  }[];
}

export async function lireRapportsProjet(
  projetId: string,
  signal?: AbortSignal,
): Promise<RapportsProjet> {
  const charge = await api.lire<ChargeRapportsProjet>(
    "/chantier/rapports/",
    { auteur: "moi", projet: projetId },
    signal,
  );
  return {
    aujourdhui: charge.aujourdhui,
    estJourOuvre: charge.est_jour_ouvre ?? true,
    regimeRotation: charge.regime_rotation,
    postesTravail: versPostesTravailJournal(charge.postes_travail),
    joursSaisissables: charge.jours_saisissables ?? [],
    rapports: charge.resultats.map((rapport) => ({
      id: rapport.id,
      date: rapport.date,
      poste: normaliserCodePoste(rapport.poste),
      posteLibelle: rapport.poste_libelle,
      posteFamille: rapport.poste_famille,
      statut: normaliserStatut(rapport.statut),
      enregistreLe: rapport.enregistre_le,
    })),
  };
}

export async function preparerSaisie(
  projetId: string,
  date: string,
  poste?: PosteJournal | null,
  signal?: AbortSignal,
): Promise<PreparationSaisie> {
  const params: Record<string, string> = { projet: projetId, date };
  if (poste) params.poste = normaliserCodePoste(poste);
  return versPreparation(
    await api.lire<ChargePreparation>("/chantier/rapports/preparation/", params, signal),
  );
}

export async function verifierConflitsEquipes(donnees: {
  projetId: string;
  date: string;
  poste: PosteJournal;
  rapportId?: string | null;
  equipes: PresenceEquipeRapport[];
}): Promise<ConflitEquipeDetecte[]> {
  const charge = await api.creer<{ conflits: ChargeConflitEquipe[] }>(
    "/chantier/rapports/verifier-conflits/",
    {
      projet_id: donnees.projetId,
      date: donnees.date,
      poste: normaliserCodePoste(donnees.poste),
      ...(donnees.rapportId ? { rapport_id: donnees.rapportId } : {}),
      equipes: donnees.equipes.map((eq) => ({
        equipe_id: eq.equipeId,
        presents: eq.presents,
        manawas_presents: Boolean(eq.manawasPresents),
        ...(eq.nombreManawas !== null ? { nombre_manawas: eq.nombreManawas } : {}),
      })),
    },
  );
  return (charge.conflits ?? []).map(versConflitEquipe);
}

export async function preparerHorsLigne(
  projetId: string,
  date: string,
  poste: PosteJournal = "JOURNEE",
  signal?: AbortSignal,
): Promise<{ date: string; poste: PosteJournal; preparation: PreparationSaisie }[]> {
  const charge = await api.lire<{
    jours: (ChargePreparation & { date: string; poste?: PosteJournal })[];
  }>("/chantier/rapports/hors-ligne/", { projet: projetId, date, poste }, signal);
  return (charge.jours ?? []).map((jourPaquet) => ({
    date: jourPaquet.date,
    poste: jourPaquet.poste ?? poste,
    preparation: versPreparation(jourPaquet),
  }));
}

export async function synchroniserJournal(
  saisie: SaisieRapport,
  soumettre: boolean,
): Promise<{
  rapport: RapportExistant | null;
  soumis: boolean;
  reference: string | null;
  lignesRefusees: { section: string; detail: string }[];
  erreursSoumission: Record<string, string>;
}> {
  const charge = await api.creer<{
    rapport: ChargeRapportExistant | null;
    soumis: boolean;
    reference: string | null;
    lignes_refusees?: { section: string; detail: string }[];
    erreurs_soumission?: Record<string, string>;
  }>("/chantier/rapports/synchroniser/", {
    saisie: versChargeSaisie(saisie),
    soumettre,
  });
  return {
    rapport: charge.rapport ? versRapportExistant(charge.rapport) : null,
    soumis: Boolean(charge.soumis),
    reference: charge.reference ?? null,
    lignesRefusees: charge.lignes_refusees ?? [],
    erreursSoumission: charge.erreurs_soumission ?? {},
  };
}

export async function enregistrerBrouillon(
  id: string | null,
  saisie: SaisieRapport,
): Promise<RapportExistant> {
  const chargeSaisie = versChargeSaisie(saisie);
  if (id) {
    const charge = await api.modifier<ChargeRapportExistant>(
      `/chantier/rapports/${id}/draft/`,
      chargeSaisie,
    );
    return versRapportExistant(charge);
  }
  try {
    const charge = await api.creer<ChargeRapportExistant>("/chantier/rapports/", chargeSaisie);
    return versRapportExistant(charge);
  } catch (err) {
    // Si un brouillon a déjà été créé sur ce chantier/date/poste (autre onglet ou course
    // réseau), on récupère son identifiant et on bascule proprement en mise à jour PATCH.
    if (err instanceof ErreurApi && err.statut === 409) {
      const prep = await preparerSaisie(saisie.projetId, saisie.date, saisie.poste).catch(
        () => null,
      );
      const existant = prep?.rapport;
      if (existant && (existant.statut === "BROUILLON" || existant.statut === "REJETE")) {
        const charge = await api.modifier<ChargeRapportExistant>(
          `/chantier/rapports/${existant.id}/draft/`,
          chargeSaisie,
        );
        return versRapportExistant(charge);
      }
    }
    throw err;
  }
}

export async function soumettreRapport(
  id: string | null,
  saisie: SaisieRapport,
): Promise<{ id: string; reference: string }> {
  const brouillon = id ?? (await enregistrerBrouillon(null, saisie)).id;
  return api.creer<{ id: string; reference: string }>(
    `/chantier/rapports/${brouillon}/soumettre/`,
    versChargeSaisie(saisie),
  );
}

export async function envoyerAlerte(
  id: string,
  alerte: AlerteImmediate,
): Promise<{ envoyeeLe: string }> {
  const cle = cleAlerte(alerte);
  const charge = await api.creer<{ envoyee_le: string }>(`/chantier/rapports/${id}/alertes/`, {
    cle,
    type: alerte.type,
    description: alerte.description,
  });
  return { envoyeeLe: charge.envoyee_le };
}

/** Télécharge le PDF officiel généré côté serveur (image exacte du journal de chantier). */
export async function telechargerPdfRapport(id: string, signal?: AbortSignal): Promise<Blob> {
  return api.telecharger(`/chantier/rapports/${id}/pdf/`, undefined, signal);
}

/** Télécharge le PDF marque blanche de synthèse périodique généré côté serveur. */
export async function telechargerPdfSyntheseServeur(
  demande: { projetId: string; type: string; debut: string; fin: string },
  inline = false,
  signal?: AbortSignal,
): Promise<Blob> {
  return api.telecharger(
    "/chantier/syntheses/pdf/",
    {
      projet: demande.projetId,
      type: demande.type,
      date_debut: demande.debut,
      date_fin: demande.fin,
      ...(inline ? { inline: 1 } : {}),
    },
    signal,
  );
}
