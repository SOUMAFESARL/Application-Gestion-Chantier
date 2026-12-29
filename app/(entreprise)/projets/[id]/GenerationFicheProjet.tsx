"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { listerAvenants } from "@/features/avenants/adaptateur";
import { cleAvenants } from "@/features/avenants/cles";
import { indicateursJournalProjet } from "@/features/chantier";
import { lireJournal } from "@/features/chantier/adaptateur";
import { CLE_JOURNAL } from "@/features/chantier/cles";
import { lireEntreprise } from "@/features/configuration/api";
import { lireArbre } from "@/features/decoupage/adaptateur";
import { cleArbre } from "@/features/decoupage/cles";
import { lireDocumentsOuNull } from "@/features/documents/adaptateur";
import { useDroits } from "@/features/habilitations";
import { listerEquipes, listerLots } from "@/features/projets/adaptateur";
import { cleEquipes, cleLots } from "@/features/projets/cles";
import { REFERENTIEL_TYPES_PROJET, useReferentiel } from "@/features/projets/referentiels";
import type { Projet } from "@/features/projets/types";
import {
  chargerImagePdf,
  genererDocumentPdf,
  imprimerBlobPdf,
} from "@/lib/export/documentPdf";
import {
  declencherTelechargementDocument,
  MIME_PDF,
} from "@/lib/format/apercuDocument";

import { contenuFicheProjet, lotsDepuisArbre } from "./contenuFichePdf";

/** Une lecture qui échoue donne `null` : la fiche sort quand même, et le dit. */
async function ouNull<T>(promesse: Promise<T>): Promise<T | null> {
  try {
    return await promesse;
  } catch {
    return null;
  }
}

/**
 * Aperçu plein écran et impression de la fiche client officielle d'un projet :
 * utilise directement la visionneuse canonique (`VisionneuseDocumentModal`,
 * modèle Documents → Détail & Versions) sans quitter la page courante.
 */
export function useGenerationFicheProjet(projet: Projet | undefined) {
  const t = useTranslations("ficheProjet.pdf");
  const tProjets = useTranslations("projets");
  const { voitMontants } = useDroits();
  const { libelle: libelleType } = useReferentiel(REFERENTIEL_TYPES_PROJET);
  const client = useQueryClient();

  const [apercuCible, setApercuCible] = useState<CibleApercuDocument | null>(null);
  const compteurRef = useRef(0);
  const cachePdfRef = useRef<{ cle: string; blob: Blob; nomFichier: string } | null>(null);

  const construirePdf = useCallback(
    async (cible: Projet): Promise<{ blob: Blob; nomFichier: string }> => {
      const maintenant = new Date();
      const note = cible.informationsComplementaires?.note_cp ?? "";
      const [lotsApi, arbre, avenants, equipes, journal, entreprise, documents] = await Promise.all([
        client
          .fetchQuery({
            queryKey: cleLots(cible.id),
            queryFn: ({ signal }) => listerLots(cible.id, signal),
          })
          .catch(() => []),
        ouNull(
          client.fetchQuery({
            queryKey: cleArbre(cible.id),
            queryFn: ({ signal }) => lireArbre(cible.id, signal),
          }),
        ),
        ouNull(
          client.fetchQuery({
            queryKey: cleAvenants(cible.id),
            queryFn: ({ signal }) => listerAvenants(cible.id, signal),
          }),
        ),
        ouNull(
          client.fetchQuery({
            queryKey: cleEquipes(cible.id),
            queryFn: ({ signal }) => listerEquipes(cible.id, signal),
          }),
        ),
        ouNull(
          client.fetchQuery({
            queryKey: CLE_JOURNAL,
            queryFn: ({ signal }) => lireJournal(signal),
          }),
        ),
        ouNull(lireEntreprise()),
        lireDocumentsOuNull(),
      ]);
      const lots =
        lotsApi.length > 0
          ? lotsApi
          : arbre && arbre.cases.length > 0
            ? lotsDepuisArbre(cible.id, arbre.cases)
            : [];
      const logo = await chargerImagePdf(entreprise?.logo_original ?? entreprise?.logo);

      const contenu = contenuFicheProjet((cle, valeurs) => t(cle, valeurs), {
        projet: cible,
        lots,
        avenants,
        equipes,
        journal: journal
          ? indicateursJournalProjet(journal.entrees, cible.id, journal.aujourdhui)
          : null,
        entreprise,
        logo,
        documents,
        note,
        marque: entreprise?.nom_commercial || entreprise?.raison_sociale || "",
        libelles: {
          natureProjet: (nature) => tProjets(`natureProjet.${nature}`),
          typeProjet: (type) => libelleType(type),
          statutProjet: (statut) => tProjets(`statut.${statut}`),
          typeBordereau: (type) => tProjets(`tiroirCreation.typeBordereau.${type}`),
          statutActivite: (statut) => tProjets(`lotsActivites.statutActivite.${statut}`),
          fonctionAutreMembre: (fonction) =>
            tProjets(`encadrement.fonctionAutreMembre.${fonction}`),
        },
        maintenant,
        voitMontants,
      });
      const blob = await genererDocumentPdf(contenu);
      return { blob, nomFichier: contenu.nomFichier };
    },
    [client, libelleType, t, tProjets, voitMontants],
  );

  const impressionDirecte = useMutation({
    mutationFn: async (cible: Projet) => {
      const { blob } = await construirePdf(cible);
      await imprimerBlobPdf(blob);
    },
    onError: () => {
      toast.error(t("generation.erreur"));
    },
  });

  const generer = useCallback(() => {
    if (!projet) return;
    compteurRef.current += 1;
    const cle = `fiche-projet:${projet.id}:${compteurRef.current}`;
    const nomFichierFallback = `fiche-projet-${projet.reference || projet.id}.pdf`;
    setApercuCible({
      id: cle,
      nom: projet.reference
        ? `${t("generation.titreApercu")} — ${projet.reference}`
        : t("generation.titreApercu"),
      nomFichier: nomFichierFallback,
      mimeType: MIME_PDF,
      chargerApercu: async () => {
        const resultat = await construirePdf(projet);
        cachePdfRef.current = { cle, ...resultat };
        return resultat.blob;
      },
      onTelecharger: async () => {
        const enCache = cachePdfRef.current?.cle === cle ? cachePdfRef.current : null;
        const resultat = enCache ?? (await construirePdf(projet));
        declencherTelechargementDocument(resultat.blob, resultat.nomFichier);
      },
      autoriserImpression: true,
    });
  }, [construirePdf, projet, t]);

  const imprimer = useCallback(() => {
    if (projet && !impressionDirecte.isPending) {
      impressionDirecte.mutate(projet);
    }
  }, [impressionDirecte, projet]);

  const indicateur = (
    <VisionneuseDocumentModal
      cible={apercuCible}
      onFermer={() => setApercuCible(null)}
    />
  );

  return {
    generer,
    imprimer,
    enCours: impressionDirecte.isPending,
    ouvert: apercuCible !== null,
    indicateur,
  };
}
