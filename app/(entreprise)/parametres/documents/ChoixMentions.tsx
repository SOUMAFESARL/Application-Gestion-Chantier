"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Plus,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  ajouterMention,
  deplacerMention,
  mentionsDisponibles,
  placementElement,
  retirerMention,
} from "@/features/documents";
import type {
  AlignementDocument,
  CodeMention,
  PlacementElementDocument,
  PositionVerticaleDocument,
} from "@/features/documents";

interface PropsPlacement {
  valeur: PlacementElementDocument;
  lectureSeule: boolean;
  onChange: (placement: PlacementElementDocument) => void;
}

/** Contrôles compacts de positionnement d'un élément : Gauche/Centre/Droite × Haut/Bas. */
export function SelecteurPlacementElement({ valeur, lectureSeule, onChange }: PropsPlacement) {
  const t = useTranslations("reglageDocuments.disposition");
  const horizontaux: { code: AlignementDocument; label: string; icone: typeof AlignLeft }[] = [
    { code: "GAUCHE", label: t("gauche"), icone: AlignLeft },
    { code: "CENTRE", label: t("centre"), icone: AlignCenter },
    { code: "DROITE", label: t("droite"), icone: AlignRight },
  ];
  const verticaux: { code: PositionVerticaleDocument; label: string; icone: typeof ArrowUpToLine }[] =
    [
      { code: "HAUT", label: t("logoHaut"), icone: ArrowUpToLine },
      { code: "BAS", label: t("logoBas"), icone: ArrowDownToLine },
    ];

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div
        role="group"
        aria-label={t("alignement")}
        className="inline-flex rounded-cadre-interne border border-border bg-muted/60 p-0.5"
      >
        {horizontaux.map(({ code, label, icone: Icone }) => (
          <Button
            key={code}
            type="button"
            variant={valeur.h === code ? "secondary" : "ghost"}
            size="icon-xs"
            disabled={lectureSeule}
            aria-pressed={valeur.h === code}
            aria-label={label}
            title={label}
            onClick={() => onChange({ ...valeur, h: code })}
          >
            <Icone aria-hidden="true" />
          </Button>
        ))}
      </div>
      <div
        role="group"
        aria-label={t("positionPied")}
        className="inline-flex rounded-cadre-interne border border-border bg-muted/60 p-0.5"
      >
        {verticaux.map(({ code, label, icone: Icone }) => (
          <Button
            key={code}
            type="button"
            variant={valeur.v === code ? "secondary" : "ghost"}
            size="icon-xs"
            disabled={lectureSeule}
            aria-pressed={valeur.v === code}
            aria-label={label}
            title={label}
            onClick={() => onChange({ ...valeur, v: code })}
          >
            <Icone aria-hidden="true" />
          </Button>
        ))}
      </div>
    </div>
  );
}

interface Props {
  /** Les mentions choisies, dans l'ordre d'impression. */
  choisies: CodeMention[];
  onChange: (mentions: CodeMention[]) => void;
  placements: Record<string, PlacementElementDocument>;
  defautH: AlignementDocument;
  defautV: PositionVerticaleDocument;
  onChangePlacement: (code: string, placement: PlacementElementDocument) => void;
  /** Sans le droit d'écriture, la liste se lit seulement. */
  lectureSeule: boolean;
}

/**
 * Les mentions d'un bloc (en-tête ou pied) : celles qui sont imprimées, dans leur ordre, puis
 * celles qu'on peut encore ajouter. Chaque mention porte son ordre et sa position (6 zones).
 */
export function ChoixMentions({
  choisies,
  onChange,
  placements,
  defautH,
  defautV,
  onChangePlacement,
  lectureSeule,
}: Props) {
  const t = useTranslations("reglageDocuments");
  const disponibles = mentionsDisponibles(choisies);

  return (
    <div className="flex flex-col gap-3">
      {choisies.length === 0 ? (
        <p className="text-sm text-neutral-600">{t("mentions.aucune")}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {choisies.map((code, rang) => {
            const nom = t(`codes.${code}`);
            const pos = placementElement(placements, code, defautH, defautV);
            return (
              <li
                key={code}
                className="flex min-h-[var(--input-height-md)] flex-wrap items-center gap-2 rounded-md border border-input bg-card px-3 py-1.5"
              >
                <span className="w-5 text-sm font-semibold text-neutral-500">{rang + 1}</span>
                <span className="min-w-24 flex-1 truncate text-sm text-neutral-900">{nom}</span>
                <SelecteurPlacementElement
                  valeur={pos}
                  lectureSeule={lectureSeule}
                  onChange={(p) => onChangePlacement(code, p)}
                />
                {!lectureSeule && (
                  <div className="flex items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={rang === 0}
                      aria-label={t("mentions.monter", { mention: nom })}
                      title={t("mentions.monter", { mention: nom })}
                      onClick={() => onChange(deplacerMention(choisies, code, -1))}
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={rang === choisies.length - 1}
                      aria-label={t("mentions.descendre", { mention: nom })}
                      title={t("mentions.descendre", { mention: nom })}
                      onClick={() => onChange(deplacerMention(choisies, code, 1))}
                    >
                      <ArrowDown size={16} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("mentions.retirer", { mention: nom })}
                      title={t("mentions.retirer", { mention: nom })}
                      onClick={() => onChange(retirerMention(choisies, code))}
                    >
                      <X size={16} aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {!lectureSeule && disponibles.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-neutral-800">{t("mentions.ajouter")}</p>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {disponibles.map((code) => (
              <li key={code}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onChange(ajouterMention(choisies, code))}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t(`codes.${code}`)}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
