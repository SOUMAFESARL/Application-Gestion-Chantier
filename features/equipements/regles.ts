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
    if (criteres.statut && eq.statut !== criteres.statut) return false;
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
  return {
    total: actifs.length,
    disponibles: actifs.filter((e) => e.statut === "DISPONIBLE").length,
    affectes: actifs.filter((e) => e.statut === "AFFECTE").length,
    maintenanceOuPanne: actifs.filter(
      (e) => e.statut === "MAINTENANCE" || e.statut === "EN_PANNE",
    ).length,
  };
}

export function peutSupprimerEquipement(eq: EquipementParc): boolean {
  return eq.mobilisations.length === 0 && eq.interventions.length === 0;
}
