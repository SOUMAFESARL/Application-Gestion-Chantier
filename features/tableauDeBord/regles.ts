/**
 * Règles métier pures du tableau de bord des décideurs (sans React).
 */

import { estEnRetard, niveauBudget, ratioConsommationBudget } from "@/features/projets/regles";
import type { StatutProjet } from "@/features/projets/types";
import { SEUIL_SANTE_BON, SEUIL_SANTE_VIGILANCE } from "@/lib/format";

import type {
  CategorieOuvrage,
  LigneChantier,
  MetriquesTableauDeBord,
  NiveauSante,
  TableauDeBord,
} from "./types";

export { SEUIL_SANTE_BON, SEUIL_SANTE_VIGILANCE };

export function niveauSante(indice: number): NiveauSante {
  if (indice >= SEUIL_SANTE_BON) return "BON";
  if (indice >= SEUIL_SANTE_VIGILANCE) return "VIGILANCE";
  return "CRITIQUE";
}

const RANG_NIVEAU: Record<NiveauSante, number> = { CRITIQUE: 0, VIGILANCE: 1, BON: 2 };

export const STATUTS_CLOS: StatutProjet[] = ["TERMINE", "RESILIE", "DESACTIVE", "ARCHIVE"];
export const STATUTS_ACTIFS: StatutProjet[] = ["EN_COURS", "EN_RETARD", "CRITIQUE", "BLOQUE"];

export function chantiersSuivis(lignes: LigneChantier[]): LigneChantier[] {
  return lignes.filter((ligne) => !STATUTS_CLOS.includes(ligne.statut));
}

export function estActif(ligne: LigneChantier): boolean {
  return STATUTS_ACTIFS.includes(ligne.statut);
}

export function estEnRetardChantier(ligne: LigneChantier): boolean {
  return ligne.statut === "EN_RETARD" || estEnRetard(ligne.ecart);
}

export function trierParCriticite(lignes: LigneChantier[]): LigneChantier[] {
  return [...lignes].sort((a, b) => {
    const rang = RANG_NIVEAU[niveauSante(a.indiceSante)] - RANG_NIVEAU[niveauSante(b.indiceSante)];
    return rang !== 0 ? rang : a.indiceSante - b.indiceSante;
  });
}

export type TypeMotif =
  | "SANTE_CRITIQUE"
  | "RETARD"
  | "BUDGET_DEPASSE"
  | "MARGE_NEGATIVE"
  | "BUDGET_ALERTE"
  | "SUSPENDU";

export interface MotifAttention {
  type: TypeMotif;
  valeur: number | null;
}

const MOTIFS_GRAVES: TypeMotif[] = ["SANTE_CRITIQUE", "MARGE_NEGATIVE", "BUDGET_DEPASSE"];

export function estMotifGrave(motif: MotifAttention): boolean {
  return MOTIFS_GRAVES.includes(motif.type);
}

export function motifsAttention(ligne: LigneChantier): MotifAttention[] {
  const motifs: MotifAttention[] = [];

  if (niveauSante(ligne.indiceSante) === "CRITIQUE") {
    motifs.push({ type: "SANTE_CRITIQUE", valeur: ligne.indiceSante });
  }
  if (estEnRetardChantier(ligne)) {
    motifs.push({ type: "RETARD", valeur: ligne.ecart });
  }
  if (ligne.margePrevisionnelle !== null && ligne.margePrevisionnelle < 0) {
    motifs.push({ type: "MARGE_NEGATIVE", valeur: ligne.margePrevisionnelle });
  }

  const ratio = ratioConsommationBudget(ligne.budgetInitial, ligne.budgetConsomme);
  const niveau = niveauBudget(ratio);
  if (niveau === "depassement") {
    motifs.push({ type: "BUDGET_DEPASSE", valeur: ratio });
  } else if (niveau === "alerte") {
    motifs.push({ type: "BUDGET_ALERTE", valeur: ratio });
  }

  if (ligne.statut === "SUSPENDU") {
    motifs.push({ type: "SUSPENDU", valeur: null });
  }

  return motifs;
}

export function chantiersAAttention(
  lignes: LigneChantier[],
): { chantier: LigneChantier; motifs: MotifAttention[] }[] {
  return trierParCriticite(chantiersSuivis(lignes))
    .map((chantier) => ({ chantier, motifs: motifsAttention(chantier) }))
    .filter(({ motifs }) => motifs.length > 0);
}

/**
 * Calcule les 4 indicateurs décideurs en privilégiant les champs agrégés
 * renvoyés par le serveur lorsqu'ils sont présents.
 */
export function calculerMetriquesDirection(donnees: TableauDeBord): MetriquesTableauDeBord {
  const suivis = chantiersSuivis(donnees.chantiers);
  const actifs = suivis.filter(estActif);
  const enRetard = suivis.filter(estEnRetardChantier);
  const termines = donnees.chantiers.filter((ligne) => ligne.statut === "TERMINE");

  let montantTotalLocal = 0;
  let nbProjetsSansBudgetLocal = 0;
  for (const ligne of suivis) {
    const montant = ligne.budgetInitial ?? ligne.montantMarche;
    if (montant === null || montant === undefined) {
      nbProjetsSansBudgetLocal += 1;
    } else {
      montantTotalLocal += montant;
    }
  }

  const avancementMoyenLocal =
    actifs.length > 0
      ? Math.round(actifs.reduce((acc, l) => acc + l.avancementReel, 0) / actifs.length)
      : suivis.length > 0
        ? Math.round(suivis.reduce((acc, l) => acc + l.avancementReel, 0) / suivis.length)
        : null;

  const s = donnees.metriquesServeur;

  return {
    chantiersEnCours: s?.chantiersEnCours ?? actifs.length,
    chantiersEnRetard: s?.chantiersEnRetard ?? enRetard.length,
    chantiersTermines: s?.chantiersTermines ?? termines.length,
    montantTotal: s?.montantTotal ?? montantTotalLocal,
    avancementMoyen: s?.avancementMoyen ?? avancementMoyenLocal,
    nbProjetsSansBudget: s?.nbProjetsSansBudget ?? nbProjetsSansBudgetLocal,
  };
}

export const CODE_NON_CATEGORISE = "NON_CATEGORISE";
export const CODE_AUTRES_CATEGORIES = "AUTRES";
const MAX_CATEGORIES_GRAPHIQUE = 7;

/**
 * Agrège les chantiers par catégorie d'ouvrage (Top 7 + Autres + Non catégorisé).
 */
export function calculerCategoriesOuvrage(
  donnees: TableauDeBord,
  options: {
    libelleType: (code: string) => string;
    libelleNonCategorise: string;
    libelleAutres: string;
    trierParMontant?: boolean;
  },
): CategorieOuvrage[] {
  const { libelleType, libelleNonCategorise, libelleAutres, trierParMontant = false } = options;

  let brutes: CategorieOuvrage[];

  if (donnees.parCategorieServeur && donnees.parCategorieServeur.length > 0) {
    brutes = donnees.parCategorieServeur.map((cat) => ({
      ...cat,
      libelle:
        cat.code === CODE_NON_CATEGORISE
          ? libelleNonCategorise
          : cat.libelle || libelleType(cat.code),
    }));
  } else {
    const groupes = new Map<string, CategorieOuvrage>();
    for (const ligne of donnees.chantiers) {
      if (ligne.statut === "DESACTIVE" || ligne.statut === "RESILIE" || ligne.statut === "ARCHIVE") {
        continue;
      }
      const code = ligne.typeProjet || CODE_NON_CATEGORISE;
      const libelle =
        code === CODE_NON_CATEGORISE
          ? libelleNonCategorise
          : ligne.typeProjetLibelle || libelleType(code);
      const montant = ligne.budgetInitial ?? ligne.montantMarche ?? 0;

      const existant = groupes.get(code);
      if (existant) {
        existant.nombreProjets += 1;
        existant.montantTotal += montant;
      } else {
        groupes.set(code, {
          code,
          libelle,
          nombreProjets: 1,
          montantTotal: montant,
        });
      }
    }
    brutes = Array.from(groupes.values());
  }

  const nonCategorises = brutes.filter((c) => c.code === CODE_NON_CATEGORISE);
  const categorisees = brutes
    .filter((c) => c.code !== CODE_NON_CATEGORISE)
    .sort((a, b) =>
      trierParMontant
        ? b.montantTotal - a.montantTotal || b.nombreProjets - a.nombreProjets
        : b.nombreProjets - a.nombreProjets || b.montantTotal - a.montantTotal,
    );

  const principales = categorisees.slice(0, MAX_CATEGORIES_GRAPHIQUE);
  const reste = categorisees.slice(MAX_CATEGORIES_GRAPHIQUE);

  if (reste.length > 0) {
    principales.push({
      code: CODE_AUTRES_CATEGORIES,
      libelle: libelleAutres,
      nombreProjets: reste.reduce((acc, c) => acc + c.nombreProjets, 0),
      montantTotal: reste.reduce((acc, c) => acc + c.montantTotal, 0),
    });
  }

  return [...principales, ...nonCategorises];
}

export function restreindreTableauDeBord(
  donnees: TableauDeBord,
  chantiersVisibles: ReadonlySet<string> | null,
): TableauDeBord {
  if (!chantiersVisibles) return donnees;
  const chantiers = donnees.chantiers.filter((ligne) => chantiersVisibles.has(ligne.id));
  return {
    chantiers,
    // Recalculés depuis les chantiers visibles du compte.
    metriquesServeur: null,
    parCategorieServeur: null,
    aucunChantier: chantiers.length === 0,
  };
}
