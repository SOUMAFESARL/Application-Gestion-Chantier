import { OngletCalendrierProjetPage } from "./OngletCalendrierProjetPage";

/** Onglet « Calendrier » de la fiche projet. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OngletCalendrierProjetPage projetId={id} />;
}
