"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, CloudOff, FileCheck2, MapPin } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Badge, EtatChargement, EtatErreur, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { lireProfilLocal } from "@/features/auth/api";
import {
  jourDe,
  jourSaisissable,
  libellePosteJournal,
  memesPostesJournal,
  postesJournalConfigures,
  rapportModifiable,
} from "@/features/chantier";
import type { PosteJournal, PreparationSaisie, RapportExistant } from "@/features/chantier";
import { preparerHorsLigne, preparerSaisie } from "@/features/chantier/adaptateur";
import { clePreparation } from "@/features/chantier/cles";
import {
  lirePreparationHorsLigne,
  sauvegarderPreparationHorsLigne,
} from "@/features/chantier/stockageHorsLigne";
import {
  AccesNonAutorise,
  peutRedigerSurProjet,
  projetVisible,
  useDroits,
} from "@/features/habilitations";
import { lireProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";
import { ErreurApi } from "@/lib/api";
import { formaterDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import { FormulaireRapport } from "../FormulaireRapport";

/**
 * Le rapport journalier d'un chantier pour un jour ouvré et un poste, côté rédacteur.
 *
 * Lit le chantier puis la préparation du formulaire ; en cas de perte réseau
 * sur le terrain, bascule sur la copie préparée dans IndexedDB et pré-charge le
 * paquet hors ligne dès que le réseau répond.
 */
export function EcranSaisie({
  projetId,
  date: demandee,
  poste: posteInitial,
}: {
  projetId: string;
  date: string | null;
  poste: PosteJournal | null;
}) {
  const t = useTranslations("journal.saisie");
  const tPostes = useTranslations("journal.saisie.postes");
  const router = useRouter();
  const cache = useQueryClient();
  const { droits } = useDroits();
  const utilisateurId = lireProfilLocal()?.id ?? null;

  const date = demandee ?? jourDe(new Date());
  const posteRequete = posteInitial;
  const posteCleCache = posteInitial ?? "AUTO";
  const [prepHorsLigne, setPrepHorsLigne] = useState<PreparationSaisie | null>(null);
  const [rapportSauve, setRapportSauve] = useState<{ cle: string; rapport: RapportExistant } | null>(
    null,
  );

  const projet = useQuery({ queryKey: cleProjet(projetId), queryFn: () => lireProjet(projetId) });

  const preparation = useQuery({
    queryKey: clePreparation(projetId, date, posteCleCache),
    queryFn: async ({ signal }) => {
      try {
        const res = await preparerSaisie(projetId, date, posteRequete, signal);
        void sauvegarderPreparationHorsLigne(utilisateurId, projetId, date, res.poste, res);
        return res;
      } catch (err) {
        const horsLigne =
          (typeof navigator !== "undefined" && !navigator.onLine) ||
          (err instanceof ErreurApi && err.estTemporaire);
        if (horsLigne) {
          const cacheLocal = await lirePreparationHorsLigne(
            utilisateurId,
            projetId,
            date,
            posteRequete ?? "JOURNEE",
          );
          if (cacheLocal) {
            setPrepHorsLigne(cacheLocal);
            return cacheLocal;
          }
        }
        throw err;
      }
    },
    enabled: projet.isSuccess,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });

  const posteEffectif = preparation.data?.poste ?? prepHorsLigne?.poste ?? posteInitial ?? "JOURNEE";

  // Pré-chargement silencieux du paquet hors ligne (aujourd'hui + demain pour ce poste).
  useEffect(() => {
    if (!preparation.isSuccess || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    let annule = false;
    void preparerHorsLigne(projetId, date, posteEffectif)
      .then((jours) => {
        if (annule) return;
        for (const item of jours) {
          void sauvegarderPreparationHorsLigne(
            utilisateurId,
            projetId,
            item.date,
            item.poste,
            item.preparation,
          );
        }
      })
      .catch(() => {
        // Silencieux : la sauvegarde d'aujourd'hui est déjà écrite ci-dessus.
      });
    return () => {
      annule = true;
    };
  }, [preparation.isSuccess, projetId, date, posteEffectif, utilisateurId]);

  const changerPoste = (prochain: PosteJournal) => {
    if (prochain === posteEffectif) return;
    router.replace(`/rapports/saisie/${projetId}?date=${date}&poste=${prochain}`);
  };

  const donnees = preparation.data ?? prepHorsLigne;

  if (!peutRedigerSurProjet(droits, projetId)) return <AccesNonAutorise />;
  if (projet.isPending || (preparation.isPending && !prepHorsLigne)) return <EtatChargement />;
  if (projet.isError) {
    return <EtatErreur message={t("erreurChargement")} onReessayer={() => void projet.refetch()} />;
  }
  if (!projetVisible(projet.data, droits)) return <AccesNonAutorise />;
  if (preparation.isError && !donnees) {
    const message =
      preparation.error instanceof ErreurApi && preparation.error.message
        ? preparation.error.message
        : t("erreurChargement");
    return <EtatErreur message={message} onReessayer={() => void preparation.refetch()} />;
  }
  if (!donnees) return null;
  const retourListe = `/rapports/saisie?date=${date}&projet=${projetId}`;
  const modeHorsLigne = Boolean(prepHorsLigne && preparation.isError);
  const cleFormulaire = `${projetId}-${date}-${posteEffectif}`;
  const rapportActif =
    rapportSauve?.cle === cleFormulaire ? rapportSauve.rapport : donnees.rapport;
  const donneesAvecRapport: PreparationSaisie =
    rapportActif && rapportActif !== donnees.rapport
      ? { ...donnees, rapport: rapportActif }
      : donnees;
  const haut = (
    <HautSaisie
      preparation={donneesAvecRapport}
      retour={retourListe}
      poste={posteEffectif}
      modeHorsLigne={modeHorsLigne}
    />
  );
  const titre = <TitreSaisie preparation={donnees} date={date} ville={projet.data.ville} />;
  const entete = (
    <header className="flex flex-col gap-3">
      {haut}
      {titre}
    </header>
  );

  const rapport = donnees.rapport;
  const estRejete = rapport?.statut === "REJETE";

  if (!estRejete && !donnees.estJourOuvre && !rapport) {
    return (
      <div className="flex w-full flex-col gap-4">
        {entete}
        <EtatVide
          icone={<CalendarDays className="size-8" aria-hidden="true" />}
          titre={t("jourNonOuvre.titre")}
          description={t("jourNonOuvre.description")}
          action={
            <Button asChild>
              <Link href={`/rapports/saisie?projet=${projetId}`}>{t("jourNonOuvre.action")}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (!estRejete && !jourSaisissable(date, donnees.aujourdhui, donnees.joursSaisissables)) {
    // Un jour qui n'est pas encore arrivé ne se rapporte pas à l'avance.
    if (date > donnees.aujourdhui) {
      return (
        <div className="flex w-full flex-col gap-4">
          {entete}
          <EtatVide
            titre={t("futur.titre")}
            description={t("futur.description", { date: formaterDate(date) })}
            action={
              <Button asChild>
                <Link href={`/rapports/saisie?projet=${projetId}`}>{t("futur.action")}</Link>
              </Button>
            }
          />
        </div>
      );
    }
    // Avant le premier jour du chantier, la raison n'est pas le délai : le serveur n'attend
    // aucun rapport (chantier pas encore commencé, ou enregistré après ce jour).
    const premierJour = donnees.premierJour;
    if (premierJour && date < premierJour) {
      const aVenir = premierJour > donnees.aujourdhui;
      const redigeable = jourSaisissable(premierJour, donnees.aujourdhui, donnees.joursSaisissables);
      return (
        <div className="flex w-full flex-col gap-4">
          {entete}
          <EtatVide
            titre={t(aVenir ? "avantDebut.titreAVenir" : "avantDebut.titre")}
            description={t(aVenir ? "avantDebut.descriptionAVenir" : "avantDebut.description", {
              date: formaterDate(premierJour),
            })}
            action={
              <Button asChild>
                {redigeable ? (
                  <Link href={`/rapports/saisie/${projetId}?date=${premierJour}`}>
                    {t("avantDebut.action", { date: formaterDate(premierJour) })}
                  </Link>
                ) : (
                  <Link href={`/rapports/saisie?projet=${projetId}`}>{t("avantDebut.retour")}</Link>
                )}
              </Button>
            }
          />
        </div>
      );
    }
    const dernierJourOuvre = donnees.joursSaisissables[0] ?? donnees.aujourdhui;
    return (
      <div className="flex w-full flex-col gap-4">
        {entete}
        <EtatVide
          titre={t("horsDelai.titre")}
          description={t("horsDelai.description")}
          action={
            <Button asChild>
              <Link href={`/rapports/saisie/${projetId}?date=${dernierJourOuvre}`}>
                {t("horsDelai.action")}
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (rapport && !rapportModifiable(rapport.statut)) {
    return (
      <div className="flex w-full flex-col gap-4">
        {entete}
        <EtatVide
          icone={<FileCheck2 className="size-8 text-succes" aria-hidden="true" />}
          titre={t("dejaSoumis.titre")}
          description={t("dejaSoumis.description")}
          action={
            <div className="flex flex-col items-center gap-3">
              <Button asChild>
                <Link href={`/rapports/${rapport.id}`}>{t("dejaSoumis.action")}</Link>
              </Button>
              {(() => {
                const autresPostes = postesJournalConfigures(
                  donnees.postesTravail,
                  posteEffectif,
                ).filter(
                  (o) => !memesPostesJournal(o.poste, posteEffectif, donnees.postesTravail),
                );
                if (autresPostes.length === 0) return null;
                return (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {autresPostes.map((autre) => (
                      <Button
                        key={autre.poste}
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => changerPoste(autre.poste)}
                      >
                        {t("dejaSoumis.autrePoste", {
                          poste: libellePosteJournal(
                            autre.poste,
                            autre.libelle,
                            (famille) => tPostes(famille),
                            donnees.postesTravail,
                          ),
                        })}
                      </Button>
                    ))}
                  </div>
                );
              })()}
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="w-full">
      <FormulaireRapport
        key={cleFormulaire}
        preparation={donnees}
        date={date}
        poste={posteEffectif}
        onChangerPoste={changerPoste}
        onBrouillonEnregistre={(rapportMaj) => {
          setRapportSauve({ cle: cleFormulaire, rapport: rapportMaj });
          const majPrep: PreparationSaisie = { ...donnees, rapport: rapportMaj };
          void sauvegarderPreparationHorsLigne(utilisateurId, projetId, date, posteEffectif, majPrep);
          cache.setQueryData<PreparationSaisie>(
            clePreparation(projetId, date, posteCleCache),
            (precedent) => (precedent ? { ...precedent, rapport: rapportMaj } : majPrep),
          );
        }}
        entete={haut}
        titre={titre}
      />
    </div>
  );
}

function HautSaisie({
  preparation,
  retour,
  poste,
  modeHorsLigne,
}: {
  preparation: PreparationSaisie;
  retour: string;
  poste: PosteJournal;
  modeHorsLigne: boolean;
}) {
  const t = useTranslations("journal.saisie");
  const tPostes = useTranslations("journal.saisie.postes");
  const { lots, rapport } = preparation;
  const statut = rapport?.statut === "REJETE" ? "REJETE" : rapport ? "BROUILLON" : "NOUVEAU";
  const posteAffiche = libellePosteJournal(
    poste,
    preparation.posteLibelle,
    (famille) => tPostes(famille),
    preparation.postesTravail,
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button asChild variant="ghost" size="sm" className="-ml-2 shrink-0">
        <Link href={retour}>
          <ArrowLeft aria-hidden="true" />
          {t("retourRapports")}
        </Link>
      </Button>
      <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
        <Badge variante={statut === "REJETE" ? "erreur" : statut === "BROUILLON" ? "avertissement" : "neutre"}>
          {t(`statuts.${statut}`)}
        </Badge>
        {poste !== "JOURNEE" && (
          <Badge variante="information">{posteAffiche}</Badge>
        )}
        {lots.length > 0 && (
          <Badge variante="information" className="hidden sm:inline-flex">
            {t("lotsCouverts", { n: lots.length })}
          </Badge>
        )}
        {modeHorsLigne && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full bg-avertissement-fond px-2.5 py-0.5 text-xs font-medium text-avertissement",
            )}
          >
            <CloudOff className="size-3.5" aria-hidden="true" />
            {t("etat.copieHorsLigne")}
          </span>
        )}
      </div>
    </div>
  );
}

function TitreSaisie({
  preparation,
  date,
  ville,
}: {
  preparation: PreparationSaisie;
  date: string;
  ville: string;
}) {
  const format = useFormatter();
  return (
    <div className="flex flex-col gap-0.5 sm:gap-1">
      <h1 className="m-0 text-lg leading-tight font-semibold text-balance text-neutral-900 sm:text-h3">
        {preparation.projet.nom}
      </h1>
      <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-600 sm:text-sm">
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
          {format.dateTime(new Date(`${date}T00:00:00Z`), {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </span>
        {ville && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            {ville}
          </span>
        )}
      </p>
    </div>
  );
}
