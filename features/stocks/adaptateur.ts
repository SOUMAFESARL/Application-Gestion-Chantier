import { api, appeler, type ReponsePaginee } from "@/lib/api";

import type {
  AchatDirectTerrain,
  ArticleCatalogue,
  ArticleFournisseurStock,
  BonCommande,
  DemandeAppro,
  DonneesStock,
  MouvementStock,
  Personne,
  ReceptionChantier,
  RupturePrevisionnelle,
  SaisieAchatDirect,
  SaisieArticle,
  SaisieCommande,
  SaisieDemande,
  SaisieReception,
  SaisieSortieManuelle,
  SaisieStockInitial,
  SaisieTransfert,
  SessionInventaire,
  SoldeChantier,
  TransfertStock,
} from "./types";

interface ChargePersonne {
  id: string;
  nom: string;
}

function versPersonne(p?: ChargePersonne | null): Personne | null {
  return p ? { id: p.id, nom: p.nom } : null;
}

interface ChargeEtatStock {
  lu_le: string;
  peut_voir_montants?: boolean;
  reglages?: {
    mode_equipe_reduite?: boolean;
    seuil_achat_direct_centimes?: number;
  };
  articles?: {
    id: string;
    code: string;
    designation: string;
    categorie: string;
    famille: string;
    unite: string;
    unite_code: string;
    seuil_defaut: number;
    description: string;
    actif: boolean;
    prix_unitaire_indicatif_centimes?: number | null;
  }[];
  articles_fournisseurs?: {
    id: string;
    tiers_id: string;
    tiers_nom: string;
    article_id: string;
    reference_fournisseur: string;
    delai_livraison_jours: number | null;
    est_prefere: boolean;
    prix_indicatif_centimes?: number | null;
  }[];
  soldes?: {
    projet_id: string;
    projet_nom: string;
    article_id: string;
    quantite: number;
    seuil_minimum: number;
    seuil_critique: number | null;
    seuil_personnalise: boolean;
    en_alerte: boolean;
    en_rupture: boolean;
    cout_unitaire_centimes?: number | null;
    valorisation_centimes?: number | null;
    tranches_valorisation?: {
      quantite: number;
      cout_unitaire_centimes: number;
      valorisation_centimes: number;
    }[];
  }[];
  ruptures?: {
    id: string;
    projet_id: string;
    projet_nom: string;
    element_id: string;
    element_libelle: string;
    date_debut_tache: string | null;
    article_id: string;
    article_code: string;
    article_libelle: string;
    unite: string;
    quantite_prevue: number;
    quantite_disponible: number;
    quantite_manquante: number;
    delai_livraison_jours: number | null;
    critique: boolean;
    fournisseur_suggere_id: string | null;
    fournisseur_suggere_nom: string;
    prix_indicatif_centimes?: number | null;
  }[];
  demandes?: {
    id: string;
    reference: string;
    projet_id: string;
    projet_nom: string;
    emetteur: ChargePersonne | null;
    emise_le: string;
    date_souhaitee: string;
    observation: string;
    statut: DemandeAppro["statut"];
    lignes: { article_id: string; quantite_demandee: number; quantite_commandee: number }[];
    annulation: { motif: string; par: ChargePersonne | null; le: string } | null;
  }[];
  commandes?: {
    id: string;
    reference: string;
    origine: BonCommande["origine"];
    demande_id: string | null;
    demande_reference: string | null;
    projet_id: string;
    projet_nom: string;
    fournisseur_id: string | null;
    fournisseur_nom: string;
    emetteur: ChargePersonne | null;
    emis_le: string;
    date_livraison_prevue: string;
    statut: BonCommande["statut"];
    observation: string;
    lignes: {
      id: string;
      article_id: string;
      quantite_commandee: number;
      quantite_livree: number;
      prix_unitaire_centimes?: number | null;
    }[];
    receptions_ids: string[];
    cloture: {
      motif: string;
      par: ChargePersonne | null;
      le: string;
      demande_residuelle: string | null;
    } | null;
    annulation: { motif: string; par: ChargePersonne | null; le: string } | null;
    montant_total_centimes?: number | null;
  }[];
  receptions?: {
    id: string;
    reference: string;
    numero_brv: string | null;
    bon_commande_id: string;
    bon_commande_reference: string;
    projet_id: string;
    projet_nom: string;
    fournisseur_nom: string;
    est_equipement: boolean;
    magasinier: ChargePersonne | null;
    recue_le: string;
    statut: ReceptionChantier["statut"];
    flag_workflow_valide: boolean;
    flag_justificatif_present: boolean;
    observation: string;
    photos: { nom?: string; url: string }[];
    justificatif: { nom: string; url: string | null; hash: string } | null;
    validation_ct: { par: ChargePersonne | null; le: string; commentaire: string } | null;
    validation_cp: { par: ChargePersonne | null; le: string; commentaire: string } | null;
    rejet: { motif: string; par: ChargePersonne | null; le: string } | null;
    lignes: {
      article_id: string;
      quantite_attendue: number;
      quantite_recue: number;
      quantite_validee: number;
      conforme: boolean;
      motif: string;
      surplus: boolean;
    }[];
  }[];
  achats_directs?: {
    id: string;
    reference: string;
    projet_id: string;
    projet_nom: string;
    article_id: string;
    fournisseur_id: string | null;
    fournisseur_nom: string;
    quantite: number;
    date_achat: string;
    acheteur: ChargePersonne | null;
    observation: string;
    justificatif_url: string | null;
    hash_sha256: string;
    statut_controle: AchatDirectTerrain["statutControle"];
    controle_par: ChargePersonne | null;
    date_controle: string | null;
    commentaire_controle: string;
    prix_unitaire_centimes?: number | null;
    montant_total_centimes?: number | null;
  }[];
  transferts?: {
    id: string;
    reference: string;
    projet_source_id: string;
    projet_source_nom: string;
    projet_destination_id: string;
    projet_destination_nom: string;
    article_id: string;
    quantite_expediee: number;
    quantite_recue: number | null;
    statut: TransfertStock["statut"];
    expedie_par: ChargePersonne | null;
    date_expedition: string;
    motif: string;
    recu_par: ChargePersonne | null;
    date_reception: string | null;
    motif_ecart: string;
    en_transit: boolean;
  }[];
  mouvements?: {
    id: string;
    horodatage: string;
    projet_id: string;
    projet_nom: string;
    article_id: string;
    type: MouvementStock["type"];
    source: string;
    quantite: number;
    reference: string;
    auteur: ChargePersonne | null;
    motif: string;
    projet_destination_id: string | null;
    parent_id: string | null;
    cout_unitaire_centimes?: number | null;
  }[];
  inventaires?: {
    id: string;
    reference: string;
    projet_id: string;
    projet_nom: string;
    magasinier: ChargePersonne | null;
    ouverte_le: string;
    statut: SessionInventaire["statut"];
    a_depassement_seuil: boolean;
    commentaire: string;
    lignes: {
      article_id: string;
      stock_theorique: number;
      stock_compte: number;
      ecart: number;
      ecart_pct: number;
      statut: SessionInventaire["lignes"][number]["statut"];
      commentaire: string;
    }[];
    validation: { par: ChargePersonne | null; le: string; commentaire: string } | null;
  }[];
}

function versArticles(bruts: NonNullable<ChargeEtatStock["articles"]>): ArticleCatalogue[] {
  return bruts.map((a) => {
    const item: ArticleCatalogue = {
      id: a.id,
      code: a.code,
      designation: a.designation,
      categorie: a.categorie,
      famille: a.famille,
      unite: a.unite,
      uniteCode: a.unite_code,
      seuilDefaut: a.seuil_defaut,
      description: a.description,
      actif: a.actif,
    };
    if ("prix_unitaire_indicatif_centimes" in a) {
      item.prixUnitaireIndicatifCentimes = a.prix_unitaire_indicatif_centimes ?? null;
    }
    return item;
  });
}

function versRuptures(brutes: NonNullable<ChargeEtatStock["ruptures"]>): RupturePrevisionnelle[] {
  return brutes.map((r) => {
    const item: RupturePrevisionnelle = {
      id: r.id,
      projetId: r.projet_id,
      projetNom: r.projet_nom,
      elementId: r.element_id,
      elementLibelle: r.element_libelle,
      dateDebutTache: r.date_debut_tache,
      articleId: r.article_id,
      articleCode: r.article_code,
      articleLibelle: r.article_libelle,
      unite: r.unite,
      quantitePrevue: r.quantite_prevue,
      quantiteDisponible: r.quantite_disponible,
      quantiteManquante: r.quantite_manquante,
      delaiLivraisonJours: r.delai_livraison_jours,
      critique: r.critique,
      fournisseurSuggereId: r.fournisseur_suggere_id,
      fournisseurSuggereNom: r.fournisseur_suggere_nom,
    };
    if ("prix_indicatif_centimes" in r) {
      item.prixIndicatifCentimes = r.prix_indicatif_centimes ?? null;
    }
    return item;
  });
}

function versEtat(c: ChargeEtatStock): DonneesStock {
  const articles = versArticles(c.articles ?? []);

  const articlesFournisseurs: ArticleFournisseurStock[] = (
    c.articles_fournisseurs ?? []
  ).map((af) => {
    const item: ArticleFournisseurStock = {
      id: af.id,
      tiersId: af.tiers_id,
      tiersNom: af.tiers_nom,
      articleId: af.article_id,
      referenceFournisseur: af.reference_fournisseur,
      delaiLivraisonJours: af.delai_livraison_jours,
      estPrefere: af.est_prefere,
    };
    if ("prix_indicatif_centimes" in af) {
      item.prixIndicatifCentimes = af.prix_indicatif_centimes ?? null;
    }
    return item;
  });

  const soldes: SoldeChantier[] = (c.soldes ?? []).map((s) => {
    const item: SoldeChantier = {
      projetId: s.projet_id,
      projetNom: s.projet_nom,
      articleId: s.article_id,
      quantite: s.quantite,
      seuilMinimum: s.seuil_minimum,
      seuilCritique: s.seuil_critique,
      seuilPersonnalise: s.seuil_personnalise,
      enAlerte: s.en_alerte,
      enRupture: s.en_rupture,
    };
    if ("cout_unitaire_centimes" in s) {
      item.coutUnitaireCentimes = s.cout_unitaire_centimes ?? null;
    }
    if ("valorisation_centimes" in s) {
      item.valorisationCentimes = s.valorisation_centimes ?? null;
    }
    if (Array.isArray(s.tranches_valorisation)) {
      item.tranchesValorisation = s.tranches_valorisation.map((tr) => ({
        quantite: tr.quantite,
        coutUnitaireCentimes: tr.cout_unitaire_centimes,
        valorisationCentimes: tr.valorisation_centimes,
      }));
    }
    return item;
  });

  const ruptures = versRuptures(c.ruptures ?? []);

  const demandes: DemandeAppro[] = (c.demandes ?? []).map((d) => ({
    id: d.id,
    reference: d.reference,
    projetId: d.projet_id,
    projetNom: d.projet_nom,
    emetteur: versPersonne(d.emetteur),
    emiseLe: d.emise_le,
    dateSouhaitee: d.date_souhaitee,
    observation: d.observation,
    statut: d.statut,
    lignes: d.lignes.map((l) => ({
      articleId: l.article_id,
      quantiteDemandee: l.quantite_demandee,
      quantiteCommandee: l.quantite_commandee,
    })),
    annulation: d.annulation
      ? {
          motif: d.annulation.motif,
          par: versPersonne(d.annulation.par),
          le: d.annulation.le,
        }
      : null,
  }));

  const commandes: BonCommande[] = (c.commandes ?? []).map((bc) => {
    const item: BonCommande = {
      id: bc.id,
      reference: bc.reference,
      origine: bc.origine,
      demandeId: bc.demande_id,
      demandeReference: bc.demande_reference,
      projetId: bc.projet_id,
      projetNom: bc.projet_nom,
      fournisseurId: bc.fournisseur_id,
      fournisseurNom: bc.fournisseur_nom,
      emetteur: versPersonne(bc.emetteur),
      emisLe: bc.emis_le,
      dateLivraisonPrevue: bc.date_livraison_prevue,
      statut: bc.statut,
      observation: bc.observation,
      lignes: bc.lignes.map((lb) => {
        const ligne: BonCommande["lignes"][number] = {
          id: lb.id,
          articleId: lb.article_id,
          quantiteCommandee: lb.quantite_commandee,
          quantiteLivree: lb.quantite_livree,
        };
        if ("prix_unitaire_centimes" in lb) {
          ligne.prixUnitaireCentimes = lb.prix_unitaire_centimes ?? null;
        }
        return ligne;
      }),
      receptionsIds: bc.receptions_ids,
      cloture: bc.cloture
        ? {
            motif: bc.cloture.motif,
            par: versPersonne(bc.cloture.par),
            le: bc.cloture.le,
            demandeResiduelle: bc.cloture.demande_residuelle,
          }
        : null,
      annulation: bc.annulation
        ? {
            motif: bc.annulation.motif,
            par: versPersonne(bc.annulation.par),
            le: bc.annulation.le,
          }
        : null,
    };
    if ("montant_total_centimes" in bc) {
      item.montantTotalCentimes = bc.montant_total_centimes ?? null;
    }
    return item;
  });

  const receptions: ReceptionChantier[] = (c.receptions ?? []).map((r) => ({
    id: r.id,
    reference: r.reference,
    numeroBrv: r.numero_brv,
    bonCommandeId: r.bon_commande_id,
    bonCommandeReference: r.bon_commande_reference,
    projetId: r.projet_id,
    projetNom: r.projet_nom,
    fournisseurNom: r.fournisseur_nom,
    estEquipement: r.est_equipement,
    magasinier: versPersonne(r.magasinier),
    recueLe: r.recue_le,
    statut: r.statut,
    workflowValide: r.flag_workflow_valide,
    justificatifPresent: r.flag_justificatif_present,
    observation: r.observation,
    photos: r.photos ?? [],
    justificatif: r.justificatif,
    validationCT: r.validation_ct
      ? {
          par: versPersonne(r.validation_ct.par),
          le: r.validation_ct.le,
          commentaire: r.validation_ct.commentaire,
        }
      : null,
    validationCP: r.validation_cp
      ? {
          par: versPersonne(r.validation_cp.par),
          le: r.validation_cp.le,
          commentaire: r.validation_cp.commentaire,
        }
      : null,
    rejet: r.rejet
      ? {
          motif: r.rejet.motif,
          par: versPersonne(r.rejet.par),
          le: r.rejet.le,
        }
      : null,
    lignes: r.lignes.map((l) => ({
      articleId: l.article_id,
      quantiteAttendue: l.quantite_attendue,
      quantiteRecue: l.quantite_recue,
      quantiteValidee: l.quantite_validee,
      conforme: l.conforme,
      motif: l.motif,
      surplus: l.surplus,
    })),
  }));

  const achatsDirects: AchatDirectTerrain[] = (c.achats_directs ?? []).map((ad) => {
    const item: AchatDirectTerrain = {
      id: ad.id,
      reference: ad.reference,
      projetId: ad.projet_id,
      projetNom: ad.projet_nom,
      articleId: ad.article_id,
      fournisseurId: ad.fournisseur_id,
      fournisseurNom: ad.fournisseur_nom,
      quantite: ad.quantite,
      dateAchat: ad.date_achat,
      acheteur: versPersonne(ad.acheteur),
      observation: ad.observation,
      justificatifUrl: ad.justificatif_url,
      hashSha256: ad.hash_sha256,
      statutControle: ad.statut_controle,
      controlePar: versPersonne(ad.controle_par),
      dateControle: ad.date_controle,
      commentaireControle: ad.commentaire_controle,
    };
    if ("prix_unitaire_centimes" in ad) {
      item.prixUnitaireCentimes = ad.prix_unitaire_centimes ?? null;
    }
    if ("montant_total_centimes" in ad) {
      item.montantTotalCentimes = ad.montant_total_centimes ?? null;
    }
    return item;
  });

  const transferts: TransfertStock[] = (c.transferts ?? []).map((tr) => ({
    id: tr.id,
    reference: tr.reference,
    projetSourceId: tr.projet_source_id,
    projetSourceNom: tr.projet_source_nom,
    projetDestinationId: tr.projet_destination_id,
    projetDestinationNom: tr.projet_destination_nom,
    articleId: tr.article_id,
    quantiteExpediee: tr.quantite_expediee,
    quantiteRecue: tr.quantite_recue,
    statut: tr.statut,
    expediePar: versPersonne(tr.expedie_par),
    dateExpedition: tr.date_expedition,
    motif: tr.motif,
    recuPar: versPersonne(tr.recu_par),
    dateReception: tr.date_reception,
    motifEcart: tr.motif_ecart,
    enTransit: tr.en_transit,
  }));

  const mouvements = versMouvements(c.mouvements);

  const inventaires: SessionInventaire[] = (c.inventaires ?? []).map((inv) => ({
    id: inv.id,
    reference: inv.reference,
    projetId: inv.projet_id,
    projetNom: inv.projet_nom,
    magasinier: versPersonne(inv.magasinier),
    ouverteLe: inv.ouverte_le,
    statut: inv.statut,
    aDepassementSeuil: inv.a_depassement_seuil,
    commentaire: inv.commentaire,
    lignes: inv.lignes.map((l) => ({
      articleId: l.article_id,
      stockTheorique: l.stock_theorique,
      stockCompte: l.stock_compte,
      ecart: l.ecart,
      ecartPct: l.ecart_pct,
      statut: l.statut,
      commentaire: l.commentaire,
    })),
    validation: inv.validation
      ? {
          par: versPersonne(inv.validation.par),
          le: inv.validation.le,
          commentaire: inv.validation.commentaire,
        }
      : null,
  }));

  return {
    luLe: c.lu_le,
    peutVoirMontants: Boolean(c.peut_voir_montants),
    reglages: {
      modeEquipeReduite: Boolean(c.reglages?.mode_equipe_reduite),
      ...(c.reglages && "seuil_achat_direct_centimes" in c.reglages
        ? { seuilAchatDirectCentimes: c.reglages.seuil_achat_direct_centimes }
        : {}),
    },
    articles,
    articlesFournisseurs,
    soldes,
    ruptures,
    demandes,
    commandes,
    receptions,
    achatsDirects,
    transferts,
    mouvements,
    inventaires,
  };
}

function versMouvements(lignes: ChargeEtatStock["mouvements"]): MouvementStock[] {
  return (lignes ?? []).map((m) => {
    const item: MouvementStock = {
      id: m.id,
      horodatage: m.horodatage,
      projetId: m.projet_id,
      projetNom: m.projet_nom,
      articleId: m.article_id,
      type: m.type,
      source: m.source,
      quantite: m.quantite,
      reference: m.reference,
      auteur: versPersonne(m.auteur),
      motif: m.motif,
      projetDestinationId: m.projet_destination_id,
      parentId: m.parent_id,
    };
    if ("cout_unitaire_centimes" in m) {
      item.coutUnitaireCentimes = m.cout_unitaire_centimes ?? null;
    }
    return item;
  });
}

// Les indicateurs, la recherche et les exports portent sur toutes les pages.
type LigneStock<K extends "soldes" | "ruptures" | "mouvements"> =
  NonNullable<ChargeEtatStock[K]>[number];

async function lirePagesStock<T>(
  chemin: string,
  projetId: string | undefined,
  signal?: AbortSignal,
): Promise<T[]> {
  const lignes: T[] = [];
  let nombrePages = 1;
  for (let page = 1; page <= nombrePages; page++) {
    const charge = await api.lire<ReponsePaginee<T> | T[]>(
      chemin,
      { projet_id: projetId || undefined, page, taille_page: 100 },
      signal,
    );
    if (Array.isArray(charge)) return charge;
    lignes.push(...charge.resultats);
    nombrePages = charge.nombre_pages;
  }
  return lignes;
}

export async function lireJournalStock(projetId?: string, signal?: AbortSignal) {
  const mouvements = await lirePagesStock<LigneStock<"mouvements">>(
    "/stocks/journal/", projetId, signal,
  );
  return versMouvements(mouvements);
}

export async function listerRupturesProjet(
  projetId: string,
  signal?: AbortSignal,
): Promise<RupturePrevisionnelle[]> {
  const brutes = await lirePagesStock<LigneStock<"ruptures">>(
    "/stocks/ruptures/",
    projetId,
    signal,
  );
  return versRuptures(brutes);
}

export async function listerArticlesCatalogueStock(
  signal?: AbortSignal,
): Promise<ArticleCatalogue[]> {
  const charge = await api.lire<ChargeEtatStock>("/stocks/etat/", undefined, signal);
  return versArticles(charge.articles ?? []);
}

export async function lireStock(
  signal?: AbortSignal,
  projetId?: string,
  lectureDetaillee = true,
): Promise<DonneesStock> {
  const etat = api.lire<ChargeEtatStock>("/stocks/etat/", undefined, signal);
  if (!lectureDetaillee) return versEtat(await etat);

  const [charge, soldes, ruptures] = await Promise.all([
    etat,
    lirePagesStock<LigneStock<"soldes">>(
      "/stocks/soldes/", projetId, signal,
    ),
    lirePagesStock<LigneStock<"ruptures">>(
      "/stocks/ruptures/", projetId, signal,
    ),
  ]);
  return versEtat({ ...charge, soldes, ruptures });
}

export async function creerArticle(saisie: SaisieArticle): Promise<void> {
  const corps: Record<string, unknown> = {
    code: saisie.code.trim(),
    designation: saisie.designation.trim(),
    categorie: saisie.categorie,
    famille: saisie.famille.trim(),
    unite_mesure: saisie.uniteMesure,
    seuil_alerte_defaut: saisie.seuilDefaut,
    description: (saisie.description ?? "").trim(),
  };
  if (saisie.prixUnitaireIndicatifCentimes !== undefined) {
    corps.prix_unitaire_indicatif_centimes = saisie.prixUnitaireIndicatifCentimes;
  }
  await api.creer("/stocks/articles/", corps);
}

export async function modifierArticle(id: string, saisie: Partial<SaisieArticle> & { estActif?: boolean }): Promise<void> {
  const corps: Record<string, unknown> = {};
  if (saisie.code !== undefined) corps.code = saisie.code.trim();
  if (saisie.designation !== undefined) corps.designation = saisie.designation.trim();
  if (saisie.categorie !== undefined) corps.categorie = saisie.categorie;
  if (saisie.famille !== undefined) corps.famille = saisie.famille.trim();
  if (saisie.uniteMesure !== undefined) corps.unite_mesure = saisie.uniteMesure;
  if (saisie.seuilDefaut !== undefined) corps.seuil_alerte_defaut = saisie.seuilDefaut;
  if (saisie.description !== undefined) corps.description = saisie.description.trim();
  if (saisie.estActif !== undefined) corps.est_actif = saisie.estActif;
  if (saisie.prixUnitaireIndicatifCentimes !== undefined) {
    corps.prix_unitaire_indicatif_centimes = saisie.prixUnitaireIndicatifCentimes;
  }
  await api.modifier(`/stocks/articles/${id}/`, corps);
}

export async function supprimerArticle(id: string): Promise<void> {
  await api.supprimer(`/stocks/articles/${id}/`);
}

export async function reglerSeuilChantier(
  projetId: string,
  articleId: string,
  seuilMinimum: number,
): Promise<void> {
  await appeler("/stocks/seuils/", {
    methode: "PUT",
    corps: {
      projet_id: projetId,
      article_id: articleId,
      seuil_minimum: seuilMinimum,
    },
  });
}

export async function emettreDemande(saisie: SaisieDemande): Promise<void> {
  await api.creer("/stocks/demandes/", {
    projet_id: saisie.projetId,
    date_souhaitee: saisie.dateSouhaitee || null,
    observation: saisie.observation.trim(),
    lignes: saisie.lignes.map((l) => ({ article_id: l.articleId, quantite: l.quantite })),
  });
}

export async function modifierDemande(id: string, saisie: SaisieDemande): Promise<void> {
  await api.modifier(`/stocks/demandes/${id}/`, {
    date_souhaitee: saisie.dateSouhaitee || null,
    observation: saisie.observation.trim(),
    lignes: saisie.lignes.map((l) => ({ article_id: l.articleId, quantite: l.quantite })),
  });
}

export async function annulerDemande(id: string, motif: string): Promise<void> {
  await api.creer(`/stocks/demandes/${id}/annuler/`, { motif: motif.trim() });
}

export async function emettreCommande(saisie: SaisieCommande): Promise<void> {
  await api.creer("/stocks/commandes/", {
    demande_id: saisie.demandeId,
    projet_id: saisie.projetId,
    fournisseur_id: saisie.fournisseurId,
    date_livraison_prevue: saisie.dateLivraisonPrevue || null,
    observation: (saisie.observation ?? "").trim(),
    transmettre: saisie.transmettre,
    lignes: saisie.lignes.map((l) => ({
      article_id: l.articleId,
      quantite: l.quantite,
      ...(l.prixUnitaireCentimes !== undefined
        ? { prix_unitaire_centimes: l.prixUnitaireCentimes }
        : {}),
    })),
  });
}

export async function transmettreCommande(id: string): Promise<void> {
  await api.creer(`/stocks/commandes/${id}/transmettre/`, {});
}

export async function cloturerCommande(id: string, motif: string): Promise<void> {
  await api.creer(`/stocks/commandes/${id}/cloturer/`, { motif: motif.trim() });
}

export async function annulerCommande(id: string, motif: string): Promise<void> {
  await api.creer(`/stocks/commandes/${id}/annuler/`, { motif: motif.trim() });
}

export async function enregistrerReception(saisie: SaisieReception): Promise<void> {
  const lignesPayload = saisie.lignes.map((l) => ({
    article_id: l.articleId,
    quantite_recue: l.quantiteRecue,
    conforme: l.conforme,
    motif: l.motif.trim(),
  }));
  if (saisie.justificatif || saisie.photos.length > 0) {
    const fd = new FormData();
    fd.append("bon_commande_id", saisie.bonCommandeId);
    fd.append("tout_conforme", String(saisie.toutConforme));
    fd.append("observation", saisie.observation.trim());
    if (saisie.justificatif) {
      fd.append("justificatif", saisie.justificatif);
    }
    if (saisie.photos.length > 0) {
      fd.append("photos", JSON.stringify(saisie.photos));
    }
    fd.append("lignes", JSON.stringify(lignesPayload));
    await api.creer("/stocks/receptions/", fd);
    return;
  }
  await api.creer("/stocks/receptions/", {
    bon_commande_id: saisie.bonCommandeId,
    tout_conforme: saisie.toutConforme,
    observation: saisie.observation.trim(),
    photos: saisie.photos,
    lignes: lignesPayload,
  });
}

export async function deposerJustificatif(receptionId: string, fichier: File): Promise<void> {
  const fd = new FormData();
  fd.append("justificatif", fichier);
  await api.creer(`/stocks/receptions/${receptionId}/justificatif/`, fd);
}

export async function validerReception(
  receptionId: string,
  commentaire = "",
  lignes?: Record<string, number>,
): Promise<void> {
  await api.creer(`/stocks/receptions/${receptionId}/valider/`, {
    commentaire: commentaire.trim(),
    ...(lignes ? { lignes } : {}),
  });
}

export async function rejeterReception(receptionId: string, motif: string): Promise<void> {
  await api.creer(`/stocks/receptions/${receptionId}/rejeter/`, { motif: motif.trim() });
}

export async function creerAchatDirect(saisie: SaisieAchatDirect): Promise<void> {
  const fd = new FormData();
  fd.append("projet_id", saisie.projetId);
  fd.append("article_id", saisie.articleId);
  if (saisie.fournisseurId) fd.append("fournisseur_id", saisie.fournisseurId);
  if (saisie.fournisseurNomLibre) fd.append("fournisseur_nom_libre", saisie.fournisseurNomLibre.trim());
  fd.append("quantite", String(saisie.quantite));
  if (saisie.prixUnitaireCentimes !== undefined && saisie.prixUnitaireCentimes !== null) {
    fd.append("prix_unitaire_centimes", String(saisie.prixUnitaireCentimes));
  }
  if (saisie.montantTotalCentimes !== undefined && saisie.montantTotalCentimes !== null) {
    fd.append("montant_total_centimes", String(saisie.montantTotalCentimes));
  }
  if (saisie.dateAchat) fd.append("date_achat", saisie.dateAchat);
  fd.append("observation", (saisie.observation ?? "").trim());
  fd.append("fichier_justificatif", saisie.fichierJustificatif);
  await api.creer("/stocks/achats-directs/", fd);
}

export async function controlerAchatDirect(
  id: string,
  conforme: boolean,
  commentaire = "",
): Promise<void> {
  await api.creer(`/stocks/achats-directs/${id}/controler/`, {
    conforme,
    commentaire: commentaire.trim(),
  });
}

export async function enregistrerStockInitial(saisie: SaisieStockInitial): Promise<void> {
  await api.creer("/stocks/stock-initial/", {
    projet_id: saisie.projetId,
    article_id: saisie.articleId,
    quantite: saisie.quantite,
    ...(saisie.coutUnitaireCentimes !== undefined && saisie.coutUnitaireCentimes !== null
      ? { cout_unitaire_centimes: saisie.coutUnitaireCentimes }
      : {}),
    motif: saisie.motif.trim(),
  });
}

export async function creerSortieManuelle(saisie: SaisieSortieManuelle): Promise<void> {
  await api.creer("/stocks/mouvements/", {
    projet_id: saisie.projetId,
    article_id: saisie.articleId,
    quantite: saisie.quantite,
    motif: saisie.motif.trim(),
  });
}

export async function expedierTransfert(saisie: SaisieTransfert): Promise<void> {
  if (saisie.fichierBonExpedition) {
    const fd = new FormData();
    fd.append("projet_source_id", saisie.projetSourceId);
    fd.append("projet_destination_id", saisie.projetDestinationId);
    fd.append("article_id", saisie.articleId);
    fd.append("quantite_expediee", String(saisie.quantiteExpediee));
    fd.append("motif", saisie.motif.trim());
    fd.append("fichier_bon_expedition", saisie.fichierBonExpedition);
    await api.creer("/stocks/transferts/", fd);
    return;
  }
  await api.creer("/stocks/transferts/", {
    projet_source_id: saisie.projetSourceId,
    projet_destination_id: saisie.projetDestinationId,
    article_id: saisie.articleId,
    quantite_expediee: saisie.quantiteExpediee,
    motif: saisie.motif.trim(),
  });
}

export async function confirmerTransfert(
  id: string,
  quantiteRecue?: number,
  motifEcart = "",
): Promise<void> {
  await api.creer(`/stocks/transferts/${id}/confirmer/`, {
    ...(quantiteRecue !== undefined ? { quantite_recue: quantiteRecue } : {}),
    motif_ecart: motifEcart.trim(),
  });
}

export async function ouvrirInventaire(projetId: string): Promise<void> {
  await api.creer("/stocks/inventaires/", { projet_id: projetId });
}

export async function enregistrerComptage(
  id: string,
  lignes: { articleId: string; stockCompte: number; commentaire?: string }[],
  commentaire = "",
): Promise<void> {
  await api.modifier(`/stocks/inventaires/${id}/`, {
    commentaire: commentaire.trim(),
    lignes: lignes.map((l) => ({
      article_id: l.articleId,
      stock_compte: l.stockCompte,
      commentaire: (l.commentaire ?? "").trim(),
    })),
  });
}

export async function validerInventaire(id: string, commentaire = ""): Promise<void> {
  await api.creer(`/stocks/inventaires/${id}/valider/`, {
    commentaire: commentaire.trim(),
  });
}

export interface ParametresStockEntreprise {
  seuilAchatDirectCentimes: number;
  modeEquipeReduite: boolean;
}

interface ChargeConfigurationEntreprise {
  seuil_achat_direct_centimes?: number;
  mode_equipe_reduite?: boolean;
}

export async function lireParametresStock(
  signal?: AbortSignal,
): Promise<ParametresStockEntreprise> {
  const charge = await api.lire<ChargeConfigurationEntreprise>(
    "/parametres/configuration/",
    undefined,
    signal,
  );
  return {
    seuilAchatDirectCentimes: charge.seuil_achat_direct_centimes ?? 25_000_000,
    modeEquipeReduite: Boolean(charge.mode_equipe_reduite),
  };
}

export async function enregistrerParametresStock(
  parametres: ParametresStockEntreprise,
): Promise<ParametresStockEntreprise> {
  const charge = await api.modifier<ChargeConfigurationEntreprise>(
    "/parametres/configuration/",
    {
      seuil_achat_direct_centimes: parametres.seuilAchatDirectCentimes,
      mode_equipe_reduite: parametres.modeEquipeReduite,
    },
  );
  return {
    seuilAchatDirectCentimes:
      charge.seuil_achat_direct_centimes ?? parametres.seuilAchatDirectCentimes,
    modeEquipeReduite: Boolean(
      charge.mode_equipe_reduite ?? parametres.modeEquipeReduite,
    ),
  };
}

export interface ResultatImportArticlesExcel {
  crees: number;
  modifies: number;
  erreurs: { ligne: number; code: string; message: string }[];
}

export interface ResultatImportInventaireExcel {
  misesAJour: number;
  erreurs: { ligne: number; code: string; message: string }[];
}

export async function telechargerModeleArticlesExcel(): Promise<Blob> {
  return api.telecharger("/stocks/articles/modele-excel/");
}

export async function importerArticlesExcel(
  fichier: File,
): Promise<ResultatImportArticlesExcel> {
  const fd = new FormData();
  fd.append("fichier", fichier);
  return api.televerser<ResultatImportArticlesExcel>(
    "/stocks/articles/importer-excel/",
    fd,
  );
}

export async function telechargerModeleInventaireExcel(
  sessionId: string,
): Promise<Blob> {
  return api.telecharger(`/stocks/inventaires/${sessionId}/modele-excel/`);
}

export async function importerInventaireExcel(
  sessionId: string,
  fichier: File,
): Promise<ResultatImportInventaireExcel> {
  const fd = new FormData();
  fd.append("fichier", fichier);
  const charge = await api.televerser<{
    mises_a_jour: number;
    erreurs: { ligne: number; code: string; message: string }[];
  }>(`/stocks/inventaires/${sessionId}/importer-excel/`, fd);
  return {
    misesAJour: charge.mises_a_jour ?? 0,
    erreurs: charge.erreurs ?? [],
  };
}
