/**
 * Les règles de la liste des collaborateurs — pures, sans React.
 */

import type { Collaborateur } from "./types";

export type FiltreCollaborateurs = "TOUS" | "ACTIFS" | "INVITES" | "SUSPENDUS";

/** Valeur sentinelle du filtre chantier pour isoler les collaborateurs sans affectation active. */
export const FILTRE_SANS_CHANTIER = "__sans_chantier__";

export interface OptionChantierCollaborateur {
  id: string;
  reference: string;
  nom: string;
}

/**
 * Libellés de rôle réellement présents dans l'annuaire, distincts et triés.
 *
 * Ce sont les valeurs que `filtrerCollaborateurs` compare : les tirer de
 * l'annuaire couvre tous les rôles affichés (le DG compris), là où la liste des
 * rôles attribuables est réduite par le serveur et peut répéter un libellé.
 */
export function rolesPresents(collaborateurs: Collaborateur[]): string[] {
  const libelles = new Set<string>();
  for (const c of collaborateurs) {
    if (c.roleLibelle) libelles.add(c.roleLibelle);
  }
  return [...libelles].sort((a, b) => a.localeCompare(b, "fr"));
}

/**
 * Chantiers disponibles pour filtrer l'annuaire : union des chantiers de l'entreprise
 * et de ceux déjà portés par les collaborateurs, dédoublonnés par identifiant et triés par nom.
 */
export function chantiersPresents(
  collaborateurs: readonly Collaborateur[],
  projetsEntreprise?: readonly OptionChantierCollaborateur[],
): OptionChantierCollaborateur[] {
  const parId = new Map<string, OptionChantierCollaborateur>();
  for (const p of projetsEntreprise ?? []) {
    if (p.id) {
      parId.set(p.id, { id: p.id, reference: p.reference ?? "", nom: p.nom });
    }
  }
  for (const c of collaborateurs) {
    for (const p of c.projets) {
      if (p.id && !parId.has(p.id)) {
        parId.set(p.id, { id: p.id, reference: p.reference ?? "", nom: p.nom });
      }
    }
  }
  return [...parId.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/**
 * Recherche sur le nom ou l'email, insensible à la casse.
 *
 * `roleLibelle` restreint à un rôle, comparé au libellé affiché dans la
 * colonne « Rôle » ; vide : tous les rôles.
 * `projetId` restreint à un chantier (ou `FILTRE_SANS_CHANTIER` pour les comptes
 * sans chantier affecté) ; vide : tous les chantiers.
 */
export function filtrerCollaborateurs(
  collaborateurs: Collaborateur[],
  filtre: FiltreCollaborateurs,
  recherche: string,
  roleLibelle = "",
  projetId = "",
): Collaborateur[] {
  const requete = recherche.trim().toLowerCase();
  return collaborateurs.filter((c) => {
    if (roleLibelle && c.roleLibelle !== roleLibelle) return false;
    if (projetId === FILTRE_SANS_CHANTIER) {
      if (c.projets.length > 0) return false;
    } else if (projetId && !c.projets.some((p) => p.id === projetId)) {
      return false;
    }
    if (filtre === "ACTIFS" && c.statut !== "ACTIF") return false;
    if (filtre === "INVITES" && c.statut !== "INVITE") return false;
    if (filtre === "SUSPENDUS" && c.statut !== "DESACTIVE") return false;
    if (!requete) return true;
    return c.nomComplet.toLowerCase().includes(requete) || c.email.toLowerCase().includes(requete);
  });
}

/** Les deux premières initiales du nom. */
export function initiales(nomComplet: string): string {
  return nomComplet
    .split(/\s+/)
    .map((partie) => partie[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Le compte peut-il être touché par un autre que lui-même ?
 *
 * Ni le propriétaire — il a créé l'entreprise, et une entreprise sans
 * propriétaire n'a plus personne pour la paramétrer — ni soi-même : on ne se
 * coupe pas l'accès depuis sa propre session. Le serveur le refuserait de
 * toute façon ; l'écran ne propose pas un geste voué à l'échec.
 */
function compteGerable(collaborateur: Collaborateur, moiId: string | null): boolean {
  return !collaborateur.estProprietaire && collaborateur.id !== moiId;
}

/**
 * La suspension ne vise qu'un compte actif. Une invitation en attente ne
 * se suspend pas : elle se renvoie, ou se supprime.
 */
export function suspensionPossible(collaborateur: Collaborateur, moiId: string | null): boolean {
  return collaborateur.statut === "ACTIF" && compteGerable(collaborateur, moiId);
}

/**
 * Une invitation se renvoie tant que le compte n'est pas activé. Mêmes limites que les autres
 * gestes (`compteGerable`) : ni le propriétaire, ni soi-même.
 */
export function renvoiInvitationPossible(collaborateur: Collaborateur, moiId: string | null): boolean {
  return collaborateur.statut === "INVITE" && compteGerable(collaborateur, moiId);
}

export function reactivationPossible(collaborateur: Collaborateur, moiId: string | null): boolean {
  return collaborateur.statut === "DESACTIVE" && compteGerable(collaborateur, moiId);
}

export function suppressionPossible(collaborateur: Collaborateur, moiId: string | null): boolean {
  return compteGerable(collaborateur, moiId);
}
