import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { normaliserCodePoste } from "@/features/chantier/regles";

import { EcranSaisie } from "./EcranSaisie";

const CODE_POSTE_RE = /^[A-Z0-9_-]{1,30}$/;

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
 * (`?poste=<code du poste du chantier>`, premier poste configuré par défaut).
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
  const posteNorm = poste ? normaliserCodePoste(poste) : null;
  const posteValide = posteNorm && CODE_POSTE_RE.test(posteNorm) ? posteNorm : null;
  return <EcranSaisie projetId={projetId} date={jour} poste={posteValide} />;
}
