"use client";

import {
  AlertTriangle,
  CalendarClock,
  Check,
  GitCompareArrows,
  Layers,
  Pencil,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import { Badge, TexteTronque } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ABSENT, formaterDate, formaterPourcentage } from "@/lib/format";

import {
  formaterDeltaJours,
  type ModeCalendrierImport,
  type ResultatComparaisonMsProject,
  type SortTacheAbsente,
  type StatutDiffTache,
} from "../comparaisonMsProject";

type FiltreDiff = "TOUTES" | "ECARTS" | "ABSENTES";

function varianteStatutDiff(statut: StatutDiffTache) {
  switch (statut) {
    case "AJOUTEE":
      return "succes" as const;
    case "MODIFIEE":
      return "avertissement" as const;
    case "ABSENTE_XML":
      return "erreur" as const;
    case "INCHANGEE":
      return "neutre" as const;
  }
}

/**
 * Écran de comparaison différentielle et d'arbitrage avant réimport d'un
 * planning Microsoft Project (`.xml`).
 */
export function PanneauComparaisonMsProject({
  comparaison,
  sortsAbsentes,
  onChangerSortAbsente,
  associationsManuelles,
  onAssocierManuellement,
  modeCalendrier,
  onChangerModeCalendrier,
}: {
  comparaison: ResultatComparaisonMsProject;
  sortsAbsentes: Record<string, SortTacheAbsente>;
  onChangerSortAbsente: (actuelleId: string, sort: SortTacheAbsente) => void;
  associationsManuelles: Record<string, string>;
  onAssocierManuellement: (actuelleId: string, xmlUid: string | null) => void;
  modeCalendrier: ModeCalendrierImport;
  onChangerModeCalendrier: (mode: ModeCalendrierImport) => void;
}) {
  const t = useTranslations("planning.importMsProject.comparaison");
  const [filtre, setFiltre] = useState<FiltreDiff>("TOUTES");

  const lignesFiltrees = useMemo(() => {
    if (filtre === "TOUTES") return comparaison.lignes;
    if (filtre === "ABSENTES") {
      return comparaison.lignes.filter((l) => l.statut === "ABSENTE_XML");
    }
    return comparaison.lignes.filter((l) => l.statut !== "INCHANGEE");
  }, [comparaison.lignes, filtre]);

  const optionsXmlDisponibles = useMemo(
    () =>
      comparaison.nonAssocieesXml.map((item) => ({
        valeur: item.tache.uid,
        libelle: item.tache.numero
          ? `${item.tache.numero} · ${item.tache.libelle}`
          : item.tache.libelle,
      })),
    [comparaison.nonAssocieesXml],
  );

  const nbConservees = comparaison.lignes.filter(
    (l) =>
      l.statut === "ABSENTE_XML" &&
      (sortsAbsentes[l.actuelle?.caseItem.id ?? ""] ?? "CONSERVER") === "CONSERVER",
  ).length;
  const nbDesactivees = comparaison.lignes.filter(
    (l) =>
      l.statut === "ABSENTE_XML" &&
      sortsAbsentes[l.actuelle?.caseItem.id ?? ""] === "DESACTIVER",
  ).length;

  const totalFinalSimule =
    comparaison.stats.inchangees +
    comparaison.stats.modifiees +
    comparaison.stats.ajoutees +
    nbConservees;

  return (
    <div className="flex flex-col gap-4">
      {/* Garantie de préservation de l'avancement réel */}
      {comparaison.stats.avecAvancementReel > 0 && (
        <Alert variant="information">
          <ShieldCheck className="size-4" aria-hidden="true" />
          <AlertTitle>{t("avancementPreserveTitre")}</AlertTitle>
          <AlertDescription>
            {t("avancementPreserveDesc", {
              nombre: comparaison.stats.avecAvancementReel,
              max: formaterPourcentage(comparaison.stats.maxAvancementReel),
            })}
          </AlertDescription>
        </Alert>
      )}

      {/* Bandeau de comptage des écarts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <TuileIndicateur
          densite="compacte"
          libelle={t("stats.ajoutees")}
          valeur={comparaison.stats.ajoutees}
          icone={Plus}
          ton={comparaison.stats.ajoutees > 0 ? "succes" : "neutre"}
        />
        <TuileIndicateur
          densite="compacte"
          libelle={t("stats.modifiees")}
          valeur={comparaison.stats.modifiees}
          icone={Pencil}
          ton={comparaison.stats.modifiees > 0 ? "avertissement" : "neutre"}
        />
        <TuileIndicateur
          densite="compacte"
          libelle={t("stats.inchangees")}
          valeur={comparaison.stats.inchangees}
          icone={Check}
          ton="neutre"
        />
        <TuileIndicateur
          densite="compacte"
          libelle={t("stats.absentes")}
          valeur={comparaison.stats.absentesXml}
          icone={AlertTriangle}
          ton={comparaison.stats.absentesXml > 0 ? "erreur" : "neutre"}
        />
      </div>

      {/* Filtres d'affichage des écarts */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(["TOUTES", "ECARTS", "ABSENTES"] as const).map((cle) => (
            <Button
              key={cle}
              type="button"
              size="sm"
              variant={filtre === cle ? "default" : "outline"}
              onClick={() => setFiltre(cle)}
            >
              {t(`filtres.${cle}`)}
            </Button>
          ))}
        </div>
        <span className="text-xs text-neutral-500 tabular-nums">
          {t("lignesAffichees", { n: lignesFiltrees.length })}
        </span>
      </div>

      {/* Table comparative desktop */}
      <div className="hidden max-h-72 overflow-auto rounded-cadre border border-solid border-neutral-200 md:block">
        <table className="w-full min-w-[820px] table-fixed border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-neutral-50 text-neutral-700">
            <tr className="border-0 border-b border-solid border-neutral-200">
              <th className="w-[125px] px-3 py-2 text-left font-semibold">
                {t("colonnes.statut")}
              </th>
              <th className="w-[240px] px-3 py-2 text-left font-semibold">
                {t("colonnes.tache")}
              </th>
              <th className="w-[170px] px-3 py-2 text-left font-semibold">
                {t("colonnes.datesActuelles")}
              </th>
              <th className="w-[170px] px-3 py-2 text-left font-semibold">
                {t("colonnes.datesXml")}
              </th>
              <th className="w-[180px] px-3 py-2 text-left font-semibold">
                {t("colonnes.arbitrage")}
              </th>
            </tr>
          </thead>
          <tbody>
            {lignesFiltrees.map((ligne) => {
              const actuelle = ligne.actuelle;
              const xml = ligne.xml;
              const titre = xml?.tache.libelle ?? actuelle?.caseItem.libelle ?? ABSENT;
              const numero = xml?.tache.numero ?? actuelle?.caseItem.numero;
              const actId = actuelle?.caseItem.id ?? "";
              const sortActuel: SortTacheAbsente =
                sortsAbsentes[actId] ?? (associationsManuelles[actId] ? "ASSOCIER" : "CONSERVER");

              return (
                <tr
                  key={ligne.cle}
                  className="border-0 border-b border-solid border-neutral-100 last:border-b-0 hover:bg-neutral-50"
                >
                  <td className="w-[125px] px-3 py-2 align-top">
                    <div className="flex flex-col items-start gap-1">
                      <Badge variante={varianteStatutDiff(ligne.statut)}>
                        {t(`statuts.${ligne.statut}`)}
                      </Badge>
                      {ligne.estAssocieeManuellement && (
                        <Badge variante="information">{t("badgeAssociee")}</Badge>
                      )}
                    </div>
                  </td>
                  <td className="w-[240px] overflow-hidden px-3 py-2 align-top">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <TexteTronque
                        texte={numero ? `${numero} · ${titre}` : titre}
                        variante="colonne"
                        className="font-medium text-neutral-900"
                      />
                      {ligne.aAvancementReel && actuelle && (
                        <span className="text-[11px] font-medium text-primary-700 tabular-nums">
                          {t("avancementActuel", {
                            valeur: formaterPourcentage(actuelle.caseItem.avancement),
                          })}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="w-[170px] px-3 py-2 align-top text-neutral-600 tabular-nums">
                    {actuelle ? (
                      <span>
                        {t("intervalle", {
                          debut: formaterDate(actuelle.debut),
                          fin: formaterDate(actuelle.fin),
                        })}
                      </span>
                    ) : (
                      ABSENT
                    )}
                  </td>
                  <td className="w-[170px] px-3 py-2 align-top tabular-nums">
                    {xml ? (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-neutral-800">
                          {t("intervalle", {
                            debut: formaterDate(xml.tache.debut),
                            fin: formaterDate(xml.tache.fin),
                          })}
                        </span>
                        {(ligne.deltaDebutJours !== null || ligne.deltaFinJours !== null) &&
                          (ligne.deltaDebutJours !== 0 || ligne.deltaFinJours !== 0) && (
                            <span className="text-[11px] font-medium text-avertissement">
                              {t("ecartDates", {
                                debut: formaterDeltaJours(ligne.deltaDebutJours),
                                fin: formaterDeltaJours(ligne.deltaFinJours),
                              })}
                            </span>
                          )}
                      </div>
                    ) : (
                      ABSENT
                    )}
                  </td>
                  <td className="w-[180px] px-3 py-2 align-top">
                    {ligne.statut === "ABSENTE_XML" && actuelle && (
                      <div className="flex flex-col gap-1.5">
                        <Select
                          value={sortActuel}
                          onValueChange={(v) => {
                            const choix = v as SortTacheAbsente;
                            onChangerSortAbsente(actId, choix);
                            if (choix !== "ASSOCIER") {
                              onAssocierManuellement(actId, null);
                            }
                          }}
                        >
                          <SelectTrigger size="sm" largeur="pleine">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="CONSERVER">{t("sorts.CONSERVER")}</SelectItem>
                            <SelectItem value="DESACTIVER">{t("sorts.DESACTIVER")}</SelectItem>
                            {optionsXmlDisponibles.length > 0 && (
                              <SelectItem value="ASSOCIER">{t("sorts.ASSOCIER")}</SelectItem>
                            )}
                          </SelectContent>
                        </Select>

                        {sortActuel === "ASSOCIER" && optionsXmlDisponibles.length > 0 && (
                          <Combobox
                            options={optionsXmlDisponibles}
                            valeur={associationsManuelles[actId] ?? ""}
                            onChange={(uid) => onAssocierManuellement(actId, uid)}
                            placeholder={t("choisirTacheXml")}
                            taille="sm"
                            largeur="pleine"
                          />
                        )}
                      </div>
                    )}
                    {ligne.estAssocieeManuellement && actuelle && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => {
                          onAssocierManuellement(actId, null);
                          onChangerSortAbsente(actId, "CONSERVER");
                        }}
                      >
                        {t("dissocier")}
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Cartes mobiles */}
      <div className="flex max-h-72 flex-col gap-2 overflow-y-auto md:hidden">
        {lignesFiltrees.map((ligne) => {
          const titre = ligne.xml?.tache.libelle ?? ligne.actuelle?.caseItem.libelle ?? ABSENT;
          const actId = ligne.actuelle?.caseItem.id ?? "";
          const sortActuel: SortTacheAbsente = sortsAbsentes[actId] ?? "CONSERVER";
          return (
            <div
              key={ligne.cle}
              className="flex flex-col gap-1.5 rounded-cadre border border-neutral-200 bg-card p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-neutral-900">{titre}</span>
                <Badge variante={varianteStatutDiff(ligne.statut)}>
                  {t(`statuts.${ligne.statut}`)}
                </Badge>
              </div>
              {ligne.actuelle && (
                <span className="text-neutral-600 tabular-nums">
                  {t("mobileIntervalle", {
                    libelle: t("colonnes.datesActuelles"),
                    debut: formaterDate(ligne.actuelle.debut),
                    fin: formaterDate(ligne.actuelle.fin),
                  })}
                </span>
              )}
              {ligne.xml && (
                <span className="text-neutral-700 tabular-nums">
                  {t("mobileIntervalle", {
                    libelle: t("colonnes.datesXml"),
                    debut: formaterDate(ligne.xml.tache.debut),
                    fin: formaterDate(ligne.xml.tache.fin),
                  })}
                </span>
              )}
              {ligne.statut === "ABSENTE_XML" && ligne.actuelle && (
                <Select
                  value={sortActuel}
                  onValueChange={(v) => onChangerSortAbsente(actId, v as SortTacheAbsente)}
                >
                  <SelectTrigger size="sm" largeur="pleine">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CONSERVER">{t("sorts.CONSERVER")}</SelectItem>
                    <SelectItem value="DESACTIVER">{t("sorts.DESACTIVER")}</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          );
        })}
      </div>

      {/* Trois blocs d'arbitrage : Calendrier, Liens & Ressources, Comparaison de version */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-50/70 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-neutral-900">
            <CalendarClock className="size-4 text-primary-600" aria-hidden="true" />
            <span>{t("calendrier.titre")}</span>
          </div>
          <p className="m-0 text-neutral-600 tabular-nums">
            {t("calendrier.comparatif", {
              actuel: `${formaterDate(comparaison.stats.horizonActuelDebut)} → ${formaterDate(comparaison.stats.horizonActuelFin)}`,
              xml: `${formaterDate(comparaison.stats.horizonXmlDebut)} → ${formaterDate(comparaison.stats.horizonXmlFin)}`,
            })}
          </p>
          <Select
            value={modeCalendrier}
            onValueChange={(v) => onChangerModeCalendrier(v as ModeCalendrierImport)}
          >
            <SelectTrigger size="sm" largeur="pleine">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="APPLIQUER">{t("calendrier.modes.APPLIQUER")}</SelectItem>
              <SelectItem value="FUSIONNER">{t("calendrier.modes.FUSIONNER")}</SelectItem>
              <SelectItem value="CONSERVER">{t("calendrier.modes.CONSERVER")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex min-w-0 flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-50/70 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-neutral-900">
            <Users className="size-4 text-primary-600" aria-hidden="true" />
            <span>{t("ressources.titre")}</span>
          </div>
          <p className="m-0 text-neutral-600 tabular-nums">
            {t("ressources.dependancesResume", {
              ajoutees: comparaison.dependances.ajoutees,
              supprimees: comparaison.dependances.supprimees,
              inchangees: comparaison.dependances.inchangees,
            })}
          </p>
          <p className="m-0 text-neutral-500">{t("ressources.aucuneNominative")}</p>
        </div>

        <div className="flex min-w-0 flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-50/70 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-neutral-900">
            <Layers className="size-4 text-primary-600" aria-hidden="true" />
            <span>{t("version.titre")}</span>
          </div>
          <div className="flex items-center gap-1.5 text-neutral-700 tabular-nums">
            <GitCompareArrows className="size-3.5 text-neutral-400" aria-hidden="true" />
            <span>
              {t("version.resume", {
                avant:
                  comparaison.stats.inchangees +
                  comparaison.stats.modifiees +
                  comparaison.stats.absentesXml,
                apres: totalFinalSimule,
                desactivees: nbDesactivees,
              })}
            </span>
          </div>
          <p className="m-0 text-neutral-500">{t("version.noteArchive")}</p>
        </div>
      </div>
    </div>
  );
}
