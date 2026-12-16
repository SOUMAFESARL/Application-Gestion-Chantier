import { redirect } from "next/navigation";

/** Ancien onglet Configuration supprimé : redirige vers les Documents & Fiche client. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/projets/${id}/documents`);
}
