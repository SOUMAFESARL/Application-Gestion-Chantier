import type { CriteresEquipements, EquipementParc } from "./types";

export const PERMISSIONS_GESTION_PARC = [
  "stock.bc_emettre",
  "stock.reception_saisir",
] as const;

export const PERMISSION_LIRE_PARC = "stock.lire";

export const CRITERES_EQUIPEMENTS_VIDES: CriteresEquipements = {
  recherche: "",
  typeEquipement: "",
  statut: "",
  detention: "",
  projetId: "",
};

function normaliser(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function criteresEquipementsActifs(criteres: CriteresEquipements): boolean {
  return (
    criteres.recherche.trim() !== "" ||
    criteres.typeEquipement !== "" ||
    criteres.statut !== "" ||
    criteres.detention !== "" ||
    criteres.projetId !== ""
  );
}

export function filtrerEquipements(
  liste: EquipementParc[],
  criteres: CriteresEquipements,
): EquipementParc[] {
  const terme = normaliser(criteres.recherche);
  return liste.filter((eq) => {
    if (criteres.typeEquipement && eq.typeEquipement !== criteres.typeEquipement) return false;
    if (criteres.statut === "EN_PANNE_OU_MAINTENANCE") {
      if (eq.statut !== "EN_PANNE" && eq.statut !== "MAINTENANCE") return false;
    } else if (criteres.statut && eq.statut !== criteres.statut) {
      return false;
    }
    if (criteres.detention && eq.typeDetention !== criteres.detention) return false;
    if (criteres.projetId && eq.projetActuelId !== criteres.projetId) return false;
    if (!terme) return true;
    return [
      eq.code,
      eq.designation,
      eq.categorie,
      eq.immatriculationSerie,
      eq.loueurNom,
      eq.projetActuelNom,
    ].some((champ) => normaliser(champ).includes(terme));
  });
}

export function calculerIndicateursParc(liste: EquipementParc[]) {
  const actifs = liste.filter((e) => e.estActif);
  const disponibles = actifs.filter((e) => e.statut === "DISPONIBLE");
  const affectes = actifs.filter((e) => e.statut === "AFFECTE");
  const enPanne = actifs.filter((e) => e.statut === "EN_PANNE");
  const enMaintenance = actifs.filter((e) => e.statut === "MAINTENANCE");

  return {
    total: actifs.length,
    totalEngins: actifs.filter((e) => e.typeEquipement === "ENGIN").length,
    totalMateriels: actifs.filter((e) => e.typeEquipement === "MATERIEL").length,
    disponibles: disponibles.length,
    disponiblesEngins: disponibles.filter((e) => e.typeEquipement === "ENGIN").length,
    disponiblesMateriels: disponibles.filter((e) => e.typeEquipement === "MATERIEL").length,
    affectes: affectes.length,
    affectesEngins: affectes.filter((e) => e.typeEquipement === "ENGIN").length,
    affectesMateriels: affectes.filter((e) => e.typeEquipement === "MATERIEL").length,
    maintenanceOuPanne: enPanne.length + enMaintenance.length,
    enPanne: enPanne.length,
    enMaintenance: enMaintenance.length,
  };
}

export function peutSupprimerEquipement(eq: EquipementParc): boolean {
  return eq.mobilisations.length === 0 && eq.interventions.length === 0;
}
