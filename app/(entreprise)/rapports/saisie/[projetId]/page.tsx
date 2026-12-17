import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { POSTES_JOURNAL } from "@/features/chantier/regles";
import type { PosteJournal } from "@/features/chantier";

import { EcranSaisie } from "./EcranSaisie";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("journal.saisie");
  return { title: t("titre") };
}

/**
 * Écran « Rédiger le rapport journalier » — chef de chantier.
 *
 * Motif d'interface : Formulaire de saisie terrain (mobile d'abord)
 *
 * Un chantier, un jour (`?date=AAAA-MM-JJ`, aujourd'hui par défaut) et un poste
 * (`?poste=JOURNEE|MATIN|SOIR|NUIT`) : le rapport couvre tous les lots en cours du chantier.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ projetId: string }>;
  searchParams: Promise<{ date?: string; poste?: string }>;
}) {
  const [{ projetId }, { date, poste }] = await Promise.all([params, searchParams]);
  const jour = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const posteValide =
    poste && (POSTES_JOURNAL as readonly string[]).includes(poste)
      ? (poste as PosteJournal)
      : "JOURNEE";
  return <EcranSaisie projetId={projetId} date={jour} poste={posteValide} />;
}
