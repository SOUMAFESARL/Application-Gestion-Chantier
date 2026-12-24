/**
 * Règles pures du domaine Études & Visas techniques (couche 2, zéro React).
 */

import type {
  AvisVisaEtude,
  DossierEtude,
  EtapeVisa,
  StatutDossierEtude,
  VisaEtude,
} from "./types";

export const TAILLE_MAX_FICHIER_ETUDE_OCTETS = 200 * 1024 * 1024;
export const LONGUEUR_MIN_MOTIF_DEROGATION = 30;
export const LONGUEUR_MIN_MOTIF_REVOCATION = 10;

export type FiltreStatutDossierEtude = "TOUS" | StatutDossierEtude | "EN_RETARD";

export type TypeApercuFichierEtude = "pdf" | "image" | null;

/** Détermine si une pièce d'étude se prévisualise en plein écran PDF ou en visionneuse photo. */
export function typeApercuFichierEtude(
  mimeType: string | null | undefined,
  nomFichier: string | null | undefined,
): TypeApercuFichierEtude {
  const mime = (mimeType ?? "").toLowerCase();
  const nom = (nomFichier ?? "").trim().toLowerCase();
  if (mime === "application/pdf" || nom.endsWith(".pdf")) {
    return "pdf";
  }
  if (
    mime.startsWith("image/") ||
    [".jpg", ".jpeg", ".png", ".webp"].some((ext) => nom.endsWith(ext))
  ) {
    return "image";
  }
  return null;
}

/** Valide un fichier déposé selon les extensions autorisées et le plafond 200 Mo. */
export function codeErreurFichierEtude(
  fichier: File,
  extensionsAutorisees: readonly string[],
): "extension" | "taille" | "vide" | null {
  if (fichier.size <= 0) return "vide";
  if (fichier.size > TAILLE_MAX_FICHIER_ETUDE_OCTETS) return "taille";
  const nom = fichier.name.trim().toLowerCase();
  const ok = extensionsAutorisees.some((ext) => nom.endsWith(ext.toLowerCase()));
  return ok ? null : "extension";
}

/** Verdict le plus récent pour une étape donnée sur la version courante du dossier. */
export function verdictPourEtape(
  dossier: DossierEtude,
  etape: EtapeVisa,
): AvisVisaEtude | "EN_ATTENTE" {
  const numVersion = dossier.versionCourante?.numero ?? 0;
  const visa = dossier.visas.find(
    (v) => v.etape === etape && v.numeroVersion === numVersion,
  );
  return visa?.avis ?? "EN_ATTENTE";
}

/** Retourne le dernier visa VAO sur la version courante et l'étape donnée, le cas échéant. */
export function dernierVaoActif(dossier: DossierEtude): VisaEtude | null {
  if (dossier.statut !== "RESERVES_A_LEVER") return null;
  const numVersion = dossier.versionCourante?.numero ?? 0;
  return (
    dossier.visas.find(
      (v) =>
        v.numeroVersion === numVersion &&
        v.etape === dossier.etapeCourante &&
        v.avis === "VAO",
    ) ?? null
  );
}

/**
 * Associe chaque tâche d'étude du découpage aux dossiers de visas qui la couvrent
 * directement ou via l'un de ses parents classés en Étude.
 */
export function dossiersParElementEtude(
  dossiers: readonly DossierEtude[],
  casesEtudes: readonly { id: string; parentId: string | null }[] = [],
): Map<string, DossierEtude[]> {
  const directs = new Map<string, DossierEtude[]>();
  for (const dossier of dossiers) {
    for (const elementId of dossier.elementsIds) {
      const liste = directs.get(elementId) ?? [];
      liste.push(dossier);
      directs.set(elementId, liste);
    }
  }
  if (casesEtudes.length === 0) return directs;

  const parentParId = new Map<string, string | null>();
  for (const c of casesEtudes) {
    parentParId.set(c.id, c.parentId);
  }

  const carte = new Map<string, DossierEtude[]>(directs);
  for (const c of casesEtudes) {
    const vus = new Set<string>();
    const cumules: DossierEtude[] = [];
    let courant: string | null = c.id;
    let garde = 0;
    while (courant && garde < 30) {
      garde += 1;
      for (const d of directs.get(courant) ?? []) {
        if (!vus.has(d.id)) {
          vus.add(d.id);
          cumules.push(d);
        }
      }
      courant = parentParId.get(courant) ?? null;
    }
    if (cumules.length > 0) {
      carte.set(c.id, cumules);
    }
  }
  return carte;
}

/** Filtre la liste des dossiers par recherche texte et filtre de statut / retard. */
export function filtrerDossiersEtudes(
  dossiers: readonly DossierEtude[],
  recherche: string,
  filtreStatut: FiltreStatutDossierEtude,
): DossierEtude[] {
  const q = recherche.trim().toLowerCase();
  return dossiers.filter((item) => {
    if (filtreStatut === "EN_RETARD") {
      if (!item.suiviDelai.estEnRetardInstruction) return false;
    } else if (filtreStatut !== "TOUS" && item.statut !== filtreStatut) {
      return false;
    }
    if (!q) return true;
    return (
      item.reference.toLowerCase().includes(q) ||
      item.titre.toLowerCase().includes(q) ||
      (item.tiersBetNom ?? "").toLowerCase().includes(q) ||
      item.elements.some((el) => el.libelle.toLowerCase().includes(q)) ||
      item.elementsTravauxBloques.some((el) => el.libelle.toLowerCase().includes(q))
    );
  });
}
