"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileDown,
  FilePlus2,
  FileText,
  History,
  LoaderCircle,
  Trash2,
  TriangleAlert,
  Upload,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import { Badge, EtatChargement, EtatErreur, TexteTronque, TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ExportTableau } from "@/components/ui/export-tableau";
import { Input } from "@/components/ui/input";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { BORD_DROIT_TABLEAU, TableauListe } from "@/components/ui/tableau-liste";
import { Textarea } from "@/components/ui/textarea";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { cleDecoupage } from "@/features/decoupage/cles";
import { SelecteurPerimetre } from "@/features/decoupage/components/SelecteurPerimetre";
import { CLE_TOUTES_LISTES_DOCUMENTS_GED } from "@/features/ged/cles";
import { peutVoirCategorie } from "@/features/ged/regles";
import { BoutonActionPermis, BoutonPermis, PERMISSIONS, useDroits } from "@/features/habilitations";
import {
  modifierProjet,
  telechargerContratProjet,
  telechargerOrdreServiceProjet,
} from "@/features/projets/adaptateur";
import { CLE_LISTE_PROJETS, cleProjet } from "@/features/projets/cles";
import {
  FORMAT_CONTRAT,
  NOMBRE_MAX_CONTRATS,
  TAILLE_MAX_CONTRAT,
  aProlongationContractuelle,
  dureeContractuelleTotale,
  nomFichierSansExtension,
  projetModifiable,
  refusContrat,
} from "@/features/projets/regles";
import type { ContratProjet, Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";
import {
  ABSENT,
  centimesEnFrancs,
  formaterDate,
  formaterDureeCalendaire,
  formaterMontant,
  formaterSaisieMontant,
  formaterTailleFichier,
  saisieEnCentimes,
} from "@/lib/format";

import {
  enregistrerAvenant,
  lireProchainNumeroAvenant,
  listerAvenants,
  retirerAvenant,
  telechargerDocumentAvenant,
  telechargerOrdreServiceAvenant,
} from "../adaptateur";
import { cleAvenants } from "../cles";
import type { Avenant } from "../types";

const colonne = aideColonnes<Avenant>();

function libelleProlongationAvenant(avenant: Pick<Avenant, "anneesAccordees" | "moisAccordes" | "joursAccordes">): string {
  return formaterDureeCalendaire({
    annees: avenant.anneesAccordees,
    mois: avenant.moisAccordes,
    jours: avenant.joursAccordes,
  });
}

function prochainNumeroAvenant(avenants: readonly Avenant[]): string {
  let maxNum = 0;
  for (const av of avenants) {
    const correspondances = av.numero.match(/\d+/g);
    if (correspondances && correspondances.length > 0) {
      const num = Number.parseInt(correspondances[correspondances.length - 1], 10);
      if (!Number.isNaN(num) && num > maxNum) maxNum = num;
    }
  }
  const suivant = Math.max(maxNum + 1, avenants.length + 1);
  return `AV-${String(suivant).padStart(2, "0")}`;
}

/**
 * L'onglet « Contrat & Avenants » de la fiche projet :
 * - centralise le contrat du marché (actif + historique), l'OS de démarrage et leur dépôt ;
 * - synthétise le cumul délai & budget des avenants (sans montants si `!voitMontants`) ;
 * - pré-remplit le numéro d'avenant (`AV-01`, `AV-02`…) tout en le gardant éditable.
 */
export function OngletAvenants({ projet }: { projet: Projet }) {
  const t = useTranslations("avenants");
  const tCreation = useTranslations("projets.tiroirCreation");
  const tApercu = useTranslations("uiGenerique.apercuDocument");
  const { droits, peutSurProjet, voitMontants } = useDroits();
  const peutVoirContrats = peutVoirCategorie(droits, "CONTRATS");
  const peutModifierProjet = peutSurProjet("projets.ecrire", projet) && projetModifiable(projet);
  const permis = peutSurProjet(PERMISSIONS.AVENANTS_GERER, projet);
  const contratActif = projet.contratActif ?? projet.contrats[0] ?? null;
  const anciennesVersionsContrat = useMemo(
    () =>
      projet.historiqueContrats.filter((c) => !c.estActif && c.id !== contratActif?.id),
    [projet.historiqueContrats, contratActif?.id],
  );
  const aContrat = Boolean(contratActif || projet.contrats.length > 0);
  const client = useQueryClient();
  const [creation, setCreation] = useState(false);
  const [aRetirer, setARetirer] = useState<Avenant | null>(null);
  const [depotOuvert, setDepotOuvert] = useState(false);
  const [historiqueContratOuvert, setHistoriqueContratOuvert] = useState(false);
  const [nouveauxContrats, setNouveauxContrats] = useState<File[]>([]);
  const [nouvelOs, setNouvelOs] = useState<File[]>([]);
  const [enregistrementPieces, setEnregistrementPieces] = useState(false);
  const [apercuPiece, setApercuPiece] = useState<CibleApercuDocument | null>(null);

  const requete = useQuery({ queryKey: cleAvenants(projet.id), queryFn: ({ signal }) => listerAvenants(projet.id, signal) });

  const document = useMutation({
    mutationFn: async (avenant: Avenant) => {
      const fichier = await telechargerDocumentAvenant(avenant.id);
      const lien = window.document.createElement("a");
      lien.href = URL.createObjectURL(fichier);
      lien.download = avenant.document?.nom || `avenant-${avenant.numero}`;
      lien.click();
      URL.revokeObjectURL(lien.href);
    },
    onError: (e) => toast.error(e instanceof ErreurApi && e.message ? e.message : t("erreur")),
  });

  const ordreService = useMutation({
    mutationFn: async (avenant: Avenant) => {
      const fichier = await telechargerOrdreServiceAvenant(avenant.id);
      const lien = window.document.createElement("a");
      lien.href = URL.createObjectURL(fichier);
      lien.download = avenant.ordreService?.nom || `ordre-service-avenant-${avenant.numero}`;
      lien.click();
      URL.revokeObjectURL(lien.href);
    },
    onError: (e) => toast.error(e instanceof ErreurApi && e.message ? e.message : t("erreur")),
  });

  const colonnes = useMemo(
    () => [
      colonne.display({
        id: "numero",
        header: t("colonnes.numero"),
        meta: { largeur: "date" },
        cell: ({ row }) => <span className="font-medium">{row.original.numero}</span>,
      }),
      colonne.display({
        id: "date",
        header: t("colonnes.date"),
        meta: { largeur: "date" },
        cell: ({ row }) => formaterDate(row.original.dateSignature),
      }),
      colonne.display({
        id: "objet",
        header: t("colonnes.objet"),
        meta: { largeur: "principale" },
        cell: ({ row }) => <TexteTronque texte={row.original.objet} variante="colonne" />,
      }),
      colonne.display({
        id: "jours",
        header: t("colonnes.jours"),
        meta: { largeur: "nombre" },
        cell: ({ row }) => (
          <TexteTronque texte={libelleProlongationAvenant(row.original)} variante="colonne" />
        ),
      }),
      ...(voitMontants
        ? [
            colonne.display({
              id: "montant",
              header: t("colonnes.montant"),
              meta: { largeur: "montant" },
              cell: ({ row }) =>
                row.original.montant === null
                  ? ABSENT
                  : formaterMontant(row.original.montant),
            }),
          ]
        : []),
      colonne.display({
        id: "porte",
        header: t("colonnes.porteSur"),
        meta: { largeur: "secondaire" },
        cell: ({ row }) => (
          <TexteTronque
            texte={
              row.original.porteSur === "PROJET"
                ? t("projetEntier")
                : row.original.cases.map((c) => c.libelle).join(", ")
            }
            variante="colonne"
          />
        ),
      }),
      colonne.display({
        id: "avenant",
        header: t("colonnes.avenant"),
        meta: { largeur: "secondaire" },
        cell: ({ row }) =>
          row.original.document ? (
            peutVoirContrats ? (
              <div className="flex w-full min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setApercuPiece({
                      id: `avenant-doc:${row.original.id}`,
                      nom: row.original.document?.nom || `avenant-${row.original.numero}`,
                      nomFichier: row.original.document?.nom || `avenant-${row.original.numero}`,
                      chargerApercu: () => telechargerDocumentAvenant(row.original.id),
                      onTelecharger: () => document.mutate(row.original),
                    })
                  }
                  className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left text-xs font-medium text-primary-600 hover:underline"
                >
                  <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                  <TexteTronque
                    texte={row.original.document.nom}
                    variante="colonne"
                    dansElementInteractif
                  />
                </button>
                <button
                  type="button"
                  onClick={() => document.mutate(row.original)}
                  disabled={document.isPending}
                  aria-label={tApercu("telecharger")}
                  title={tApercu("telecharger")}
                  className="inline-flex shrink-0 cursor-pointer items-center rounded border-0 bg-transparent p-1 text-neutral-500 hover:bg-neutral-100 hover:text-primary-600"
                >
                  <FileDown className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <TexteTronque
                texte={row.original.document.nom}
                variante="colonne"
                className="text-xs text-neutral-500"
              />
            )
          ) : (
            ABSENT
          ),
      }),
      colonne.display({
        id: "ordreService",
        header: t("colonnes.ordreService"),
        meta: { largeur: "secondaire" },
        cell: ({ row }) =>
          row.original.ordreService ? (
            peutVoirContrats ? (
              <div className="flex w-full min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setApercuPiece({
                      id: `avenant-os:${row.original.id}`,
                      nom:
                        row.original.ordreService?.nom ||
                        `ordre-service-avenant-${row.original.numero}`,
                      nomFichier:
                        row.original.ordreService?.nom ||
                        `ordre-service-avenant-${row.original.numero}`,
                      chargerApercu: () => telechargerOrdreServiceAvenant(row.original.id),
                      onTelecharger: () => ordreService.mutate(row.original),
                    })
                  }
                  className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left text-xs font-medium text-primary-600 hover:underline"
                >
                  <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                  <TexteTronque
                    texte={row.original.ordreService.nom}
                    variante="colonne"
                    dansElementInteractif
                  />
                </button>
                <button
                  type="button"
                  onClick={() => ordreService.mutate(row.original)}
                  disabled={ordreService.isPending}
                  aria-label={tApercu("telecharger")}
                  title={tApercu("telecharger")}
                  className="inline-flex shrink-0 cursor-pointer items-center rounded border-0 bg-transparent p-1 text-neutral-500 hover:bg-neutral-100 hover:text-primary-600"
                >
                  <FileDown className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <TexteTronque
                texte={row.original.ordreService.nom}
                variante="colonne"
                className="text-xs text-neutral-500"
              />
            )
          ) : (
            ABSENT
          ),
      }),
      colonne.display({
        id: "actions",
        header: () => <span className="sr-only">{t("colonnes.actions")}</span>,
        meta: { largeur: "actionsCompactes", classe: BORD_DROIT_TABLEAU },
        cell: ({ row }) => (
          <span className="flex justify-end gap-1">
            <BoutonActionPermis
              icone={<Trash2 />}
              libelle={t("retirer")}
              ton="erreur"
              permis={permis}
              permission={PERMISSIONS.AVENANTS_GERER}
              onClick={() => setARetirer(row.original)}
            />
          </span>
        ),
      }),
    ],
    [t, tApercu, voitMontants, peutVoirContrats, permis, document, ordreService],
  );

  const exporter = useMemo<ExportTableau<Avenant>>(
    () => ({
      titre: t("export.titre", { projet: projet.nom }),
      nomFichier: t("export.nomFichier"),
      colonnes: [
        { entete: t("colonnes.numero"), valeur: (a) => a.numero },
        { entete: t("colonnes.date"), valeur: (a) => a.dateSignature },
        { entete: t("colonnes.objet"), valeur: (a) => a.objet },
        { entete: t("colonnes.jours"), valeur: (a) => libelleProlongationAvenant(a) },
        ...(voitMontants
          ? [{ entete: t("export.montantFrancs"), valeur: (a: Avenant) => (a.montant === null ? "" : centimesEnFrancs(a.montant)) }]
          : []),
        {
          entete: t("colonnes.porteSur"),
          valeur: (a) => (a.porteSur === "PROJET" ? t("projetEntier") : a.cases.map((c) => c.libelle).join(", ")),
        },
        {
          entete: t("colonnes.avenant"),
          valeur: (a) => a.document?.nom ?? "",
        },
        {
          entete: t("colonnes.ordreService"),
          valeur: (a) => a.ordreService?.nom ?? "",
        },
      ],
    }),
    [t, projet.nom, voitMontants],
  );

  async function actualiser() {
    // Les prolongations et montants changent la fin contractuelle et le budget contractuel du projet.
    await client.invalidateQueries({ queryKey: cleAvenants(projet.id) });
    await client.invalidateQueries({ queryKey: cleProjet(projet.id) });
    await client.invalidateQueries({ queryKey: cleDecoupage(projet.id) });
    await client.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
  }

  async function telechargerContratActif(contrat: ContratProjet) {
    try {
      const fichier = await telechargerContratProjet(projet.id, contrat.id);
      const lien = window.document.createElement("a");
      lien.href = URL.createObjectURL(fichier);
      lien.download = contrat.nom || `contrat-${projet.reference}`;
      lien.click();
      URL.revokeObjectURL(lien.href);
    } catch (e) {
      toast.error(e instanceof ErreurApi && e.message ? e.message : t("erreur"));
    }
  }

  async function telechargerOsDemarrage() {
    try {
      const fichier = await telechargerOrdreServiceProjet(projet.id);
      const lien = window.document.createElement("a");
      lien.href = URL.createObjectURL(fichier);
      lien.download = projet.ordreService?.nom || `ordre-service-${projet.reference}`;
      lien.click();
      URL.revokeObjectURL(lien.href);
    } catch (e) {
      toast.error(e instanceof ErreurApi && e.message ? e.message : t("erreur"));
    }
  }

  function motifRefusContrat(fichier: File): string | null {
    switch (refusContrat(fichier)) {
      case "FORMAT":
        return tCreation("refusContratFormat");
      case "TAILLE":
        return tCreation("refusContratTaille", {
          taille: formaterTailleFichier(TAILLE_MAX_CONTRAT),
        });
      default:
        return null;
    }
  }

  async function enregistrerPiecesContrat() {
    if (!peutModifierProjet || (nouveauxContrats.length === 0 && nouvelOs.length === 0)) return;
    setEnregistrementPieces(true);
    try {
      const projetMaj = await modifierProjet(projet.id, {
        contrats: nouveauxContrats.length > 0 ? nouveauxContrats.slice(0, 1) : undefined,
        ordreService: nouvelOs[0] ?? undefined,
      });
      client.setQueryData(cleProjet(projet.id), projetMaj);
      void client.invalidateQueries({ queryKey: CLE_LISTE_PROJETS });
      void client.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
      setNouveauxContrats([]);
      setNouvelOs([]);
      setDepotOuvert(false);
      toast.success(t("contratCadre.piecesEnregistrees"));
    } catch (e) {
      toast.error(messageErreur(e, t("erreur")));
    } finally {
      setEnregistrementPieces(false);
    }
  }

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) return <EtatErreur onReessayer={() => void requete.refetch()} />;

  const avenantsListe = requete.data;
  const numeroSuggere = prochainNumeroAvenant(avenantsListe);
  const aProlongation = aProlongationContractuelle(projet);
  const cumulMontantAvenants =
    projet.syntheseAvenantsDelai?.montantAvenants ?? projet.montantAvenants;
  const budgetContractuelActuel =
    projet.budgetContractuelInitial === null
      ? null
      : (projet.syntheseAvenantsDelai?.budgetContractuel ??
          projet.budgetContractuelInitial + projet.montantAvenants);
  const dureeTotaleContrat = dureeContractuelleTotale(projet);
  const texteProlongation = aProlongation
    ? formaterDureeCalendaire({
        annees: projet.prolongationAnnees,
        mois: projet.prolongationMois,
        jours: projet.prolongationJours,
      })
    : ABSENT;

  return (
    <div className="flex flex-col gap-5">
      <section
        aria-label={t("kpis.libelle")}
        className={
          voitMontants
            ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            : "grid grid-cols-1 gap-4 sm:grid-cols-2"
        }
      >
        <TuileIndicateur
          libelle={t("kpis.nombre")}
          valeur={avenantsListe.length}
          sousLigne={
            dureeTotaleContrat
              ? formaterDureeCalendaire(dureeTotaleContrat)
              : t("kpis.dureeContratNonDefinie")
          }
          icone={FileText}
          ton="primaire"
        />
        <TuileIndicateur
          libelle={t("kpis.prolongationCumul")}
          valeur={texteProlongation === ABSENT ? t("jours", { nombre: 0 }) : `+${texteProlongation}`}
          sousLigne={t("kpis.finContractuelle", { date: formaterDate(projet.dateFinContractuelle) })}
          icone={Clock}
          ton={aProlongation ? "avertissement" : "neutre"}
        />
        {voitMontants && (
          <TuileIndicateur
            libelle={t("kpis.budgetAvenants")}
            valeur={
              cumulMontantAvenants > 0
                ? `+${formaterMontant(cumulMontantAvenants)}`
                : formaterMontant(0)
            }
            sousLigne={
              budgetContractuelActuel !== null
                ? t("kpis.budgetContractuelActuel", {
                    montant: formaterMontant(budgetContractuelActuel),
                  })
                : t("kpis.budgetContractuelNonDefini")
            }
            icone={Wallet}
            ton={cumulMontantAvenants > 0 ? "primaire" : "neutre"}
          />
        )}
      </section>

      {/* Contrat actif, historique des versions & OS de démarrage */}
      <section className="flex flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-sm font-semibold text-neutral-900">
            {t("contratCadre.titre")}
          </h2>
          {peutModifierProjet && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDepotOuvert((o) => !o)}
            >
              {depotOuvert ? (
                <ChevronUp className="size-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-4" aria-hidden="true" />
              )}
              <span>
                {depotOuvert ? t("contratCadre.fermerDepot") : t("contratCadre.remplacerOuAjouter")}
              </span>
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-neutral-50/70 px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-xs font-semibold text-neutral-600">
                  {tCreation("sectionContrat")}
                </span>
                {contratActif && (
                  <Badge variante="primaire">
                    {tCreation("versionContrat", { version: contratActif.version })}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {anciennesVersionsContrat.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-neutral-600"
                    onClick={() => setHistoriqueContratOuvert((o) => !o)}
                  >
                    <History className="size-3.5" aria-hidden="true" />
                    {tCreation("historiqueVersions", { nombre: anciennesVersionsContrat.length })}
                  </Button>
                )}
                {contratActif && peutVoirContrats && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() =>
                        setApercuPiece({
                          id: `avenants-contrat:${contratActif.id}`,
                          nom:
                            contratActif.nomSansExtension ||
                            nomFichierSansExtension(contratActif.nom),
                          nomFichier: contratActif.nom,
                          chargerApercu: () =>
                            telechargerContratProjet(projet.id, contratActif.id),
                          onTelecharger: () => void telechargerContratActif(contratActif),
                        })
                      }
                    >
                      <Eye className="size-3.5" aria-hidden="true" />
                      {tApercu("apercu")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => void telechargerContratActif(contratActif)}
                    >
                      <FileDown className="size-3.5" aria-hidden="true" />
                      {tCreation("telechargerContrat")}
                    </Button>
                  </>
                )}
              </div>
            </div>
            <span className="truncate text-xs text-neutral-800">
              {contratActif
                ? contratActif.nomSansExtension || nomFichierSansExtension(contratActif.nom)
                : t("contratCadre.aucunContrat")}
            </span>
            {historiqueContratOuvert && anciennesVersionsContrat.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-1.5 border-0 border-t border-solid border-neutral-200 p-0 pt-2">
                {anciennesVersionsContrat.map((version) => (
                  <li
                    key={version.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-700"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Badge variante="neutre">
                        {tCreation("versionContrat", { version: version.version })}
                      </Badge>
                      <span className="truncate font-medium">
                        {version.nomSansExtension || nomFichierSansExtension(version.nom)}
                      </span>
                      {version.creeLe && (
                        <span className="text-neutral-500">{formaterDate(version.creeLe)}</span>
                      )}
                    </span>
                    {peutVoirContrats && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-primary-600"
                          onClick={() =>
                            setApercuPiece({
                              id: `avenants-contrat:${version.id}`,
                              nom:
                                version.nomSansExtension ||
                                nomFichierSansExtension(version.nom),
                              nomFichier: version.nom,
                              chargerApercu: () =>
                                telechargerContratProjet(projet.id, version.id),
                              onTelecharger: () => void telechargerContratActif(version),
                            })
                          }
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          {tApercu("apercu")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-primary-600"
                          onClick={() => void telechargerContratActif(version)}
                        >
                          <FileDown className="size-3.5" aria-hidden="true" />
                          {tCreation("telechargerContrat")}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-neutral-50/70 px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-600">
                {tCreation("sectionOrdreService")}
              </span>
              {projet.ordreService && peutVoirContrats && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() =>
                      projet.ordreService &&
                      setApercuPiece({
                        id: `avenants-os:${projet.id}`,
                        nom: projet.ordreService.nom,
                        nomFichier:
                          projet.ordreService.nom || `ordre-service-${projet.reference}`,
                        chargerApercu: () => telechargerOrdreServiceProjet(projet.id),
                        onTelecharger: () => void telechargerOsDemarrage(),
                      })
                    }
                  >
                    <Eye className="size-3.5" aria-hidden="true" />
                    {tApercu("apercu")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => void telechargerOsDemarrage()}
                  >
                    <FileDown className="size-3.5" aria-hidden="true" />
                    {tCreation("telechargerOrdreService")}
                  </Button>
                </div>
              )}
            </div>
            <span className="truncate text-xs text-neutral-800">
              {projet.ordreService ? projet.ordreService.nom : t("contratCadre.aucunOs")}
            </span>
          </div>
        </div>

        {depotOuvert && peutModifierProjet && (
          <div className="flex flex-col gap-4 border-t border-neutral-200 pt-3">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-neutral-700">
                  {contratActif ? tCreation("champContratRemplacer") : tCreation("champContrats")}
                </span>
                <ZoneDepotFichiers
                  fichiers={nouveauxContrats}
                  onChange={(fichiers) =>
                    setNouveauxContrats(fichiers.slice(0, NOMBRE_MAX_CONTRATS))
                  }
                  name="contrats_avenants"
                  accept={FORMAT_CONTRAT}
                  maximum={NOMBRE_MAX_CONTRATS}
                  refuser={motifRefusContrat}
                  consigne={tCreation("consigneContratUnique", {
                    taille: formaterTailleFichier(TAILLE_MAX_CONTRAT),
                  })}
                  disabled={enregistrementPieces}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-neutral-700">
                  {projet.ordreService
                    ? tCreation("champOrdreServiceRemplacer")
                    : tCreation("champOrdreService")}
                </span>
                <ZoneDepotFichiers
                  fichiers={nouvelOs}
                  onChange={setNouvelOs}
                  name="os_avenants"
                  accept={FORMAT_CONTRAT}
                  maximum={1}
                  refuser={motifRefusContrat}
                  consigne={tCreation("consigneOrdreService", {
                    taille: formaterTailleFichier(TAILLE_MAX_CONTRAT),
                  })}
                  disabled={enregistrementPieces}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={
                  enregistrementPieces || (nouveauxContrats.length === 0 && nouvelOs.length === 0)
                }
                aria-busy={enregistrementPieces}
                onClick={() => void enregistrerPiecesContrat()}
              >
                {enregistrementPieces ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="size-4" aria-hidden="true" />
                )}
                <span>{t("contratCadre.enregistrerPieces")}</span>
              </Button>
            </div>
          </div>
        )}
      </section>

      {!aContrat && (
        <Alert variant="avertissement">
          <TriangleAlert className="size-4" aria-hidden="true" />
          <AlertTitle>{t("contratRequisTitre")}</AlertTitle>
          <AlertDescription>{t("contratRequisDescription")}</AlertDescription>
        </Alert>
      )}
      <TableauListe
        colonnes={colonnes}
        donnees={avenantsListe}
        cleLigne={(a) => a.id}
        messageVide={t("vide")}
        exporter={exporter}
        actions={
          <BoutonPermis
            size="sm"
            permis={permis}
            permission={PERMISSIONS.AVENANTS_GERER}
            disabled={!aContrat || !peutModifierProjet}
            onClick={() => setCreation(true)}
          >
            <FilePlus2 />
            {t("enregistrer")}
          </BoutonPermis>
        }
      />
      {creation && aContrat && peutModifierProjet && (
        <TiroirAvenant
          projet={projet}
          numeroSuggere={numeroSuggere}
          onFermer={() => setCreation(false)}
          onEnregistre={actualiser}
        />
      )}
      {aRetirer && (
        <FenetreRetrait avenant={aRetirer} onFermer={() => setARetirer(null)} onRetire={actualiser} />
      )}

      <VisionneuseDocumentModal
        cible={apercuPiece}
        onFermer={() => setApercuPiece(null)}
      />
    </div>
  );
}

function messageErreur(e: unknown, repli: string): string {
  if (e instanceof ErreurApi) {
    const champs = Object.values(e.erreursParChamp);
    return e.code === "validation" && champs.length > 0 ? champs.join(" ") : e.message || repli;
  }
  if (e instanceof Error && e.message) {
    return e.message;
  }
  return repli;
}

function TiroirAvenant({
  projet,
  numeroSuggere,
  onFermer,
  onEnregistre,
}: {
  projet: Projet;
  numeroSuggere: string;
  onFermer: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const t = useTranslations("avenants.creation");
  const tCreationProjet = useTranslations("projets.tiroirCreation");
  const { voitMontants } = useDroits();
  const [numero, setNumero] = useState(numeroSuggere);
  const [numeroTouche, setNumeroTouche] = useState(false);
  const prochainNumero = useQuery({
    queryKey: [...cleAvenants(projet.id), "prochain-numero"],
    queryFn: ({ signal }) => lireProchainNumeroAvenant(projet.id, signal),
    staleTime: 0,
  });
  const numeroAffiche = numeroTouche ? numero : (prochainNumero.data ?? numero);
  const [date, setDate] = useState("");
  const [objet, setObjet] = useState("");
  const [annees, setAnnees] = useState("0");
  const [mois, setMois] = useState("0");
  const [jours, setJours] = useState("0");
  const [montant, setMontant] = useState("");
  const [cases, setCases] = useState<string[]>([]);
  const [fichierAvenant, setFichierAvenant] = useState<File | null>(null);
  const [ordreServiceFichier, setOrdreServiceFichier] = useState<File | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  function motifRefusPiece(fichier: File): string | null {
    switch (refusContrat(fichier)) {
      case "FORMAT":
        return tCreationProjet("refusContratFormat");
      case "TAILLE":
        return tCreationProjet("refusContratTaille", {
          taille: formaterTailleFichier(TAILLE_MAX_CONTRAT),
        });
      default:
        return null;
    }
  }

  const ecriture = useMutation({
    mutationFn: () => {
      if (!fichierAvenant) {
        throw new Error(t("erreurDocumentRequis"));
      }
      if (!ordreServiceFichier) {
        throw new Error(t("erreurOrdreServiceRequis"));
      }
      const valAnnees = Number.parseInt(annees || "0", 10) || 0;
      const valMois = Number.parseInt(mois || "0", 10) || 0;
      const valJours = Number.parseInt(jours || "0", 10) || 0;
      const valMontant = montant.trim() === "" ? null : saisieEnCentimes(montant);
      if (valAnnees < 0 || valMois < 0 || valJours < 0 || (valMontant !== null && valMontant < 0)) {
        throw new Error(t("erreurValeurNegative"));
      }
      return enregistrerAvenant(projet.id, {
        numero: numeroAffiche,
        dateSignature: date,
        objet,
        anneesAccordees: valAnnees,
        moisAccordes: valMois,
        joursAccordes: valJours,
        montant: valMontant,
        casesIds: cases,
        document: fichierAvenant,
        ordreService: ordreServiceFichier,
      });
    },
    onSuccess: async (avenant) => {
      toast.success(t("succes", { numero: avenant.numero }));
      onFermer();
      await onEnregistre();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });

  function soumettre() {
    setErreur(null);
    if (!fichierAvenant) {
      setErreur(t("erreurDocumentRequis"));
      return;
    }
    if (!ordreServiceFichier) {
      setErreur(t("erreurOrdreServiceRequis"));
      return;
    }
    ecriture.mutate();
  }

  const champsBaseComplets = Boolean(numeroAffiche.trim() && date && objet.trim());
  const modifie = Boolean(
    numeroTouche ||
      date ||
      objet.trim() ||
      annees !== "0" ||
      mois !== "0" ||
      jours !== "0" ||
      montant.trim() ||
      cases.length > 0 ||
      fichierAvenant ||
      ordreServiceFichier,
  );

  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      modifie={modifie}
      taille="lg"
      titre={t("titre")}
      description={t("description")}
      onValider={soumettre}
      enCours={ecriture.isPending}
      desactiverValidation={!champsBaseComplets}
      libelleAnnuler={t("annuler")}
      libelleValider={t("enregistrer")}
    >
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
              <span>
                {t("numero")}{" "}
                <span className="text-erreur" aria-hidden="true">
                  *
                </span>
              </span>
              <Input
                value={numeroAffiche}
                maxLength={30}
                onChange={(e) => {
                  setNumeroTouche(true);
                  setNumero(e.target.value);
                }}
              />
            </label>
            <div className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
              <span>
                {t("dateSignature")}{" "}
                <span className="text-erreur" aria-hidden="true">
                  *
                </span>
              </span>
              <SelecteurDate
                valeur={date}
                onChange={setDate}
                placeholder={tCreationProjet("champDateChoisir")}
                disabled={ecriture.isPending}
              />
            </div>
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
            <span>
              {t("objet")}{" "}
              <span className="text-erreur" aria-hidden="true">
                *
              </span>
            </span>
            <Textarea value={objet} onChange={(e) => setObjet(e.target.value)} rows={3} />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-neutral-700">{t("prolongation")}</span>
            <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
              <label className="flex flex-col gap-1 text-xs font-medium text-neutral-600">
                {t("annees")}
                <Input type="number" step={1} min={0} max={100} value={annees} onChange={(e) => setAnnees(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-neutral-600">
                {t("mois")}
                <Input type="number" step={1} min={0} max={1200} value={mois} onChange={(e) => setMois(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-neutral-600">
                {t("jours")}
                <Input type="number" step={1} min={0} max={3650} value={jours} onChange={(e) => setJours(e.target.value)} />
              </label>
            </div>
            <span className="text-xs font-normal text-neutral-500">{t("prolongationAide")}</span>
          </div>
          {voitMontants && (
            <label className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
              {t("montant")}
              <Input
                value={montant}
                onChange={(e) => setMontant(formaterSaisieMontant(e.target.value))}
                inputMode="numeric"
                className="tabular-nums"
                placeholder={tCreationProjet("champBudgetPlaceholder")}
                disabled={ecriture.isPending}
              />
              <span className="text-xs font-normal text-neutral-500">{t("montantAide")}</span>
            </label>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-neutral-700">{t("porteSur")}</span>
            {projet.decoupageCree ? (
              <SelecteurPerimetre projetId={projet.id} valeur={cases} onChange={setCases} />
            ) : (
              <span className="text-sm text-neutral-500">{t("projetEntier")}</span>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-neutral-700">
              {t("document")}{" "}
              <span className="text-erreur" aria-hidden="true">
                *
              </span>
            </span>
            <ZoneDepotFichiers
              name="avenant_document"
              fichiers={fichierAvenant ? [fichierAvenant] : []}
              onChange={(fichiers) => {
                setFichierAvenant(fichiers[0] ?? null);
                setErreur(null);
              }}
              accept={FORMAT_CONTRAT}
              maximum={1}
              refuser={motifRefusPiece}
              consigne={tCreationProjet("consigneContratUnique", {
                taille: formaterTailleFichier(TAILLE_MAX_CONTRAT),
              })}
              disabled={ecriture.isPending}
              aria-invalid={Boolean(erreur && !fichierAvenant)}
            />
            <span className="text-xs font-normal text-neutral-500">{t("documentAide")}</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-neutral-700">
              {t("ordreService")}{" "}
              <span className="text-erreur" aria-hidden="true">
                *
              </span>
            </span>
            <ZoneDepotFichiers
              name="avenant_ordre_service"
              fichiers={ordreServiceFichier ? [ordreServiceFichier] : []}
              onChange={(fichiers) => {
                setOrdreServiceFichier(fichiers[0] ?? null);
                setErreur(null);
              }}
              accept={FORMAT_CONTRAT}
              maximum={1}
              refuser={motifRefusPiece}
              consigne={tCreationProjet("consigneOrdreService", {
                taille: formaterTailleFichier(TAILLE_MAX_CONTRAT),
              })}
              disabled={ecriture.isPending}
              aria-invalid={Boolean(erreur && !ordreServiceFichier)}
            />
            <span className="text-xs font-normal text-neutral-500">{t("ordreServiceAide")}</span>
          </div>
          {erreur && (
            <Alert variant="erreur">
              <AlertDescription>{erreur}</AlertDescription>
            </Alert>
          )}
    </TiroirFormulaire>
  );
}

function FenetreRetrait({ avenant, onFermer, onRetire }: { avenant: Avenant; onFermer: () => void; onRetire: () => Promise<void> }) {
  const t = useTranslations("avenants.retrait");
  const [erreur, setErreur] = useState<string | null>(null);
  const ecriture = useMutation({
    mutationFn: () => retirerAvenant(avenant.id),
    onSuccess: async () => {
      toast.success(t("succes", { numero: avenant.numero }));
      onFermer();
      await onRetire();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });
  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && !ecriture.isPending && onFermer()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{t("titre", { numero: avenant.numero })}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {erreur && (
          <Alert variant="erreur">
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        )}
        <DialogFooter className="gap-3">
          <Button variant="outline" onClick={onFermer} disabled={ecriture.isPending}>
            {t("annuler")}
          </Button>
          <Button variant="destructive" onClick={() => ecriture.mutate()} disabled={ecriture.isPending}>
            {ecriture.isPending && <LoaderCircle className="animate-spin" />}
            {t("retirer")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
