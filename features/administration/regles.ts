/**
 * Les règles métier du domaine Administration — couche 2, zéro React.
 *
 * Ce fichier ne sait ni ce qu'est un écran, ni ce qu'est une requête. Il dit
 * ce qu'on a le droit de faire et ce qui mérite d'être signalé, et rien
 * d'autre. C'est ce qui permet de le relire sans ouvrir un composant — et
 * c'est la leçon du seuil de retard, qui existait en deux exemplaires avec
 * deux valeurs différentes parce qu'il vivait dans des écrans.
 */

import type {
  AlerteClient,
  CleIndicateur,
  ClientPlateforme,
  CodePlan,
  CompteAdministrateur,
  EntreeJournalPlateforme,
  FiltresJournalPlateforme,
  ModuleClient,
  ModulePlateforme,
  EtatCommercial,
  IndicateursPlateforme,
  PartParcClient,
  PointEvolutionAbonnements,
  ProfilAdministrateur,
  RoleAdministrateur,
  StatutAbonnement,
  StatutClient,
  StatutCompteAdministrateur,
  StatutModule,
  TendanceIndicateur,
  TonVariation,
  CriteresPermissions,
  ModulePermission,
  PermissionPlateforme,
  ApercuSuppression,
  RoleSysteme,
  CriteresListesDecoupagePlateforme,
  CriteresModelesDecoupagePlateforme,
  ListeDecoupagePlateforme,
  ResumeModeleDecoupagePlateforme,
} from "./types";

/**
 * À partir de quand un essai est « bientôt fini ».
 *
 * Trois jours : le délai qu'il faut à un commercial pour rappeler avant que
 * l'accès ne se ferme. Une valeur, un endroit.
 */
export const SEUIL_ESSAI_BIENTOT_EXPIRE_JOURS = 3;

/**
 * Au bout de combien de jours une inscription jamais activée devient un
 * problème plutôt qu'une inscription récente.
 */
export const SEUIL_INSCRIPTION_SANS_SUITE_JOURS = 7;

/**
 * Qui peut écrire dans le back-office.
 *
 * **Ce test ne protège rien** : il décide de l'affichage d'un bouton. La
 * vraie barrière est côté Django, qui refuse la requête. Le dire ici évite
 * qu'on prenne un jour cette fonction pour un contrôle d'accès.
 */
export function peutAgirSurClients(
  profil: ProfilAdministrateur | null,
): boolean {
  return profil?.role === "SUPERVISEUR";
}

/**
 * Qui active ou retire un module pour un client : **les deux rôles**. C'est un geste de
 * support courant ; le reste de la fiche (forfait, échéance, suspension) est réservé au
 * superviseur. Comme les deux autres, ce test ne protège rien : il décide d'un bouton.
 */
export function peutGererModulesClient(profil: ProfilAdministrateur | null): boolean {
  return profil !== null;
}

/**
 * Qui voit l'action de suppression définitive : le superviseur seul. Contrairement aux
 * autres actions, elle est **masquée** et non grisée pour le SUPPORT : une zone de danger
 * qu'on ne peut pas utiliser n'apprend rien et inquiète.
 */
export function peutSupprimerClient(profil: ProfilAdministrateur | null): boolean {
  return profil?.role === "SUPERVISEUR";
}

/** Nombre de jours entiers entre aujourd'hui et une échéance. */
export function joursAvant(
  echeance: Date,
  maintenant: Date = new Date(),
): number {
  const MS_PAR_JOUR = 24 * 60 * 60 * 1000;
  const depart = Date.UTC(
    maintenant.getFullYear(),
    maintenant.getMonth(),
    maintenant.getDate(),
  );
  const cible = Date.UTC(
    echeance.getFullYear(),
    echeance.getMonth(),
    echeance.getDate(),
  );
  return Math.round((cible - depart) / MS_PAR_JOUR);
}

/** Aujourd'hui, au format des dates du serveur (`2026-10-14`), **dans le fuseau du poste**. */
export function aujourdhuiIso(maintenant: Date = new Date()): string {
  const annee = maintenant.getFullYear();
  const mois = String(maintenant.getMonth() + 1).padStart(2, "0");
  const jour = String(maintenant.getDate()).padStart(2, "0");
  return `${annee}-${mois}-${jour}`;
}

/**
 * La date la plus proche qu'on puisse choisir comme nouvelle échéance :
 * au plus tôt aujourd'hui, et strictement après la date de début de l'abonnement.
 */
export function premiereEcheancePossible(dateDebut: string, aujourdhui: string): string {
  const d = new Date(dateDebut);
  d.setDate(d.getDate() + 1);
  const lendemainDebut = aujourdhuiIso(d);
  return lendemainDebut > aujourdhui ? lendemainDebut : aujourdhui;
}

/**
 * Ce qui, sur ce client, demande une action de la plateforme.
 *
 * L'ordre des tests **est** l'ordre de gravité : un client suspendu dont
 * l'essai finit demain est un client suspendu, et lui afficher « essai
 * bientôt fini » ferait passer l'accessoire pour le principal.
 */
export function alerteClient(
  client: ClientPlateforme,
  maintenant: Date = new Date(),
): AlerteClient {
  if (client.abonnement.statut === "IMPAYE") return "IMPAYE";
  if (client.statut === "SUSPENDU") return "SUSPENDU";

  if (
    client.statut === "ESSAI" &&
    !client.activeLe &&
    joursAvant(client.creeLe, maintenant) <= -SEUIL_INSCRIPTION_SANS_SUITE_JOURS
  ) {
    return "INSCRIPTION_SANS_SUITE";
  }

  if (client.abonnement.statut === "ESSAI" && client.abonnement.finEssai) {
    const restants = joursAvant(client.abonnement.finEssai, maintenant);
    if (restants <= SEUIL_ESSAI_BIENTOT_EXPIRE_JOURS)
      return "ESSAI_BIENTOT_EXPIRE";
  }

  return null;
}

/** Poids d'une alerte pour le tri — le plus grave d'abord. */
const GRAVITE: Record<NonNullable<AlerteClient>, number> = {
  IMPAYE: 4,
  SUSPENDU: 3,
  ESSAI_BIENTOT_EXPIRE: 2,
  INSCRIPTION_SANS_SUITE: 1,
};

/**
 * Les clients qui demandent une action, les plus graves en tête.
 *
 * Trier plutôt que filtrer : le back-office sert aussi à voir que tout va
 * bien, et une liste vide ne le dit pas.
 */
export function trierParUrgence(
  clients: ClientPlateforme[],
  maintenant: Date = new Date(),
): ClientPlateforme[] {
  return [...clients].sort((a, b) => {
    const alerteA = alerteClient(a, maintenant);
    const alerteB = alerteClient(b, maintenant);
    const poidsA = alerteA ? GRAVITE[alerteA] : 0;
    const poidsB = alerteB ? GRAVITE[alerteB] : 0;
    if (poidsA !== poidsB) return poidsB - poidsA;
    return a.raisonSociale.localeCompare(b.raisonSociale);
  });
}

/**
 * Les critères des listes du back-office — clients et abonnements.
 *
 * Les deux écrans lisent la même liste d'entreprises, mais ne filtrent pas
 * sur le même statut : « Clients » demande où en est le compte, « Abonnements »
 * où en est la facturation. D'où un seul type, et deux champs de statut.
 */
export interface CriteresClients {
  /** Recherche libre : raison sociale, nom commercial, ville ou identifiant. */
  recherche: string;
  /** Vide : tous les statuts de compte. */
  statutClient: StatutClient | "";
  /** Vide : tous les statuts d'abonnement. */
  statutAbonnement: StatutAbonnement | "";
  /** Vide : tous les plans. */
  plan: CodePlan | "";
}

export const CRITERES_CLIENTS_VIDES: CriteresClients = {
  recherche: "",
  statutClient: "",
  statutAbonnement: "",
  plan: "",
};

/** Un critère est-il actif — de quoi proposer une remise à zéro à propos. */
export function criteresClientsActifs(criteres: CriteresClients): boolean {
  return (
    criteres.recherche.trim() !== "" ||
    criteres.statutClient !== "" ||
    criteres.statutAbonnement !== "" ||
    criteres.plan !== ""
  );
}

/** Minuscules, sans accents : « Bâtiment » se trouve en tapant « batiment ». */
function normaliser(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Les entreprises, restreintes aux critères de l'écran.
 *
 * L'identifiant fait partie de la recherche : c'est souvent la seule chose
 * qu'un client sait citer au téléphone, en plus de sa raison sociale.
 * L'ordre d'entrée est conservé : le tri est l'affaire de l'écran.
 */
export function filtrerClients(
  clients: ClientPlateforme[],
  criteres: CriteresClients,
): ClientPlateforme[] {
  const recherche = normaliser(criteres.recherche);

  return clients.filter((client) => {
    if (criteres.statutClient && client.statut !== criteres.statutClient)
      return false;
    if (
      criteres.statutAbonnement &&
      client.abonnement.statut !== criteres.statutAbonnement
    ) {
      return false;
    }
    if (criteres.plan && client.abonnement.plan !== criteres.plan) return false;
    if (!recherche) return true;

    return [
      client.raisonSociale,
      client.nomCommercial,
      client.ville,
      client.slug,
    ].some((champ) => normaliser(champ).includes(recherche));
  });
}

const ORDRE_STATUTS_CLIENT: StatutClient[] = [
  "ACTIF",
  "ESSAI",
  "SUSPENDU",
  "RESILIE",
];
const ORDRE_STATUTS_ABONNEMENT: StatutAbonnement[] = [
  "ACTIF",
  "ESSAI",
  "IMPAYE",
  "SUSPENDU",
  "RESILIE",
];
const ORDRE_PLANS: CodePlan[] = ["BATISSEUR", "MAITRE_OEUVRE", "PROMOTEUR"];

/**
 * Les valeurs à proposer aux filtres : seulement celles que le parc porte
 * réellement. Un statut qu'aucune entreprise n'a ne donnerait qu'un tableau
 * vide.
 */
export function statutsClientPresents(
  clients: ClientPlateforme[],
): StatutClient[] {
  const presents = new Set(clients.map((client) => client.statut));
  return ORDRE_STATUTS_CLIENT.filter((statut) => presents.has(statut));
}

export function statutsAbonnementPresents(
  clients: ClientPlateforme[],
): StatutAbonnement[] {
  const presents = new Set(clients.map((client) => client.abonnement.statut));
  return ORDRE_STATUTS_ABONNEMENT.filter((statut) => presents.has(statut));
}

export function plansPresents(clients: ClientPlateforme[]): CodePlan[] {
  const presents = new Set(clients.map((client) => client.abonnement.plan));
  return ORDRE_PLANS.filter((plan) => presents.has(plan));
}

/**
 * Un client peut-il être suspendu ?
 *
 * Un client déjà suspendu ou résilié ne le peut pas : le serveur répondra
 * `409` ou `422`, et proposer l'action ferait porter à l'utilisateur une
 * erreur qu'on pouvait lui éviter.
 */
export function suspensionPossible(client: ClientPlateforme): boolean {
  return client.statut === "ACTIF" || client.statut === "ESSAI";
}

/** Symétrique : seul un client suspendu se réactive. */
export function reactivationPossible(client: ClientPlateforme): boolean {
  return client.statut === "SUSPENDU";
}

/**
 * L'abonnement d'un client actif ou en attente peut être passé manuellement à `ACTIF`
 * tant qu'il est en essai, impayé ou suspendu (essai expiré).
 */
export function activationAbonnementPossible(client: ClientPlateforme): boolean {
  return (
    client.statut !== "SUSPENDU" &&
    client.statut !== "RESILIE" &&
    client.abonnement.statut !== "RESILIE" &&
    (client.statut === "ESSAI" ||
      client.abonnement.statut !== "ACTIF" ||
      client.abonnement.lectureSeuleDepuis !== null)
  );
}

/**
 * Le revenu mensuel récurrent.
 *
 * **Un essai ne compte pas** : il ne rapporte rien tant qu'il n'est pas
 * converti, et l'inclure gonflerait le chiffre de tout ce qui n'a pas encore
 * été signé. Un impayé ne compte pas non plus — il est facturé, pas encaissé.
 */
export function revenuMensuelCentimes(clients: ClientPlateforme[]): number {
  return clients
    .filter((client) => client.abonnement.statut === "ACTIF")
    .reduce(
      (total, client) => total + client.abonnement.montantMensuelCentimes,
      0,
    );
}

/** Le résumé chiffré du tableau de bord, calculé depuis la liste des clients. */
export function indicateurs(
  clients: ClientPlateforme[],
): IndicateursPlateforme {
  return {
    nbClients: clients.length,
    nbClientsActifs: clients.filter((c) => c.statut === "ACTIF").length,
    nbClientsEnEssai: clients.filter((c) => c.abonnement.statut === "ESSAI")
      .length,
    nbClientsImpayes: clients.filter((c) => c.abonnement.statut === "IMPAYE")
      .length,
    revenuMensuelCentimes: revenuMensuelCentimes(clients),
  };
}

/**
 * Le montant que la plateforme facture sans l'encaisser.
 *
 * C'est le pendant de `revenuMensuelCentimes`, qui exclut les impayés : le
 * revenu dit ce qui rentre, celui-ci ce qui manque. Le second chiffre donne
 * au premier sa mesure — « 12 M FCFA » ne se lit pas pareil selon qu'il
 * laisse 200 000 ou 4 M de côté.
 */
export function montantImpayeCentimes(clients: ClientPlateforme[]): number {
  return clients
    .filter((client) => client.abonnement.statut === "IMPAYE")
    .reduce(
      (total, client) => total + client.abonnement.montantMensuelCentimes,
      0,
    );
}

/** L'état commercial d'une entreprise — la lecture « parc » de son dossier. */
export function etatCommercial(client: ClientPlateforme): EtatCommercial {
  if (client.abonnement.statut === "ESSAI") return "ESSAI";
  if (client.abonnement.statut === "ACTIF") return "ABONNEMENT_ACTIF";
  return "SANS_ABONNEMENT";
}

/**
 * La répartition du parc, dans un ordre fixe.
 *
 * **Fixe, et non trié par effectif** : un camembert dont les parts changent de
 * place d'un rafraîchissement à l'autre ne se compare plus à celui d'hier.
 * Les états vides sont conservés pour la même raison — une part à zéro se lit,
 * une part disparue se confond avec une part oubliée.
 */
export function repartitionParc(clients: ClientPlateforme[]): PartParcClient[] {
  const ordre: EtatCommercial[] = [
    "ABONNEMENT_ACTIF",
    "ESSAI",
    "SANS_ABONNEMENT",
  ];
  return ordre.map((etat) => ({
    etat,
    nombre: clients.filter((client) => etatCommercial(client) === etat).length,
  }));
}

/** Combien d'essais se terminent dans les jours qui viennent. */
export function nbEssaisBientotExpires(
  clients: ClientPlateforme[],
  maintenant: Date = new Date(),
): number {
  return clients.filter(
    (client) => alerteClient(client, maintenant) === "ESSAI_BIENTOT_EXPIRE",
  ).length;
}

/** Combien de clients en essai ne se sont encore jamais connectés. */
export function nbInscriptionsEnAttente(clients: ClientPlateforme[]): number {
  return clients.filter((client) => client.statut === "ESSAI" && !client.activeLe).length;
}

/** Part d'un effectif dans le parc, en pourcentage entier. `0` sur un parc vide. */
export function partDuParc(nombre: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((nombre / total) * 100);
}

/** Combien de mois un abonnement actif compte au revenu récurrent. */
export function nbAbonnementsFactures(clients: ClientPlateforme[]): number {
  return clients.filter((client) => client.abonnement.statut === "ACTIF")
    .length;
}

/**
 * Les abonnements les plus récemment souscrits.
 *
 * Le tri porte sur `dateDebut`, **pas** sur `creeLe` : une entreprise inscrite
 * il y a deux ans qui souscrit aujourd'hui est un abonnement d'aujourd'hui, et
 * c'est bien ce que cette liste doit montrer.
 */
export function derniersAbonnements(
  clients: ClientPlateforme[],
  limite = 5,
): ClientPlateforme[] {
  return [...clients]
    .sort(
      (a, b) =>
        b.abonnement.dateDebut.getTime() - a.abonnement.dateDebut.getTime(),
    )
    .slice(0, limite);
}

/**
 * Une hausse est-elle une bonne nouvelle, pour cet indicateur ?
 *
 * **C'est une règle métier, pas une couleur.** « +40 % » se lit vert sur les
 * clients et rouge sur les impayés ; écrire ce choix dans le composant
 * reviendrait à décider dans une feuille de style qu'un impayé de plus est un
 * progrès. Les essais sont favorables : ce sont les conversions de demain,
 * même s'ils ne rapportent rien aujourd'hui.
 */
const HAUSSE_FAVORABLE: Record<CleIndicateur, boolean> = {
  nbClients: true,
  clientsActifs: true,
  enEssai: true,
  impayes: false,
  revenuMensuel: true,
};

/** Ce que vaut une variation pour cet indicateur. */
export function tonVariation(
  cle: CleIndicateur,
  variationPourcent: number,
): TonVariation {
  if (variationPourcent === 0) return "NEUTRE";
  const hausse = variationPourcent > 0;
  return hausse === HAUSSE_FAVORABLE[cle] ? "FAVORABLE" : "DEFAVORABLE";
}

/** La tendance d'un indicateur dans une liste, ou `null` si le serveur l'ignore. */
export function tendanceDe(
  tendances: TendanceIndicateur[],
  cle: CleIndicateur,
): TendanceIndicateur | null {
  return tendances.find((tendance) => tendance.cle === cle) ?? null;
}

/** Les fenêtres proposées sur l'historique des renouvellements, en jours. */
export const FENETRES_EVOLUTION = [90, 30, 7] as const;

export type FenetreEvolution = (typeof FENETRES_EVOLUTION)[number];

/**
 * Les `jours` derniers points d'un historique.
 *
 * Le filtre se fait sur la date et non sur les `n` derniers éléments : une
 * série à trous — ce qu'un serveur renvoie dès qu'un jour n'a rien à dire —
 * donnerait sinon une fenêtre plus longue que celle demandée.
 */
export function fenetreEvolution(
  points: PointEvolutionAbonnements[],
  jours: number,
  maintenant: Date = new Date(),
): PointEvolutionAbonnements[] {
  const debut = new Date(maintenant);
  debut.setDate(debut.getDate() - (jours - 1));
  debut.setHours(0, 0, 0, 0);
  return points.filter((point) => point.date >= debut);
}

/** Le total d'une série sur la fenêtre affichée — la légende du graphique. */
export function cumulEvolution(points: PointEvolutionAbonnements[]): {
  renouveles: number;
  nonRenouveles: number;
} {
  return points.reduce(
    (total, point) => ({
      renouveles: total.renouveles + point.renouveles,
      nonRenouveles: total.nonRenouveles + point.nonRenouveles,
    }),
    { renouveles: 0, nonRenouveles: 0 },
  );
}

/* ------------------------------------------------------------------ *
 * Paramétrage de la plateforme
 * ------------------------------------------------------------------ */

/**
 * Qui peut toucher au paramétrage : les comptes d'agents, les tarifs, la
 * marque.
 *
 * Le même seuil que pour agir sur un client — la supervision — mais une
 * fonction à part : le jour où ces deux droits divergent, un seul appel
 * change, et aucun écran ne confond les deux questions.
 */
export function peutParametrerPlateforme(profil: ProfilAdministrateur | null): boolean {
  return profil?.role === "SUPERVISEUR";
}

/**
 * Un compte d'agent peut-il être suspendu par celui qui regarde ?
 *
 * **Jamais le sien** : un superviseur qui se suspend par mégarde n'a plus
 * personne pour le réactiver s'il était le dernier. Le serveur le refuse
 * aussi — l'écran se contente de ne pas le proposer.
 */
export function suspensionComptePossible(
  compte: CompteAdministrateur,
  profil: ProfilAdministrateur | null,
): boolean {
  return compte.statut === "ACTIF" && compte.id !== profil?.id;
}

export function reactivationComptePossible(compte: CompteAdministrateur): boolean {
  return compte.statut === "SUSPENDU";
}

export interface CriteresComptes {
  /** Recherche libre : nom, prénom ou adresse. */
  recherche: string;
  role: RoleAdministrateur | "";
  statut: StatutCompteAdministrateur | "";
}

export const CRITERES_COMPTES_VIDES: CriteresComptes = { recherche: "", role: "", statut: "" };

export function criteresComptesActifs(criteres: CriteresComptes): boolean {
  return criteres.recherche.trim() !== "" || criteres.role !== "" || criteres.statut !== "";
}

export function filtrerComptes(
  comptes: CompteAdministrateur[],
  criteres: CriteresComptes,
): CompteAdministrateur[] {
  const recherche = normaliser(criteres.recherche);

  return comptes.filter((compte) => {
    if (criteres.role && compte.role !== criteres.role) return false;
    if (criteres.statut && compte.statut !== criteres.statut) return false;
    if (!recherche) return true;

    return [compte.nomComplet, compte.email].some((champ) =>
      normaliser(champ).includes(recherche),
    );
  });
}

export const ROLES_ADMINISTRATEUR: RoleAdministrateur[] = ["SUPERVISEUR", "SUPPORT"];
export const STATUTS_COMPTE: StatutCompteAdministrateur[] = ["ACTIF", "SUSPENDU"];

/** Les comptes actifs d'abord, puis par nom — l'ordre stable d'un annuaire. */
export function trierComptes(comptes: CompteAdministrateur[]): CompteAdministrateur[] {
  return [...comptes].sort((a, b) => {
    if (a.statut !== b.statut) return a.statut === "ACTIF" ? -1 : 1;
    return a.nomComplet.localeCompare(b.nomComplet, "fr");
  });
}

/* ------------------------------------------------------------------ *
 * Catalogue des modules
 * ------------------------------------------------------------------ */

/**
 * **Désactiver, jamais supprimer** — comme un compte d'agent. Un module
 * supprimé laisserait dans chaque entreprise des rôles pointant vers un code
 * qui n'existe plus ; désactivé, il sort simplement de l'offre, et se
 * réactive tel qu'il était.
 */
export function desactivationModulePossible(module: ModulePlateforme): boolean {
  return module.statut === "ACTIF";
}

export function reactivationModulePossible(module: ModulePlateforme): boolean {
  return module.statut === "INACTIF";
}

export const STATUTS_MODULE: StatutModule[] = ["ACTIF", "INACTIF"];

export interface CriteresModules {
  /** Recherche libre : libellé, code ou description. */
  recherche: string;
  statut: StatutModule | "";
}

export const CRITERES_MODULES_VIDES: CriteresModules = { recherche: "", statut: "" };

export function criteresModulesActifs(criteres: CriteresModules): boolean {
  return criteres.recherche.trim() !== "" || criteres.statut !== "";
}

export function filtrerModules(
  modules: ModulePlateforme[],
  criteres: CriteresModules,
): ModulePlateforme[] {
  const recherche = normaliser(criteres.recherche);

  return modules.filter((module) => {
    if (criteres.statut && module.statut !== criteres.statut) return false;
    if (!recherche) return true;

    return [module.libelle, module.code, module.description].some((champ) =>
      normaliser(champ).includes(recherche),
    );
  });
}

/** Les modules actifs d'abord, puis par ordre puis par libellé. */
export function trierModules(modules: ModulePlateforme[]): ModulePlateforme[] {
  return [...modules].sort((a, b) => {
    if (a.statut !== b.statut) return a.statut === "ACTIF" ? -1 : 1;
    return a.ordre - b.ordre || a.libelle.localeCompare(b.libelle, "fr");
  });
}

/**
 * Les permissions du catalogue qui peuvent se rattacher à ce module : celles dont le code commence
 * par `{module.code}.` (B2, D2), qu'elles y soient rattachées ou non.
 */
export function permissionsRattachables(
  module: ModulePlateforme,
  catalogue: PermissionPlateforme[],
): PermissionPlateforme[] {
  const prefixe = `${module.code.toLowerCase()}.`;
  return catalogue
    .filter((p) => p.code.toLowerCase().startsWith(prefixe))
    .sort((a, b) => a.ordre - b.ordre || a.code.localeCompare(b.code));
}

/** Ce qu'un nouvel ensemble de codes change : à ajouter, à retirer. */
export function differenceRattachement(
  module: ModulePlateforme,
  codes: string[],
): { ajoutes: string[]; retires: string[] } {
  const actuels = new Set(module.permissions.map((p) => p.code.toLowerCase()));
  const cibles = new Set(codes.map((c) => c.toLowerCase()));

  const ajoutes = codes
    .map((c) => c.toLowerCase())
    .filter((c) => !actuels.has(c))
    .sort();

  const retires = module.permissions
    .map((p) => p.code.toLowerCase())
    .filter((c) => !cibles.has(c))
    .sort();

  return { ajoutes, retires };
}

/** Les formats de logo acceptés : ceux qu'un navigateur affiche sans surprise. */
export const FORMATS_LOGO_PLATEFORME = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"];

/**
 * Le plafond du logo, en octets.
 *
 * Le logo est lu à chaque ouverture de chaque espace client : 512 Ko suffisent
 * largement à un signe, et au-delà, c'est une photo qu'on a téléversée par
 * erreur.
 */
export const TAILLE_MAX_LOGO_PLATEFORME = 512 * 1024;

export type RefusImage = "FORMAT" | "TAILLE";

/** Pourquoi un fichier ne peut pas servir de logo — `null` s'il convient. */
export function refusLogo(fichier: { type: string; size: number }): RefusImage | null {
  if (!FORMATS_LOGO_PLATEFORME.includes(fichier.type)) return "FORMAT";
  if (fichier.size > TAILLE_MAX_LOGO_PLATEFORME) return "TAILLE";
  return null;
}

/**
 * Les formats de photo de profil : pas de SVG, qui n'est pas une photo et
 * peut porter du script.
 */
export const FORMATS_PHOTO_PROFIL = ["image/png", "image/jpeg", "image/webp"];

/**
 * Le plafond d'une photo de profil, en octets.
 *
 * Un avatar s'affiche à 56 px au plus : 1 Mo couvre largement une photo de
 * téléphone recadrée, et refuse celle qu'on n'a pas recadrée.
 */
export const TAILLE_MAX_PHOTO_PROFIL = 1024 * 1024;

/** Pourquoi un fichier ne peut pas servir de photo de profil — `null` s'il convient. */
export function refusPhotoProfil(fichier: { type: string; size: number }): RefusImage | null {
  if (!FORMATS_PHOTO_PROFIL.includes(fichier.type)) return "FORMAT";
  if (fichier.size > TAILLE_MAX_PHOTO_PROFIL) return "TAILLE";
  return null;
}

/** Les initiales de l'avatar, quand il n'y a pas de photo. */
export function initialesAdministrateur(profil: {
  prenom: string;
  nom: string;
  email: string;
}): string {
  return (
    `${profil.prenom[0] ?? ""}${profil.nom[0] ?? ""}`.toUpperCase() ||
    profil.email[0]?.toUpperCase() ||
    "?"
  );
}

/**
 * Les modules qu'on propose d'activer ou de retirer pour un client.
 *
 * « Administration » n'en fait pas partie : tout client l'a, c'est l'espace de son DG.
 * Le catalogue garde son ordre (le serveur trie par `ordre`).
 */
export function modulesProposesAuClient(client: ClientPlateforme): ModuleClient[] {
  return client.modules.filter((module) => module.code.toLowerCase() !== "administration");
}

/** Un module peut-il être retiré à ce client ? Jamais un module socle. */
export function retraitModulePossible(module: ModuleClient): boolean {
  return module.actif && module.desactivable;
}

/** Le plafond de lignes chargées pour une sélection du journal. */
export const PLAFOND_JOURNAL = 2000;

/** La période par défaut : les 30 derniers jours, aujourd'hui compris. */
export function periodeJournalParDefaut(maintenant: Date = new Date()): { du: string; au: string } {
  const au = aujourdhuiIso(maintenant);
  const dateDu = new Date(maintenant.getTime() - 29 * 24 * 60 * 60 * 1000);
  const du = aujourdhuiIso(dateDu);
  return { du, au };
}

export function filtresJournalVides(maintenant?: Date): FiltresJournalPlateforme {
  return {
    ...periodeJournalParDefaut(maintenant),
    agentId: "",
    entrepriseId: "",
    action: "",
  };
}

export const CRITERES_JOURNAL_TOUT_AFFICHER: FiltresJournalPlateforme = {
  du: "",
  au: "",
  agentId: "",
  entrepriseId: "",
  action: "",
};

/** Un filtre du journal est-il actif (y compris la fenêtre par défaut). */
export function filtresJournalActifs(filtres: FiltresJournalPlateforme): boolean {
  return (
    filtres.du !== "" ||
    filtres.au !== "" ||
    filtres.agentId !== "" ||
    filtres.entrepriseId !== "" ||
    filtres.action !== ""
  );
}

/** Recherche libre sur les lignes chargées : agent, entreprise, action, adresse IP, détail. */
export function filtrerJournal(
  entrees: EntreeJournalPlateforme[],
  recherche: string,
): EntreeJournalPlateforme[] {
  const motif = normaliser(recherche);
  if (!motif) return entrees;

  return entrees.filter((entree) => {
    return (
      normaliser(entree.agent).includes(motif) ||
      normaliser(entree.entreprise).includes(motif) ||
      normaliser(entree.action).includes(motif) ||
      (entree.adresseIp && normaliser(entree.adresseIp).includes(motif)) ||
      normaliser(JSON.stringify(entree.detail)).includes(motif)
    );
  });
}

/** Les paires à afficher pour le détail d'une ligne, dans l'ordre des clés. */
export function lignesDetailJournal(
  detail: Record<string, unknown>,
): { cle: string; valeur: string }[] {
  return Object.keys(detail)
    .sort()
    .map((cle) => {
      const v = detail[cle];
      let valeur: string;
      if (v === null || v === undefined) {
        valeur = "";
      } else if (typeof v === "string") {
        valeur = v;
      } else if (typeof v === "number" || typeof v === "boolean") {
        valeur = String(v);
      } else {
        valeur = JSON.stringify(v);
      }
      return { cle, valeur };
    });
}

/* ------------------------------------------------------------------ *
 * Catalogue des permissions
 * ------------------------------------------------------------------ */

export const CRITERES_PERMISSIONS_VIDES: CriteresPermissions = {
  recherche: "",
  module: "",
  etat: "",
};

export function criteresPermissionsActifs(criteres: CriteresPermissions): boolean {
  return (
    criteres.recherche !== "" ||
    criteres.module !== "" ||
    criteres.etat !== ""
  );
}

export function filtrerPermissions(
  permissions: PermissionPlateforme[],
  criteres: CriteresPermissions,
): PermissionPlateforme[] {
  const recherche = normaliser(criteres.recherche);

  return permissions.filter((perm) => {
    if (criteres.etat === "ACTIVE" && !perm.actif) return false;
    if (criteres.etat === "INACTIVE" && perm.actif) return false;
    if (criteres.module && !perm.modules.some((m) => m.code === criteres.module)) {
      return false;
    }
    if (!recherche) return true;

    return (
      normaliser(perm.code).includes(recherche) ||
      normaliser(perm.libelle).includes(recherche) ||
      normaliser(perm.description).includes(recherche)
    );
  });
}

/** Tri par ordre croissant, puis code alphabétique. */
export function trierPermissions(
  permissions: PermissionPlateforme[],
): PermissionPlateforme[] {
  return [...permissions].sort((a, b) => {
    if (a.ordre !== b.ordre) return a.ordre - b.ordre;
    return a.code.localeCompare(b.code, "fr");
  });
}

/** Les modules distincts présents parmi les permissions, triés par libellé. */
export function modulesPresentsDansPermissions(
  permissions: PermissionPlateforme[],
): ModulePermission[] {
  const vus = new Map<string, ModulePermission>();
  for (const perm of permissions) {
    for (const m of perm.modules) {
      if (!vus.has(m.code)) {
        vus.set(m.code, m);
      }
    }
  }
  return Array.from(vus.values()).sort((a, b) =>
    a.libelle.localeCompare(b.libelle, "fr"),
  );
}

/**
 * Pourquoi la suppression n'est pas proposée — ou `null` si elle l'est.
 * Une raison à la fois, dans l'ordre du serveur : c'est celle-là qu'il répondrait.
 */
export type RefusSuppression = "protegee" | "desactivee" | "nonSuspendue";

export function refusSuppression(apercu: ApercuSuppression): RefusSuppression | null {
  if (apercu.protegee) return "protegee";
  if (!apercu.suppressionActivee) return "desactivee";
  if (!apercu.suspendue) return "nonSuspendue";
  return null;
}

/** Un rôle système se supprime, sauf le DG : le serveur le refuse. */
export function peutSupprimerRoleSysteme(role: Pick<RoleSysteme, "code">): boolean {
  return role.code.toUpperCase() !== "DG";
}

/** Le nom technique retapé correspond-il ? Casse et espaces de bord ignorés, comme le serveur. */
export function confirmationSuppressionValide(saisie: string, slug: string): boolean {
  return saisie.trim().toLowerCase() === slug.toLowerCase();
}

/** Le module d'un code de permission : son préfixe (`projets.lire` → `projets`), ou `null`. */
export function moduleDuCode(code: string): string | null {
  const parts = code.trim().toLowerCase().split(".");
  if (parts.length >= 2 && parts[0]) {
    return parts[0];
  }
  return null;
}

/** Le module du catalogue qui porte ce préfixe, s'il existe. */
export function moduleDeLaPermission(
  code: string,
  modules: ModulePlateforme[],
): ModulePlateforme | null {
  const prefixe = moduleDuCode(code);
  if (!prefixe) return null;
  return modules.find((m) => m.code.toLowerCase() === prefixe) ?? null;
}

/* ------------------------------------------------------------------ *
 * Référentiels de découpage (modèles et listes de valeurs plateforme)
 * ------------------------------------------------------------------ */

export const CRITERES_MODELES_DECOUPAGE_VIDES: CriteresModelesDecoupagePlateforme = {
  recherche: "",
  typeProjet: "",
  statut: "",
};

export function criteresModelesDecoupageActifs(
  criteres: CriteresModelesDecoupagePlateforme,
): boolean {
  return (
    criteres.recherche.trim() !== "" ||
    criteres.typeProjet !== "" ||
    criteres.statut !== ""
  );
}

export function filtrerModelesDecoupagePlateforme(
  modeles: ResumeModeleDecoupagePlateforme[],
  criteres: CriteresModelesDecoupagePlateforme,
): ResumeModeleDecoupagePlateforme[] {
  const recherche = normaliser(criteres.recherche);

  return modeles.filter((modele) => {
    if (criteres.statut === "ACTIF" && !modele.estActif) return false;
    if (criteres.statut === "INACTIF" && modele.estActif) return false;
    if (criteres.typeProjet && !modele.typesProjet.includes(criteres.typeProjet)) return false;
    if (!recherche) return true;

    return (
      normaliser(modele.nom).includes(recherche) ||
      normaliser(modele.description).includes(recherche) ||
      modele.niveaux.some((niv) => normaliser(niv).includes(recherche))
    );
  });
}

export const CRITERES_LISTES_DECOUPAGE_VIDES: CriteresListesDecoupagePlateforme = {
  recherche: "",
  statut: "",
};

export function criteresListesDecoupageActifs(
  criteres: CriteresListesDecoupagePlateforme,
): boolean {
  return criteres.recherche.trim() !== "" || criteres.statut !== "";
}

export function filtrerListesDecoupagePlateforme(
  listes: ListeDecoupagePlateforme[],
  criteres: CriteresListesDecoupagePlateforme,
): ListeDecoupagePlateforme[] {
  const recherche = normaliser(criteres.recherche);

  return listes.filter((liste) => {
    if (criteres.statut === "ACTIF" && !liste.estActif) return false;
    if (criteres.statut === "INACTIF" && liste.estActif) return false;
    if (!recherche) return true;

    return (
      normaliser(liste.libelle).includes(recherche) ||
      normaliser(liste.description).includes(recherche)
    );
  });
}

/** Retourne uniquement les listes actives de la plateforme pour le sélecteur de niveaux de l'éditeur. */
export function listesActivesPlateforme(
  listes: ListeDecoupagePlateforme[],
): ListeDecoupagePlateforme[] {
  return listes.filter((liste) => liste.estActif !== false);
}

/** Total des utilisations d'une liste de valeurs (modèles plateforme + entreprises/projets). */
export function totalUtilisationsListePlateforme(
  liste: Pick<
    ListeDecoupagePlateforme,
    "nombreUtilisationsPlateforme" | "nombreUtilisationsEntreprises"
  >,
): number {
  return liste.nombreUtilisationsPlateforme + liste.nombreUtilisationsEntreprises;
}

