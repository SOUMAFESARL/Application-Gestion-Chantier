"use client";

import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AlerteRetard } from "@/features/alertes";
import { chantiersAAttention, estMotifGrave } from "@/features/tableauDeBord";
import type { LigneChantier, MotifAttention } from "@/features/tableauDeBord";

import { PastilleSante } from "./PastilleSante";

interface Props {
  chantiers: LigneChantier[];
  alertes: AlerteRetard[];
}

const MAX_LIGNES = 5;
const MAX_MOTIFS_PAR_LIGNE = 2;
const SEP = " \u00b7 ";

function libelleMotif(
  t: (cle: string, valeurs?: Record<string, string | number>) => string,
  motif: MotifAttention,
): string {
  switch (motif.type) {
    case "SANTE_CRITIQUE":
      return t("motifs.santeCritique", { indice: motif.valeur ?? 0 });
    case "MARGE_NEGATIVE":
      return t("motifs.margeNegative", { marge: motif.valeur ?? 0 });
    case "BUDGET_DEPASSE":
      return t("motifs.budgetDepasse", { ratio: motif.valeur ?? 0 });
    case "RETARD":
      return t("motifs.retard", { points: Math.abs(motif.valeur ?? 0) });
    case "BUDGET_ALERTE":
      return t("motifs.budgetAlerte", { ratio: motif.valeur ?? 0 });
    case "SUSPENDU":
      return t("motifs.suspendu");
  }
}

/**
 * Zone 3 du tableau de bord : liste courte (max 5 lignes) des chantiers à surveiller.
 * Fusionne écarts/santé et alertes de retard ouvertes avec badges explicites.
 */
export function ChantiersAttention({ chantiers, alertes }: Props) {
  const t = useTranslations("tableauDeBord.attention");

  const alertesOuvertesParProjet = new Map<string, number>();
  for (const alerte of alertes) {
    if (alerte.statut === "OUVERTE" || alerte.statut === "EN_COURS") {
      alertesOuvertesParProjet.set(
        alerte.projet.id,
        (alertesOuvertesParProjet.get(alerte.projet.id) ?? 0) + 1,
      );
    }
  }

  const candidats = chantiersAAttention(chantiers);
  const dejaPresents = new Set(candidats.map((c) => c.chantier.id));

  // Ajoute les chantiers ayant uniquement une alerte ouverte non remontée par les règles locales.
  for (const alerte of alertes) {
    if (alerte.statut !== "OUVERTE" && alerte.statut !== "EN_COURS") continue;
    if (dejaPresents.has(alerte.projet.id)) continue;
    const ligne = chantiers.find((c) => c.id === alerte.projet.id);
    if (ligne) {
      dejaPresents.add(ligne.id);
      candidats.push({ chantier: ligne, motifs: [] });
    }
  }

  const total = candidats.length;
  const affiches = candidats.slice(0, MAX_LIGNES);

  return (
    <Card className="flex h-full flex-col gap-4">
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-avertissement-fond text-avertissement">
            <AlertTriangle className="size-4" aria-hidden="true" />
          </span>
          <div>
            <CardTitle className="text-base">{t("titre")}</CardTitle>
            <CardDescription>{t("description")}</CardDescription>
          </div>
        </div>
        {total > 0 && <Badge variante="avertissement">{total}</Badge>}
      </CardHeader>

      <CardContent className="flex-1">
        {affiches.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-neutral-200 bg-neutral-50/60 px-4 py-8 text-center">
            <CheckCircle2 className="size-7 text-succes" aria-hidden="true" />
            <p className="text-sm font-semibold text-neutral-900">{t("aucunTitre")}</p>
            <p className="text-xs text-muted-foreground">{t("aucunDescription")}</p>
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {affiches.map(({ chantier, motifs }) => {
              const nbAlertes = alertesOuvertesParProjet.get(chantier.id) ?? 0;
              return (
                <li key={chantier.id}>
                  <Link
                    href={`/projets/${chantier.id}`}
                    className="group flex flex-col gap-2 rounded-md py-3 no-underline transition-colors hover:bg-neutral-50 hover:no-underline"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-neutral-900 group-hover:text-primary-700">
                          {chantier.nom}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[chantier.reference, chantier.ville].filter(Boolean).join(SEP)}
                        </p>
                      </div>
                      <PastilleSante indice={chantier.indiceSante} compacte />
                    </div>

                    {(motifs.length > 0 || nbAlertes > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {motifs.slice(0, MAX_MOTIFS_PAR_LIGNE).map((motif) => (
                          <Badge
                            key={motif.type}
                            variante={estMotifGrave(motif) ? "erreur" : "avertissement"}
                          >
                            {libelleMotif((c, v) => t(c, v), motif)}
                          </Badge>
                        ))}
                        {nbAlertes > 0 && (
                          <Badge variante="erreur">
                            {t("motifs.alerteOuverte", { n: nbAlertes })}
                          </Badge>
                        )}
                      </div>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/projets?statut=EN_RETARD">
            {t("voirRetards")}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/projets/alertes">
            {t("voirAlertes")}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
