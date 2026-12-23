/**
 * Les règles des habilitations — pures, sans React.
 *
 * **Ce n'est pas une barrière de sécurité.** Masquer un bouton ne protège
 * rien : c'est Django (`PermissionModule`) qui refuse. Ces règles évitent
 * seulement de proposer un geste que le serveur refuserait.
 */

import { fonctionsDansProjet, projetModifiable } from "@/features/projets/regles";
import type { FonctionProjet, Projet } from "@/features/projets/types";
import type { EtapeCircuit } from "@/features/chantier/types";

import type { ConditionAcces, Droits } from "./types";

/**
 * Tous les droits, tous les chantiers : le DG. `codes` est la liste que le serveur lui accorde —
 * toutes les permissions des modules **ouverts** à l'entreprise, et celles-là seulement.
 */
export function droitsDirection(codes: readonly string[] = []): Droits {
  return { estDirection: true, codes, portee: { type: "TOUS" } };
}

/** Le module d'un code de permission : `projets` pour `projets.creer`. */
export function moduleDuCode(code: string): string {
  return code.toLowerCase().split(".")[0] ?? "";
}

/**
 * Le menu d'un module s'affiche-t-il ? **Dès une permission sur le module, et pas avant** —
 * pour tout le monde, direction comprise. La liste du profil ne porte que les permissions des
 * modules que le super admin laisse ouverts : un module désactivé disparaît donc aussi du DG.
 */
export function voitModule(droits: Droits | null, module: string): boolean {
  if (!droits) return false;
  const prefixe = `${module.toLowerCase()}.`;
  if (droits.codes.some((code) => code.startsWith(prefixe))) return true;
  if (!droits.permissionsParProjet) return false;
  return Object.values(droits.permissionsParProjet).some((liste) =>
    liste.some((code) => code.startsWith(prefixe)),
  );
}

/**
 * Le compte détient-il ce code ? Recopie `a_permission` (`apps/core/droits.py`) : la liste du
 * profil est déjà celle que le serveur applique. Un code absent n'accorde rien : un droit ne se
 * devine pas. La direction a tout, **dans les modules ouverts** à l'entreprise.
 */
export function peutCode(droits: Droits | null, code: string): boolean {
  if (!droits) return false;
  if (droits.estDirection) return voitModule(droits, moduleDuCode(code));
  return droits.codes.includes(code.toLowerCase());
}

function codesEffectifsProjet(droits: Droits, projetId: string): readonly string[] | null {
  if (droits.permissionsParProjet === undefined) return null;
  return droits.permissionsParProjet[projetId] ?? [];
}

/**
 * Ce geste sur ce chantier : vérifie le code sur le rôle de l'affectation à CE chantier
 * quand le serveur fournit `permissionsParProjet`, sinon retombe sur le rôle plateforme.
 */
export function peutSurProjet(droits: Droits | null, code: string, projet: Projet): boolean {
  if (!droits) return false;
  if (droits.estDirection) return true;
  const cible = code.toLowerCase();
  const permsProjet = codesEffectifsProjet(droits, projet.id);
  if (permsProjet !== null) {
    return permsProjet.includes(cible);
  }
  if (!peutCode(droits, code)) return false;
  if (droits.portee.type === "TOUS") return true;
  return fonctionsSurProjet(projet, droits).length > 0;
}

export function satisfait(droits: Droits | null, condition: ConditionAcces): boolean {
  switch (condition.type) {
    case "TOUS":
      return droits !== null;
    case "DIRECTION":
      return droits?.estDirection ?? false;
    case "REDACTION_JOURNAL":
      return peutRedigerJournal(droits);
    case "PERMISSION":
      return peutCode(droits, condition.code);
    case "PERMISSIONS":
      return condition.codes.some((code) => peutCode(droits, code));
    case "MODULE":
      return voitModule(droits, condition.module);
  }
}

const TOUS: ConditionAcces = { type: "TOUS" };
const DIRECTION: ConditionAcces = { type: "DIRECTION" };
function permission(code: string): ConditionAcces {
  return { type: "PERMISSION", code };
}
function permissions(...codes: string[]): ConditionAcces {
  return { type: "PERMISSIONS", codes };
}
function accesModule(code: string): ConditionAcces {
  return { type: "MODULE", module: code };
}

/**
 * Ce qu'exige chaque écran de l'espace entreprise, par préfixe d'URL. Le
 * préfixe le plus long l'emporte. Une route absente de la table n'est ouverte
 * qu'à la direction : un écran nouveau reste fermé tant qu'on n'a pas dit quel
 * droit l'ouvre.
 *
 * **L'écran d'un module s'ouvre dès une permission sur ce module** (`accesModule`),
 * comme son entrée de menu : le tableau de bord appartient au module
 * `pilotage`, il disparaît pour qui n'y a aucune permission. Les modules que le
 * catalogue du serveur n'a pas encore (finance, achats, stocks…) ne portent
 * aucune permission : ils restent fermés à tous, direction comprise.
 */
export const CONDITIONS_ROUTES: readonly (readonly [string, ConditionAcces])[] = [
  ["/tableau-de-bord", accesModule("pilotage")],
  ["/notifications", TOUS],
  ["/profil", TOUS],
  ["/projets", accesModule("projets")],
  // Le registre de main-d'œuvre se lit avec `projets.lire` ; l'écriture se grise dans l'écran.
  ["/projets/main-oeuvre", permission("projets.lire")],
  ["/planning", accesModule("projets")],
  ["/rapports", accesModule("chantier")],
  // Rédiger le rapport journalier : au moins un chantier avec `chantier.rediger` (hors DG).
  ["/rapports/saisie", { type: "REDACTION_JOURNAL" }],
  ["/finance", accesModule("finance")],
  ["/achats", accesModule("achats")],
  ["/stocks", accesModule("stock")],
  ["/rh", accesModule("rh")],
  // Le parc d'engins & matériel partage les droits du module `stock` (`stock.lire`, `stock.bc_emettre`, `stock.reception_saisir`).
  ["/equipements", accesModule("stock")],
  ["/qhse", accesModule("qhse")],
  ["/contrats", accesModule("contrats")],
  ["/tiers", accesModule("tiers")],
  ["/documents", accesModule("ged")],
  ["/parametres/collaborateurs", permission("administration.collaborateurs_voir")],
  ["/parametres/roles", permission("administration.roles_gerer")],
  ["/parametres/listes", permissions("projets.modeles_gerer", "projets.lire")],
  // Tout le monde consulte le calendrier de l'entreprise ; l'écriture, elle, exige
  // `administration.calendrier_gerer` (erratum E-4) et se masque dans l'écran.
  ["/parametres/calendrier", TOUS],
  ["/parametres/alertes", permissions("projets.alertes_configurer", "administration.entreprise_modifier")],
  ["/parametres/documents", permissions("administration.documents_gerer", "administration.entreprise_modifier")],
  ["/parametres/configuration", permissions("administration.entreprise_modifier", "administration.documents_gerer")],
  [
    "/parametres",
    permissions(
      "administration.collaborateurs_voir",
      "administration.roles_gerer",
      "administration.entreprise_modifier",
      "administration.documents_gerer",
      "administration.calendrier_gerer",
      "projets.modeles_gerer",
      "projets.alertes_configurer",
    ),
  ],
  ["/abonnement/tarifs", permissions("administration.abonnement_voir", "administration.abonnement_gerer")],
  ["/abonnement/historique", permissions("administration.factures_voir", "administration.abonnement_voir")],
  [
    "/abonnement",
    permissions(
      "administration.abonnement_voir",
      "administration.abonnement_gerer",
      "administration.factures_voir",
    ),
  ],
];

function correspond(chemin: string, prefixe: string): boolean {
  return chemin === prefixe || chemin.startsWith(`${prefixe}/`);
}

export function conditionDeRoute(chemin: string): ConditionAcces {
  let retenue: readonly [string, ConditionAcces] | null = null;
  for (const entree of CONDITIONS_ROUTES) {
    if (correspond(chemin, entree[0]) && (!retenue || entree[0].length > retenue[0].length)) {
      retenue = entree;
    }
  }
  return retenue ? retenue[1] : DIRECTION;
}

export function routeAutorisee(droits: Droits | null, chemin: string): boolean {
  return satisfait(droits, conditionDeRoute(chemin));
}

/** Les pages d'accueil possibles, dans l'ordre de préférence. Le profil est ouvert à tous. */
const ROUTES_ACCUEIL = [
  "/tableau-de-bord",
  "/projets",
  "/rapports",
  "/planning",
  "/documents",
  "/stocks",
  "/equipements",
  "/tiers",
  "/profil",
];

/**
 * La page où l'on arrive : le tableau de bord, sinon le premier module ouvert au compte.
 * Sans permission sur le tableau de bord, il n'apparaît pas — on ne peut donc pas y envoyer
 * quelqu'un par défaut.
 */
export function routeAccueil(droits: Droits | null): string {
  return ROUTES_ACCUEIL.find((route) => routeAutorisee(droits, route)) ?? "/profil";
}

/**
 * Les chantiers que le compte voit. Hors direction, ce sont **ses** chantiers
 * (décision du 30/09/2026) : ceux où il est désigné dans l'équipe projet.
 */
export function projetsVisibles(projets: Projet[], droits: Droits | null): Projet[] {
  if (!droits) return [];
  if (droits.portee.type === "TOUS") return projets;
  const portee = droits.portee;
  return projets.filter(
    (projet) =>
      fonctionsDuCompte(projet, portee).length > 0 ||
      Boolean(droits.permissionsParProjet && Object.hasOwn(droits.permissionsParProjet, projet.id)),
  );
}

/** Les fonctions du compte sur ce chantier : celles des données, plus les simulées. */
function fonctionsDuCompte(
  projet: Projet,
  portee: Extract<Droits["portee"], { type: "PERSONNE" }>,
): FonctionProjet[] {
  return [
    ...fonctionsDansProjet(projet, portee.collaborateurId),
    ...(portee.fonctionsSimulees?.[projet.id] ?? []),
  ];
}

/**
 * Ce que le compte tient sur ce chantier — chef de projet, conducteur… La
 * direction n'y tient aucune fonction : elle voit tout, sans y être nommée.
 */
export function fonctionsSurProjet(projet: Projet, droits: Droits | null): FonctionProjet[] {
  if (!droits || droits.portee.type !== "PERSONNE") return [];
  return fonctionsDuCompte(projet, droits.portee);
}

export function projetVisible(projet: Projet, droits: Droits | null): boolean {
  return projetsVisibles([projet], droits).length === 1;
}

/**
 * Le compte est-il le chef de projet désigné de ce chantier ? La direction
 * voit tout mais n'est la personne de personne : sa portée ne porte pas
 * d'identifiant.
 */
export function estChefDuProjet(projet: Projet, droits: Droits | null): boolean {
  return fonctionsSurProjet(projet, droits).includes("CHEF_PROJET");
}

/** Rédiger le rapport journalier sur un projet précis (`affectation.role_projet`). Le DG ne rédige jamais. */
export function peutRedigerSurProjet(droits: Droits | null, projetId: string): boolean {
  if (!droits || droits.estDirection) return false;
  if (droits.permissionsParProjet !== undefined) {
    return (droits.permissionsParProjet[projetId] ?? []).includes("chantier.rediger");
  }
  return peutCode(droits, "chantier.rediger");
}

/** Arbitrer un conflit de pointage d'équipes au visa ou à l'approbation sur ce projet. */
export function peutArbitrerConflitsSurProjet(droits: Droits | null, projetId: string): boolean {
  if (!droits || droits.estDirection) return false;
  if (droits.permissionsParProjet !== undefined) {
    return (droits.permissionsParProjet[projetId] ?? []).includes("chantier.arbitrer_conflits_equipes");
  }
  return peutCode(droits, "chantier.arbitrer_conflits_equipes");
}

/** Rédiger le rapport journalier : vrai si le compte détient `chantier.rediger` sur au moins un projet (hors DG). */
export function peutRedigerJournal(droits: Droits | null): boolean {
  if (!droits || droits.estDirection) return false;
  if (droits.permissionsParProjet !== undefined) {
    return Object.values(droits.permissionsParProjet).some((liste) =>
      liste.includes("chantier.rediger"),
    );
  }
  return peutCode(droits, "chantier.rediger");
}

/** Les projets sur lesquels ce compte détient effectivement le droit de rédiger le journal. */
export function projetsRedigeables(projets: Projet[], droits: Droits | null): Projet[] {
  return projets.filter((projet) => peutRedigerSurProjet(droits, projet.id));
}

function detientCodeDansUnProjet(droits: Droits | null, code: string): boolean {
  if (!droits) return false;
  if (peutCode(droits, code)) return true;
  if (!droits.permissionsParProjet) return false;
  const cible = code.toLowerCase();
  return Object.values(droits.permissionsParProjet).some((liste) => liste.includes(cible));
}

/** Relancer ou superviser le journal : `chantier.valider` ou `chantier.approuver` (`JournalRelancerView`). */
export function peutRelancerJournal(droits: Droits | null): boolean {
  return (
    Boolean(droits?.estDirection) ||
    detientCodeDansUnProjet(droits, "chantier.valider") ||
    detientCodeDansUnProjet(droits, "chantier.approuver")
  );
}

/**
 * Vue dédiée rédacteur pour l'onglet « Aujourd'hui » : uniquement quand la personne rédige
 * sans assumer de rôle de supervision/validation sur ses chantiers.
 */
export function estRedacteurJournal(droits: Droits | null): boolean {
  return peutRedigerJournal(droits) && !peutRelancerJournal(droits);
}

/**
 * L'étape du circuit que ce compte doit signer sur ce rapport, ou `null`.
 *
 * **Le serveur désigne les signataires, le frontend le lit** : à la soumission, Django fige
 * ceux qui ont `chantier.valider` puis `chantier.approuver` sur la partie du projet du rapport
 * (`apps/chantier/services/signatures.py`) et les renvoie dans `circuit[].signataires`. Ce compte
 * signe s'il est, à l'étape en cours (`SOUMIS` : CT, `VALIDE_CT` : CP), un signataire
 * `EN_ATTENTE`. Aucun nom de fonction ni code de permission n'est recopié ici : un rôle
 * personnalisé, un périmètre ou un remplacement jouent sans changer le code.
 *
 * Le directeur général ne signe pas : il n'est jamais attendu, et `collaborateurId` vient de
 * `personneQuiSigne`, qui le lui refuse.
 */
export function etapeASigner(
  situation: string,
  circuit: readonly EtapeCircuit[],
  collaborateurId: string | null,
): "VALIDATION" | "APPROBATION" | null {
  const etape =
    situation === "SOUMIS" ? "VALIDATION" : situation === "VALIDE" ? "APPROBATION" : null;
  if (!etape || !collaborateurId) return null;
  const attendus = circuit.find((ligne) => ligne.role === etape)?.signataires ?? [];
  const attendu = attendus.some((s) => s.utilisateurId === collaborateurId && s.etat === "EN_ATTENTE");
  return attendu ? etape : null;
}

/**
 * La personne dont on lit la fonction sur le chantier, ou `null` si elle n'en
 * tient aucune : celle que portent les droits (un rôle incarné en
 * développement compris), sinon le compte connecté — la portée de la direction
 * ne nomme personne.
 *
 * **Le Directeur Général ne tient aucune fonction de chantier** (décision du
 * 14/10/2026) : une donnée antérieure qui le désignerait encore ne lui donne
 * pas de signature, côté serveur comme ici.
 */
export function personneQuiSigne(
  droits: Droits | null,
  profil: { id: string; is_dg: boolean; is_owner: boolean } | null,
): string | null {
  if (droits?.portee.type === "PERSONNE") return droits.portee.collaborateurId;
  if (!profil || profil.is_dg || profil.is_owner) return null;
  return profil.id;
}

/**
 * Désigner (ou remplacer) le chef de projet : DG ou profil habilité sur le projet et dans
 * l'administration/création de projets (`peut_gerer_chef_projet` côté serveur).
 */
export function peutDesignerChefProjet(projet: Projet, droits: Droits | null): boolean {
  if (!droits) return false;
  return (
    projetModifiable(projet) &&
    (droits.estDirection ||
      (peutSurProjet(droits, "projets.affecter_membres", projet) &&
        (peutCode(droits, "administration.collaborateurs_gerer") ||
          peutCode(droits, "projets.creer"))))
  );
}

/**
 * Compléter l'équipe d'encadrement (CT, CC, autres membres) : le code `projets.affecter_membres`
 * sur ce chantier (règle D-08, `GardePermissionProjet`).
 */
export function peutGererEncadrement(projet: Projet, droits: Droits | null): boolean {
  if (!droits) return false;
  return projetModifiable(projet) && peutSurProjet(droits, "projets.affecter_membres", projet);
}

/**
 * Fixer le planning contractuel et le budget prévisionnel : le chef de
 * projet du chantier, et lui seul. Ils ne se saisissent plus à la création.
 */
export function peutCadrerProjet(projet: Projet, droits: Droits | null): boolean {
  return projetModifiable(projet) && estChefDuProjet(projet, droits);
}

/**
 * Voir et saisir les montants (budgets, coûts) : le code `projets.voir_montants`.
 * Recopie `peut_voir_montants` (`apps/core/droits.py`, règle E-11) : le serveur retire les
 * montants des réponses faites aux autres — un 0 affiché serait faux.
 */
export function peutVoirMontants(droits: Droits | null): boolean {
  return peutCode(droits, "projets.voir_montants");
}
