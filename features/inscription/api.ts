/**
 * Inscription d'une entreprise — contrat T-021.
 *
 * Cinq endpoints **de la plateforme**, appelés sans jeton : au moment de
 * l'inscription, le client n'a pas encore de compte.
 *
 * Deux points du contrat que ce module rend visibles dans les types :
 *   · `POST /inscription/` répond **`202`, toujours** — que l'adresse soit
 *     connue ou non (R-80). L'écran suivant est le même dans les cinq
 *     branches du §2.4 : c'est l'email qui porte la vérité ;
 *   · la réponse ne contient **jamais** le slug avant consommation du jeton
 *     (R-81). `url_connexion` n'apparaît qu'à la fin du provisionnement.
 */

import { apiPlateforme } from "@/lib/api";

const BASE = "/inscription";

// ---------------------------------------------------------------------------
// Types du contrat
// ---------------------------------------------------------------------------
export interface DemandeInscription {
  /** UUID **fourni par le client** — conventions A7. Généré au montage du formulaire. */
  id: string;
  raison_sociale: string;
  pays: string;
  email: string;
  cgu_acceptees: boolean;
}

export interface AccuseInscription {
  id: string;
  statut: "EN_ATTENTE";
  email: string;
  /** Validité du lien d'activation, en secondes — 48 h. */
  expire_dans: number;
}

export interface ContenuJeton {
  raison_sociale: string;
  email: string;
  pays: string;
  expire_dans: number;
}

export interface Activation {
  jeton: string;
  nom: string;
  prenom: string;
  mot_de_passe: string;
}

/**
 * L'espace est créé dans la transaction même de l'activation (D9, R-12) : le serveur répond
 * `PRET`, et la sonde le confirme dès son premier appel.
 */
export interface AccuseActivation {
  suivi: string;
  statut: "PRET";
  access?: string;
  refresh?: string;
  expire_dans?: number;
  utilisateur?: {
    id: string;
    email: string;
    nom: string;
    prenom: string;
    role_global: string;
    is_dg: boolean;
    is_owner: boolean;
    langue?: string;
  };
}

export type EtatProvisionnement =
  | { statut: "PROVISIONNEMENT" }
  | { statut: "PRET"; url_connexion: string }
  | { statut: "ECHEC" };

/**
 * Les pays autorisés à l'inscription — alignés sur `PAYS_AUTORISES` du serveur.
 */
export const PAYS = [
  "CI",
  "SN",
  "CM",
  "BF",
  "ML",
  "TG",
  "BJ",
  "GN",
  "GA",
] as const;

// ---------------------------------------------------------------------------
// Appels
// ---------------------------------------------------------------------------
export function deposerInscription(demande: DemandeInscription): Promise<AccuseInscription> {
  return apiPlateforme.creer<AccuseInscription>(`${BASE}/`, demande);
}

export function renvoyerEmail(id: string): Promise<{ statut: string }> {
  return apiPlateforme.creer<{ statut: string }>(`${BASE}/renvoyer/`, { id });
}

/** Ne consomme pas le jeton — R-83 : une passerelle antivirus le brûlerait. */
export function verifierJeton(jeton: string): Promise<ContenuJeton> {
  return apiPlateforme.creer<ContenuJeton>(`${BASE}/verifier/`, { jeton });
}

export function activer(activation: Activation): Promise<AccuseActivation> {
  return apiPlateforme.creer<AccuseActivation>(`${BASE}/activer/`, activation);
}

export function lireEtatProvisionnement(suivi: string): Promise<EtatProvisionnement> {
  return apiPlateforme.lire<EtatProvisionnement>(`${BASE}/etat/${suivi}/`);
}
