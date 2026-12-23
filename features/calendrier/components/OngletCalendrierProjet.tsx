"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { lireCalendrierProjet, modifierCalendrierProjet } from "@/features/calendrier/adaptateur";
import { JOURS_SEMAINE } from "@/features/calendrier/types";
import type {
  CalendrierProjetConfig,
  ExceptionLocaleProjet,
  JourSemaine,
  PosteTravailProjet,
} from "@/features/calendrier/types";
import { PERMISSIONS, peutSurProjet, useDroits } from "@/features/habilitations";
import type { Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import { formaterDate } from "@/lib/format";

const REGIMES = ["STANDARD", "2X8", "3X8", "CONTINU", "PERSONNALISE"] as const;

/**
 * Onglet dédié « Calendrier » d'un chantier :
 * 1. Jours ouvrés (héritage entreprise ou semaine propre au chantier)
 * 2. Régime de rotation et postes de travail (jour / nuit)
 * 3. Exceptions locales datées propres au chantier
 */
export function OngletCalendrierProjet({ projet }: { projet: Projet }) {
  const t = useTranslations("calendrier.projet");
  const tJours = useTranslations("calendrier.jours");
  const { droits } = useDroits();
  const permis = peutSurProjet(droits, PERMISSIONS.PLANIFIER, projet);
  const cache = useQueryClient();
  const cle = ["calendrier", "projet", projet.id] as const;

  const requete = useQuery({
    queryKey: cle,
    queryFn: ({ signal }) => lireCalendrierProjet(projet.id, signal),
  });

  const [brouillon, setBrouillon] = useState<CalendrierProjetConfig | null>(null);
  const [nouvelleDate, setNouvelleDate] = useState("");
  const [nouveauSens, setNouveauSens] = useState<"OUVRE" | "CHOME">("CHOME");
  const [nouveauMotif, setNouveauMotif] = useState("");

  const enregistrement = useMutation({
    mutationFn: (config: CalendrierProjetConfig) => modifierCalendrierProjet(projet.id, config),
    onSuccess: async (sauvegarde) => {
      cache.setQueryData(cle, sauvegarde);
      setBrouillon(null);
      toast.success(t("succes"));
    },
    onError: (e) => toast.error(e instanceof ErreurApi ? e.message : t("erreur")),
  });

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError || !requete.data) {
    return <EtatErreur onReessayer={() => void requete.refetch()} />;
  }

  const donnees = brouillon ?? requete.data;
  const modifie = brouillon !== null;

  function maj(partiel: Partial<CalendrierProjetConfig>) {
    setBrouillon({ ...donnees, ...partiel });
  }

  function majPoste(index: number, partiel: Partial<PosteTravailProjet>) {
    const postes = donnees.postesTravail.map((p, i) => {
      if (i !== index) return p;
      const suivant = { ...p, ...partiel };
      suivant.chevaucheMinuit = suivant.fin < suivant.debut;
      return suivant;
    });
    maj({ postesTravail: postes });
  }

  function ajouterPoste() {
    const numero = donnees.postesTravail.length + 1;
    const nouveau: PosteTravailProjet = {
      code: `POSTE_${numero}`,
      libelle: t("nouveauPoste", { numero }),
      debut: "22:00",
      fin: "06:00",
      chevaucheMinuit: true,
    };
    maj({ postesTravail: [...donnees.postesTravail, nouveau] });
  }

  function supprimerPoste(index: number) {
    if (donnees.postesTravail.length <= 1) return;
    maj({ postesTravail: donnees.postesTravail.filter((_, i) => i !== index) });
  }

  function ajouterException() {
    const motif = nouveauMotif.trim();
    if (!nouvelleDate || !motif) return;
    const entree: ExceptionLocaleProjet = {
      date: nouvelleDate,
      ouvre: nouveauSens === "OUVRE",
      motif,
    };
    const restantes = donnees.exceptionsLocales.filter((e) => e.date !== nouvelleDate);
    const triees = [...restantes, entree].sort((a, b) => a.date.localeCompare(b.date));
    maj({ exceptionsLocales: triees });
    setNouvelleDate("");
    setNouveauMotif("");
  }

  function supprimerException(date: string) {
    maj({
      exceptionsLocales: donnees.exceptionsLocales.filter((e) => e.date !== date),
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        {permis && (
          <div className="flex flex-wrap items-center gap-2">
            {modifie && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setBrouillon(null)}
                disabled={enregistrement.isPending}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                {t("annuler")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => enregistrement.mutate(donnees)}
              disabled={!modifie || enregistrement.isPending}
            >
              <Save className="size-4" aria-hidden="true" />
              {t("enregistrer")}
            </Button>
          </div>
        )}
      </div>

      {!permis && (
        <Alert variant="information" fermable={false}>
          <CalendarDays className="size-4" aria-hidden="true" />
          <AlertDescription>{t("lectureSeule")}</AlertDescription>
        </Alert>
      )}

      {/* 1. Jours ouvrés du chantier */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarDays className="size-4 text-primary-600" aria-hidden="true" />
            {t("joursTitre")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="m-0 text-sm text-neutral-600">{t("joursAide")}</p>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-neutral-800">
            <Checkbox
              checked={donnees.heriteEntreprise}
              onCheckedChange={(c) => maj({ heriteEntreprise: c === true })}
              disabled={!permis}
            />
            <span>{t("heriteEntreprise")}</span>
          </label>
          {!donnees.heriteEntreprise && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {JOURS_SEMAINE.map((jour: JourSemaine) => (
                <label
                  key={jour}
                  className="flex cursor-pointer items-center gap-2 rounded-cadre border border-neutral-200 px-3 py-2 text-sm hover:bg-neutral-50"
                >
                  <Checkbox
                    checked={donnees[jour]}
                    onCheckedChange={(c) => maj({ [jour]: c === true })}
                    disabled={!permis}
                  />
                  <span>{tJours(jour)}</span>
                </label>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Régime de rotation et postes de travail */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="size-4 text-primary-600" aria-hidden="true" />
            {t("postesTitre")}
          </CardTitle>
          {permis && (
            <Button type="button" variant="outline" size="sm" onClick={ajouterPoste}>
              <Plus className="size-4" aria-hidden="true" />
              {t("ajouterPoste")}
            </Button>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="max-w-xs space-y-1.5">
            <Label>{t("regimeRotation")}</Label>
            <Select
              value={donnees.regimeRotation}
              onValueChange={(v) => maj({ regimeRotation: v })}
              disabled={!permis}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REGIMES.map((regime) => (
                  <SelectItem key={regime} value={regime}>
                    {t(`regimes.${regime}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-3">
            {donnees.postesTravail.map((poste, index) => {
              const estNuit = poste.fin < poste.debut;
              return (
                <div
                  key={`${poste.code}-${index}`}
                  className="grid grid-cols-1 items-end gap-3 rounded-cadre border border-neutral-200 bg-neutral-50 p-3 sm:grid-cols-[1fr_140px_140px_auto]"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <Label>{t("libellePoste")}</Label>
                      {estNuit && <Badge variante="information">{t("posteNuit")}</Badge>}
                    </div>
                    <Input
                      value={poste.libelle}
                      onChange={(e) => majPoste(index, { libelle: e.target.value })}
                      disabled={!permis}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label>{t("heureDebut")}</Label>
                    <Input
                      type="time"
                      value={poste.debut}
                      onChange={(e) => majPoste(index, { debut: e.target.value })}
                      disabled={!permis}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label>{t("heureFin")}</Label>
                    <Input
                      type="time"
                      value={poste.fin}
                      onChange={(e) => majPoste(index, { fin: e.target.value })}
                      disabled={!permis}
                    />
                  </div>
                  {permis && donnees.postesTravail.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("supprimerPoste")}
                      onClick={() => supprimerPoste(index)}
                    >
                      <Trash2 className="size-4 text-erreur" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 3. Exceptions locales du chantier */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("exceptionsTitre")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="m-0 text-sm text-neutral-600">{t("exceptionsAide")}</p>

          {permis && (
            <div className="grid grid-cols-1 items-end gap-3 rounded-cadre border border-neutral-200 p-3 sm:grid-cols-[170px_170px_1fr_auto]">
              <div className="flex flex-col gap-1">
                <Label>{t("exceptionDate")}</Label>
                <SelecteurDate
                  valeur={nouvelleDate}
                  onChange={(v) => setNouvelleDate(v ?? "")}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label>{t("exceptionType")}</Label>
                <Select
                  value={nouveauSens}
                  onValueChange={(v) => setNouveauSens(v === "OUVRE" ? "OUVRE" : "CHOME")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CHOME">{t("exceptionChome")}</SelectItem>
                    <SelectItem value="OUVRE">{t("exceptionOuvre")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <Label>{t("exceptionMotif")}</Label>
                <Input
                  value={nouveauMotif}
                  onChange={(e) => setNouveauMotif(e.target.value)}
                  placeholder={t("exceptionMotifPlaceholder")}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={ajouterException}
                disabled={!nouvelleDate || !nouveauMotif.trim()}
              >
                <Plus className="size-4" aria-hidden="true" />
                {t("ajouterException")}
              </Button>
            </div>
          )}

          {donnees.exceptionsLocales.length === 0 ? (
            <p className="m-0 text-sm text-neutral-500">{t("exceptionsVide")}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 p-0">
              {donnees.exceptionsLocales.map((ex) => (
                <li
                  key={ex.date}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-medium text-neutral-900 tabular-nums">
                      {formaterDate(ex.date)}
                    </span>
                    <Badge variante={ex.ouvre ? "succes" : "neutre"}>
                      {ex.ouvre ? t("exceptionOuvre") : t("exceptionChome")}
                    </Badge>
                    <span className="text-sm text-neutral-600">{ex.motif}</span>
                  </div>
                  {permis && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("supprimerException")}
                      onClick={() => supprimerException(ex.date)}
                    >
                      <Trash2 className="size-4 text-erreur" aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
