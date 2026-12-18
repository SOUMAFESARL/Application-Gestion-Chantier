"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, Clock, Copy, Eye, Link2Off, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  EtatChargement,
  EtatErreur,
  EtatVide,
  GroupeActionsTableau,
  IconeStatutTableau,
  TexteTronque,
} from "@/components/ui";
import type { ActionMenuTableau } from "@/components/ui";
import { DataTable, aideColonnes } from "@/components/ui/data-table";
import { BORD_DROIT_TABLEAU } from "@/components/ui/tableau-liste";
import { Button } from "@/components/ui/button";
import { DialogueConfirmation } from "@/components/ui/dialogue-confirmation";
import { Pagination } from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErreurApi } from "@/lib/api";
import { formaterDateHeure } from "@/lib/format";

import { listerPartagesGlobauxGed, revoquerPartageDocumentGed } from "../adaptateur";
import {
  CLE_TOUS_PARTAGES_GLOBAUX_GED,
  CLE_TOUTES_LISTES_DOCUMENTS_GED,
  CLE_TOUTES_STATISTIQUES_GED,
  clePartagesGlobauxGed,
} from "../cles";
import { joindreInfosGed, statutLienPartage, urlCompletePartage } from "../regles";
import type {
  PartageGlobalGed,
  StatutFiltrePartagesGed,
  StatutLienPartageGed,
} from "../types";

interface Props {
  projetIdFixe?: string;
  onOuvrirDocument?: (documentId: string) => void;
}

const STATUTS_FILTRE: readonly StatutFiltrePartagesGed[] = [
  "ACTIF",
  "EXPIRE",
  "REVOQUE",
  "TOUT",
];

const colonne = aideColonnes<PartageGlobalGed>();

/**
 * Vue consolidée des liens de partage externe de l'entreprise (supervision direction) :
 * filtrage par état (`ACTIF` par défaut avec « Tout afficher » dynamique), pagination
 * serveur, cartes mobiles >= 44 px et révocation sécurisée par AlertDialog.
 */
export function PanneauPartagesGlobauxGed({
  projetIdFixe,
  onOuvrirDocument,
}: Props) {
  const t = useTranslations("ged");
  const clientRequetes = useQueryClient();

  const [statut, setStatut] = useState<StatutFiltrePartagesGed>("ACTIF");
  const [page, setPage] = useState(1);
  const [partageARevoquer, setPartageARevoquer] = useState<PartageGlobalGed | null>(null);

  const parametres = useMemo(
    () => ({
      projetId: projetIdFixe || undefined,
      statut,
      page,
      taillePage: 25,
    }),
    [page, projetIdFixe, statut],
  );

  const requete = useQuery({
    queryKey: clePartagesGlobauxGed(parametres),
    queryFn: ({ signal }) => listerPartagesGlobauxGed(parametres, signal),
    retry: false,
  });

  const mutationRevocation = useMutation({
    mutationFn: (partageId: string) => revoquerPartageDocumentGed(partageId),
    onSuccess: () => {
      setPartageARevoquer(null);
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUS_PARTAGES_GLOBAUX_GED });
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_STATISTIQUES_GED });
      void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
      toast.success(t("partage.succesRevocation"));
    },
    onError: (err) => {
      toast.error(err instanceof ErreurApi ? err.message : t("erreurs.revocationEchouee"));
    },
  });

  const partages = requete.data?.partages ?? [];
  const nombrePages = requete.data?.nombrePages ?? 1;
  const origine = typeof window !== "undefined" ? window.location.origin : "";

  async function copierLienPartage(partage: PartageGlobalGed) {
    try {
      const url = urlCompletePartage(partage.urlPublique, origine);
      await navigator.clipboard.writeText(url);
      toast.success(t("partage.lienCopie"));
    } catch {
      toast.error(t("partage.erreurCopie"));
    }
  }

  function iconeStatut(etat: StatutLienPartageGed) {
    if (etat === "actif") {
      return (
        <IconeStatutTableau
          icone={CheckCircle2}
          libelle={t("partage.statuts.actif")}
          ton="succes"
        />
      );
    }
    if (etat === "revoque") {
      return (
        <IconeStatutTableau
          icone={Ban}
          libelle={t("partage.statuts.revoque")}
          ton="erreur"
        />
      );
    }
    return (
      <IconeStatutTableau
        icone={Clock}
        libelle={t("partage.statuts.expire")}
        ton="neutre"
      />
    );
  }

  const colonnes = useMemo(() => {
    const liste = [
      colonne.display({
        id: "document",
        header: () => t("partagesGlobaux.colonnes.document"),
        meta: { largeur: "principale" },
        cell: ({ row }) => (
          <div className="flex w-full min-w-0 flex-col items-start">
            <TexteTronque
              texte={row.original.documentNom}
              variante="colonne"
              className="text-sm font-medium text-neutral-900"
            />
            <span className="text-xs text-neutral-500">
              {t(`categories.${row.original.documentCategorie}`)}
            </span>
          </div>
        ),
      }),
    ];

    if (!projetIdFixe) {
      liste.push(
        colonne.display({
          id: "projet",
          header: () => t("partagesGlobaux.colonnes.projet"),
          meta: { largeur: "secondaire" },
          cell: ({ row }) => (
            <TexteTronque
              texte={row.original.projetNom || row.original.projetReference}
              variante="colonne"
              className="text-sm text-neutral-800"
            />
          ),
        }),
      );
    }

    liste.push(
      colonne.display({
        id: "destinataire",
        header: () => t("partagesGlobaux.colonnes.destinataire"),
        meta: { largeur: "moyenne" },
        cell: ({ row }) => (
          <TexteTronque
            texte={row.original.destinataire || t("partagesGlobaux.aucunDestinataire")}
            variante="colonne"
            className="text-sm text-neutral-800"
          />
        ),
      }),
      colonne.display({
        id: "expiration",
        header: () => t("partagesGlobaux.colonnes.expiration"),
        meta: { largeur: "secondaire" },
        cell: ({ row }) => (
          <span className="text-sm text-neutral-700 tabular-nums whitespace-nowrap">
            {formaterDateHeure(row.original.expireLe)}
          </span>
        ),
      }),
      colonne.display({
        id: "consultations",
        header: () => t("partagesGlobaux.colonnes.consultations"),
        meta: { largeur: "nombre" },
        cell: ({ row }) => (
          <span className="text-sm font-medium text-neutral-800 tabular-nums">
            {row.original.consultations}
          </span>
        ),
      }),
      colonne.display({
        id: "statut",
        header: () => t("partagesGlobaux.colonnes.statut"),
        meta: { largeur: "statut" },
        cell: ({ row }) => iconeStatut(statutLienPartage(row.original)),
      }),
      colonne.display({
        id: "actions",
        header: () => t("partagesGlobaux.colonnes.actions"),
        meta: { largeur: "actions", classe: BORD_DROIT_TABLEAU },
        cell: ({ row }) => {
          const p = row.original;
          const etat = statutLienPartage(p);
          const actions: ActionMenuTableau[] = [];

          if (onOuvrirDocument && p.documentId) {
            actions.push({
              id: "ouvrir",
              icone: <Eye />,
              libelle: t("partagesGlobaux.ouvrirDocument"),
              onClick: () => onOuvrirDocument(p.documentId),
            });
          }
          if (etat === "actif") {
            actions.push(
              {
                id: "copier",
                icone: <Copy />,
                libelle: t("partagesGlobaux.copierLien"),
                onClick: () => void copierLienPartage(p),
              },
              {
                id: "revoquer",
                icone: <Link2Off />,
                libelle: t("partagesGlobaux.revoquer"),
                ton: "erreur",
                onClick: () => setPartageARevoquer(p),
              },
            );
          }

          return <GroupeActionsTableau actions={actions} />;
        },
      }),
    );

    return liste;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onOuvrirDocument, projetIdFixe, t]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-neutral-200 bg-white p-4">
        <div className="min-w-0">
          <h2 className="m-0 text-sm font-semibold text-neutral-900">
            {t("partagesGlobaux.titre")}
          </h2>
          <p className="m-0 mt-0.5 text-xs text-neutral-600">
            {t("partagesGlobaux.sousTitre")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statut}
            onValueChange={(v) => {
              setStatut(v as StatutFiltrePartagesGed);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label={t("partagesGlobaux.filtreStatut")}
              className="w-40"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUTS_FILTRE.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`partagesGlobaux.statuts.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {statut !== "TOUT" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setStatut("TOUT");
                setPage(1);
              }}
            >
              <RotateCcw aria-hidden="true" />
              {t("vues.toutAfficherFiltres")}
            </Button>
          )}
        </div>
      </div>

      {requete.isPending ? (
        <EtatChargement />
      ) : requete.isError ? (
        <EtatErreur
          message={
            requete.error instanceof ErreurApi
              ? requete.error.message
              : t("erreurs.chargementPartages")
          }
          onReessayer={() => void requete.refetch()}
        />
      ) : partages.length === 0 ? (
        <EtatVide titre={t("partagesGlobaux.vide")} />
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              donnees={partages}
              colonnes={colonnes}
              cleLigne={(p) => p.id}
              messageVide={t("partagesGlobaux.vide")}
            />
          </div>

          <div className="flex flex-col gap-2.5 md:hidden">
            {partages.map((p) => {
              const etat = statutLienPartage(p);
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-white p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="m-0 truncate text-sm font-semibold text-neutral-900">
                        {p.documentNom}
                      </p>
                      <p className="m-0 text-xs text-neutral-500">
                        {joindreInfosGed(
                          t(`categories.${p.documentCategorie}`),
                          !projetIdFixe ? p.projetNom : "",
                        )}
                      </p>
                    </div>
                    <Badge
                      variante={
                        etat === "actif" ? "succes" : etat === "revoque" ? "erreur" : "neutre"
                      }
                    >
                      {t(`partage.statuts.${etat}`)}
                    </Badge>
                  </div>

                  <p className="m-0 text-xs text-neutral-600">
                    {joindreInfosGed(
                      p.destinataire || t("partagesGlobaux.aucunDestinataire"),
                      formaterDateHeure(p.expireLe),
                      t("partage.consultations", { count: p.consultations }),
                    )}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {onOuvrirDocument && p.documentId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11"
                        onClick={() => onOuvrirDocument(p.documentId)}
                      >
                        <Eye aria-hidden="true" />
                        {t("partagesGlobaux.ouvrirDocument")}
                      </Button>
                    )}
                    {etat === "actif" && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11"
                          onClick={() => void copierLienPartage(p)}
                        >
                          <Copy aria-hidden="true" />
                          {t("partage.copier")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-11 text-erreur hover:bg-erreur/10 hover:text-erreur"
                          onClick={() => setPartageARevoquer(p)}
                        >
                          <Link2Off aria-hidden="true" />
                          {t("partagesGlobaux.revoquer")}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <Pagination
            pageIndex={page - 1}
            nombrePages={nombrePages}
            peutPagePrecedente={page > 1}
            peutPageSuivante={page < nombrePages}
            allerPremierePage={() => setPage(1)}
            allerPagePrecedente={() => setPage((p) => Math.max(1, p - 1))}
            allerPageSuivante={() => setPage((p) => Math.min(nombrePages, p + 1))}
            allerDernierePage={() => setPage(nombrePages)}
          />
        </>
      )}

      <DialogueConfirmation
        ouvert={Boolean(partageARevoquer)}
        onFermer={() => setPartageARevoquer(null)}
        titre={t("partage.confirmationRevocationTitre")}
        description={t("partage.confirmationRevocationDescription")}
        libelleConfirmer={t("partage.confirmerRevocation")}
        libelleAnnuler={t("actions.annuler")}
        variante="destructive"
        enCours={mutationRevocation.isPending}
        onConfirmer={() => {
          if (partageARevoquer) mutationRevocation.mutate(partageARevoquer.id);
        }}
      />
    </div>
  );
}
