/**
 * Appels d'API de l'activation d'un compte invité (contrat T-017, parcours
 * T-015). La liste et l'ajout des collaborateurs sont dans `adaptateur.ts`.
 */

import { api } from "@/lib/api";

export interface ContenuInvitation {
  email: string;
  nom: string;
  role_propose: string;
  role_libelle: string;
  entreprise: string;
  entreprise_nom?: string | null;
  entreprise_nom_commercial?: string | null;
  entreprise_logo?: string | null;
  entreprise_logo_1x?: string | null;
  couleur_primaire?: string | null;
  expire_dans: number;
}

export interface AccepterInvitationPayload {
  jeton: string;
  nom?: string;
  prenom?: string;
  mot_de_passe: string;
}

export interface ReponseAccepterInvitation {
  message: string;
  access: string;
  refresh: string;
  expire_dans: number;
  utilisateur: {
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

/**
 * Vérifie un jeton d'invitation sans le consommer (MLD §5.2).
 */
export async function verifierInvitation(jeton: string): Promise<ContenuInvitation> {
  return api.creerPublic<ContenuInvitation>("/invitations/verifier/", { jeton });
}

/**
 * Valide le mot de passe et active le compte utilisateur.
 */
export async function accepterInvitation(
  payload: AccepterInvitationPayload,
): Promise<ReponseAccepterInvitation> {
  return api.creerPublic<ReponseAccepterInvitation>("/invitations/accepter/", payload);
}
