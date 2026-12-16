import { OngletDecoupage } from "../decoupage/OngletDecoupage";

/**
 * Onglet « Études & Devis » de la fiche projet (`/projets/[id]/etudes-dqe`).
 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OngletDecoupage projetId={id} />;
}
