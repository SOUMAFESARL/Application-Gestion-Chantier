/**
 * Les types du domaine des habilitations — ce qu'un compte peut voir et faire.
 *
 * **Un rôle est une donnée, pas du code.** Le DG crée, renomme et règle ses
 * rôles dans `/parametres/roles` ; un écran ne connaît donc jamais un code ou
 * un libellé de rôle. Il ne connaît que des `Droits` : les codes de permission
 * accordés, et une seule exception nommée — la direction.
 */

import type { FonctionProjet } from "@/features/projets/types";

/**
 * Les chantiers qu'un compte voit : tous (direction et rôles de portée ENTREPRISE),
 * ou ceux de la personne — ceux où elle est désignée dans l'équipe projet.
 *
 * `fonctionsSimulees` (identifiant de chantier → fonctions) ajoute des
 * affectations que les données du chantier ne portent pas encore. Seul l'outil
 * de test « Voir en tant que… » le remplit, tant que l'encadrement n'est pas
 * livré côté serveur ; le profil réel ne le porte jamais.
 */
export type PorteeProjets =
  | { type: "TOUS" }
  | {
      type: "PERSONNE";
      collaborateurId: string;
      fonctionsSimulees?: Record<string, FonctionProjet[]>;
    };

export interface Droits {
  /**
   * Le Directeur Général. Seul à voir l'Abonnement et la configuration de
   * l'entreprise ; les rôles et les collaborateurs s'ouvrent aussi par leur code.
   */
  estDirection: boolean;
  /**
   * Les codes de permission accordés (`projets.creer`, `projets.voir_montants`…), tels que le
   * serveur les applique. Pour la direction, toutes les permissions des modules ouverts à
   * l'entreprise : c'est par elles qu'un module désactivé disparaît aussi de son menu.
   */
  codes: readonly string[];
  /** Permissions résolues par le serveur selon le rôle de chaque affectation projet active. */
  permissionsParProjet?: Readonly<Record<string, readonly string[]>>;
  portee: PorteeProjets;
}

/** Ce qu'il faut pour ouvrir une route ou montrer une entrée de menu. */
export type ConditionAcces =
  | { type: "TOUS" }
  | { type: "DIRECTION" }
  | { type: "REDACTION_JOURNAL" }
  | { type: "PERMISSION"; code: string }
  | { type: "PERMISSIONS"; codes: readonly string[] }
  /** Au moins une permission sur ce module : la règle des entrées du menu. */
  | { type: "MODULE"; module: string };
