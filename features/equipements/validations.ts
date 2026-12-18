import { z } from "zod";

import { texte } from "@/i18n/horsReact";
import { chaineNonVide } from "@/lib/validations/champs";

import {
  STATUTS_EQUIPEMENT_PARC,
  TYPES_DETENTION_EQUIPEMENT,
  TYPES_EQUIPEMENT_PARC,
  TYPES_INTERVENTION_EQUIPEMENT,
  type EquipementParc,
} from "./types";

export const schemaEquipement = z
  .object({
    code: chaineNonVide(texte("equipements.validation.codeRequis")).max(50),
    typeEquipement: z.enum(TYPES_EQUIPEMENT_PARC),
    designation: chaineNonVide(texte("equipements.validation.designationRequise")).max(200),
    categorie: z.string().trim().max(100),
    immatriculationSerie: z.string().trim().max(100),
    typeDetention: z.enum(TYPES_DETENTION_EQUIPEMENT),
    loueurId: z.string().trim(),
    tarifJournalierFcfa: z.string().trim(),
    statut: z.enum(STATUTS_EQUIPEMENT_PARC),
    dateProchaineRevision: z.string().trim(),
    observation: z.string().trim(),
    estActif: z.boolean(),
  })
  .superRefine((val, ctx) => {
    if (val.typeDetention === "LOCATION" && !val.loueurId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["loueurId"],
        message: texte("equipements.validation.loueurRequis"),
      });
    }
    if (val.tarifJournalierFcfa !== "") {
      const n = Number(val.tarifJournalierFcfa.replace(/\s+/g, ""));
      if (Number.isNaN(n) || n < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tarifJournalierFcfa"],
          message: texte("equipements.validation.montantInvalide"),
        });
      }
    }
  });

export type ValeursEquipement = z.infer<typeof schemaEquipement>;

export function valeursEquipementInitiales(eq?: EquipementParc | null): ValeursEquipement {
  if (!eq) {
    return {
      code: "",
      typeEquipement: "ENGIN",
      designation: "",
      categorie: "",
      immatriculationSerie: "",
      typeDetention: "PROPRE",
      loueurId: "",
      tarifJournalierFcfa: "",
      statut: "DISPONIBLE",
      dateProchaineRevision: "",
      observation: "",
      estActif: true,
    };
  }
  return {
    code: eq.code,
    typeEquipement: eq.typeEquipement,
    designation: eq.designation,
    categorie: eq.categorie,
    immatriculationSerie: eq.immatriculationSerie,
    typeDetention: eq.typeDetention,
    loueurId: eq.loueurId ?? "",
    tarifJournalierFcfa:
      eq.tarifJournalierCentimes !== undefined && eq.tarifJournalierCentimes !== null
        ? String(Math.round(eq.tarifJournalierCentimes / 100))
        : "",
    statut: eq.statut,
    dateProchaineRevision: eq.dateProchaineRevision ?? "",
    observation: eq.observation,
    estActif: eq.estActif,
  };
}

export const schemaMobilisation = z.object({
  projetId: chaineNonVide(texte("equipements.validation.chantierRequis")),
  dateDebut: z.string().trim(),
  dateFinPrevue: z.string().trim(),
  tarifJournalierFcfa: z.string().trim(),
  observation: z.string().trim(),
});

export type ValeursMobilisation = z.infer<typeof schemaMobilisation>;

export const schemaIntervention = z.object({
  typeIntervention: z.enum(TYPES_INTERVENTION_EQUIPEMENT),
  dateIntervention: z.string().trim(),
  description: chaineNonVide(texte("equipements.validation.descriptionRequise")).min(
    5,
    texte("equipements.validation.descriptionCourte"),
  ),
  coutFcfa: z.string().trim(),
});

export type ValeursIntervention = z.infer<typeof schemaIntervention>;
