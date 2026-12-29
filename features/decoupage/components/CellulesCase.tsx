"use client";

import {
  CheckCheck,
  CircleCheck,
  CircleDashed,
  Clock,
  Lock,
  Pause,
  Play,
  TriangleAlert,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge, IconeStatutTableau, TexteTronque, type VarianteBadge } from "@/components/ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ABSENT,
  ecartDepuisRetard,
  formaterDate,
  formaterEcartAvancement,
  formaterMontant,
  formaterMontantCourt,
  formaterPourcentage,
  tonEcartAvancement,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import { deriveSurOrigine, etatAvancement } from "../regles";
import type { CaseArbre } from "../types";

/*
 * Les cellules d'une case, communes au tableau en arbre et au tiroir de la case.
 */

/** Le statut qu'envoie le serveur pour une case clôturée, feuille ou parent (§10). */
const STATUT_CLOTURE = "CLOTURE";

/** Ce qu'un montant devient sans `projets.voir_montants` (décision P7). */
export const MONTANT_MASQUE = "•••";

/** Le montant d'une feuille, le poids d'un parent ; « ••• » sans le droit de les voir. */
export function Montant({
  une,
  voitMontants,
  format = "complet",
}: {
  une: CaseArbre;
  voitMontants: boolean;
  format?: "complet" | "court";
}) {
  const tPoids = useTranslations("decoupage.poidsNul");
  if (une.acces !== "COMPLET") return <>{ABSENT}</>;
  if (!voitMontants) return <span className="text-neutral-500">{MONTANT_MASQUE}</span>;
  const valeur = une.estFeuille ? une.montant : une.poids;
  if (une.poidsNul) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
        {valeur !== null && (
          <span className="text-neutral-400 line-through">
            {format === "court" ? formaterMontantCourt(valeur) : formaterMontant(valeur)}
          </span>
        )}
        <Badge variante="neutre">{tPoids("badge")}</Badge>
      </span>
    );
  }
  if (valeur === null) {
    return (
      <span className={cn("whitespace-nowrap tabular-nums", une.depasseEnveloppe && "text-erreur")}>
        {ABSENT}
      </span>
    );
  }
  if (format === "court") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            className={cn(
              "cursor-help whitespace-nowrap font-semibold tabular-nums",
              une.depasseEnveloppe ? "text-erreur" : "text-neutral-900",
            )}
          >
            {formaterMontantCourt(valeur)}
          </span>
        </TooltipTrigger>
        <TooltipContent className="tabular-nums">{formaterMontant(valeur)}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <span className={cn("whitespace-nowrap tabular-nums", une.depasseEnveloppe && "text-erreur")}>
      {formaterMontant(valeur)}
    </span>
  );
}

/** L'avancement physique : « indisponible » ou « partiel » plutôt qu'un faux 0 % (lot 12). */
export function Physique({ une }: { une: CaseArbre }) {
  const t = useTranslations("decoupage.arbre");
  if (une.acces !== "COMPLET") return <>{ABSENT}</>;
  const etat = etatAvancement(une);
  if (etat === "indisponible") return <span className="text-xs text-neutral-500">{t("indisponible")}</span>;
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
      {formaterPourcentage(une.avancement)}
      {etat === "partiel" && <Badge variante="avertissement">{t("partiel")}</Badge>}
      {une.depassement !== null && (
        <Badge variante="information">{t("depassement", { valeur: une.depassement })}</Badge>
      )}
    </span>
  );
}

/** L'écart signé `Physique − Temporel` en pourcentage : `< -5 %` en rouge, `+4 %` en vert. */
export function Ecart({ valeur }: { valeur: number | null }) {
  const ecartSigne = ecartDepuisRetard(valeur);
  if (ecartSigne === null) return <>{ABSENT}</>;
  const ton = tonEcartAvancement(ecartSigne);
  return (
    <span
      className={cn(
        "whitespace-nowrap font-medium tabular-nums",
        ton === "erreur" && "text-erreur",
        ton === "succes" && "text-succes",
        ton === "neutre" && "text-neutral-700",
      )}
    >
      {formaterEcartAvancement(ecartSigne)}
    </span>
  );
}

export function Statut({
  une,
  variante = "badge",
  verrouilleeEtude = false,
  detailVerrouEtude,
}: {
  une: CaseArbre;
  variante?: "badge" | "icone";
  verrouilleeEtude?: boolean;
  detailVerrouEtude?: string;
}) {
  const t = useTranslations("decoupage.arbre");
  if (une.acces !== "COMPLET") return null;

  let ton: VarianteBadge = "neutre";
  let libelle = t("etats.aVenir");
  let icone = Clock;
  let detail: string | undefined;
  let estStatutVerrouille = false;

  if (!une.estActif) {
    ton = "neutre";
    libelle = t("etats.desactivee");
    icone = CircleDashed;
  } else if (une.cloture || une.statut === STATUT_CLOTURE) {
    ton = "succes";
    libelle = t("etats.cloturee");
    icone = CircleCheck;
  } else if (une.suspendu) {
    ton = "avertissement";
    libelle = t("etats.suspendue");
    icone = Pause;
  } else if (verrouilleeEtude) {
    ton = "avertissement";
    libelle = t("etats.verrouillee");
    icone = Lock;
    detail = detailVerrouEtude ?? t("mesureVerrouilleeEtude");
    estStatutVerrouille = true;
  } else if (une.aCloturer) {
    ton = "information";
    libelle = t("etats.aCloturer");
    icone = CheckCheck;
  } else if (une.aCompleter) {
    ton = "avertissement";
    libelle = t("etats.aCompleter");
    icone = TriangleAlert;
  } else if (une.commence) {
    ton = "information";
    libelle = t("etats.commencee");
    icone = Play;
  }

  if (variante === "icone") {
    return <IconeStatutTableau icone={icone} ton={ton} libelle={libelle} detail={detail} />;
  }
  return (
    <Badge
      variante={ton}
      icone={estStatutVerrouille ? <Lock className="size-3.5" aria-hidden="true" /> : undefined}
    >
      {libelle}
    </Badge>
  );
}

/**
 * « 01/07/2026 → 15/08/2026 » ; un tiret quand aucune des deux dates n'est connue. En italique
 * quand le parent les lit chez ses enfants (`calculees`) : personne ne les a posées à la main.
 */
export function Periode({
  debut,
  fin,
  calculees = false,
}: {
  debut: string | null;
  fin: string | null;
  calculees?: boolean;
}) {
  const t = useTranslations("decoupage.arbre");
  if (!debut && !fin) return <>{ABSENT}</>;
  const texte = t("periode", { debut: formaterDate(debut), fin: formaterDate(fin) });
  return (
    <TexteTronque
      texte={texte}
      variante="colonne"
      dansElementInteractif
      className={cn("tabular-nums", calculees && "text-neutral-600 italic")}
    />
  );
}

/**
 * « +45 j sur l'origine, dont 30 accordés » (décision P9) : la dérive de la fin prévue, et ce que
 * les avenants en couvrent. Rouge quand la dérive dépasse les jours accordés.
 */
export function Derive({
  finPrevue,
  finOrigine,
  joursAccordes,
}: {
  finPrevue: string | null;
  finOrigine: string | null;
  joursAccordes: number;
}) {
  const t = useTranslations("decoupage.dates");
  const derive = deriveSurOrigine({ finPrevue, finOrigine, joursAccordes });
  if (!derive) return null;
  if (derive.jours === 0 && derive.accordes === 0) return <span className="text-succes">{t("surOrigine")}</span>;
  const signe = derive.jours > 0 ? `+${derive.jours}` : String(derive.jours);
  return (
    <span className={cn("tabular-nums", derive.horsAvenant > 0 ? "text-erreur" : "text-neutral-700")}>
      {derive.accordes !== 0
        ? t("deriveAvecAvenants", { jours: signe, accordes: derive.accordes })
        : t("derive", { jours: signe })}
    </span>
  );
}
