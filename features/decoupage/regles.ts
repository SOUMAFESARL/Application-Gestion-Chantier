/**
 * Les règles du domaine Découpage — pures, sans React.
 *
 * Le serveur vérifie et décide (C-1 à C-7, périmètres, statuts) ; ces règles ne servent qu'à
 * tenir la saisie en forme et à présenter ce qu'il a dit.
 */

import { PERMISSIONS, type CodePermission } from "@/features/habilitations/permissions";

import type {
  ArbreProjet,
  CaseArbre,
  CourbeAvancement,
  ConstatTableau,
  CriteresModelesEntreprise,
  LigneTableau,
  ListeValeurs,
  NatureElement,
  NiveauGabarit,
  NiveauProjet,
  ReferenceListe,
  ResumeModele,
  TableauDemarrage,
  UniteMesure,
} from "./types";

let compteur = 0;

/** Une clé locale de ligne : stable tant que la ligne vit, jamais envoyée au serveur. */
export function nouvelleCleLigne(): string {
  compteur += 1;
  return `ligne-${Date.now().toString(36)}-${compteur}`;
}

export function ligneVide(largeur: number): LigneTableau {
  return {
    cle: nouvelleCleLigne(),
    cellules: Array.from({ length: largeur }, () => ""),
    unite: null,
    quantite: null,
    montant: null,
    dateDebut: null,
    dateFin: null,
  };
}

export function niveauVide(): NiveauGabarit {
  return { libelle: "", liste: null, alerter: false };
}

/** Les cellules d'une ligne recalées sur la largeur du gabarit (complétées ou tronquées). */
export function recaler(ligne: LigneTableau, largeur: number): LigneTableau {
  if (ligne.cellules.length === largeur) return ligne;
  const cellules = ligne.cellules.slice(0, largeur);
  while (cellules.length < largeur) cellules.push("");
  return { ...ligne, cellules };
}

/** Une ligne qui ne porte rien : le serveur l'ignore, l'écran ne la compte pas. */
export function ligneEstVide(ligne: LigneTableau): boolean {
  return ligne.cellules.every((cellule) => !cellule.trim());
}

/** Le tableau ne porte aucune tâche : rien à appliquer. */
export function tableauEstVide(tableau: Pick<TableauDemarrage, "lignes">): boolean {
  return tableau.lignes.every(ligneEstVide);
}

/** Retire le niveau de rang `index` et la colonne correspondante de chaque ligne. */
export function retirerNiveau(tableau: TableauDemarrage, index: number): TableauDemarrage {
  return {
    ...tableau,
    niveaux: tableau.niveaux.filter((_, rang) => rang !== index),
    lignes: tableau.lignes.map((ligne) => ({
      ...ligne,
      cellules: ligne.cellules.filter((_, rang) => rang !== index),
    })),
  };
}

/** Ajoute un niveau en fin de gabarit, et une cellule vide à chaque ligne. */
export function ajouterNiveau(tableau: TableauDemarrage): TableauDemarrage {
  const largeur = tableau.niveaux.length + 1;
  return {
    ...tableau,
    niveaux: [...tableau.niveaux, niveauVide()],
    lignes: tableau.lignes.map((ligne) => recaler(ligne, largeur)),
  };
}

/** Échange deux niveaux voisins, colonnes comprises. */
export function deplacerNiveau(
  tableau: TableauDemarrage,
  index: number,
  sens: -1 | 1,
): TableauDemarrage {
  const cible = index + sens;
  if (cible < 0 || cible >= tableau.niveaux.length) return tableau;
  const echanger = <T>(liste: T[]): T[] => {
    const copie = [...liste];
    [copie[index], copie[cible]] = [copie[cible], copie[index]];
    return copie;
  };
  return {
    ...tableau,
    niveaux: echanger(tableau.niveaux),
    lignes: tableau.lignes.map((ligne) => ({ ...ligne, cellules: echanger(ligne.cellules) })),
  };
}

/**
 * Les constats de la vérification rangés par ligne du tableau. Le serveur numérote les lignes
 * dans l'ordre d'envoi, à partir de 1 : la ligne `n` est `lignes[n - 1]`.
 */
export function constatsParLigne(constats: ConstatTableau[]): Map<number, ConstatTableau[]> {
  const parLigne = new Map<number, ConstatTableau[]>();
  for (const constat of constats) {
    if (constat.ligne === null) continue;
    parLigne.set(constat.ligne, [...(parLigne.get(constat.ligne) ?? []), constat]);
  }
  return parLigne;
}

/** Les constats qui ne visent aucune ligne : ceux des niveaux (C-3, C-4). */
export function constatsGeneraux(constats: ConstatTableau[]): ConstatTableau[] {
  return constats.filter((constat) => constat.ligne === null);
}

/**
 * Les en-têtes des colonnes de données d'un fichier, dans l'ordre que l'import du serveur
 * reconnaît (`import_export.COLONNES_DONNEES`) : un fichier exporté se réimporte tel quel.
 */
export const COLONNES_FICHIER = ["unite", "quantite", "montant", "dateDebut", "dateFin"] as const;
export type ColonneFichier = (typeof COLONNES_FICHIER)[number];

/**
 * Les lignes d'un fichier tiré du tableau : une colonne par niveau puis les données. Les
 * montants partent **en francs**, comme la colonne `Montant (FCFA)` que le serveur lit et écrit
 * (`import_export._centimes`) : le domaine les tient en centimes.
 */
export function lignesFichier(
  tableau: TableauDemarrage,
  colonnes: readonly ColonneFichier[],
  libelleUnite: (unite: UniteMesure) => string,
): (string | number)[][] {
  return tableau.lignes
    .filter((ligne) => !ligneEstVide(ligne))
    .map((ligne) => [
      ...ligne.cellules,
      ...colonnes.map((colonne) => {
        switch (colonne) {
          case "unite":
            return ligne.unite ? libelleUnite(ligne.unite) : "";
          case "quantite":
            return ligne.quantite ?? "";
          case "montant":
            return ligne.montant === null ? "" : ligne.montant / 100;
          case "dateDebut":
            return ligne.dateDebut ?? "";
          case "dateFin":
            return ligne.dateFin ?? "";
        }
      }),
    ]);
}

/* ------------------------------------------------------------------ *
 * L'arbre.
 * ------------------------------------------------------------------ */

/** Les cases de l'arbre à plat, dans l'ordre de lecture (parent puis enfants). */
export function aplatirCases(cases: CaseArbre[]): CaseArbre[] {
  return cases.flatMap((une) => [une, ...aplatirCases(une.enfants)]);
}

export function trouverCase(cases: CaseArbre[], id: string | null): CaseArbre | null {
  if (!id) return null;
  return aplatirCases(cases).find((une) => une.id === id) ?? null;
}

/** Vrai dès qu'au moins un élément de l'arbre a des sous-éléments à replier ou déplier. */
export function arbreDepliable(cases: CaseArbre[]): boolean {
  return aplatirCases(cases).some((une) => une.enfants.length > 0);
}

/**
 * Vrai lorsque tous les éléments parents de l'arbre sont actuellement dépliés.
 * Dès que tous les parents sont ouverts, le bouton d'action propose de tout replier ;
 * dès qu'au moins un parent est replié, il propose de tout déplier.
 */
export function arbreToutDeplie(
  cases: CaseArbre[],
  deplie: true | Record<string, boolean>,
): boolean {
  if (deplie === true) return true;
  const parents = aplatirCases(cases).filter((une) => une.enfants.length > 0);
  if (parents.length === 0) return false;
  return parents.every((parent) => Boolean(deplie[parent.id]));
}

/** La liste de valeurs associée à un niveau, désignée par son origine et son identifiant. */
export function trouverListeDuNiveau(
  listes: ListeValeurs[],
  reference: Pick<ReferenceListe, "origine" | "id"> | null | undefined,
): ListeValeurs | undefined {
  if (!reference) return undefined;
  return listes.find((liste) => liste.origine === reference.origine && liste.id === reference.id);
}

/**
 * Les valeurs déjà saisies dans la colonne d'indice `index` sur les autres lignes du tableau,
 * sans doublon (insensible à la casse). Permet de regrouper deux lignes sous un même parent en un
 * clic.
 */
export function valeursSaisiesColonne(
  lignes: LigneTableau[],
  index: number,
  exclureCle?: string,
): string[] {
  const vues = new Set<string>();
  const resultat: string[] = [];
  for (const ligne of lignes) {
    if (exclureCle && ligne.cle === exclureCle) continue;
    const texte = (ligne.cellules[index] ?? "").trim();
    if (!texte) continue;
    const cle = texte.toLowerCase();
    if (vues.has(cle)) continue;
    vues.add(cle);
    resultat.push(texte);
  }
  return resultat;
}

/**
 * Le niveau que prendra une nouvelle case ajoutée sous `parent` (ou à la racine si `parent` est
 * `null`), selon les règles A-1 et A-2 du serveur (`_niveau_pour_enfant`).
 */
export function niveauCibleAjout(
  niveaux: NiveauProjet[],
  parent: CaseArbre | null,
): NiveauProjet | null {
  if (niveaux.length === 0) return null;
  if (parent === null) return niveaux[0] ?? null;
  const freresActifs = parent.enfants.filter((enfant) => enfant.estActif);
  if (freresActifs.length > 0) {
    return niveaux.find((niveau) => niveau.id === freresActifs[0].niveau.id) ?? null;
  }
  const rangParent = niveaux.findIndex((niveau) => niveau.id === parent.niveau.id);
  if (rangParent === -1) return null;
  return niveaux[rangParent + 1] ?? niveaux[rangParent] ?? null;
}

/** Les chiffres de structure d'un arbre : cases et tâches actives, niveaux. */
export function compterArbre(arbre: ArbreProjet): { cases: number; taches: number; niveaux: number } {
  const actives = aplatirCases(arbre.cases).filter((une) => une.acces === "COMPLET" && une.estActif);
  return {
    cases: actives.length,
    taches: actives.filter((une) => une.estFeuille).length,
    niveaux: arbre.niveaux.length,
  };
}

/**
 * Ce que l'avancement d'une case permet d'afficher (lot 12, « partiel » et « indisponible ») :
 * jamais un faux 0 % quand rien n'est mesurable.
 */
export type EtatAvancement = "indisponible" | "partiel" | "complet";

export function etatAvancement(
  une: Pick<CaseArbre, "avancement" | "avancementDisponible" | "avancementPartiel">,
): EtatAvancement {
  if (!une.avancementDisponible || une.avancement === null) return "indisponible";
  return une.avancementPartiel ? "partiel" : "complet";
}

/** Vrai si le code libre est renseigné et diffère de la numérotation hiérarchique affichée. */
export function codeDistinctDuNumero(une: Pick<CaseArbre, "code" | "numero">): boolean {
  const code = une.code.trim();
  if (!code) return false;
  return code !== (une.numero ?? "").trim();
}

/** Compte les cases désactivées présentes dans l'arbre. */
export function compterCasesDesactivees(cases: readonly CaseArbre[]): number {
  return aplatirCases([...cases]).filter((une) => !une.estActif).length;
}

/** Filtre l'arbre pour masquer les cases désactivées (et leurs descendants). */
export function filtrerCasesActives(cases: readonly CaseArbre[]): CaseArbre[] {
  const resultat: CaseArbre[] = [];
  for (const une of cases) {
    if (!une.estActif) continue;
    resultat.push({
      ...une,
      enfants: filtrerCasesActives(une.enfants),
    });
  }
  return resultat;
}

/** Compte les descendants désactivés d'une case. */
export function compterDescendantsDesactives(une: CaseArbre): number {
  return une.enfants.reduce(
    (somme, enfant) => somme + (enfant.estActif ? 0 : 1) + compterDescendantsDesactives(enfant),
    0,
  );
}

/** Les gestes de la vue en arbre (lot 4) ; les autres arrivent avec le lot 6. */
export type GesteCase =
  | "ajouter"
  | "modifier"
  | "planifier"
  | "reprogrammer"
  | "mesurer"
  | "cloturer"
  | "rouvrir"
  | "desactiver"
  | "reactiver"
  | "supprimer";

/**
 * Les gestes qui ont un sens sur cette case, d'après sa position et son état — la permission se
 * juge à part. Le serveur reste juge : une règle qu'il applique et que l'écran ignore produit un
 * refus explicite, affiché tel quel.
 */
export function gestesPossibles(une: CaseArbre): GesteCase[] {
  if (une.acces !== "COMPLET") return [];
  if (!une.estActif) return ["reactiver", "supprimer"];
  const gestes: GesteCase[] = ["modifier"];
  // Une tâche commencée ne se découpe plus par ajout : elle se « détaille » (A-5, lot 6).
  if (!(une.estFeuille && une.commence)) gestes.unshift("ajouter");
  // La première saisie des dates se planifie ; des dates fixées se reprogramment, avec un motif.
  gestes.push(!une.dateDebutPrevue || !une.dateFinPrevue ? "planifier" : "reprogrammer");
  if (une.estFeuille && !une.cloture) gestes.push("mesurer", "cloturer");
  // Une tâche clôturée se rouvre, avec un motif : c'est la voie de retour d'une clôture, et donc
  // d'un projet « Terminé » — il se déduit des tâches, il se rouvre par elles.
  if (une.estFeuille && une.cloture) gestes.push("rouvrir");
  gestes.push("desactiver", "supprimer");
  return gestes;
}

/** Compte récursivement tous les descendants directs et indirects d'une case. */
export function compterDescendants(une: CaseArbre): number {
  return une.enfants.reduce((somme, enfant) => somme + 1 + compterDescendants(enfant), 0);
}

/** La permission qu'exige chaque geste (registre du serveur). */
export const PERMISSION_DU_GESTE: Record<GesteCase, CodePermission> = {
  ajouter: PERMISSIONS.DECOUPER,
  modifier: PERMISSIONS.DECOUPER,
  planifier: PERMISSIONS.PLANIFIER,
  reprogrammer: PERMISSIONS.PLANIFIER,
  mesurer: PERMISSIONS.MESURER,
  cloturer: PERMISSIONS.MESURER,
  // Le serveur exige la même permission pour rouvrir que pour mesurer ou clôturer.
  rouvrir: PERMISSIONS.MESURER,
  desactiver: PERMISSIONS.DECOUPER,
  reactiver: PERMISSIONS.DECOUPER,
  supprimer: PERMISSIONS.DECOUPER,
};

/** Le motif d'un geste tracé : 10 caractères au moins (`_exiger_motif` du serveur). */
export const LONGUEUR_MIN_MOTIF = 10;
/** La justification d'un report : 30 caractères au moins (RG-11). */
export const LONGUEUR_MIN_JUSTIFICATION = 30;

/* ------------------------------------------------------------------ *
 * Dates : origine, contractuelle, prévue (§11, avenants du 30/10/2026).
 * ------------------------------------------------------------------ */

const JOUR_MS = 86_400_000;

function enJours(iso: string): number {
  const [annee, mois, jour] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(annee, mois - 1, jour) / JOUR_MS;
}

/**
 * La dérive de la fin prévue sur l'origine, et la part que les avenants accordent : « +45 j sur
 * l'origine, dont 30 accordés ». `null` tant que l'une des deux dates manque. Jours calendaires,
 * comme les jours accordés par avenant.
 */
export function deriveSurOrigine(dates: {
  finPrevue: string | null;
  finOrigine: string | null;
  joursAccordes: number;
}): { jours: number; accordes: number; horsAvenant: number } | null {
  if (!dates.finPrevue || !dates.finOrigine) return null;
  const jours = Math.round(enJours(dates.finPrevue) - enJours(dates.finOrigine));
  return { jours, accordes: dates.joursAccordes, horsAvenant: jours - dates.joursAccordes };
}

/* ------------------------------------------------------------------ *
 * Avancement (lot 12).
 * ------------------------------------------------------------------ */

/** Un point du graphique : le prévu et le réel d'une même date (l'un ou l'autre peut manquer). */
export interface PointGraphique {
  date: string;
  prevu: number | null;
  reel: number | null;
}

/** Le prévu et le réel réunis par date, dans l'ordre : une ligne par date pour le graphique. */
export function pointsCourbe(courbe: Pick<CourbeAvancement, "prevu" | "reel">): PointGraphique[] {
  const parDate = new Map<string, PointGraphique>();
  for (const point of courbe.prevu) {
    parDate.set(point.date, { date: point.date, prevu: point.valeur, reel: null });
  }
  for (const point of courbe.reel) {
    const existant = parDate.get(point.date);
    parDate.set(point.date, { date: point.date, prevu: existant?.prevu ?? null, reel: point.valeur });
  }
  return [...parDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Les tâches dont le réalisé dépasse le prévu, du plus fort dépassement au plus faible. */
export function tachesEnDepassement(cases: CaseArbre[]): CaseArbre[] {
  return aplatirCases(cases)
    .filter((une) => une.acces === "COMPLET" && une.estActif && une.depassement !== null)
    .sort((a, b) => (b.depassement ?? 0) - (a.depassement ?? 0));
}

/** Les tâches dont l'avancement n'est pas mesurable : elles rendent le total « partiel ». */
export function tachesIndisponibles(cases: CaseArbre[]): CaseArbre[] {
  return aplatirCases(cases).filter(
    (une) => une.acces === "COMPLET" && une.estActif && une.estFeuille && etatAvancement(une) === "indisponible",
  );
}

/**
 * Les cases de travaux dont on peut demander la courbe en S : toutes les cases actives de travaux
 * accessibles (racines, regroupements intermédiaires et tâches feuilles), à l'exclusion des
 * études (suivies dans l'espace Études & Visas).
 */
export function casesAvecCourbe(cases: CaseArbre[]): CaseArbre[] {
  const travauxActifs = filtrerCasesParNature(filtrerCasesActives(cases), "TRAVAUX");
  return aplatirCases(travauxActifs).filter((une) => une.acces === "COMPLET");
}

/* ------------------------------------------------------------------ *
 * Filtrage du catalogue de modèles côté Entreprise.
 * ------------------------------------------------------------------ */

export const CRITERES_MODELES_ENTREPRISE_VIDES: CriteresModelesEntreprise = {
  recherche: "",
  origine: "",
};

export function criteresModelesEntrepriseActifs(criteres: CriteresModelesEntreprise): boolean {
  return criteres.recherche.trim() !== "" || criteres.origine !== "";
}

function normaliserTexteModele(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function filtrerModelesEntreprise(
  modeles: ResumeModele[],
  criteres: CriteresModelesEntreprise,
): ResumeModele[] {
  const recherche = normaliserTexteModele(criteres.recherche);
  return modeles.filter((modele) => {
    if (criteres.origine && modele.origine !== criteres.origine) return false;
    if (!recherche) return true;
    return (
      normaliserTexteModele(modele.nomAffiche).includes(recherche) ||
      normaliserTexteModele(modele.nom).includes(recherche) ||
      normaliserTexteModele(modele.description).includes(recherche) ||
      modele.niveaux.some((niv) => normaliserTexteModele(niv).includes(recherche))
    );
  });
}

/**
 * Filtre récursivement l'arbre selon la nature (`TRAVAUX` vs `ETUDE`) : une feuille est gardée si
 * sa nature correspond ; un parent est gardé s'il possède au moins un descendant retenu.
 */
export function filtrerCasesParNature(
  cases: readonly CaseArbre[],
  nature: NatureElement,
): CaseArbre[] {
  const resultat: CaseArbre[] = [];
  for (const une of cases) {
    if (une.enfants.length === 0) {
      if (une.nature === nature) resultat.push(une);
      continue;
    }
    const enfantsFiltres = filtrerCasesParNature(une.enfants, nature);
    if (enfantsFiltres.length > 0) {
      resultat.push({ ...une, enfants: enfantsFiltres });
    }
  }
  return resultat;
}

/**
 * Somme les montants des tâches actives de travaux (`TRAVAUX`) afin que les lignes d'études
 * n'alourdissent pas le total du Devis des travaux.
 */
export function sommeMontantsTravaux(cases: readonly CaseArbre[]): number | null {
  let somme = 0;
  let aUnMontant = false;
  function parcourir(liste: readonly CaseArbre[]) {
    for (const une of liste) {
      if (!une.estActif) continue;
      if (une.estFeuille) {
        if (une.nature === "TRAVAUX" && une.montant !== null) {
          somme += une.montant;
          aUnMontant = true;
        }
      } else {
        parcourir(une.enfants);
      }
    }
  }
  parcourir(cases);
  return aUnMontant ? somme : null;
}

/** Compte les tâches actives par nature (`TRAVAUX` vs `ETUDE`). */
export function compterTachesParNature(cases: readonly CaseArbre[]): {
  travaux: number;
  etudes: number;
} {
  let travaux = 0;
  let etudes = 0;
  for (const une of aplatirCases([...cases])) {
    if (une.acces !== "COMPLET" || !une.estActif || !une.estFeuille) continue;
    if (une.nature === "ETUDE") etudes += 1;
    else travaux += 1;
  }
  return { travaux, etudes };
}

/**
 * Vrai si une tâche active non clôturée de nature TRAVAUX est verrouillée par un dossier d'étude
 * en attente de visa BPE (ou dérogation Direction) sur marché public.
 */
export function estCaseVerrouilleeEtude(
  une: Pick<CaseArbre, "id" | "estFeuille" | "estActif" | "cloture" | "nature">,
  bloqueGlobal: boolean,
  idsBloquesVerrou: ReadonlySet<string>,
): boolean {
  return (
    une.estFeuille &&
    une.estActif &&
    !une.cloture &&
    une.nature === "TRAVAUX" &&
    (bloqueGlobal || idsBloquesVerrou.has(une.id))
  );
}
