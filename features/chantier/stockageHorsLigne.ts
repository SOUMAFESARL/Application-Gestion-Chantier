/**
 * Stockage hors ligne robuste du journal de chantier (IndexedDB).
 *
 * `localStorage` plafonne autour de 5 Mo sur mobile et échoue dès qu'un rapport
 * embarque plusieurs photos compressées. Ce module stocke dans IndexedDB
 * (`ccd-chantier-hors-ligne`) trois tables indexées par `(utilisateurId, projetId, date, poste)` :
 *
 * - `preparations` : le paquet préparé (`lots`, `activites`, `equipes`, `materiaux`, etc.)
 *   pour ouvrir le formulaire sans réseau ;
 * - `brouillons` : la saisie complète en cours, photos comprises ;
 * - `fileSync` : les rapports enregistrés ou soumis hors ligne en attente d'envoi
 *   automatique dès le retour de la connexion.
 *
 * Garde une compatibilité descendante avec `brouillonLocal.ts` (`localStorage`) pour ne
 * perdre aucun brouillon déjà ouvert lors de la bascule.
 */

import { ErreurApi } from "@/lib/api";

import { effacerCopieLocale, lireCopieLocale } from "./brouillonLocal";
import type { PosteJournal, PreparationSaisie, SaisieRapport } from "./types";
import type { ValeursRapport } from "./validations";

const NOM_BASE = "ccd-chantier-hors-ligne";
const VERSION_BASE = 1;
const STORE_PREPARATIONS = "preparations";
const STORE_BROUILLONS = "brouillons";
const STORE_FILE_SYNC = "fileSync";

export const EVENEMENT_SYNC_JOURNAL = "ccd:journal-sync-modifie";

export interface BrouillonIndexedDb {
  cle: string;
  utilisateurId: string | null;
  projetId: string;
  date: string;
  poste: PosteJournal;
  modifieLe: string;
  valeurs: ValeursRapport;
}

export interface PreparationIndexedDb {
  cle: string;
  utilisateurId: string | null;
  projetId: string;
  date: string;
  poste: PosteJournal;
  misAJourLe: string;
  preparation: PreparationSaisie;
}

export type StatutTacheSync = "EN_ATTENTE" | "EN_COURS" | "CONFLIT_A_RESOUDRE";

export interface TacheSyncJournal {
  cle: string;
  utilisateurId: string | null;
  projetId: string;
  projetNom: string;
  date: string;
  poste: PosteJournal;
  saisie: SaisieRapport;
  valeurs: ValeursRapport;
  soumettre: boolean;
  tentatives: number;
  creeLe: string;
  derniereTentativeLe: string | null;
  statut: StatutTacheSync;
  dernierMessage: string | null;
}

export function cleStockageJournal(
  utilisateurId: string | null,
  projetId: string,
  date: string,
  poste: PosteJournal = "JOURNEE",
): string {
  return `${utilisateurId ?? "anonyme"}::${projetId}::${date}::${poste}`;
}

function indexedDbDisponible(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function notifierChangement(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENEMENT_SYNC_JOURNAL));
}

function ouvrirBase(): Promise<IDBDatabase | null> {
  if (!indexedDbDisponible()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(NOM_BASE, VERSION_BASE);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PREPARATIONS)) {
          db.createObjectStore(STORE_PREPARATIONS, { keyPath: "cle" });
        }
        if (!db.objectStoreNames.contains(STORE_BROUILLONS)) {
          db.createObjectStore(STORE_BROUILLONS, { keyPath: "cle" });
        }
        if (!db.objectStoreNames.contains(STORE_FILE_SYNC)) {
          db.createObjectStore(STORE_FILE_SYNC, { keyPath: "cle" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function lireEnregistrement<T>(storeNom: string, cle: string): Promise<T | null> {
  const db = await ouvrirBase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeNom, "readonly");
      const req = tx.objectStore(storeNom).get(cle);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    } finally {
      db.close();
    }
  });
}

async function ecrireEnregistrement<T>(storeNom: string, valeur: T): Promise<boolean> {
  const db = await ouvrirBase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeNom, "readwrite");
      tx.objectStore(storeNom).put(valeur);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    } finally {
      db.close();
    }
  });
}

async function supprimerEnregistrement(storeNom: string, cle: string): Promise<void> {
  const db = await ouvrirBase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeNom, "readwrite");
      tx.objectStore(storeNom).delete(cle);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    } finally {
      db.close();
    }
  });
}

async function listerStore<T>(storeNom: string): Promise<T[]> {
  const db = await ouvrirBase();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeNom, "readonly");
      const req = tx.objectStore(storeNom).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    } finally {
      db.close();
    }
  });
}

/* ------------------------------------------------------------------ *
 * Cache des paquets préparés (hors ligne).
 * ------------------------------------------------------------------ */

export async function sauvegarderPreparationHorsLigne(
  utilisateurId: string | null,
  projetId: string,
  date: string,
  poste: PosteJournal,
  preparation: PreparationSaisie,
): Promise<void> {
  const cle = cleStockageJournal(utilisateurId, projetId, date, poste);
  await ecrireEnregistrement<PreparationIndexedDb>(STORE_PREPARATIONS, {
    cle,
    utilisateurId,
    projetId,
    date,
    poste,
    misAJourLe: new Date().toISOString(),
    preparation,
  });
}

export async function lirePreparationHorsLigne(
  utilisateurId: string | null,
  projetId: string,
  date: string,
  poste: PosteJournal,
): Promise<PreparationSaisie | null> {
  const cle = cleStockageJournal(utilisateurId, projetId, date, poste);
  const enreg = await lireEnregistrement<PreparationIndexedDb>(STORE_PREPARATIONS, cle);
  return enreg?.preparation ?? null;
}

/* ------------------------------------------------------------------ *
 * Brouillons complets (avec photos base64 intactes).
 * ------------------------------------------------------------------ */

export async function lireBrouillonHorsLigne(
  utilisateurId: string | null,
  projetId: string,
  date: string,
  poste: PosteJournal = "JOURNEE",
): Promise<BrouillonIndexedDb | null> {
  const cle = cleStockageJournal(utilisateurId, projetId, date, poste);
  const idb = await lireEnregistrement<BrouillonIndexedDb>(STORE_BROUILLONS, cle);
  if (idb) return idb;
  if (poste === "JOURNEE") {
    const heritage = lireCopieLocale(projetId, date, utilisateurId);
    if (heritage) {
      return {
        cle,
        utilisateurId,
        projetId,
        date,
        poste: (heritage.valeurs.poste as PosteJournal | undefined) ?? "JOURNEE",
        modifieLe: heritage.modifieLe,
        valeurs: heritage.valeurs,
      };
    }
  }
  return null;
}

export async function ecrireBrouillonHorsLigne(
  utilisateurId: string | null,
  projetId: string,
  date: string,
  poste: PosteJournal,
  valeurs: ValeursRapport,
): Promise<void> {
  const cle = cleStockageJournal(utilisateurId, projetId, date, poste);
  await ecrireEnregistrement<BrouillonIndexedDb>(STORE_BROUILLONS, {
    cle,
    utilisateurId,
    projetId,
    date,
    poste,
    modifieLe: new Date().toISOString(),
    valeurs,
  });
  notifierChangement();
}

export async function supprimerBrouillonHorsLigne(
  utilisateurId: string | null,
  projetId: string,
  date: string,
  poste: PosteJournal = "JOURNEE",
): Promise<void> {
  const cle = cleStockageJournal(utilisateurId, projetId, date, poste);
  await supprimerEnregistrement(STORE_BROUILLONS, cle);
  if (poste === "JOURNEE") effacerCopieLocale(projetId, date, utilisateurId);
  notifierChangement();
}

export async function listerBrouillonsHorsLigne(
  utilisateurId: string | null,
): Promise<BrouillonIndexedDb[]> {
  const tous = await listerStore<BrouillonIndexedDb>(STORE_BROUILLONS);
  return tous.filter((b) => (b.utilisateurId ?? null) === (utilisateurId ?? null));
}

/* ------------------------------------------------------------------ *
 * File d'attente de synchronisation automatique.
 * ------------------------------------------------------------------ */

export async function enfilerSyncJournal(params: {
  utilisateurId: string | null;
  projetId: string;
  projetNom: string;
  date: string;
  poste: PosteJournal;
  saisie: SaisieRapport;
  valeurs: ValeursRapport;
  soumettre: boolean;
}): Promise<TacheSyncJournal> {
  const cle = cleStockageJournal(params.utilisateurId, params.projetId, params.date, params.poste);
  const tache: TacheSyncJournal = {
    cle,
    utilisateurId: params.utilisateurId,
    projetId: params.projetId,
    projetNom: params.projetNom,
    date: params.date,
    poste: params.poste,
    saisie: params.saisie,
    valeurs: params.valeurs,
    soumettre: params.soumettre,
    tentatives: 0,
    creeLe: new Date().toISOString(),
    derniereTentativeLe: null,
    statut: "EN_ATTENTE",
    dernierMessage: null,
  };
  await ecrireEnregistrement(STORE_FILE_SYNC, tache);
  // Conserver aussi le brouillon complet tant que le serveur n'a pas accusé réception.
  await ecrireBrouillonHorsLigne(
    params.utilisateurId,
    params.projetId,
    params.date,
    params.poste,
    params.valeurs,
  );
  notifierChangement();
  return tache;
}

export async function listerFileSyncJournal(
  utilisateurId: string | null,
): Promise<TacheSyncJournal[]> {
  const toutes = await listerStore<TacheSyncJournal>(STORE_FILE_SYNC);
  return toutes
    .filter((t) => (t.utilisateurId ?? null) === (utilisateurId ?? null))
    .sort((a, b) => a.creeLe.localeCompare(b.creeLe));
}

export async function retirerDeFileSyncJournal(cle: string): Promise<void> {
  await supprimerEnregistrement(STORE_FILE_SYNC, cle);
  notifierChangement();
}

export async function marquerStatutTacheSync(
  tache: TacheSyncJournal,
  statut: StatutTacheSync,
  message: string | null = null,
): Promise<void> {
  await ecrireEnregistrement<TacheSyncJournal>(STORE_FILE_SYNC, {
    ...tache,
    statut,
    dernierMessage: message,
    tentatives: tache.tentatives + 1,
    derniereTentativeLe: new Date().toISOString(),
  });
  notifierChangement();
}

export interface ResultatSyncLot {
  synchronises: number;
  conflits: number;
  enAttenteReseau: number;
  messages: string[];
}

export type EnvoyeurSyncJournal = (
  saisie: SaisieRapport,
  soumettre: boolean,
) => Promise<{
  soumis: boolean;
  reference: string | null;
  lignesRefusees: { section: string; detail: string }[];
  erreursSoumission: Record<string, string>;
}>;

let verrouSync: Promise<ResultatSyncLot> | null = null;

/**
 * Vide séquentiellement la file d'attente de l'utilisateur courant.
 * Un singleton empêche deux déclencheurs (`online` + focus) d'envoyer le même rapport.
 */
export async function executerFileSyncJournal(
  utilisateurId: string | null,
  envoyer: EnvoyeurSyncJournal,
): Promise<ResultatSyncLot> {
  if (verrouSync) return verrouSync;
  verrouSync = (async () => {
    const resultat: ResultatSyncLot = {
      synchronises: 0,
      conflits: 0,
      enAttenteReseau: 0,
      messages: [],
    };
    if (typeof navigator !== "undefined" && !navigator.onLine) return resultat;

    const file = await listerFileSyncJournal(utilisateurId);
    for (const tache of file) {
      if (tache.statut === "CONFLIT_A_RESOUDRE") continue;
      await ecrireEnregistrement<TacheSyncJournal>(STORE_FILE_SYNC, {
        ...tache,
        statut: "EN_COURS",
      });
      try {
        const rep = await envoyer(tache.saisie, tache.soumettre);
        if (tache.soumettre && !rep.soumis) {
          const premierMsg = Object.values(rep.erreursSoumission)[0] ?? null;
          await marquerStatutTacheSync(tache, "CONFLIT_A_RESOUDRE", premierMsg);
          resultat.conflits += 1;
          if (premierMsg) resultat.messages.push(premierMsg);
          continue;
        }
        await retirerDeFileSyncJournal(tache.cle);
        await supprimerBrouillonHorsLigne(
          tache.utilisateurId,
          tache.projetId,
          tache.date,
          tache.poste,
        );
        resultat.synchronises += 1;
      } catch (err) {
        if (err instanceof ErreurApi && !err.estTemporaire) {
          await marquerStatutTacheSync(tache, "CONFLIT_A_RESOUDRE", err.message);
          resultat.conflits += 1;
          if (err.message) resultat.messages.push(err.message);
        } else {
          await marquerStatutTacheSync(
            tache,
            "EN_ATTENTE",
            err instanceof Error ? err.message : null,
          );
          resultat.enAttenteReseau += 1;
          break;
        }
      }
    }
    return resultat;
  })();

  try {
    return await verrouSync;
  } finally {
    verrouSync = null;
  }
}
