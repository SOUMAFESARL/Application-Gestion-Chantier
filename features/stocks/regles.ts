import { fonctionsSurProjet, peutCode, peutVoirMontants } from "@/features/habilitations/regles";
import type { Droits } from "@/features/habilitations/types";
import type { Projet } from "@/features/projets/types";

import type {
  ArticleCatalogue,
  ArticleFournisseurStock,
  BonCommande,
  DemandeAppro,
  DonneesPrerempliesDemande,
  DonneesStock,
  OngletStock,
  ReceptionChantier,
  RupturePrevisionnelle,
  SoldeChantier,
} from "./types";

export const PHOTOS_MAX = 5;
export const LONGUEUR_MIN_MOTIF = 10;

export const ONGLETS_STOCK: readonly OngletStock[] = [
  "afaire",
  "stock",
  "appros",
  "receptions",
  "catalogue",
];

export interface GestesStock {
  voirStock: boolean;
  voirDemandes: boolean;
  emettreDemande: boolean;
  modifierDemande: boolean;
  annulerDemande: boolean;
  emettreCommande: boolean;
  cloturerCommande: boolean;
  saisirReception: boolean;
  deposerJustificatif: boolean;
  validerCT: boolean;
  validerCP: boolean;
  saisirAchatDirect: boolean;
  controlerAchatDirect: boolean;
  saisirStockInitial: boolean;
  mouvementManuel: boolean;
  transfertInterChantiers: boolean;
  confirmerTransfert: boolean;
  realiserInventaire: boolean;
  validerInventaire: boolean;
  reglerSeuil: boolean;
  gererReferentiel: boolean;
  voirMontants: boolean;
}

export const AUCUN_GESTE: GestesStock = {
  voirStock: false,
  voirDemandes: false,
  emettreDemande: false,
  modifierDemande: false,
  annulerDemande: false,
  emettreCommande: false,
  cloturerCommande: false,
  saisirReception: false,
  deposerJustificatif: false,
  validerCT: false,
  validerCP: false,
  saisirAchatDirect: false,
  controlerAchatDirect: false,
  saisirStockInitial: false,
  mouvementManuel: false,
  transfertInterChantiers: false,
  confirmerTransfert: false,
  realiserInventaire: false,
  validerInventaire: false,
  reglerSeuil: false,
  gererReferentiel: false,
  voirMontants: false,
};

function gestesGlobaux(droits: Droits | null): GestesStock {
  if (!droits) return AUCUN_GESTE;
  return {
    voirStock:
      peutCode(droits, "stock.lire") ||
      peutCode(droits, "stock.da_lire") ||
      peutCode(droits, "stock.bc_lire"),
    voirDemandes:
      peutCode(droits, "stock.lire") ||
      peutCode(droits, "stock.da_lire") ||
      peutCode(droits, "stock.da_creer") ||
      peutCode(droits, "stock.bc_emettre"),
    emettreDemande: peutCode(droits, "stock.da_creer"),
    modifierDemande: peutCode(droits, "stock.da_modifier"),
    annulerDemande:
      peutCode(droits, "stock.bc_emettre") || peutCode(droits, "stock.da_modifier"),
    emettreCommande: peutCode(droits, "stock.bc_emettre"),
    cloturerCommande: peutCode(droits, "stock.bc_cloturer"),
    saisirReception: peutCode(droits, "stock.reception_saisir"),
    deposerJustificatif: peutCode(droits, "stock.justificatif_uploader"),
    validerCT: peutCode(droits, "stock.brv_valider_ct"),
    validerCP: peutCode(droits, "stock.brv_valider_cp"),
    saisirAchatDirect:
      peutCode(droits, "stock.reception_saisir") ||
      peutCode(droits, "stock.mouvement_manuel_creer"),
    controlerAchatDirect:
      peutCode(droits, "stock.brv_valider_cp") || peutCode(droits, "stock.bc_emettre"),
    saisirStockInitial:
      peutCode(droits, "stock.inventaire_valider") ||
      peutCode(droits, "stock.mouvement_manuel_creer"),
    mouvementManuel: peutCode(droits, "stock.mouvement_manuel_creer"),
    transfertInterChantiers: peutCode(droits, "stock.transfert_inter_chantiers"),
    confirmerTransfert:
      peutCode(droits, "stock.reception_saisir") ||
      peutCode(droits, "stock.transfert_inter_chantiers"),
    realiserInventaire: peutCode(droits, "stock.inventaire_realiser"),
    validerInventaire: peutCode(droits, "stock.inventaire_valider"),
    reglerSeuil:
      peutCode(droits, "stock.reception_saisir") ||
      peutCode(droits, "stock.inventaire_valider") ||
      peutCode(droits, "stock.bc_emettre"),
    gererReferentiel:
      peutCode(droits, "stock.bc_emettre") ||
      peutCode(droits, "stock.inventaire_valider") ||
      peutCode(droits, "stock.reception_saisir"),
    voirMontants: peutVoirMontants(droits),
  };
}

export function gestesStock(droits: Droits | null, projet: Projet): GestesStock {
  if (!droits) return AUCUN_GESTE;
  const aAcces = droits.estDirection || fonctionsSurProjet(projet, droits).length > 0;
  if (!aAcces) return AUCUN_GESTE;
  return gestesGlobaux(droits);
}

export function gestesCumules(droits: Droits | null, projets: readonly Projet[]): GestesStock {
  if (!droits) return AUCUN_GESTE;
  const cumul = { ...AUCUN_GESTE };
  const globaux = gestesGlobaux(droits);
  cumul.voirDemandes = globaux.voirDemandes;
  cumul.gererReferentiel = globaux.gererReferentiel;
  cumul.voirMontants = globaux.voirMontants;
  for (const projet of projets) {
    const g = gestesStock(droits, projet);
    for (const k of Object.keys(cumul) as (keyof GestesStock)[]) {
      cumul[k] ||= g[k];
    }
  }
  return cumul;
}

export function indexer<T extends { id: string }>(liste: readonly T[]): Map<string, T> {
  return new Map(liste.map((item) => [item.id, item]));
}

export function normaliserTexteStock(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function correspondRechercheStock(
  recherche: string,
  ...champs: (string | null | undefined)[]
): boolean {
  const terme = normaliserTexteStock(recherche);
  if (!terme) return true;
  return champs.some((c) => c && normaliserTexteStock(c).includes(terme));
}

export function restreindreStock(donnees: DonneesStock, projetsIds: Set<string>): DonneesStock {
  return {
    ...donnees,
    soldes: donnees.soldes.filter((s) => projetsIds.has(s.projetId)),
    ruptures: donnees.ruptures.filter((r) => projetsIds.has(r.projetId)),
    demandes: donnees.demandes.filter((d) => projetsIds.has(d.projetId)),
    commandes: donnees.commandes.filter((c) => projetsIds.has(c.projetId)),
    receptions: donnees.receptions.filter((r) => projetsIds.has(r.projetId)),
    achatsDirects: donnees.achatsDirects.filter((a) => projetsIds.has(a.projetId)),
    transferts: donnees.transferts.filter(
      (t) => projetsIds.has(t.projetSourceId) || projetsIds.has(t.projetDestinationId),
    ),
    mouvements: donnees.mouvements.filter((m) => projetsIds.has(m.projetId)),
    inventaires: donnees.inventaires.filter((i) => projetsIds.has(i.projetId)),
  };
}

export function filtrerStockParProjet(donnees: DonneesStock, projetId: string): DonneesStock {
  if (!projetId) return donnees;
  return {
    ...donnees,
    soldes: donnees.soldes.filter((s) => s.projetId === projetId),
    ruptures: donnees.ruptures.filter((r) => r.projetId === projetId),
    demandes: donnees.demandes.filter((d) => d.projetId === projetId),
    commandes: donnees.commandes.filter((c) => c.projetId === projetId),
    receptions: donnees.receptions.filter((r) => r.projetId === projetId),
    achatsDirects: donnees.achatsDirects.filter((a) => a.projetId === projetId),
    transferts: donnees.transferts.filter(
      (t) => t.projetSourceId === projetId || t.projetDestinationId === projetId,
    ),
    mouvements: donnees.mouvements.filter((m) => m.projetId === projetId),
    inventaires: donnees.inventaires.filter((i) => i.projetId === projetId),
  };
}

export function demandeModifiable(d: DemandeAppro): boolean {
  return d.statut === "EN_ATTENTE";
}

export function demandeACommander(d: DemandeAppro): boolean {
  return d.statut === "EN_ATTENTE" || d.statut === "COMMANDEE_PARTIELLEMENT";
}

export function commandeTransmissible(c: BonCommande): boolean {
  return c.statut === "EMIS";
}

export function commandeReceptionnable(c: BonCommande): boolean {
  return c.statut === "EN_ATTENTE_LIVRAISON" || c.statut === "RECU_PARTIELLEMENT";
}

export function commandeCloturable(c: BonCommande): boolean {
  return c.statut === "RECU_PARTIELLEMENT";
}

export function etapeAttendueReception(r: ReceptionChantier): "CT" | "CP" | null {
  if (r.statut === "EN_ATTENTE_VALIDATION_CT") return "CT";
  if (r.statut === "EN_ATTENTE_VALIDATION_CP") return "CP";
  return null;
}

export function resteALivrerCommande(
  bc: BonCommande,
  receptions: readonly ReceptionChantier[],
): Map<string, number> {
  const validees = new Map<string, number>();
  for (const r of receptions) {
    if (r.bonCommandeId !== bc.id || !r.workflowValide || !r.justificatifPresent) continue;
    for (const l of r.lignes) {
      validees.set(l.articleId, (validees.get(l.articleId) ?? 0) + l.quantiteValidee);
    }
  }
  const restes = new Map<string, number>();
  for (const lb of bc.lignes) {
    restes.set(lb.articleId, Math.max(0, lb.quantiteCommandee - (validees.get(lb.articleId) ?? 0)));
  }
  return restes;
}

export type TypeTacheStock =
  | "RUPTURE_PREVISIONNELLE"
  | "COMMANDER"
  | "TRANSMETTRE"
  | "RECEPTIONNER"
  | "VALIDER_CT"
  | "VALIDER_CP"
  | "DEPOSER_BL"
  | "CONTROLER_ACHAT_DIRECT"
  | "CONFIRMER_TRANSFERT"
  | "VALIDER_INVENTAIRE"
  | "TERMINER_INVENTAIRE";

export interface TacheStock {
  id: string;
  type: TypeTacheStock;
  projetId: string;
  projetNom: string;
  objet: string;
  detail: string;
  cibleId: string;
  articleId?: string;
  onglet: OngletStock;
  urgente: boolean;
}

export function tachesStock(
  donnees: DonneesStock,
  droits: Droits | null,
  projets: readonly Projet[],
): TacheStock[] {
  const taches: TacheStock[] = [];
  const parProjet = new Map(projets.map((p) => [p.id, gestesStock(droits, p)]));

  for (const r of donnees.ruptures) {
    const g = parProjet.get(r.projetId);
    if (!g) continue;
    taches.push({
      id: `rup-${r.id}`,
      type: "RUPTURE_PREVISIONNELLE",
      projetId: r.projetId,
      projetNom: r.projetNom,
      objet: `${r.articleCode} - ${r.articleLibelle}`,
      detail: r.elementLibelle,
      cibleId: r.id,
      articleId: r.articleId,
      onglet: "afaire",
      urgente: r.critique,
    });
  }

  for (const ad of donnees.achatsDirects) {
    const g = parProjet.get(ad.projetId);
    if (g?.controlerAchatDirect && ad.statutControle === "A_CONTROLER") {
      taches.push({
        id: `ad-${ad.id}`,
        type: "CONTROLER_ACHAT_DIRECT",
        projetId: ad.projetId,
        projetNom: ad.projetNom,
        objet: ad.reference,
        detail: ad.fournisseurNom || ad.observation,
        cibleId: ad.id,
        onglet: "receptions",
        urgente: true,
      });
    }
  }

  for (const tr of donnees.transferts) {
    const gDst = parProjet.get(tr.projetDestinationId);
    if (gDst?.confirmerTransfert && tr.enTransit) {
      taches.push({
        id: `tr-${tr.id}`,
        type: "CONFIRMER_TRANSFERT",
        projetId: tr.projetDestinationId,
        projetNom: tr.projetDestinationNom,
        objet: tr.reference,
        detail: tr.projetSourceNom,
        cibleId: tr.id,
        onglet: "receptions",
        urgente: false,
      });
    }
  }

  for (const d of donnees.demandes) {
    const g = parProjet.get(d.projetId);
    if (g?.emettreCommande && demandeACommander(d)) {
      taches.push({
        id: `da-${d.id}`,
        type: "COMMANDER",
        projetId: d.projetId,
        projetNom: d.projetNom,
        objet: d.reference,
        detail: d.dateSouhaitee,
        cibleId: d.id,
        onglet: "appros",
        urgente: Boolean(d.dateSouhaitee && d.dateSouhaitee <= donnees.luLe.slice(0, 10)),
      });
    }
  }

  for (const bc of donnees.commandes) {
    const g = parProjet.get(bc.projetId);
    if (!g) continue;
    if (g.emettreCommande && commandeTransmissible(bc)) {
      taches.push({
        id: `bc-tr-${bc.id}`,
        type: "TRANSMETTRE",
        projetId: bc.projetId,
        projetNom: bc.projetNom,
        objet: bc.reference,
        detail: bc.fournisseurNom,
        cibleId: bc.id,
        onglet: "appros",
        urgente: false,
      });
    }
    if (g.saisirReception && commandeReceptionnable(bc)) {
      taches.push({
        id: `bc-rec-${bc.id}`,
        type: "RECEPTIONNER",
        projetId: bc.projetId,
        projetNom: bc.projetNom,
        objet: bc.reference,
        detail: bc.fournisseurNom,
        cibleId: bc.id,
        onglet: "appros",
        urgente: Boolean(
          bc.dateLivraisonPrevue && bc.dateLivraisonPrevue <= donnees.luLe.slice(0, 10),
        ),
      });
    }
  }

  for (const rec of donnees.receptions) {
    const g = parProjet.get(rec.projetId);
    if (!g) continue;
    const etape = etapeAttendueReception(rec);
    if (etape === "CT" && g.validerCT) {
      taches.push({
        id: `rec-ct-${rec.id}`,
        type: "VALIDER_CT",
        projetId: rec.projetId,
        projetNom: rec.projetNom,
        objet: rec.reference,
        detail: rec.bonCommandeReference,
        cibleId: rec.id,
        onglet: "receptions",
        urgente: true,
      });
    } else if (etape === "CP" && g.validerCP) {
      taches.push({
        id: `rec-cp-${rec.id}`,
        type: "VALIDER_CP",
        projetId: rec.projetId,
        projetNom: rec.projetNom,
        objet: rec.reference,
        detail: rec.bonCommandeReference,
        cibleId: rec.id,
        onglet: "receptions",
        urgente: true,
      });
    }
    if (!rec.justificatifPresent && rec.statut !== "REJETE" && g.deposerJustificatif) {
      taches.push({
        id: `rec-bl-${rec.id}`,
        type: "DEPOSER_BL",
        projetId: rec.projetId,
        projetNom: rec.projetNom,
        objet: rec.reference,
        detail: rec.bonCommandeReference,
        cibleId: rec.id,
        onglet: "receptions",
        urgente: false,
      });
    }
  }

  for (const inv of donnees.inventaires) {
    const g = parProjet.get(inv.projetId);
    if (!g || inv.statut !== "BROUILLON") continue;
    if (g.validerInventaire) {
      taches.push({
        id: `inv-val-${inv.id}`,
        type: "VALIDER_INVENTAIRE",
        projetId: inv.projetId,
        projetNom: inv.projetNom,
        objet: inv.reference,
        detail: inv.ouverteLe,
        cibleId: inv.id,
        onglet: "stock",
        urgente: inv.aDepassementSeuil,
      });
    } else if (g.realiserInventaire) {
      taches.push({
        id: `inv-fin-${inv.id}`,
        type: "TERMINER_INVENTAIRE",
        projetId: inv.projetId,
        projetNom: inv.projetNom,
        objet: inv.reference,
        detail: inv.ouverteLe,
        cibleId: inv.id,
        onglet: "stock",
        urgente: false,
      });
    }
  }

  return taches.sort((a, b) => Number(b.urgente) - Number(a.urgente));
}

export interface KpisStock {
  articlesSuivis: number;
  alertesEtRuptures: number;
  actionsEnAttente: number;
  valeurTotaleCentimes?: number;
}

export function calculerKpisStock(
  donnees: DonneesStock,
  taches: readonly TacheStock[],
): KpisStock {
  const kpis: KpisStock = {
    articlesSuivis: donnees.soldes.length,
    alertesEtRuptures:
      donnees.soldes.filter((s) => s.enAlerte || s.enRupture).length + donnees.ruptures.length,
    actionsEnAttente: taches.length,
  };
  if (donnees.peutVoirMontants) {
    kpis.valeurTotaleCentimes = donnees.soldes.reduce(
      (acc, s) => acc + (s.valorisationCentimes ?? 0),
      0,
    );
  }
  return kpis;
}

export function consommablesDuChantier(
  donnees: DonneesStock,
  projetId: string,
): { articleId: string; code: string; designation: string; unite: string; quantite: number }[] {
  const articlesParId = indexer(donnees.articles);
  return donnees.soldes
    .filter((s: SoldeChantier) => s.projetId === projetId && s.quantite > 0)
    .map((s) => {
      const art = articlesParId.get(s.articleId);
      return {
        articleId: s.articleId,
        code: art?.code ?? "",
        designation: art?.designation ?? "",
        unite: art?.unite ?? "",
        quantite: s.quantite,
      };
    });
}

export type SourcePrixSuggere = "fournisseur" | "catalogue";

export interface PrixSuggereArticle {
  centimes: number;
  source: SourcePrixSuggere;
}

export function centimesEnFcfaSaisie(centimes: number): string {
  return String(Math.round(centimes / 100));
}

export function resoudrePrixSuggereArticle(
  article: ArticleCatalogue | undefined,
  articlesFournisseurs: readonly ArticleFournisseurStock[],
  fournisseurId?: string,
): PrixSuggereArticle | null {
  if (!article) return null;
  if (fournisseurId) {
    const liaison = articlesFournisseurs.find(
      (af) =>
        af.articleId === article.id &&
        af.tiersId === fournisseurId &&
        af.prixIndicatifCentimes != null,
    );
    if (liaison?.prixIndicatifCentimes != null) {
      return { centimes: liaison.prixIndicatifCentimes, source: "fournisseur" };
    }
  }
  if (article.prixUnitaireIndicatifCentimes != null) {
    return { centimes: article.prixUnitaireIndicatifCentimes, source: "catalogue" };
  }
  return null;
}

export function construirePrixSuggeresArticles(
  articles: readonly ArticleCatalogue[],
  articlesFournisseurs: readonly ArticleFournisseurStock[],
  fournisseurId?: string,
): Map<string, PrixSuggereArticle> {
  const carte = new Map<string, PrixSuggereArticle>();
  for (const art of articles) {
    const sugg = resoudrePrixSuggereArticle(art, articlesFournisseurs, fournisseurId);
    if (sugg) carte.set(art.id, sugg);
  }
  return carte;
}

export function estPrixSuggereInchange(
  valeurFcfa: string,
  article: ArticleCatalogue | undefined,
  articlesFournisseurs: readonly ArticleFournisseurStock[],
): boolean {
  const propre = valeurFcfa.trim();
  if (propre === "") return true;
  if (!article) return false;
  if (
    article.prixUnitaireIndicatifCentimes != null &&
    propre === centimesEnFcfaSaisie(article.prixUnitaireIndicatifCentimes)
  ) {
    return true;
  }
  return articlesFournisseurs.some(
    (af) =>
      af.articleId === article.id &&
      af.prixIndicatifCentimes != null &&
      propre === centimesEnFcfaSaisie(af.prixIndicatifCentimes),
  );
}

/**
 * Construit les données pré-remplies d'une DA en 1 clic à partir d'une alerte
 * de rupture prévisionnelle, avec date souhaitée bornée à aujourd'hui et
 * article de repli pour un affichage immédiat hors module Stocks.
 */
export function construireDaPreremplie(
  rupture: RupturePrevisionnelle,
  aujourdhuiIso: string,
  construireObservation: (rupture: RupturePrevisionnelle) => string,
  longueurMaxObservation = 500,
): DonneesPrerempliesDemande {
  const dateSouhaitee =
    rupture.dateDebutTache && rupture.dateDebutTache >= aujourdhuiIso
      ? rupture.dateDebutTache
      : aujourdhuiIso;
  return {
    projetId: rupture.projetId,
    articleId: rupture.articleId,
    quantite: rupture.quantiteManquante,
    dateSouhaitee,
    observation: construireObservation(rupture).trim().slice(0, longueurMaxObservation),
    fournisseurSuggereNom: rupture.fournisseurSuggereNom || undefined,
    articleFallback: {
      id: rupture.articleId,
      code: rupture.articleCode,
      designation: rupture.articleLibelle,
      categorie: "",
      famille: "",
      unite: rupture.unite,
      uniteCode: rupture.unite,
      seuilDefaut: 0,
      description: "",
      actif: true,
      prixUnitaireIndicatifCentimes: rupture.prixIndicatifCentimes ?? null,
    },
  };
}
