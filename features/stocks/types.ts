export interface Personne {
  id: string;
  nom: string;
}

export interface ArticleCatalogue {
  id: string;
  code: string;
  designation: string;
  categorie: string;
  famille: string;
  unite: string;
  uniteCode: string;
  seuilDefaut: number;
  description: string;
  actif: boolean;
  prixUnitaireIndicatifCentimes?: number | null;
}

export interface ArticleFournisseurStock {
  id: string;
  tiersId: string;
  tiersNom: string;
  articleId: string;
  referenceFournisseur: string;
  delaiLivraisonJours: number | null;
  estPrefere: boolean;
  prixIndicatifCentimes?: number | null;
}

export interface TrancheValorisation {
  quantite: number;
  coutUnitaireCentimes: number;
  valorisationCentimes: number;
}

export interface SoldeChantier {
  projetId: string;
  projetNom: string;
  articleId: string;
  quantite: number;
  seuilMinimum: number;
  seuilCritique: number | null;
  seuilPersonnalise: boolean;
  enAlerte: boolean;
  enRupture: boolean;
  coutUnitaireCentimes?: number | null;
  valorisationCentimes?: number | null;
  tranchesValorisation?: TrancheValorisation[];
}

export interface RupturePrevisionnelle {
  id: string;
  projetId: string;
  projetNom: string;
  elementId: string;
  elementLibelle: string;
  dateDebutTache: string | null;
  articleId: string;
  articleCode: string;
  articleLibelle: string;
  unite: string;
  quantitePrevue: number;
  quantiteDisponible: number;
  quantiteManquante: number;
  delaiLivraisonJours: number | null;
  critique: boolean;
  fournisseurSuggereId: string | null;
  fournisseurSuggereNom: string;
  prixIndicatifCentimes?: number | null;
}

export interface DonneesPrerempliesDemande {
  projetId: string;
  articleId: string;
  quantite?: number;
  dateSouhaitee?: string;
  observation?: string;
  fournisseurSuggereNom?: string;
  articleFallback?: ArticleCatalogue;
}

export type StatutDemande =
  | "EN_ATTENTE"
  | "COMMANDEE_PARTIELLEMENT"
  | "COMMANDEE"
  | "SOLDEE"
  | "ANNULEE";

export interface LigneDemande {
  articleId: string;
  quantiteDemandee: number;
  quantiteCommandee: number;
}

export interface Motive {
  motif: string;
  par: Personne | null;
  le: string;
}

export interface DemandeAppro {
  id: string;
  reference: string;
  projetId: string;
  projetNom: string;
  emetteur: Personne | null;
  emiseLe: string;
  dateSouhaitee: string;
  observation: string;
  statut: StatutDemande;
  lignes: LigneDemande[];
  annulation: Motive | null;
}

export type StatutCommande =
  | "EMIS"
  | "EN_ATTENTE_LIVRAISON"
  | "RECU_PARTIELLEMENT"
  | "LIVRE"
  | "ANNULE";

export interface LigneCommande {
  id: string;
  articleId: string;
  quantiteCommandee: number;
  quantiteLivree: number;
  prixUnitaireCentimes?: number | null;
}

export interface BonCommande {
  id: string;
  reference: string;
  origine: "STANDARD" | "COMMANDE_DIRECTE";
  demandeId: string | null;
  demandeReference: string | null;
  projetId: string;
  projetNom: string;
  fournisseurId: string | null;
  fournisseurNom: string;
  emetteur: Personne | null;
  emisLe: string;
  dateLivraisonPrevue: string;
  statut: StatutCommande;
  observation: string;
  lignes: LigneCommande[];
  receptionsIds: string[];
  cloture: (Motive & { demandeResiduelle: string | null }) | null;
  annulation: Motive | null;
  montantTotalCentimes?: number | null;
}

export type StatutReception =
  | "EN_ATTENTE_VALIDATION_CT"
  | "EN_ATTENTE_VALIDATION_CP"
  | "VALIDE_WORKFLOW"
  | "VALIDE_AVEC_JUSTIFICATIF"
  | "REJETE";

export interface LigneReception {
  articleId: string;
  quantiteAttendue: number;
  quantiteRecue: number;
  quantiteValidee: number;
  conforme: boolean;
  motif: string;
  surplus: boolean;
}

export interface ValidationPiece {
  par: Personne | null;
  le: string;
  commentaire: string;
}

export interface JustificatifReception {
  nom: string;
  url: string | null;
  hash: string;
}

export interface ReceptionChantier {
  id: string;
  reference: string;
  numeroBrv: string | null;
  bonCommandeId: string;
  bonCommandeReference: string;
  projetId: string;
  projetNom: string;
  fournisseurNom: string;
  estEquipement: boolean;
  magasinier: Personne | null;
  recueLe: string;
  statut: StatutReception;
  workflowValide: boolean;
  justificatifPresent: boolean;
  observation: string;
  photos: { nom?: string; url: string }[];
  justificatif: JustificatifReception | null;
  validationCT: ValidationPiece | null;
  validationCP: ValidationPiece | null;
  rejet: Motive | null;
  lignes: LigneReception[];
}

export type StatutControleAchatDirect =
  | "NON_REQUIS"
  | "A_CONTROLER"
  | "CONTROLE_OK"
  | "REJETE";

export interface AchatDirectTerrain {
  id: string;
  reference: string;
  projetId: string;
  projetNom: string;
  articleId: string;
  fournisseurId: string | null;
  fournisseurNom: string;
  quantite: number;
  dateAchat: string;
  acheteur: Personne | null;
  observation: string;
  justificatifUrl: string | null;
  hashSha256: string;
  statutControle: StatutControleAchatDirect;
  controlePar: Personne | null;
  dateControle: string | null;
  commentaireControle: string;
  prixUnitaireCentimes?: number | null;
  montantTotalCentimes?: number | null;
}

export type StatutTransfert = "EN_TRANSIT" | "RECU" | "ANNULE";

export interface TransfertStock {
  id: string;
  reference: string;
  projetSourceId: string;
  projetSourceNom: string;
  projetDestinationId: string;
  projetDestinationNom: string;
  articleId: string;
  quantiteExpediee: number;
  quantiteRecue: number | null;
  statut: StatutTransfert;
  expediePar: Personne | null;
  dateExpedition: string;
  motif: string;
  recuPar: Personne | null;
  dateReception: string | null;
  motifEcart: string;
  enTransit: boolean;
}

export interface MouvementStock {
  id: string;
  horodatage: string;
  projetId: string;
  projetNom: string;
  articleId: string;
  type: "ENTREE" | "SORTIE" | "TRANSFERT" | "INVENTAIRE";
  source: string;
  quantite: number;
  reference: string;
  auteur: Personne | null;
  motif: string;
  projetDestinationId: string | null;
  parentId: string | null;
  coutUnitaireCentimes?: number | null;
}

export type StatutInventaire = "BROUILLON" | "VALIDE" | "ANNULE";

export interface LigneInventaire {
  articleId: string;
  stockTheorique: number;
  stockCompte: number;
  ecart: number;
  ecartPct: number;
  statut: "CONFORME" | "ECART_ACCEPTABLE" | "DEPASSEMENT_SEUIL";
  commentaire: string;
}

export interface SessionInventaire {
  id: string;
  reference: string;
  projetId: string;
  projetNom: string;
  magasinier: Personne | null;
  ouverteLe: string;
  statut: StatutInventaire;
  aDepassementSeuil: boolean;
  commentaire: string;
  lignes: LigneInventaire[];
  validation: ValidationPiece | null;
}

export interface DonneesStock {
  luLe: string;
  peutVoirMontants: boolean;
  reglages: {
    modeEquipeReduite: boolean;
    seuilAchatDirectCentimes?: number;
  };
  articles: ArticleCatalogue[];
  articlesFournisseurs: ArticleFournisseurStock[];
  soldes: SoldeChantier[];
  ruptures: RupturePrevisionnelle[];
  demandes: DemandeAppro[];
  commandes: BonCommande[];
  receptions: ReceptionChantier[];
  achatsDirects: AchatDirectTerrain[];
  transferts: TransfertStock[];
  mouvements: MouvementStock[];
  inventaires: SessionInventaire[];
}

export type OngletStock =
  | "afaire"
  | "stock"
  | "appros"
  | "receptions"
  | "catalogue";

export interface SaisieArticle {
  code: string;
  designation: string;
  categorie: string;
  famille: string;
  uniteMesure: string;
  seuilDefaut: number;
  description?: string;
  prixUnitaireIndicatifCentimes?: number | null;
}

export interface SaisieDemande {
  projetId: string;
  dateSouhaitee?: string;
  observation: string;
  lignes: { articleId: string; quantite: number }[];
}

export interface SaisieCommande {
  demandeId: string | null;
  projetId: string;
  fournisseurId: string;
  dateLivraisonPrevue?: string;
  observation?: string;
  transmettre: boolean;
  lignes: { articleId: string; quantite: number; prixUnitaireCentimes?: number | null }[];
}

export interface SaisieReception {
  bonCommandeId: string;
  toutConforme: boolean;
  observation: string;
  justificatif: File | null;
  photos: { nom: string; url: string }[];
  lignes: {
    articleId: string;
    quantiteRecue: number;
    conforme: boolean;
    motif: string;
  }[];
}

export interface SaisieAchatDirect {
  projetId: string;
  articleId: string;
  fournisseurId?: string | null;
  fournisseurNomLibre?: string;
  quantite: number;
  prixUnitaireCentimes?: number | null;
  montantTotalCentimes?: number | null;
  dateAchat?: string;
  observation?: string;
  fichierJustificatif: File;
}

export interface SaisieStockInitial {
  projetId: string;
  articleId: string;
  quantite: number;
  coutUnitaireCentimes?: number | null;
  motif: string;
}

export interface SaisieSortieManuelle {
  projetId: string;
  articleId: string;
  quantite: number;
  motif: string;
}

export interface SaisieTransfert {
  projetSourceId: string;
  projetDestinationId: string;
  articleId: string;
  quantiteExpediee: number;
  motif: string;
  fichierBonExpedition?: File | null;
}
