/**
 * La prise de vue du rapport journalier — compression et géolocalisation.
 *
 * SFD F2 §5.1 : la photo est compressée **avant l'envoi** (1 200 px au plus,
 * qualité 70 %), horodatée en UTC et géolocalisée. Sur un chantier en région,
 * une photo de 6 Mo prise au téléphone ne passerait pas la connexion ; et le
 * hachage d'intégrité se calcule au serveur, jamais ici (RG-F2-10).
 *
 * Code de navigateur, sans React : il ne s'appelle que depuis un geste.
 */

import { tronquerNomFichier } from "./regles";
import { nouvelleCle } from "./validations";
import type { PhotoSaisie, PieceJointe } from "./types";

const COTE_MAX = 1200;
const QUALITE = 0.7;
const QUALITE_REPLI = 0.55;
/** Aligné sur `TAILLE_MAX_PHOTO_OCTETS` du backend (2 Mio après compression). */
export const TAILLE_MAX_PHOTO_COMPRESSEE = 2 * 1024 * 1024;
/** Le GPS d'un téléphone met parfois longtemps à se fixer : on borne l'attente à 4 s. */
const DELAI_GPS_MS = 4000;

/**
 * Correspondance canonique extension → type MIME accepté par le backend
 * (`MIME_DOCUMENTS_AUTORISES`). Indispensable sur Android/iOS/Windows où
 * `fichier.type` arrive souvent vide ou en `application/octet-stream` pour Word/Excel.
 */
const MIME_DOCUMENT_PAR_EXTENSION: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

const MIMES_DOCUMENT_VALIDES = new Set(Object.values(MIME_DOCUMENT_PAR_EXTENSION));

export type PositionGps = { latitude: number; longitude: number } | null;

export type ResultatPhotoLot =
  | { ok: true; photo: PhotoSaisie }
  | { ok: false; fichier: File; raison: "photo_trop_lourde" | "image_illisible" };

function tailleOctetsDataUrl(dataUrl: string): number {
  const virgule = dataUrl.indexOf(",");
  if (virgule < 0) return dataUrl.length;
  const base64 = dataUrl.slice(virgule + 1);
  const bourrage = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - bourrage);
}

function typeMimeDocumentCanonique(fichier: File): string {
  const brut = (fichier.type || "").split(";")[0].trim().toLowerCase();
  if (brut && MIMES_DOCUMENT_VALIDES.has(brut)) return brut;
  const nom = fichier.name.trim().toLowerCase();
  const point = nom.lastIndexOf(".");
  if (point >= 0) {
    const ext = nom.slice(point);
    const infere = MIME_DOCUMENT_PAR_EXTENSION[ext];
    if (infere) return infere;
  }
  return brut || "application/octet-stream";
}

function normaliserEnteteDataUrl(dataUrl: string, typeMime: string): string {
  const virgule = dataUrl.indexOf(",");
  if (virgule < 0) return dataUrl;
  const entete = dataUrl.slice(0, virgule);
  const charge = dataUrl.slice(virgule + 1);
  if (entete.toLowerCase() === `data:${typeMime};base64`) return dataUrl;
  if (entete.toLowerCase().endsWith(";base64")) {
    return `data:${typeMime};base64,${charge}`;
  }
  return dataUrl;
}

function lireImage(fichier: File): Promise<HTMLImageElement> {
  return new Promise((resoudre, rejeter) => {
    const url = URL.createObjectURL(fichier);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resoudre(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      rejeter(new Error("image_illisible"));
    };
    image.src = url;
  });
}

/** L'image ramenée à 1 200 px sur son grand côté, en JPEG 70 % (2 Mio max). */
export async function compresserPhoto(fichier: File): Promise<string> {
  const image = await lireImage(fichier);
  const echelle = Math.min(1, COTE_MAX / Math.max(image.naturalWidth, image.naturalHeight));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.naturalWidth * echelle);
  toile.height = Math.round(image.naturalHeight * echelle);
  const contexte = toile.getContext("2d");
  if (!contexte) throw new Error("canvas_indisponible");
  contexte.drawImage(image, 0, 0, toile.width, toile.height);
  let dataUrl = toile.toDataURL("image/jpeg", QUALITE);
  if (tailleOctetsDataUrl(dataUrl) > TAILLE_MAX_PHOTO_COMPRESSEE) {
    dataUrl = toile.toDataURL("image/jpeg", QUALITE_REPLI);
  }
  if (tailleOctetsDataUrl(dataUrl) > TAILLE_MAX_PHOTO_COMPRESSEE) {
    throw new Error("photo_trop_lourde");
  }
  return dataUrl;
}

/** La position du téléphone, ou `null` si elle est refusée, absente ou trop lente. */
export function positionActuelle(): Promise<PositionGps> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resoudre) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resoudre({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => resoudre(null),
      { enableHighAccuracy: true, timeout: DELAI_GPS_MS, maximumAge: 60_000 },
    );
  });
}

/** Une photo prête pour le rapport : compressée, horodatée, géolocalisée si possible. */
export async function preparerPhoto(
  fichier: File,
  positionFixe?: PositionGps,
): Promise<PhotoSaisie> {
  const [url, position] =
    positionFixe !== undefined
      ? [await compresserPhoto(fichier), positionFixe]
      : await Promise.all([compresserPhoto(fichier), positionActuelle()]);
  return {
    cle: nouvelleCle(),
    elementId: null,
    url,
    legende: "",
    priseLe: new Date().toISOString(),
    latitude: position?.latitude ?? null,
    longitude: position?.longitude ?? null,
  };
}

/**
 * Prépare un lot de photos en une seule demande GPS partagée : rapide et
 * résilient (un fichier illisible ou trop lourd ne bloque pas les suivants).
 */
export async function preparerLotPhotos(fichiers: File[]): Promise<ResultatPhotoLot[]> {
  if (fichiers.length === 0) return [];
  const promessePosition = positionActuelle();
  const compressions = await Promise.all(
    fichiers.map(async (fichier) => {
      try {
        const url = await compresserPhoto(fichier);
        return { ok: true as const, fichier, url };
      } catch (erreur) {
        const raison =
          erreur instanceof Error && erreur.message === "photo_trop_lourde"
            ? ("photo_trop_lourde" as const)
            : ("image_illisible" as const);
        return { ok: false as const, fichier, raison };
      }
    }),
  );
  const position = await promessePosition;
  const horodatage = new Date().toISOString();

  return compressions.map((item) => {
    if (!item.ok) return { ok: false, fichier: item.fichier, raison: item.raison };
    return {
      ok: true,
      photo: {
        cle: nouvelleCle(),
        elementId: null,
        url: item.url,
        legende: "",
        priseLe: horodatage,
        latitude: position?.latitude ?? null,
        longitude: position?.longitude ?? null,
      },
    };
  });
}

/**
 * Un document joint, tel quel : pas de compression, mais type MIME normalisé
 * (Android/iOS/Windows) et contrôle de fichier non vide avant l'envoi.
 */
export function lirePieceJointe(fichier: File): Promise<PieceJointe> {
  if (fichier.size <= 0) {
    return Promise.reject(new Error("fichier_vide"));
  }
  const typeMime = typeMimeDocumentCanonique(fichier);
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () =>
      resoudre({
        cle: nouvelleCle(),
        nom: tronquerNomFichier(fichier.name, 200),
        type: typeMime,
        taille: fichier.size,
        url: normaliserEnteteDataUrl(String(lecteur.result), typeMime),
      });
    lecteur.onerror = () => rejeter(new Error("fichier_illisible"));
    lecteur.readAsDataURL(fichier);
  });
}
