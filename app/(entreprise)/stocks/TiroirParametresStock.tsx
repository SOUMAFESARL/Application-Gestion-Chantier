"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Badge, TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { enregistrerParametresStock } from "@/features/stocks/adaptateur";
import { CLE_STOCK } from "@/features/stocks/cles";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Props {
  ouverte: boolean;
  seuilInitialCentimes: number;
  modeEquipeReduiteInitial: boolean;
  onFermer: () => void;
}

export function TiroirParametresStock({
  ouverte,
  seuilInitialCentimes,
  modeEquipeReduiteInitial,
  onFermer,
}: Props) {
  const t = useTranslations("stocks.parametres");
  const cache = useQueryClient();

  const [seuilFcfa, setSeuilFcfa] = useState(
    String(Math.round(seuilInitialCentimes / 100)),
  );
  const [modeEquipeReduite, setModeEquipeReduite] = useState(
    modeEquipeReduiteInitial,
  );
  const [erreur, setErreur] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const brut = Number(seuilFcfa);
      const centimes =
        Number.isNaN(brut) || brut < 0 ? 0 : Math.round(brut) * 100;
      return enregistrerParametresStock({
        seuilAchatDirectCentimes: centimes,
        modeEquipeReduite,
      });
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: CLE_STOCK });
      toast.success(t("succes"));
      onFermer();
    },
    onError: (cause) => {
      setErreur(cause instanceof ErreurApi ? cause.message : t("erreur"));
    },
  });

  const modifie =
    seuilFcfa !== String(Math.round(seuilInitialCentimes / 100)) ||
    modeEquipeReduite !== modeEquipeReduiteInitial;

  return (
    <TiroirFormulaire
      ouverte={ouverte}
      onFermer={onFermer}
      modifie={modifie}
      taille="md"
      titre={
        <>
          <SlidersHorizontal className="size-5 text-primary-600" aria-hidden="true" />
          <span>{t("titre")}</span>
        </>
      }
      description={t("description")}
      onSubmit={(e) => {
        e.preventDefault();
        setErreur(null);
        mutation.mutate();
      }}
      enCours={mutation.isPending}
      libelleAnnuler={t("annuler")}
      libelleValider={t("enregistrer")}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="stock-seuil-achat">{t("seuilLabel")}</Label>
        <Input
          id="stock-seuil-achat"
          type="number"
          min={0}
          step={1000}
          largeur="moyenne"
          disabled={mutation.isPending}
          value={seuilFcfa}
          onChange={(e) => setSeuilFcfa(e.target.value)}
        />
        <p className="m-0 text-xs text-neutral-500">{t("seuilAide")}</p>
      </div>

      <label
        className={cn(
          "flex cursor-pointer items-center justify-between gap-4 rounded-cadre border p-4 transition-colors",
          modeEquipeReduite
            ? "border-primary/40 bg-primary-50/40"
            : "border-input bg-card hover:bg-neutral-50/60",
        )}
      >
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-neutral-900">
              {t("modeEquipeReduiteLabel")}
            </span>
            <Badge variante={modeEquipeReduite ? "succes" : "neutre"}>
              {modeEquipeReduite ? t("etatActive") : t("etatDesactive")}
            </Badge>
          </div>
          <span className="text-xs text-neutral-500">
            {t("modeEquipeReduiteAide")}
          </span>
        </div>
        <Switch
          checked={modeEquipeReduite}
          disabled={mutation.isPending}
          onCheckedChange={setModeEquipeReduite}
        />
      </label>

      {erreur && (
        <Alert variant="erreur">
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      )}
    </TiroirFormulaire>
  );
}
