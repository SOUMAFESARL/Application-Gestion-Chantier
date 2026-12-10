/**
 * Accès aux données réelles du tableau de bord — `GET /tableau-de-bord/`.
 *
 * Lit les agrégats serveur (actuels et enrichissements v2.2 à venir) et
 * complète si nécessaire la typologie d'ouvrages / chantiers terminés à
 * partir de `listerProjets` en parallèle sans latence supplémentaire.
 */

import { listerProjets } from "@/features/projets/adaptateur";
import type { Projet, StatutProjet } from "@/features/projets/types";
import { api } from "@/lib/api";

import type {
  CategorieOuvrage,
  LigneChantier,
  MetriquesTableauDeBord,
  TableauDeBord,
} from "./types";

interface ChargeLigneChantier {
  id: string;
  reference: string;
  nom: string;
  client_nom?: string | null;
  ville?: string | null;
  quartier?: string | null;
  statut: StatutProjet;
  type_projet?: string | { code?: string; libelle?: string } | null;
  type_projet_libelle?: string | null;
  chef_projet_nom?: string | null;
  avancement_reel?: number | null;
  avancement_theorique?: number | null;
  delta_retard?: number | null;
  ecart?: number | null;
  budget_initial_montant?: number | null;
  budget_contractuel_montant?: number | null;
  budget_consomme_montant?: number | null;
  montant_marche?: number | null;
  marge_previsionnelle?: number | null;
  date_fin_prevue?: string | null;
  indice_sante?: number | null;
}

interface ChargeCategorieOuvrage {
  code?: string | null;
  libelle?: string | null;
  nombre_projets?: number | null;
  montant_total?: number | null;
}

interface ChargeMetriques {
  chantiers_en_cours?: number | null;
  chantiers_actifs?: number | null;
  chantiers_en_retard?: number | null;
  chantiers_termines?: number | null;
  montant_total?: number | null;
  budget_total_montant?: number | null;
  avancement_moyen?: number | null;
  nb_projets_sans_budget?: number | null;
}

interface ChargeTableauDeBord {
  projets?: ChargeLigneChantier[];
  metriques?: ChargeMetriques | null;
  par_categorie_ouvrage?: ChargeCategorieOuvrage[] | null;
  aucun_chantier?: boolean;
}

function nettoyerTexte(valeur: string | null | undefined): string {
  const propre = (valeur ?? "").trim();
  if (!propre) return "";
  const minuscule = propre.toLowerCase();
  if (minuscule === "none" || minuscule === "null") return "";
  return propre;
}

function extraireTypeProjet(
  champ: ChargeLigneChantier["type_projet"],
  libelleExplicite: string | null | undefined,
): { code: string | null; libelle: string | null } {
  if (!champ) return { code: null, libelle: nettoyerTexte(libelleExplicite) || null };
  if (typeof champ === "string") {
    return {
      code: nettoyerTexte(champ) || null,
      libelle: nettoyerTexte(libelleExplicite) || null,
    };
  }
  return {
    code: nettoyerTexte(champ.code) || null,
    libelle: nettoyerTexte(champ.libelle ?? libelleExplicite) || null,
  };
}

function versLigneChantier(charge: ChargeLigneChantier): LigneChantier {
  const type = extraireTypeProjet(charge.type_projet, charge.type_projet_libelle);
  return {
    id: charge.id,
    reference: charge.reference,
    nom: charge.nom,
    clientNom: nettoyerTexte(charge.client_nom),
    ville: nettoyerTexte(charge.ville),
    quartier: nettoyerTexte(charge.quartier),
    statut: charge.statut,
    typeProjet: type.code,
    typeProjetLibelle: type.libelle,
    chefProjetNom: nettoyerTexte(charge.chef_projet_nom),
    avancementReel: charge.avancement_reel ?? 0,
    avancementTheorique: charge.avancement_theorique ?? 0,
    ecart: charge.delta_retard != null ? -charge.delta_retard : (charge.ecart ?? 0),
    deltaRetard: charge.delta_retard ?? null,
    budgetInitial: charge.budget_contractuel_montant ?? charge.budget_initial_montant ?? null,
    budgetConsomme: charge.budget_consomme_montant ?? 0,
    montantMarche: charge.montant_marche ?? null,
    margePrevisionnelle: charge.marge_previsionnelle ?? null,
    dateFinPrevue: charge.date_fin_prevue ?? null,
    indiceSante: charge.indice_sante ?? 0,
  };
}

function versLigneDepuisProjet(projet: Projet): LigneChantier {
  const delta = projet.deltaRetard;
  const ecart = delta != null ? -delta : Math.round((projet.avancementReel - projet.avancementTheorique) * 10) / 10;
  return {
    id: projet.id,
    reference: projet.reference,
    nom: projet.nom,
    clientNom: nettoyerTexte(projet.client?.raisonSociale),
    ville: nettoyerTexte(projet.ville),
    quartier: nettoyerTexte(projet.quartier),
    statut: projet.statut,
    typeProjet: projet.typeProjet ?? null,
    typeProjetLibelle: null,
    chefProjetNom: nettoyerTexte(projet.chefProjet?.nomComplet),
    avancementReel: projet.avancementReel ?? 0,
    avancementTheorique: projet.avancementTheorique ?? 0,
    ecart,
    deltaRetard: delta,
    budgetInitial: projet.budgetCourant ?? projet.budgetInitial ?? null,
    budgetConsomme: projet.budgetConsomme ?? 0,
    montantMarche: null,
    margePrevisionnelle: null,
    dateFinPrevue: projet.dateFinPrevue,
    indiceSante: projet.indiceSante ?? 0,
  };
}

function versMetriquesServeur(
  metriques: ChargeMetriques | null | undefined,
): Partial<MetriquesTableauDeBord> | null {
  if (!metriques) return null;
  const resultat: Partial<MetriquesTableauDeBord> = {};

  if (typeof metriques.chantiers_en_cours === "number") {
    resultat.chantiersEnCours = metriques.chantiers_en_cours;
  }
  if (typeof metriques.chantiers_en_retard === "number") {
    resultat.chantiersEnRetard = metriques.chantiers_en_retard;
  }
  if (typeof metriques.chantiers_termines === "number") {
    resultat.chantiersTermines = metriques.chantiers_termines;
  }
  if (typeof metriques.montant_total === "number") {
    resultat.montantTotal = metriques.montant_total;
  } else if (typeof metriques.budget_total_montant === "number") {
    resultat.montantTotal = metriques.budget_total_montant;
  }
  if (typeof metriques.avancement_moyen === "number") {
    resultat.avancementMoyen = metriques.avancement_moyen;
  }
  if (typeof metriques.nb_projets_sans_budget === "number") {
    resultat.nbProjetsSansBudget = metriques.nb_projets_sans_budget;
  }

  return Object.keys(resultat).length > 0 ? resultat : null;
}

function versCategoriesServeur(
  categories: ChargeCategorieOuvrage[] | null | undefined,
): CategorieOuvrage[] | null {
  if (!categories || categories.length === 0) return null;
  return categories.map((cat) => ({
    code: nettoyerTexte(cat.code) || "NON_CATEGORISE",
    libelle: nettoyerTexte(cat.libelle) || "",
    nombreProjets: cat.nombre_projets ?? 0,
    montantTotal: cat.montant_total ?? 0,
  }));
}

function fusionnerAvecProjets(
  lignes: LigneChantier[],
  projetsListe: Projet[],
): LigneChantier[] {
  if (projetsListe.length === 0) return lignes;
  const parId = new Map(projetsListe.map((p) => [p.id, p]));
  const vus = new Set<string>();

  const enrichis = lignes.map((ligne) => {
    vus.add(ligne.id);
    const projet = parId.get(ligne.id);
    if (!projet) return ligne;
    return {
      ...ligne,
      typeProjet: ligne.typeProjet ?? projet.typeProjet ?? null,
    };
  });

  // Complète avec les chantiers (ex: TERMINE) absents du payload initial `/tableau-de-bord/`.
  for (const projet of projetsListe) {
    if (!vus.has(projet.id)) {
      enrichis.push(versLigneDepuisProjet(projet));
    }
  }

  return enrichis;
}

export async function lireTableauDeBord(signal?: AbortSignal): Promise<TableauDeBord> {
  const [resTdb, resProjets] = await Promise.allSettled([
    api.lire<ChargeTableauDeBord>("/tableau-de-bord/", undefined, signal),
    listerProjets(signal),
  ]);

  if (resTdb.status === "rejected") {
    throw resTdb.reason;
  }

  const charge = resTdb.value;
  const lignesBase = (charge.projets ?? []).map(versLigneChantier);
  const projetsListe = resProjets.status === "fulfilled" ? resProjets.value : [];
  const chantiers = fusionnerAvecProjets(lignesBase, projetsListe);

  return {
    chantiers,
    metriquesServeur: versMetriquesServeur(charge.metriques),
    parCategorieServeur: versCategoriesServeur(charge.par_categorie_ouvrage),
    aucunChantier: charge.aucun_chantier && chantiers.length === 0,
  };
}
