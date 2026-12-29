/**
 * Règles pures de détection et de téléchargement des aperçus de documents
 * (source unique pour toute la plateforme : Documents, Études, Contrats, Planning, Stocks…).
 */

export type TypeApercuDocument = "pdf" | "image" | null;

export const MIME_PDF = "application/pdf";

const MIMES_IMAGES_PREVISUALISABLES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const EXTENSIONS_IMAGES_PREVISUALISABLES = [".png", ".jpg", ".jpeg", ".webp", ".gif"] as const;

/** Extrait l'extension en majuscules sans point (« PDF », « DWG », « DOCX »), ou `""`. */
export function extraireExtensionDocument(nomFichier: string | null | undefined): string {
  if (!nomFichier) return "";
  const propre = nomFichier.trim();
  const sansQuery = propre.split("?")[0]?.split("#")[0] ?? propre;
  const index = sansQuery.lastIndexOf(".");
  if (index <= 0 || index === sansQuery.length - 1) return "";
  return sansQuery.slice(index + 1).toUpperCase();
}

/**
 * Indique si un fichier peut être affiché en aperçu direct (PDF ou image navigateur).
 * Exclut explicitement les formats CAO / bureautique (`.dwg` dont le MIME est `image/vnd.dwg`,
 * `.doc`, `.docx`, `.xls`, `.xlsx`, etc.) afin d'afficher le message d'aperçu indisponible.
 */
export function typeApercuDocumentGenerique(
  mimeType: string | null | undefined,
  nomFichier: string | null | undefined,
): TypeApercuDocument {
  const mime = (mimeType ?? "").trim().toLowerCase();
  const nom = (nomFichier ?? "").trim().toLowerCase().split("?")[0]?.split("#")[0] ?? "";
  if (mime === "application/pdf" || nom.endsWith(".pdf")) {
    return "pdf";
  }
  if (mime === "image/vnd.dwg" || mime === "image/x-dwg" || nom.endsWith(".dwg")) {
    return null;
  }
  if (
    MIMES_IMAGES_PREVISUALISABLES.has(mime) ||
    EXTENSIONS_IMAGES_PREVISUALISABLES.some((ext) => nom.endsWith(ext))
  ) {
    return "image";
  }
  return null;
}

/** Déclenche le téléchargement navigateur d'un Blob avec libération différée de l'URL objet. */
export function declencherTelechargementDocument(blob: Blob, nomFichier: string): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nomFichier || "document";
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
