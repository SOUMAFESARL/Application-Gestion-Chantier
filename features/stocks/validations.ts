import { z } from "zod";

import { texte } from "@/i18n/horsReact";
import { chaineNonVide } from "@/lib/validations/champs";

import { LONGUEUR_MIN_MOTIF } from "./regles";

export const CATEGORIES_ARTICLE = ["MATERIAU", "EQUIPEMENT", "CONSOMMABLE", "OUTILLAGE"] as const;
export const UNITES_ARTICLE = [
  "UNITE",
  "KG",
  "TONNE",
  "SAC",
  "M3",
  "M2",
  "ML",
  "LITRE",
  "BARRE",
  "ROULEAU",
  "LOT",
] as const;

export const LONGUEUR_MAX_OBSERVATION = 500;
export const TAILLE_MAX_JUSTIFICATIF = 10 * 1024 * 1024;
export const TYPES_JUSTIFICATIF = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

export function lireQuantite(saisie: string): number | null {
  const propre = saisie.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(propre)) return null;
  return Number(propre);
}

function quantite(message: string, accepteZero = false) {
  return z.string().refine(
    (saisie) => {
      const v = lireQuantite(saisie);
      return v !== null && (accepteZero ? v >= 0 : v > 0);
    },
    { message },
  );
}

function champMotif() {
  return z
    .string()
    .trim()
    .min(LONGUEUR_MIN_MOTIF, {
      message: texte("stocks.validations.motifRequis", { min: LONGUEUR_MIN_MOTIF }),
    });
}

function sansDoublon(lignes: { articleId: string }[]): boolean {
  const ids = lignes.map((l) => l.articleId).filter(Boolean);
  return new Set(ids).size === ids.length;
}

export const schemaDemande = z.object({
  projetId: chaineNonVide(texte("stocks.validations.projetRequis")),
  dateSouhaitee: chaineNonVide(texte("stocks.validations.dateRequise")),
  observation: z.string().max(LONGUEUR_MAX_OBSERVATION),
  lignes: z
    .array(
      z.object({
        articleId: chaineNonVide(texte("stocks.validations.materiauRequis")),
        quantite: quantite(texte("stocks.validations.quantitePositive")),
      }),
    )
    .min(1, { message: texte("stocks.validations.uneLigne") })
    .refine(sansDoublon, { message: texte("stocks.validations.doublon") }),
});
export type FormulaireDemande = z.infer<typeof schemaDemande>;

export const schemaCommande = z.object({
  projetId: chaineNonVide(texte("stocks.validations.projetRequis")),
  fournisseurId: chaineNonVide(texte("stocks.validations.fournisseurRequis")),
  dateLivraisonPrevue: z.string().trim(),
  observation: z.string().max(LONGUEUR_MAX_OBSERVATION),
  transmettre: z.boolean(),
  lignes: z
    .array(
      z.object({
        articleId: chaineNonVide(texte("stocks.validations.materiauRequis")),
        quantite: quantite(texte("stocks.validations.quantitePositive")),
        prixUnitaireFcfa: z.string().trim(),
      }),
    )
    .min(1, { message: texte("stocks.validations.uneLigne") })
    .refine(sansDoublon, { message: texte("stocks.validations.doublon") }),
});
export type FormulaireCommande = z.infer<typeof schemaCommande>;

export const schemaReception = z.object({
  observation: z.string().max(LONGUEUR_MAX_OBSERVATION),
  lignes: z
    .array(
      z
        .object({
          articleId: z.string(),
          attendue: z.number(),
          quantiteRecue: quantite(texte("stocks.validations.quantiteNonNegative"), true),
          conforme: z.boolean(),
          motif: z.string(),
        })
        .refine(
          (l) => {
            const qte = lireQuantite(l.quantiteRecue) ?? 0;
            const estSurplus = qte > l.attendue;
            return (l.conforme && !estSurplus) || l.motif.trim().length >= LONGUEUR_MIN_MOTIF;
          },
          {
            message: texte("stocks.validations.motifSurplusOuEcart", {
              min: LONGUEUR_MIN_MOTIF,
            }),
            path: ["motif"],
          },
        ),
    )
    .refine((lignes) => lignes.some((l) => (lireQuantite(l.quantiteRecue) ?? 0) > 0), {
      message: texte("stocks.validations.rienRecu"),
    }),
});
export type FormulaireReception = z.infer<typeof schemaReception>;

export const schemaAchatDirect = z.object({
  projetId: chaineNonVide(texte("stocks.validations.projetRequis")),
  articleId: chaineNonVide(texte("stocks.validations.materiauRequis")),
  fournisseurId: z.string().trim(),
  fournisseurNomLibre: z.string().trim().max(200),
  quantite: quantite(texte("stocks.validations.quantitePositive")),
  prixUnitaireFcfa: z.string().trim(),
  dateAchat: z.string().trim(),
  observation: z.string().max(LONGUEUR_MAX_OBSERVATION),
});
export type FormulaireAchatDirect = z.infer<typeof schemaAchatDirect>;

export const schemaStockInitial = z.object({
  projetId: chaineNonVide(texte("stocks.validations.projetRequis")),
  articleId: chaineNonVide(texte("stocks.validations.materiauRequis")),
  quantite: quantite(texte("stocks.validations.quantitePositive")),
  coutUnitaireFcfa: z.string().trim(),
  motif: champMotif(),
});
export type FormulaireStockInitial = z.infer<typeof schemaStockInitial>;

export const schemaSortieManuelle = z.object({
  projetId: chaineNonVide(texte("stocks.validations.projetRequis")),
  articleId: chaineNonVide(texte("stocks.validations.materiauRequis")),
  quantite: quantite(texte("stocks.validations.quantitePositive")),
  motif: champMotif(),
});
export type FormulaireSortieManuelle = z.infer<typeof schemaSortieManuelle>;

export const schemaTransfert = z
  .object({
    projetSourceId: chaineNonVide(texte("stocks.validations.projetRequis")),
    projetDestinationId: chaineNonVide(texte("stocks.validations.projetRequis")),
    articleId: chaineNonVide(texte("stocks.validations.materiauRequis")),
    quantiteExpediee: quantite(texte("stocks.validations.quantitePositive")),
    motif: champMotif(),
  })
  .refine((f) => f.projetSourceId !== f.projetDestinationId, {
    message: texte("stocks.validations.memeChantier"),
    path: ["projetDestinationId"],
  });
export type FormulaireTransfert = z.infer<typeof schemaTransfert>;

export const schemaMotif = z.object({ motif: champMotif() });
export type FormulaireMotif = z.infer<typeof schemaMotif>;

export const schemaArticle = z.object({
  code: chaineNonVide(texte("stocks.validations.codeRequis")).max(50),
  designation: chaineNonVide(texte("stocks.validations.designationRequise")).max(200),
  categorie: chaineNonVide(texte("stocks.validations.categorieRequise")),
  famille: z.string().trim().max(100),
  uniteMesure: chaineNonVide(texte("stocks.validations.uniteRequise")),
  seuilDefaut: quantite(texte("stocks.validations.quantiteNonNegative"), true),
  prixUnitaireIndicatifFcfa: z.string().trim(),
  description: z.string().trim(),
});
export type FormulaireArticle = z.infer<typeof schemaArticle>;

export const schemaSeuil = z.object({
  seuil: quantite(texte("stocks.validations.quantiteNonNegative"), true),
});
export type FormulaireSeuil = z.infer<typeof schemaSeuil>;

export function refusJustificatif(fichier: File): string | null {
  if (!TYPES_JUSTIFICATIF.includes(fichier.type)) {
    return texte("stocks.validations.justificatifFormat");
  }
  if (fichier.size > TAILLE_MAX_JUSTIFICATIF) {
    return texte("stocks.validations.justificatifTaille");
  }
  return null;
}

export function refusPhoto(fichier: File): string | null {
  return fichier.type.startsWith("image/") ? null : texte("stocks.validations.photoFormat");
}
