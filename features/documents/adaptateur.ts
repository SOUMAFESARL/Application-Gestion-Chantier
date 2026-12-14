/**
 * L'accès aux données du domaine Documents — `/entreprise/documents/`.
 *
 * **C'est le seul fichier du domaine qui sait que le serveur existe.** Même méthode que
 * `features/projets/adaptateur.ts` : charges `snake_case` privées, traductions `vers*`,
 * fonctions exportées au verbe à l'infinitif.
 *
 * Le contrat vient de `apps/projets/views/parametres_documents.py` et de
 * `apps/projets/serializers/parametres_documents.py` : `GET` est ouvert à tout compte
 * connecté (chaque PDF en a besoin), `PATCH` exige `administration.documents_gerer`.
 */

import { api } from "@/lib/api";

import type {
  AlignementDocument,
  CodeMention,
  DocumentsResolus,
  ElementDocumentResolu,
  PlacementElementDocument,
  PositionVerticaleDocument,
  ReglageDocuments,
} from "./types";

/* ------------------------------------------------------------------ *
 * Les charges utiles du serveur — la seule zone en `snake_case`.
 * ------------------------------------------------------------------ */

interface ChargeReglage {
  entete_afficher_logo: boolean;
  entete_mentions: string[];
  entete_texte_libre: string;
  entete_alignement?: AlignementDocument;
  entete_position_logo?: PositionVerticaleDocument;
  entete_placements?: Record<string, PlacementElementDocument>;
  pied_mentions: string[];
  pied_texte_libre: string;
  pied_alignement?: AlignementDocument;
  pied_position?: PositionVerticaleDocument;
  pied_placements?: Record<string, PlacementElementDocument>;
}

interface ChargeDocuments {
  reglage: ChargeReglage;
  entete: {
    logo_url: string | null;
    logo_placement?: PlacementElementDocument;
    lignes: string[];
    elements?: ElementDocumentResolu[];
  };
  pied: {
    lignes: string[];
    elements?: ElementDocumentResolu[];
  };
}

/* ------------------------------------------------------------------ *
 * Traductions — serveur vers domaine, et retour.
 * ------------------------------------------------------------------ */

function versReglage(charge: ChargeReglage): ReglageDocuments {
  return {
    afficherLogo: charge.entete_afficher_logo,
    mentionsEntete: charge.entete_mentions as CodeMention[],
    texteLibreEntete: charge.entete_texte_libre ?? "",
    enteteAlignement: charge.entete_alignement ?? "GAUCHE",
    entetePositionLogo: charge.entete_position_logo ?? "HAUT",
    entetePlacements: charge.entete_placements ?? {},
    mentionsPied: charge.pied_mentions as CodeMention[],
    texteLibrePied: charge.pied_texte_libre ?? "",
    piedAlignement: charge.pied_alignement ?? "GAUCHE",
    piedPosition: charge.pied_position ?? "BAS",
    piedPlacements: charge.pied_placements ?? {},
  };
}

function versCharge(reglage: ReglageDocuments): ChargeReglage {
  return {
    entete_afficher_logo: reglage.afficherLogo,
    entete_mentions: reglage.mentionsEntete,
    entete_texte_libre: reglage.texteLibreEntete,
    entete_alignement: reglage.enteteAlignement,
    entete_position_logo: reglage.entetePositionLogo,
    entete_placements: reglage.entetePlacements,
    pied_mentions: reglage.mentionsPied,
    pied_texte_libre: reglage.texteLibrePied,
    pied_alignement: reglage.piedAlignement,
    pied_position: reglage.piedPosition,
    pied_placements: reglage.piedPlacements,
  };
}

function versDocuments(charge: ChargeDocuments): DocumentsResolus {
  const reglage = versReglage(charge.reglage);
  return {
    reglage,
    entete: {
      logoUrl: charge.entete.logo_url ?? null,
      logoPlacement: charge.entete.logo_placement ?? {
        h: reglage.enteteAlignement,
        v: reglage.entetePositionLogo,
      },
      lignes: charge.entete.lignes ?? [],
      elements: charge.entete.elements ?? [],
    },
    pied: {
      lignes: charge.pied.lignes ?? [],
      elements: charge.pied.elements ?? [],
    },
  };
}

/* ------------------------------------------------------------------ *
 * Lectures et écritures.
 * ------------------------------------------------------------------ */

/** `GET /entreprise/documents/` — le réglage et ses lignes résolues. */
export async function lireDocuments(signal?: AbortSignal): Promise<DocumentsResolus> {
  return versDocuments(await api.lire<ChargeDocuments>("/entreprise/documents/", undefined, signal));
}

/**
 * La lecture que fait un générateur de PDF : **un réglage qui ne se charge pas ne doit pas
 * empêcher le document de sortir**, il sort alors sans mentions, comme avant le réglage.
 */
export async function lireDocumentsOuNull(): Promise<DocumentsResolus | null> {
  try {
    return await lireDocuments();
  } catch {
    return null;
  }
}

/** `PATCH /entreprise/documents/` — DG et AD ; un code de mention inconnu est refusé (400). */
export async function modifierDocuments(reglage: ReglageDocuments): Promise<DocumentsResolus> {
  return versDocuments(await api.modifier<ChargeDocuments>("/entreprise/documents/", versCharge(reglage)));
}
