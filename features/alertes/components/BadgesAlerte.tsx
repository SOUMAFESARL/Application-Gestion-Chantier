"use client";

import { CircleAlert, CircleCheck, CircleX, Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge, IconeStatutTableau } from "@/components/ui";
import { tonNiveau, tonStatut } from "@/features/alertes/regles";
import type {
  CouleurCategorieAlerte,
  NiveauAlerte,
  StatutAlerte,
} from "@/features/alertes/types";

const ICONE_ETAT: Record<StatutAlerte, LucideIcon> = {
  OUVERTE: CircleAlert,
  EN_COURS: Clock,
  RESOLUE: CircleCheck,
  IGNOREE: CircleX,
};

/**
 * Les deux pastilles d'une alerte, partagées par la liste et le détail : la
 * même alerte ne doit pas changer de couleur en passant de l'une à l'autre.
 * En liste (`mode="icone"`), le statut adopte le format icône unifié.
 */

const CLASSE_GRAVITE: Record<string, string> = {
  CRITIQUE: "font-semibold text-erreur",
  ELEVE: "font-semibold text-orange-600",
  MODERE: "text-amber-600",
};

export function BadgeNiveauAlerte({
  niveau,
  couleur,
  libelle: libelleForce,
}: {
  niveau: NiveauAlerte;
  couleur?: CouleurCategorieAlerte;
  libelle?: string;
}) {
  const t = useTranslations("alertes");
  const libelle = libelleForce ?? (t.has(`niveau.${niveau}`) ? t(`niveau.${niveau}`) : niveau);
  const variante = couleur ?? tonNiveau(niveau);
  const classe = couleur ? undefined : CLASSE_GRAVITE[niveau] ?? "font-semibold text-erreur";
  return (
    <Badge variante={variante} className={classe}>
      {libelle}
    </Badge>
  );
}

export function BadgeEtatAlerte({
  statut,
  mode = "badge",
}: {
  statut: StatutAlerte;
  mode?: "badge" | "icone";
}) {
  const t = useTranslations("alertes");
  const libelle = t(`statut.${statut}`);
  const ton = tonStatut(statut);
  if (mode === "icone") {
    return <IconeStatutTableau icone={ICONE_ETAT[statut]} ton={ton} libelle={libelle} />;
  }
  return <Badge variante={ton}>{libelle}</Badge>;
}
