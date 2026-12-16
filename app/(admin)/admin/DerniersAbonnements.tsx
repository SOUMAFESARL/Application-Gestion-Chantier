"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { TexteTronque } from "@/components/ui";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { aideColonnes, DataTable } from "@/components/ui/data-table";
import { derniersAbonnements } from "@/features/administration";
import type { ClientPlateforme } from "@/features/administration";
import { formaterDate, formaterMontant, nomDePays } from "@/lib/format";
import { useLibellePlan } from "@/features/plateforme/hooks";

import { BADGE, TON_STATUT_ABONNEMENT } from "./tons";

/**
 * Les cinq dernières souscriptions.
 *
 * **Ce n'est pas la liste des abonnements en plus petit.** Celle-là répond à
 * « qu'est-ce qui arrive à échéance » et se trie par date de fin ; celle-ci
 * répond à « qu'est-ce qui vient d'être signé » et se trie par date de début.
 * Les deux lisent le même cache (`CLES_ADMINISTRATION.clients()`), donc ce
 * bloc ne coûte aucune requête.
 *
 * Le classement venant du domaine (`derniersAbonnements`), le `DataTable` est
 * monté sans tri ni recherche : cinq lignes déjà ordonnées n'ont rien à filtrer,
 * et un en-tête cliquable qui reclasserait « les plus récentes » viderait le
 * bloc de son sens.
 */
const colonne = aideColonnes<ClientPlateforme>();

/** La carte n'a pas de gouttière (`px-0`) : les colonnes de bord la portent. */
const BORD_GAUCHE = "pl-6";
const BORD_DROIT = "pr-6 text-right";

export function DerniersAbonnements({ clients }: { clients: ClientPlateforme[] }) {
  const t = useTranslations("administration");
  const libellePlan = useLibellePlan();

  const lignes = useMemo(() => derniersAbonnements(clients), [clients]);

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor((client) => client.abonnement.referenceTransaction, {
          id: "reference",
          header: t("derniersAbonnements.colonneReference"),
          meta: { largeur: "moyenne", classe: `${BORD_GAUCHE} font-mono text-xs text-neutral-600` },
          cell: ({ getValue }) => <TexteTronque texte={`#${getValue()}`} variante="colonne" />,
        }),
        colonne.accessor("nomCommercial", {
          header: t("derniersAbonnements.colonneClient"),
          meta: { largeur: "principale" },
          cell: ({ row }) => (
            <Link href={`/admin/clients/${row.original.id}`} className="flex w-full min-w-0 flex-col items-start">
              <TexteTronque
                texte={row.original.nomCommercial}
                variante="colonne"
                dansElementInteractif
                className="font-medium text-neutral-900 hover:underline"
              />
              <TexteTronque
                texte={t("clients.villePays", {
                  ville: row.original.ville,
                  pays: nomDePays(row.original.pays),
                })}
                variante="colonne"
                dansElementInteractif
                className="text-xs text-neutral-600"
              />
            </Link>
          ),
        }),
        colonne.accessor((client) => client.abonnement.plan, {
          id: "plan",
          header: t("derniersAbonnements.colonnePlan"),
          meta: { largeur: "moyenne", classe: "text-neutral-700" },
          cell: ({ getValue }) => <TexteTronque texte={libellePlan(getValue())} variante="colonne" />,
        }),
        colonne.accessor((client) => client.abonnement.statut, {
          id: "statut",
          header: t("derniersAbonnements.colonneStatut"),
          meta: { largeur: "statut" },
          cell: ({ getValue }) => (
            <span className={`${BADGE} max-w-full min-w-0 ${TON_STATUT_ABONNEMENT[getValue()]}`}>
              <TexteTronque texte={t(`statutAbonnement.${getValue()}`)} variante="colonne" />
            </span>
          ),
        }),
        colonne.accessor((client) => client.abonnement.montantMensuelCentimes, {
          id: "montant",
          header: t("derniersAbonnements.colonneMontant"),
          meta: { largeur: "montant", classe: "text-right font-medium tabular-nums text-neutral-900" },
          cell: ({ getValue }) => formaterMontant(getValue()),
        }),
        colonne.accessor((client) => client.abonnement.dateDebut, {
          id: "dateDebut",
          header: t("derniersAbonnements.colonneDate"),
          meta: { largeur: "date", classe: `${BORD_DROIT} tabular-nums text-neutral-600` },
          cell: ({ getValue }) => formaterDate(getValue()),
        }),
      ]),
    [t, libellePlan],
  );

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-base">{t("derniersAbonnements.titre")}</CardTitle>
        <CardDescription>{t("derniersAbonnements.sousTitre")}</CardDescription>
        <CardAction>
          <Link
            href="/admin/abonnements"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:underline"
          >
            {t("derniersAbonnements.voirTous")}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </CardAction>
      </CardHeader>

      <CardContent className="px-0">
        <DataTable
          colonnes={colonnes}
          donnees={lignes}
          cleLigne={(client) => client.id}
          messageVide={t("derniersAbonnements.aucun")}
          className="[&_td]:py-2 [&_th]:h-8"
        />
      </CardContent>
    </Card>
  );
}
