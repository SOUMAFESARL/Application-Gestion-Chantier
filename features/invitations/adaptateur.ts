/**
 * L'accès aux données des collaborateurs — même rôle que
 * `projets/adaptateur.ts` : le seul fichier du domaine qui connaisse la
 * forme de ce que le serveur envoie pour `/parametres/collaborateurs/`.
 *
 * Les charges utiles (`Charge*`) sont privées : rien ne doit les importer.
 */

import { api, ErreurApi } from "@/lib/api";

import type {
  Collaborateur,
  CollaborateurAjoute,
  CreationCollaborateur,
  InvitationRenvoyee,
  StatutCollaborateur,
} from "./types";

/* ------------------------------------------------------------------ *
 * Les charges utiles du serveur — la seule zone en `snake_case`.
 * ------------------------------------------------------------------ */

interface ChargeProjetAssocieCollaborateur {
  id: string;
  reference?: string;
  nom: string;
  role_projet?: string;
  role_projet_libelle?: string;
  statut_projet?: string;
}

interface ChargeCollaborateur {
  id: string;
  email: string;
  nom: string;
  prenom: string;
  nom_complet: string;
  telephone: string;
  role_global: string;
  role_global_libelle: string;
  role_personnalise?: { id: string; code: string; libelle: string } | null;
  statut: string;
  is_owner: boolean;
  cree_le: string;
  projets?: ChargeProjetAssocieCollaborateur[] | null;
  lien_activation: string | null;
  /** Absents des réponses les plus anciennes : ils se lisent `null`. */
  avatar_url?: string | null;
  derniere_connexion?: string | null;
  email_envoye?: boolean;
}

interface ChargeCreationCollaborateur {
  email: string;
  nom: string;
  prenom: string;
  telephone: string;
  role_personnalise_id: string;
}

const STATUTS: readonly StatutCollaborateur[] = ["ACTIF", "INVITE", "DESACTIVE"];

/** Un statut inconnu n'est pas promu « actif » : il reste en attente. */
function versStatut(statut: string): StatutCollaborateur {
  return (STATUTS as readonly string[]).includes(statut)
    ? (statut as StatutCollaborateur)
    : "INVITE";
}

function versCollaborateur(charge: ChargeCollaborateur): Collaborateur {
  return {
    id: charge.id,
    prenom: charge.prenom ?? "",
    nom: charge.nom ?? "",
    nomComplet: charge.nom_complet || charge.email,
    email: charge.email,
    telephone: charge.telephone ?? "",
    role: charge.role_global,
    roleLibelle:
      charge.role_personnalise?.libelle || charge.role_global_libelle || charge.role_global,
    statut: versStatut(charge.statut),
    estProprietaire: Boolean(charge.is_owner),
    creeLe: charge.cree_le,
    projets: (charge.projets ?? []).map((p) => ({
      id: p.id,
      reference: p.reference ?? "",
      nom: p.nom ?? "",
      roleProjet: p.role_projet ?? "",
      roleProjetLibelle: p.role_projet_libelle ?? p.role_projet ?? "",
      statutProjet: p.statut_projet ?? "",
    })),
    avatarUrl: charge.avatar_url || null,
    derniereConnexion: charge.derniere_connexion ?? null,
  };
}

function versChargeCreation(creation: CreationCollaborateur): ChargeCreationCollaborateur {
  return {
    email: creation.email,
    nom: creation.nom,
    prenom: creation.prenom,
    telephone: creation.telephone,
    role_personnalise_id: creation.role,
  };
}

/** Le nom de chaque champ de la création côté serveur. */
const CHAMPS_CREATION: Record<keyof ChargeCreationCollaborateur, keyof CreationCollaborateur> = {
  email: "email",
  nom: "nom",
  prenom: "prenom",
  telephone: "telephone",
  role_personnalise_id: "role",
};

/**
 * Les erreurs de validation d'un ajout refusé, sous le nom des champs du
 * domaine — vide quand le refus ne vise aucun champ (quota, droits…).
 */
export function erreursCreationParChamp(
  cause: unknown,
): Partial<Record<keyof CreationCollaborateur, string>> {
  if (!(cause instanceof ErreurApi)) return {};
  const parChamp = cause.erreursParChamp;
  const resultat: Partial<Record<keyof CreationCollaborateur, string>> = {};
  for (const [champServeur, champ] of Object.entries(CHAMPS_CREATION)) {
    if (parChamp[champServeur]) resultat[champ] = parChamp[champServeur];
  }
  return resultat;
}

/* ------------------------------------------------------------------ *
 * Les appels.
 * ------------------------------------------------------------------ */

const RESSOURCE = "/parametres/collaborateurs/";

/** La clé de cache de la liste des collaborateurs. */
export const CLE_COLLABORATEURS = ["collaborateurs"] as const;

/** La clé de cache de la fiche d'un collaborateur. */
export function cleCollaborateur(id: string) {
  return ["collaborateurs", id] as const;
}

/**
 * Tous les collaborateurs de l'entreprise : comptes et invitations en cours.
 *
 * La liste vient toujours du serveur.
 */
export async function listerCollaborateurs(): Promise<Collaborateur[]> {
  const charges = await api.lire<ChargeCollaborateur[]>(RESSOURCE);
  return charges.map(versCollaborateur);
}

/** Un collaborateur dans son détail, pour sa fiche. */
export async function lireCollaborateur(id: string): Promise<Collaborateur> {
  return versCollaborateur(await api.lire<ChargeCollaborateur>(`${RESSOURCE}${id}/`));
}

/**
 * Coupe l'accès d'un compte actif sans rien effacer : ses saisies, ses
 * validations et ses affectations restent, et il se réactive d'un geste.
 */
export async function suspendreCollaborateur(id: string): Promise<Collaborateur> {
  return versCollaborateur(await api.creer<ChargeCollaborateur>(`${RESSOURCE}${id}/suspendre/`, {}));
}

export async function reactiverCollaborateur(id: string): Promise<Collaborateur> {
  return versCollaborateur(await api.creer<ChargeCollaborateur>(`${RESSOURCE}${id}/reactiver/`, {}));
}

/** Supprime le compte, ou l'invitation — son lien d'activation cesse de valoir. */
export async function supprimerCollaborateur(id: string): Promise<void> {
  await api.supprimer(`${RESSOURCE}${id}/`);
}

/** Crée le compte au statut « invité » et envoie l'email d'activation. */
export async function ajouterCollaborateur(
  creation: CreationCollaborateur,
): Promise<CollaborateurAjoute> {
  const charge = await api.creer<ChargeCollaborateur>(RESSOURCE, versChargeCreation(creation));
  return {
    collaborateur: versCollaborateur(charge),
    lienActivation: charge.lien_activation ?? null,
  };
}

/**
 * Émet un nouveau lien d'activation et révoque l'ancien — `POST …/{id}/renvoyer-invitation/`.
 * Le lien d'une invitation vaut 72 heures ; au-delà, c'est le seul moyen de le refaire.
 */
export async function renvoyerInvitation(id: string): Promise<InvitationRenvoyee> {
  const charge = await api.creer<ChargeCollaborateur>(`${RESSOURCE}${id}/renvoyer-invitation/`, {});
  return {
    collaborateur: versCollaborateur(charge),
    lienActivation: charge.lien_activation ?? null,
    emailEnvoye: charge.email_envoye ?? false,
  };
}
