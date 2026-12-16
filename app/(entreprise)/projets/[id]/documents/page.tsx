import { OngletDocumentsProjet } from "./OngletDocumentsProjet";

/**
 * Onglet « Documents » (GED + Fiche client imprimable) de la fiche projet.
 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OngletDocumentsProjet projetId={id} />;
}
