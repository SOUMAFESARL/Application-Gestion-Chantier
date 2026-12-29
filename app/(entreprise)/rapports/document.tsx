"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronDown, Clock, Eye, FileDown, PenLine, Printer, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ReactNode } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EtapeCircuit } from "@/features/chantier";
import { lireEntreprise } from "@/features/configuration/api";
import { filtrerMentionsSansNom, joindreMentionsPied } from "@/features/documents";
import { lireDocumentsOuNull } from "@/features/documents/adaptateur";
import { CLE_DOCUMENTS, CLE_ENTREPRISE_APERCU } from "@/features/documents/cles";
import { formaterDateHeure } from "@/lib/format";
import { cn } from "@/lib/utils";

import { BARRE_PROJET, BARRE_PROJET_COLLEE, CHIFFRE_ALERTE, FOND_INDICATEUR } from "../projets/classes";
import type { FondIndicateur } from "../projets/classes";
import { useEstColle } from "../projets/EnteteChantier";
import { COULEUR_ETAPE } from "./classes";

/**
 * Les pièces des deux documents du journal — le rapport journalier et la
 * synthèse périodique. Ils reprennent la mise en page des PDF transmis par
 * le client (en-tête, bandeau de statut, identification, chiffres, sections
 * numérotées, circuit de signatures) : l'écran **est** le document, et
 * « Imprimer / PDF » le sort tel quel par le navigateur.
 */

/**
 * L'en-tête de l'écran, calqué sur celui de la fiche projet : le retour au
 * journal, le titre et ses badges, les actions regroupées derrière un seul
 * bouton. Il reste collé sous l'en-tête de l'application, et ne s'imprime
 * pas — le cartouche du document, dessous, porte déjà tout ce que le papier
 * doit dire.
 *
 * Le conteneur est en `contents` : un élément `sticky` ne colle qu'à
 * l'intérieur de son parent, et une boîte qui n'enveloppait que le lien retour
 * et la barre la décollait dès le premier défilement. Sans boîte, la barre
 * colle sur toute la hauteur de l'écran.
 */
export function BarreDocument({
  titre,
  badges,
  pdf,
}: {
  titre: string;
  badges: ReactNode;
  /**
   * Le document généré en PDF (en-tête et pied de la fiche projet). Présent,
   * il se télécharge, et c'est lui qui s'imprime ; absent, « Imprimer »
   * imprime l'écran.
   */
  pdf?: { apercevoir?: () => void; telecharger: () => void; imprimer: () => void; enCours: boolean };
}) {
  const t = useTranslations("journal.document");
  const tApercu = useTranslations("uiGenerique.apercuDocument");
  const [entete, setEntete] = useState<HTMLDivElement | null>(null);
  const colle = useEstColle(entete);

  return (
    <div className="contents print:hidden">
      <nav className="mb-2">
        <Link
          href="/rapports"
          className="inline-flex items-center gap-2 text-sm font-medium text-neutral-600 no-underline transition-colors hover:text-primary-600 hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{t("retour")}</span>
        </Link>
      </nav>

      <div ref={setEntete} className={cn(BARRE_PROJET, colle && BARRE_PROJET_COLLEE)}>
        <EnTetePage
          className={cn(
            "max-sm:flex-col max-sm:gap-3",
            "max-sm:[&_h1]:text-xl!",
            "max-sm:[&_h1]:leading-snug!",
            "max-sm:[&>div:last-child]:justify-start max-sm:[&>div:last-child]:gap-2",
            !colle && "border-0 border-b border-solid border-neutral-200 pb-4",
          )}
          titre={titre}
          description={<span className="mt-1 flex flex-wrap items-center gap-2">{badges}</span>}
          actions={
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button size="sm">
                  {t("actions")}
                  <ChevronDown aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="bottom" align="end" className="min-w-48">
                {pdf?.apercevoir && (
                  <DropdownMenuItem disabled={pdf.enCours} onSelect={pdf.apercevoir}>
                    <Eye aria-hidden="true" />
                    {tApercu("apercu")}
                  </DropdownMenuItem>
                )}
                {pdf && (
                  <DropdownMenuItem disabled={pdf.enCours} onSelect={pdf.telecharger}>
                    <FileDown aria-hidden="true" />
                    {t("telecharger")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem disabled={pdf?.enCours} onSelect={pdf ? pdf.imprimer : () => window.print()}>
                  <Printer aria-hidden="true" />
                  {t("imprimer")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
      </div>
    </div>
  );
}

function useHabillageDocumentEntreprise() {
  const requeteDocuments = useQuery({
    queryKey: CLE_DOCUMENTS,
    queryFn: lireDocumentsOuNull,
    retry: false,
  });
  const requeteEntreprise = useQuery({
    queryKey: CLE_ENTREPRISE_APERCU,
    queryFn: () => lireEntreprise().catch(() => null),
    retry: false,
  });
  const documents = requeteDocuments.data ?? null;
  const entreprise = requeteEntreprise.data ?? null;
  const logoUrl = documents
    ? documents.entete.logoUrl
    : (entreprise?.logo_original ?? entreprise?.logo ?? null);
  const nomEntreprise = entreprise?.nom_commercial || entreprise?.raison_sociale || "";
  const lignesEntete = documents?.entete.lignes ?? [];
  const lignesPied = documents?.pied.lignes ?? [];
  return { logoUrl, nomEntreprise, lignesEntete, lignesPied };
}

/**
 * Le cartouche du document : identité de l'entreprise (logo + mentions),
 * titre, sous-titre et badges de statut, suivi d'un éventuel bandeau d'alerte.
 */
export function EnTeteDocument({
  titre,
  sousTitre,
  etiquetteDocument,
  badges,
  bandeau,
}: {
  titre: string;
  sousTitre: string;
  etiquetteDocument?: string;
  badges?: ReactNode;
  bandeau?: ReactNode;
}) {
  const { logoUrl, nomEntreprise, lignesEntete } = useHabillageDocumentEntreprise();
  const lignesAffichees = logoUrl
    ? lignesEntete
    : filtrerMentionsSansNom(lignesEntete, nomEntreprise);
  const aIdentite = Boolean(logoUrl || lignesAffichees.length > 0 || nomEntreprise);

  return (
    <header className="overflow-hidden rounded-t-cadre border-b border-primary-100 bg-neutral-0">
      {aIdentite && (
        <div className="border-b border-neutral-200/80 bg-neutral-0 px-5 py-4 sm:px-8">
          <div className="flex min-w-0 flex-col gap-1.5">
            {logoUrl ? (
              // Logo configure pour l'entreprise : domaine dynamique cote serveur.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={nomEntreprise}
                className="h-11 w-auto max-w-40 object-contain object-left"
              />
            ) : (
              nomEntreprise && (
                <span className="text-base font-bold text-neutral-900">{nomEntreprise}</span>
              )
            )}
            {lignesAffichees.length > 0 && (
              <div className="flex flex-col text-xs leading-snug text-neutral-600">
                {lignesAffichees.map((ligne, rang) => (
                  <span key={`${rang}-${ligne}`}>{ligne}</span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 bg-primary-50/60 px-5 py-5 text-neutral-900 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-8">
        <div className="min-w-0 flex-1">
          {etiquetteDocument ? (
            <>
              <h1 className="m-0 text-2xl font-bold tracking-tight text-primary-900 sm:text-3xl">
                {etiquetteDocument}
              </h1>
              <h2 className="m-0 mt-1.5 text-base font-semibold text-neutral-900 sm:text-lg">
                {titre}
              </h2>
            </>
          ) : (
            <h1 className="m-0 text-2xl font-bold tracking-tight text-primary-900 sm:text-3xl">
              {titre}
            </h1>
          )}
          <p className="m-0 mt-1 text-sm text-neutral-600">{sousTitre}</p>
        </div>
        {badges && <div className="flex flex-wrap items-center gap-2 pt-0.5">{badges}</div>}
      </div>
      {bandeau}
    </header>
  );
}

/** Le bandeau sous le cartouche : le statut du document, et ce qu'on attend. */
export function BandeauDocument({ ton, children }: { ton: "succes" | "information" | "avertissement" | "erreur"; children: ReactNode }) {
  const tons = {
    succes: "bg-succes-fond text-succes",
    information: "bg-information-fond text-information",
    avertissement: "bg-avertissement-fond text-avertissement",
    erreur: "bg-erreur-fond text-erreur",
  } as const;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-1 px-5 py-2.5 text-sm sm:px-8", tons[ton])}>
      {children}
    </div>
  );
}

/** Une grille libellé / valeur : l'identification, les intervenants, la météo. */
export function GrilleInfos({ titre, lignes }: { titre: string; lignes: [string, ReactNode][] }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-cadre border border-neutral-200 break-inside-avoid">
      <h3 className="m-0 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-xs font-semibold tracking-wide text-neutral-600 uppercase">
        {titre}
      </h3>
      <dl className="m-0 divide-y divide-neutral-100">
        {lignes.map(([libelle, valeur]) => (
          <div key={libelle} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-4 py-2 text-sm">
            <dt className="text-neutral-500">{libelle}</dt>
            <dd className="m-0 text-neutral-900">{valeur}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export interface ElementChiffreDocument {
  libelle: string;
  valeur: ReactNode;
  detail?: ReactNode;
  ton?: "neutre" | "avertissement" | "erreur";
}

const TON_CELLULE_CHIFFRE = {
  neutre: {
    fond: "bg-neutral-0",
    valeur: "text-neutral-900",
    detail: "text-neutral-500",
  },
  avertissement: {
    fond: "bg-avertissement-fond/60",
    valeur: "text-avertissement",
    detail: "text-avertissement/90",
  },
  erreur: {
    fond: "bg-erreur-fond/60",
    valeur: "text-erreur",
    detail: "text-erreur/90",
  },
} as const;

/**
 * Cadre synthétique unique divisé par des filets fins (2 rangées de 4 ou 3),
 * avec chiffre + courte précision et mise en couleur uniquement en cas d'alerte.
 */
export function BandeauChiffresDocument({
  elements,
  colonnes = 4,
}: {
  elements: ElementChiffreDocument[];
  colonnes?: 3 | 4;
}) {
  return (
    <div
      className={cn(
        "grid gap-px overflow-hidden rounded-cadre border border-neutral-200 bg-neutral-200",
        colonnes === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4",
      )}
    >
      {elements.map((el) => {
        const style = TON_CELLULE_CHIFFRE[el.ton ?? "neutre"];

        return (
          <div
            key={el.libelle}
            className={cn("flex flex-col gap-0.5 px-3.5 py-3 break-inside-avoid", style.fond)}
          >
            <span className="text-[11px] font-semibold tracking-wide text-neutral-500 uppercase">
              {el.libelle}
            </span>
            <span className={cn("text-lg font-bold leading-snug tabular-nums", style.valeur)}>
              {el.valeur}
            </span>
            {el.detail && <span className={cn("text-xs", style.detail)}>{el.detail}</span>}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Une case de la rangée de chiffres. Avec `fond`, elle prend la teinte des
 * tuiles d'indicateur de la fiche projet (`FOND_INDICATEUR`) ; sans, elle
 * reste blanche, ou primaire avec `accent`.
 */
export function ChiffreDocument({
  libelle,
  valeur,
  detail,
  alerte = false,
  accent = false,
  fond,
}: {
  libelle: string;
  valeur: ReactNode;
  /** Facultatif : le rapport journalier n'affiche que le libellé et le chiffre. */
  detail?: ReactNode;
  alerte?: boolean;
  accent?: boolean;
  fond?: FondIndicateur;
}) {
  const encreAlerte = (fond && CHIFFRE_ALERTE[fond]) ?? "text-erreur";
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-cadre-interne border px-3 py-2.5 break-inside-avoid",
        fond ? FOND_INDICATEUR[fond] : accent ? "border-primary-200 bg-primary-50" : "border-neutral-200 bg-neutral-0",
      )}
    >
      <span className="text-xs text-neutral-500">{libelle}</span>
      <span className={cn("text-sm font-semibold tabular-nums", alerte ? encreAlerte : "text-neutral-900")}>{valeur}</span>
      {detail && <span className={cn("text-xs", alerte ? encreAlerte : "text-neutral-500")}>{detail}</span>}
    </div>
  );
}

/** Une section numérotée du document. */
export function SectionDocument({
  numero,
  titre,
  children,
  complement,
}: {
  numero: number;
  titre: string;
  children: ReactNode;
  complement?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 break-inside-avoid-page">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-neutral-200 pb-2">
        <h2 className="m-0 flex items-center gap-2 text-base font-semibold text-neutral-900">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-cadre-interne bg-primary-50 text-xs font-semibold text-primary-700 tabular-nums">
            {numero}
          </span>
          {titre}
        </h2>
        {complement && <span className="text-xs text-neutral-500">{complement}</span>}
      </header>
      {children}
    </section>
  );
}

export interface ColonneDocument {
  entete: string;
  /** Les nombres s'alignent à droite, pour que les unités se lisent en colonne. */
  nombre?: boolean;
}

/**
 * Un tableau de document : pas de tri, pas de pagination — il s'imprime entier.
 *
 * Entier aussi en largeur : les en-têtes passent à la ligne (la primitive les
 * garde sur une seule), sans quoi un tableau de huit colonnes dépassait la
 * largeur de la page et le navigateur rognait les dernières à l'impression.
 */
export function TableauDocument({
  colonnes,
  lignes,
  pied,
  vide,
}: {
  colonnes: ColonneDocument[];
  lignes: { cle: string; cellules: ReactNode[]; accent?: boolean }[];
  pied?: ReactNode[];
  vide?: string;
}) {
  const aligner = (rang: number) => (colonnes[rang]?.nombre ? "text-right tabular-nums" : "");
  return (
    <div className="overflow-hidden rounded-cadre border border-neutral-200 print:overflow-visible">
      <Table className="text-xs sm:text-sm print:text-xs">
        <TableHeader>
          <TableRow className="bg-neutral-50 hover:bg-neutral-50">
            {colonnes.map((colonne, rang) => (
              <TableHead key={colonne.entete} className={cn("h-9 px-3 text-xs font-semibold whitespace-normal text-neutral-600 print:px-2", aligner(rang))}>
                {colonne.entete}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {lignes.length === 0 && vide ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={colonnes.length} className="py-5 text-center text-neutral-500 italic">
                {vide}
              </TableCell>
            </TableRow>
          ) : (
            lignes.map((ligne) => (
              <TableRow key={ligne.cle} className={cn("border-b border-neutral-100", ligne.accent && "bg-neutral-50 font-semibold")}>
                {ligne.cellules.map((cellule, rang) => (
                  <TableCell key={rang} className={cn("px-3 py-2 whitespace-normal print:px-2", aligner(rang))}>
                    {cellule}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
        {pied && (
          <TableFooter>
            <TableRow className="bg-neutral-100 font-semibold hover:bg-neutral-100">
              {pied.map((cellule, rang) => (
                <TableCell key={rang} className={cn("px-3 py-2 whitespace-normal print:px-2", aligner(rang))}>
                  {cellule}
                </TableCell>
              ))}
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  );
}

const ICONE_ETAPE = { SIGNE: Check, REJETE: X, EN_ATTENTE: Clock, A_VENIR: PenLine } as const;

/**
 * Le circuit de signatures en pied de document : une colonne par signataire.
 * Chaque étape débloque la suivante ; après la dernière, le document est
 * immuable.
 */
export function CircuitSignatures({ circuit }: { circuit: EtapeCircuit[] }) {
  const t = useTranslations("journal.circuit");
  return (
    <ol
      className={cn(
        "m-0 grid list-none gap-3 p-0",
        circuit.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2",
      )}
    >
      {circuit.map((etape) => {
        const Icone = ICONE_ETAPE[etape.etat];
        return (
          <li key={etape.role} className="flex flex-col gap-2 rounded-cadre border border-neutral-200 p-4 break-inside-avoid">
            <span className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
              {t(`role.${etape.role}`)}
            </span>
            <span
              className={cn(
                "inline-flex w-fit items-center gap-1.5 text-xs font-semibold",
                COULEUR_ETAPE[etape.etat],
              )}
            >
              <Icone className="size-3.5" aria-hidden="true" />
              {t(`statut.${etape.etat}`)}
            </span>
            <span className="text-sm font-semibold text-neutral-900">{etape.signataire}</span>
            <span className="text-xs text-neutral-600">
              {etape.signeLe
                ? t("signeLe", { quand: formaterDateHeure(etape.signeLe) })
                : etape.echeance
                  ? t("delai", { quand: formaterDateHeure(etape.echeance) })
                  : t("enAttentePrecedente")}
            </span>
            {etape.commentaire && (
              <span className="rounded-md bg-erreur-fond px-2 py-1.5 text-xs text-erreur">{etape.commentaire}</span>
            )}
            {/* Tous ceux qui signent l'étape, et où chacun en est (30/10/2026). */}
            {etape.signataires.length > 1 && (
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
                {etape.signataires.map((signataire) => (
                  <li key={signataire.utilisateurId} className="flex items-center justify-between gap-2">
                    <span className={cn("text-neutral-800", signataire.etat === "RETIRE" && "text-neutral-400 line-through")}>
                      {signataire.nom}
                    </span>
                    <span className="text-neutral-500">
                      {signataire.signeLe
                        ? t("signeLe", { quand: formaterDateHeure(signataire.signeLe) })
                        : t(`signataire.${signataire.etat}`)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {etape.sansSignataire && <span className="text-xs text-neutral-500">{t("sansSignataire")}</span>}
            <span className="mt-auto border-t border-dashed border-neutral-300 pt-2 text-xs text-neutral-400">
              {etape.signeLe ? t("signatureNumerique") : t("signatureAttendue")}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Le pied du document, exclusivement aligné sur les mentions configurées par l'entreprise. */
export function PiedDocument() {
  const { lignesPied } = useHabillageDocumentEntreprise();
  if (lignesPied.length === 0) return null;

  return (
    <footer className="border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500 sm:px-8">
      <span>{joindreMentionsPied(lignesPied)}</span>
    </footer>
  );
}

/** Le corps d'un document : le papier blanc sous le cartouche. */
export const PAPIER =
  "flex flex-col overflow-hidden rounded-cadre border border-neutral-200 bg-neutral-0 shadow-sm print:rounded-none print:border-0 print:shadow-none";
export const CORPS_PAPIER = "flex flex-col gap-7 px-5 py-6 sm:px-8";
