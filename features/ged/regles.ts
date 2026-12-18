/**
 * Règles métier pures du domaine Gestion Documentaire (GED / F6) — couche 2.
 *
 * Zéro React, zéro réseau, zéro chaîne française en dur : toute erreur ou motif
 * est retourné sous forme de code discriminant traduit côté écran.
 */

import { peutCode } from "@/features/habilitations/regles";
import type { Droits } from "@/features/habilitations/types";
import { ErreurApi } from "@/lib/api";

import type {
  ActionPermissionGed,
  CategorieDocumentGed,
  CriteresDocumentsGed,
  DocumentGed,
  DureePartageHeuresGed,
  LienPartageGed,
  OrigineDocumentGed,
  StatutLienPartageGed,
  TriDocumentsGed,
} from "./types";

/** Les 9 catégories documentaires dans l'ordre du registre backend. */
export const CATEGORIES_GED: readonly CategorieDocumentGed[] = [
  "PLANS",
  "ETUDES_VISAS",
  "CONTRATS",
  "RAPPORTS",
  "PV",
  "QUALITE_HSE",
  "ADMINISTRATIF",
  "PHOTOS",
  "DIVERS",
] as const;

/** Critères de tri serveur de la liste documentaire. */
export const TRIS_GED: readonly TriDocumentsGed[] = [
  "recent",
  "ancien",
  "nom_asc",
  "nom_desc",
  "versions_desc",
  "categorie",
] as const;

/** Durées proposées à la création d'un lien de partage externe. */
export const DUREES_PARTAGE_HEURES_GED: readonly DureePartageHeuresGed[] = [24, 72, 168] as const;

/** Plafond d'un envoi par lot de photos chantier (conforme F6). */
export const MAX_PHOTOS_LOT_GED = 20;

/** Clés i18n des catégories photo BTP suggérées dans le sélecteur dédié. */
export const CLES_CATEGORIES_PHOTOS_SUGGEREES = [
  "avancement",
  "ferraillage",
  "coffrageBeton",
  "terrassement",
  "maconnerie",
  "reseaux",
  "finitions",
  "securiteHse",
  "controle",
  "anomalie",
] as const;

/** Les origines possibles d'un document GED. */
export const ORIGINES_GED: readonly OrigineDocumentGed[] = [
  "MANUEL",
  "F1_CONTRAT",
  "F2_RAPPORT",
  "F9_BRV",
] as const;

/** Extensions autorisées au dépôt GED (F6 + compatibilité F2 .doc/.xls). */
export const EXTENSIONS_AUTORISEES_GED = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
] as const;

/** Extensions autorisées sur la catégorie `PLANS` (inclut AutoCAD `.dwg`). */
export const EXTENSIONS_AUTORISEES_PLANS_GED = [
  ...EXTENSIONS_AUTORISEES_GED,
  ".dwg",
] as const;

/** Retourne les extensions autorisées selon la catégorie GED ciblée (`.dwg` sur Plans & Études). */
export function extensionsAutoriseesPourCategorie(
  categorie?: CategorieDocumentGed | "",
): readonly string[] {
  return categorie === "PLANS" || categorie === "ETUDES_VISAS"
    ? EXTENSIONS_AUTORISEES_PLANS_GED
    : EXTENSIONS_AUTORISEES_GED;
}

/** Valeur prête pour l'attribut HTML `accept` de `<input type="file">`. */
export const ACCEPT_FICHIERS_GED = EXTENSIONS_AUTORISEES_GED.join(",");

/** Valeur `accept` adaptée à la catégorie sélectionnée (inclut `.dwg` sur Plans et Études & Visas). */
export function acceptFichiersPourCategorie(categorie?: CategorieDocumentGed | ""): string {
  return extensionsAutoriseesPourCategorie(categorie).join(",");
}

/** Taille maximale par fichier : 200 Mo. */
export const TAILLE_MAX_DOCUMENT_GED = 200 * 1024 * 1024;

/** Durée de validité d'un lien de partage externe par défaut : 72 heures. */
export const DUREE_PARTAGE_HEURES = 72;

/** Critères vierges de la liste GED. */
export const CRITERES_DOCUMENTS_GED_VIDES: CriteresDocumentsGed = {
  recherche: "",
  projetId: "",
  categorie: "",
  categoriePhoto: "",
  elementId: "",
  origine: "",
  referencesUniquement: false,
  dateDebut: "",
  dateFin: "",
  tri: "recent",
};

/** Code d'erreur retourné lors de la validation d'un fichier GED. */
export type ErreurFichierGed = "extension" | "extensionDwgHorsPlans" | "taille" | "vide";

/**
 * Valide un fichier avant dépôt ou nouvelle version :
 * - fichier non vide (> 0 octet) ;
 * - extension dans `.pdf`, `.jpg`, `.jpeg`, `.png`, `.doc`, `.docx`, `.xls`, `.xlsx`,
 *   plus `.dwg` uniquement si `categorie === "PLANS"` ;
 * - taille <= 200 Mo.
 */
export function validerFichierGed(
  fichier: File,
  categorie?: CategorieDocumentGed | "",
): ErreurFichierGed | null {
  if (fichier.size <= 0) return "vide";

  const nom = fichier.name.trim().toLowerCase();
  const dernierPoint = nom.lastIndexOf(".");
  const extension = dernierPoint >= 0 ? nom.slice(dernierPoint) : "";
  if (extension === ".dwg") {
    if (categorie !== "PLANS" && categorie !== "ETUDES_VISAS") {
      return "extensionDwgHorsPlans";
    }
  } else if (!(EXTENSIONS_AUTORISEES_GED as readonly string[]).includes(extension)) {
    return "extension";
  }

  if (fichier.size > TAILLE_MAX_DOCUMENT_GED) {
    return "taille";
  }

  return null;
}

/** Extrait l'extension en majuscules sans point (« PDF », « DOCX »), ou `""`. */
export function extraireExtensionFichier(nomFichier: string | null | undefined): string {
  if (!nomFichier) return "";
  const propre = nomFichier.trim();
  const index = propre.lastIndexOf(".");
  if (index <= 0 || index === propre.length - 1) return "";
  return propre.slice(index + 1).toUpperCase();
}

/** Propose un titre lisible depuis un nom de fichier (sans extension, `_`/`-` → espaces). */
export function nomDocumentDepuisFichier(nomFichier: string): string {
  return nomFichier
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ *
 * Habilitations GED (miroir strict de `apps/ged/permissions.py`).
 * ------------------------------------------------------------------ */

/** Construit le code de permission normalisé `ged.<action>_<categorie>`. */
export function codePermissionGed(
  action: ActionPermissionGed,
  categorie: CategorieDocumentGed,
): string {
  return `ged.${action}_${categorie.toLowerCase()}`;
}

/** Le compte peut-il voir la catégorie donnée ? */
export function peutVoirCategorie(
  droits: Droits | null,
  categorie: CategorieDocumentGed,
): boolean {
  return peutCode(droits, codePermissionGed("voir", categorie));
}

/** Le compte peut-il déposer ou mettre à jour des documents dans la catégorie donnée ? */
export function peutDeposerCategorie(
  droits: Droits | null,
  categorie: CategorieDocumentGed,
): boolean {
  return peutCode(droits, codePermissionGed("deposer", categorie));
}

/** Catégories visibles pour ce compte dans l'ordre du registre. */
export function categoriesVisiblesGed(droits: Droits | null): CategorieDocumentGed[] {
  return CATEGORIES_GED.filter((categorie) => peutVoirCategorie(droits, categorie));
}

/** Catégories dans lesquelles ce compte peut déposer un document. */
export function categoriesDeposablesGed(droits: Droits | null): CategorieDocumentGed[] {
  return CATEGORIES_GED.filter((categorie) => peutDeposerCategorie(droits, categorie));
}

/** Le compte a-t-il accès en consultation à la GED ? */
export function peutConsulterGed(droits: Droits | null): boolean {
  return peutCode(droits, "ged.lire") || categoriesVisiblesGed(droits).length > 0;
}

/** Le compte peut-il télécharger un document GED ? */
export function peutTelechargerGed(droits: Droits | null): boolean {
  return peutCode(droits, "ged.telecharger");
}

/**
 * Suppression autorisée uniquement sur un document manuel (`!estAutomatique`)
 * avec l'autorité AD/CP + `ged.supprimer_<categorie>` (drapeau SSOT serveur en priorité).
 */
export function peutSupprimerDocument(
  droits: Droits | null,
  document: Pick<DocumentGed, "estAutomatique" | "categorie" | "peutSupprimer">,
): boolean {
  if (document.estAutomatique) return false;
  if (document.peutSupprimer !== undefined) return Boolean(document.peutSupprimer);
  return peutCode(droits, codePermissionGed("supprimer", document.categorie));
}

/** Explique pourquoi un document ne peut pas être supprimé (pour l'info-bulle). */
export function motifRefusSuppressionDocument(
  droits: Droits | null,
  document: Pick<DocumentGed, "estAutomatique" | "categorie" | "peutSupprimer">,
): "automatique" | "permission" | null {
  if (document.estAutomatique) return "automatique";
  if (!peutSupprimerDocument(droits, document)) return "permission";
  return null;
}

/** Épingler ou désépingler un document comme référence exige `ged.deposer_<categorie>`. */
export function peutEpinglerDocument(
  droits: Droits | null,
  document: Pick<DocumentGed, "categorie">,
): boolean {
  return peutDeposerCategorie(droits, document.categorie);
}

/** Ajouter une nouvelle version est interdit sur les pièces archivées automatiquement ou projet clos. */
export function peutAjouterVersionDocument(
  droits: Droits | null,
  document: Pick<DocumentGed, "estAutomatique" | "categorie" | "projetModifiable" | "peutVersionner">,
): boolean {
  if (document.peutVersionner !== undefined) return Boolean(document.peutVersionner);
  if (document.projetModifiable === false) return false;
  if (document.estAutomatique) return false;
  return peutDeposerCategorie(droits, document.categorie);
}

/** Modifier les métadonnées (titre/description, et tag tâche/catégorie photo pour les photos terrain). */
export function peutModifierMetadonneesDocument(
  droits: Droits | null,
  document: Pick<
    DocumentGed,
    "estAutomatique" | "categorie" | "projetModifiable" | "peutModifierMetadonnees"
  >,
): boolean {
  if (document.peutModifierMetadonnees !== undefined) {
    return Boolean(document.peutModifierMetadonnees);
  }
  if (document.projetModifiable === false) return false;
  if (document.estAutomatique && document.categorie !== "PHOTOS") return false;
  return peutDeposerCategorie(droits, document.categorie);
}

/**
 * Partager un lien externe 72 h est strictement réservé aux profils AD / DG / DO / CP.
 * Suit le drapeau SSOT `peutPartager` calculé par Django (fermé par défaut hors direction).
 */
export function peutPartagerDocument(
  droits: Droits | null,
  document: Pick<DocumentGed, "categorie" | "peutPartager">,
): boolean {
  if (document.peutPartager !== undefined) return Boolean(document.peutPartager);
  return Boolean(droits?.estDirection) && peutVoirCategorie(droits, document.categorie);
}

/**
 * Consulter le journal des consultations et suppressions est strictement réservé à AD / DG / DO / CP.
 * Suit le drapeau SSOT `peutVoirHistorique` calculé par Django (fermé par défaut hors direction).
 */
export function peutVoirHistoriqueDocument(
  droits: Droits | null,
  document: Pick<DocumentGed, "categorie" | "peutVoirHistorique">,
): boolean {
  if (document.peutVoirHistorique !== undefined) return Boolean(document.peutVoirHistorique);
  return Boolean(droits?.estDirection) && peutVoirCategorie(droits, document.categorie);
}

/* ------------------------------------------------------------------ *
 * Filtrage, comptage et tri des documents.
 * ------------------------------------------------------------------ */

function normaliserTexte(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function horodatageDocument(document: DocumentGed): number {
  const brut = document.versionActive?.creeLe || document.modifieLe || document.creeLe;
  const temps = Date.parse(brut);
  return Number.isNaN(temps) ? 0 : temps;
}

function dateIsoCourte(valeur: string | null | undefined): string {
  if (!valeur) return "";
  return valeur.slice(0, 10);
}

/**
 * Tri réglementaire GED :
 * 1. Documents de référence épinglés en tête (`estReference DESC`) ;
 * 2. Date de dernière mise à jour décroissante.
 */
export function trierDocumentsGed(documents: readonly DocumentGed[]): DocumentGed[] {
  return [...documents].sort((a, b) => {
    if (a.estReference !== b.estReference) {
      return a.estReference ? -1 : 1;
    }
    return horodatageDocument(b) - horodatageDocument(a);
  });
}

/**
 * Filtre et trie les documents GED selon tous les critères combinés :
 * recherche texte, catégorie, origine, projet, références uniquement et plage de dates.
 */
export function filtrerDocumentsGed(
  documents: readonly DocumentGed[],
  criteres: CriteresDocumentsGed,
): DocumentGed[] {
  const terme = normaliserTexte(criteres.recherche);

  const filtres = documents.filter((doc) => {
    if (criteres.projetId && doc.projetId !== criteres.projetId) return false;
    if (criteres.categorie && doc.categorie !== criteres.categorie) return false;
    if (criteres.origine && doc.origine !== criteres.origine) return false;
    if (criteres.referencesUniquement && !doc.estReference) return false;

    if (criteres.dateDebut || criteres.dateFin) {
      const jourDoc = dateIsoCourte(doc.versionActive?.creeLe || doc.creeLe);
      if (!jourDoc) return false;
      if (criteres.dateDebut && jourDoc < criteres.dateDebut) return false;
      if (criteres.dateFin && jourDoc > criteres.dateFin) return false;
    }

    if (terme) {
      const champs = [
        doc.nom,
        doc.description,
        doc.versionActive?.nomFichier ?? "",
        doc.versionActive?.commentaire ?? "",
        doc.projetNom,
        doc.projetReference,
        doc.createur?.nomComplet ?? "",
        doc.versionActive?.auteur?.nomComplet ?? "",
      ];
      const correspond = champs.some((champ) => normaliserTexte(champ).includes(terme));
      if (!correspond) return false;
    }

    return true;
  });

  return trierDocumentsGed(filtres);
}

/** Indique si au moins un filtre utilisateur est actif dans la barre d'outils. */
export function criteresGedActifs(
  criteres: CriteresDocumentsGed,
  projetIdFixe?: string,
): boolean {
  return Boolean(
    criteres.recherche.trim() ||
      (!projetIdFixe && criteres.projetId) ||
      criteres.origine ||
      criteres.categoriePhoto.trim() ||
      criteres.elementId ||
      criteres.referencesUniquement ||
      criteres.dateDebut ||
      criteres.dateFin,
  );
}

/** Compte le nombre de documents par catégorie pour les compteurs d'onglets. */
export function compterParCategorieGed(
  documents: readonly DocumentGed[],
): Record<CategorieDocumentGed, number> {
  const compteurs: Record<CategorieDocumentGed, number> = {
    PLANS: 0,
    ETUDES_VISAS: 0,
    CONTRATS: 0,
    RAPPORTS: 0,
    PV: 0,
    QUALITE_HSE: 0,
    ADMINISTRATIF: 0,
    PHOTOS: 0,
    DIVERS: 0,
  };
  for (const doc of documents) {
    compteurs[doc.categorie] += 1;
  }
  return compteurs;
}

/** Indique si le fichier actif peut s'afficher dans l'aperçu intégré (PDF ou image). */
export function typeApercuDocument(
  mimeType: string | null | undefined,
  nomFichier: string | null | undefined,
): "pdf" | "image" | null {
  const mime = (mimeType ?? "").toLowerCase();
  const nom = (nomFichier ?? "").toLowerCase();
  if (mime === "application/pdf" || nom.endsWith(".pdf")) return "pdf";
  if (
    mime.startsWith("image/") ||
    [".png", ".jpg", ".jpeg", ".webp"].some((ext) => nom.endsWith(ext))
  ) {
    return "image";
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * Liaisons inter-modules, partages 72 h et empreintes SHA-256.
 * ------------------------------------------------------------------ */

/** Route applicative vers l'écran source d'un document archivé automatiquement. */
export function lienSourceDocument(
  doc: Pick<DocumentGed, "origine" | "projetId" | "sourceLiaison">,
): string | null {
  switch (doc.origine) {
    case "F1_CONTRAT": {
      if (!doc.projetId) return "/projets";
      const typeSource = (doc.sourceLiaison?.typeSource ?? "").toUpperCase();
      const sousType = (doc.sourceLiaison?.sousType ?? "").toUpperCase();
      if (sousType === "AVENANT" || typeSource.includes("AVENANT")) {
        return `/projets/${doc.projetId}/avenants`;
      }
      return `/projets/${doc.projetId}/avenants`;
    }
    case "F2_RAPPORT":
      return "/rapports";
    case "F9_BRV":
      return "/stocks";
    case "MANUEL":
    default:
      return null;
  }
}

/** Détermine si un lien de partage 72 h est expiré ou révoqué. */
export function partageEstExpire(
  partage: Pick<LienPartageGed, "expireLe" | "revoque">,
  maintenant: Date = new Date(),
): boolean {
  if (partage.revoque) return true;
  const echeance = Date.parse(partage.expireLe);
  if (Number.isNaN(echeance)) return true;
  return echeance <= maintenant.getTime();
}

/** Statut synthétique d'un lien de partage 72 h (`actif` | `expire` | `revoque`). */
export function statutLienPartage(
  partage: Pick<LienPartageGed, "expireLe" | "revoque">,
  maintenant: Date = new Date(),
): StatutLienPartageGed {
  if (partage.revoque) return "revoque";
  return partageEstExpire(partage, maintenant) ? "expire" : "actif";
}

/** Abrège une empreinte SHA-256 pour l'affichage en tableau (`a3f19c02e4b1…`). */
export function formaterEmpreinteCourte(
  sha256: string | null | undefined,
  longueur = 12,
): string {
  if (!sha256) return "";
  const propre = sha256.trim();
  if (propre.length <= longueur) return propre;
  return `${propre.slice(0, longueur)}…`;
}

/** Construit l'URL absolue à copier dans le presse-papiers pour un lien de partage. */
export function urlCompletePartage(urlPublique: string, origineNavigateur?: string): string {
  if (!urlPublique) return "";
  if (/^https?:\/\//i.test(urlPublique)) return urlPublique;
  const chemin = urlPublique.startsWith("/") ? urlPublique : `/${urlPublique}`;
  if (!origineNavigateur) return chemin;
  return `${origineNavigateur.replace(/\/$/, "")}${chemin}`;
}

/** Calcule un temps restant estimé en secondes lors d'un envoi XHR, ou `null` si indisponible. */
export function estimerSecondesRestantes(
  debutMs: number,
  octetsEnvoyes: number,
  octetsTotaux: number,
  maintenantMs: number = Date.now(),
): number | null {
  if (octetsEnvoyes <= 0 || octetsTotaux <= 0 || octetsEnvoyes >= octetsTotaux) {
    return null;
  }
  const ecouleSec = (maintenantMs - debutMs) / 1000;
  if (ecouleSec < 0.8) return null;
  const debit = octetsEnvoyes / ecouleSec;
  if (debit <= 0) return null;
  const restantSec = Math.ceil((octetsTotaux - octetsEnvoyes) / debit);
  return Number.isFinite(restantSec) && restantSec > 0 ? restantSec : null;
}

/** Formate une durée courte en secondes (« 45 s », « 2 min 10 s ») avec unités techniques sobres. */
export function formaterDureeCourte(secondes: number): string {
  const s = Math.max(1, Math.round(secondes));
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  const reste = s % 60;
  return reste > 0 ? `${min} min ${reste} s` : `${min} min`;
}

/** Joint des fragments textuels d'une ligne de détail avec « · », hors JSX. */
export function joindreInfosGed(...parties: Array<string | null | undefined>): string {
  return parties.filter((p): p is string => Boolean(p && p.trim())).join(" · ");
}

/** Joint référence et nom de chantier avec « — », hors JSX. */
export function joindreTitreProjetGed(
  reference: string | null | undefined,
  nom: string | null | undefined,
): string {
  return [reference, nom].filter((p): p is string => Boolean(p && p.trim())).join(" — ");
}

/**
 * Détecte une indisponibilité de l'API GED (routes backend non encore déployées : 404 / 503)
 * pour basculer sur un état informatif gracieux avec bouton Réessayer.
 */
export function estApiGedIndisponible(erreur: unknown): boolean {
  if (!(erreur instanceof ErreurApi)) return false;
  return (
    erreur.statut === 404 ||
    erreur.statut === 501 ||
    erreur.statut === 503 ||
    erreur.code === "introuvable" ||
    erreur.code === "service_indisponible"
  );
}
