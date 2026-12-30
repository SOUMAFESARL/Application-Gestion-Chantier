"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CloudOff, CloudUpload, LoaderCircle, RefreshCw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { lireProfilLocal } from "@/features/auth/api";
import { libellePosteJournal } from "@/features/chantier";
import { synchroniserJournal } from "@/features/chantier/adaptateur";
import { CLE_JOURNAL, clePreparation, cleRapportsProjet } from "@/features/chantier/cles";
import {
  EVENEMENT_SYNC_JOURNAL,
  executerFileSyncJournal,
  listerFileSyncJournal,
  retirerDeFileSyncJournal,
} from "@/features/chantier/stockageHorsLigne";
import type { TacheSyncJournal } from "@/features/chantier/stockageHorsLigne";
import { formaterDate } from "@/lib/format";

function abonnerReseau(rappel: () => void): () => void {
  window.addEventListener("online", rappel);
  window.addEventListener("offline", rappel);
  return () => {
    window.removeEventListener("online", rappel);
    window.removeEventListener("offline", rappel);
  };
}

/**
 * File d'attente hors ligne globale du journal de chantier.
 *
 * Dès le retour d'Internet (ou au chargement de l'espace entreprise), tente
 * d'envoyer automatiquement les rapports et photos enregistrés sans réseau.
 * N'interrompt pas silencieusement en boucle sur un refus métier : bascule
 * la tâche en « À corriger » avec un lien direct vers la saisie concernée.
 */
export function SynchronisationJournalHorsLigne() {
  const t = useTranslations("journal.synchronisation");
  const tUi = useTranslations("uiGenerique");
  const cache = useQueryClient();
  const enLigne = useSyncExternalStore(
    abonnerReseau,
    () => navigator.onLine,
    () => true,
  );
  const utilisateurId = lireProfilLocal()?.id ?? null;

  const [taches, setTaches] = useState<TacheSyncJournal[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [attenteMasqueePour, setAttenteMasqueePour] = useState<number | null>(null);
  const [conflitsMasques, setConflitsMasques] = useState<Record<string, boolean>>({});

  const rafraichirListe = useCallback(async () => {
    const liste = await listerFileSyncJournal(utilisateurId);
    setTaches(liste);
    return liste;
  }, [utilisateurId]);

  const lancerSync = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const courantes = await rafraichirListe();
    if (!courantes.some((item) => item.statut !== "CONFLIT_A_RESOUDRE")) return;

    setEnCours(true);
    try {
      const res = await executerFileSyncJournal(utilisateurId, synchroniserJournal);
      await rafraichirListe();
      if (res.synchronises > 0) {
        toast.success(t("succes", { n: res.synchronises }));
        void cache.invalidateQueries({ queryKey: CLE_JOURNAL });
        for (const item of courantes) {
          void cache.invalidateQueries({ queryKey: cleRapportsProjet(item.projetId) });
          void cache.invalidateQueries({
            queryKey: clePreparation(item.projetId, item.date, item.poste),
          });
        }
      }
      if (res.conflits > 0) {
        toast.error(res.messages[0] ?? t("erreurConflit"));
      }
    } finally {
      setEnCours(false);
    }
  }, [cache, rafraichirListe, t, utilisateurId]);

  useEffect(() => {
    let annule = false;
    void listerFileSyncJournal(utilisateurId).then((liste) => {
      if (annule) return;
      setTaches(liste);
      if (enLigne && liste.some((item) => item.statut !== "CONFLIT_A_RESOUDRE")) {
        void lancerSync();
      }
    });

    const surEvenement = () => void rafraichirListe();
    const surVisibilite = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void lancerSync();
      }
    };
    window.addEventListener(EVENEMENT_SYNC_JOURNAL, surEvenement);
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      annule = true;
      window.removeEventListener(EVENEMENT_SYNC_JOURNAL, surEvenement);
      document.removeEventListener("visibilitychange", surVisibilite);
    };
  }, [enLigne, lancerSync, rafraichirListe, utilisateurId]);

  const enAttente = taches.filter((item) => item.statut !== "CONFLIT_A_RESOUDRE");
  const conflits = taches.filter(
    (item) => item.statut === "CONFLIT_A_RESOUDRE" && !conflitsMasques[item.cle],
  );
  const afficherAttente = enAttente.length > 0 && attenteMasqueePour !== enAttente.length;

  if (!afficherAttente && conflits.length === 0) return null;

  return (
    <section aria-label={t("aria")} className="mb-4 flex flex-col gap-2">
      {afficherAttente && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-avertissement/35 bg-avertissement-fond px-4 py-2.5 text-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            {enCours ? (
              <LoaderCircle className="size-4 shrink-0 animate-spin text-avertissement" aria-hidden="true" />
            ) : enLigne ? (
              <CloudUpload className="size-4 shrink-0 text-avertissement" aria-hidden="true" />
            ) : (
              <CloudOff className="size-4 shrink-0 text-avertissement" aria-hidden="true" />
            )}
            <span className="font-medium text-neutral-900">
              {enCours
                ? t("envoiEnCours", { n: enAttente.length })
                : enLigne
                  ? t("enAttenteEnLigne", { n: enAttente.length })
                  : t("enAttenteHorsLigne", { n: enAttente.length })}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {enLigne && !enCours && (
              <Button type="button" size="sm" variant="outline" onClick={() => void lancerSync()}>
                <RefreshCw aria-hidden="true" />
                {t("synchroniser")}
              </Button>
            )}
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={tUi("fermer")}
              onClick={() => setAttenteMasqueePour(enAttente.length)}
              className="text-avertissement/80 hover:bg-black/5 hover:text-avertissement"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      {conflits.map((tache) => (
        <div
          key={tache.cle}
          className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-erreur/35 bg-erreur-fond px-4 py-2.5 text-sm"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-erreur" aria-hidden="true" />
            <div className="min-w-0">
              <p className="m-0 font-semibold text-erreur">
                {t("conflitTitre", {
                  projet: tache.projetNom,
                  date: formaterDate(tache.date),
                  poste: libellePosteJournal(
                    tache.poste,
                    undefined,
                    (famille) => t(`postes.${famille}`),
                  ),
                })}
              </p>
              {tache.dernierMessage && (
                <p className="m-0 text-xs text-neutral-700">{tache.dernierMessage}</p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button type="button" size="sm" variant="outline" asChild>
              <Link href={`/rapports/saisie/${tache.projetId}?date=${tache.date}&poste=${tache.poste}`}>
                {t("corriger")}
              </Link>
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={t("ignorer")}
              onClick={() => void retirerDeFileSyncJournal(tache.cle)}
              className="text-neutral-600 hover:text-erreur"
            >
              <Trash2 aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={tUi("fermer")}
              onClick={() => setConflitsMasques((prev) => ({ ...prev, [tache.cle]: true }))}
              className="text-erreur/80 hover:bg-black/5 hover:text-erreur"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}
