"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  ChevronRight,
  CircleDashed,
  ClipboardList,
  FileCheck2,
  FilePen,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Badge, EtatChargement, EtatErreur, EtatVide } from "@/components/ui";
import type { VarianteBadge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { brouillonsEnCours, jourSaisissable, joursSaisissables, rapportsEnAttente } from "@/features/chantier";
import type { RapportDuJour, StatutRapport } from "@/features/chantier";
import { lireRapportsProjet } from "@/features/chantier/adaptateur";
import { cleRapportsProjet } from "@/features/chantier/cles";
import {
  AccesNonAutorise,
  peutRedigerJournal,
  projetsRedigeables,
  useDroits,
  useProjetsVisibles,
} from "@/features/habilitations";
import type { Projet } from "@/features/projets/types";
import { cn } from "@/lib/utils";

import { CHAMP } from "./elementsSaisie";

type EtatRapport = "A_REDIGER" | StatutRapport;

const TON_ETAT: Record<EtatRapport, VarianteBadge> = {
  A_REDIGER: "erreur",
  BROUILLON: "avertissement",
  REJETE: "erreur",
  SOUMIS: "information",
  VALIDE: "succes",
  APPROUVE: "succes",
};

/** Les rapports en attente affichés d'un coup ; un chantier ancien en a beaucoup. */
const PAR_PAGE = 10;

/**
 * Le point d'entrée du rédacteur : **quels rapports me reste-t-il à rédiger sur ce chantier ?**
 *
 * La saisie est conditionnée par le calendrier ouvré de l'entreprise : sur un jour non ouvré,
 * aucun rapport du jour n'est attendu, mais le rédacteur peut rattraper un jour ouvré récent
 * (`J-1`, `J-2`) ou corriger un rapport rejeté.
 */
export function ChoixRapportSaisie({
  date: demandee,
  projet: projetDemande,
}: {
  date: string | null;
  projet: string | null;
}) {
  const t = useTranslations("journal.saisie");
  const router = useRouter();
  const { droits } = useDroits();
  const [affiches, setAffiches] = useState(PAR_PAGE);

  const projets = useProjetsVisibles();
  const projetsPourSaisie = projetsRedigeables(projets.data ?? [], droits);
  const projet =
    projetsPourSaisie.find((candidat) => candidat.id === projetDemande) ??
    projetsPourSaisie[0] ??
    null;

  const rapports = useQuery({
    queryKey: cleRapportsProjet(projet?.id ?? ""),
    queryFn: ({ signal }) => lireRapportsProjet(projet?.id ?? "", signal),
    enabled: !!projet,
  });

  if (!peutRedigerJournal(droits)) return <AccesNonAutorise />;
  if (projets.isPending) return <EtatChargement />;
  if (projets.isError) return <EtatErreur message={t("erreurChargement")} onReessayer={() => void projets.refetch()} />;
  if (!projet) {
    return (
      <div className="flex w-full max-w-3xl flex-col gap-5">
        <EnTetePage titre={t("choix.titre")} />
        <EtatVide
          icone={<ClipboardList className="size-8" aria-hidden="true" />}
          titre={t("choix.aucunProjet")}
          description={t("choix.aucunProjetDescription")}
        />
      </div>
    );
  }

  const aujourdhui = rapports.data?.aujourdhui ?? null;
  const fenetreServeur = rapports.data?.joursSaisissables;
  const estRejeteDemande = Boolean(
    demandee && rapports.data?.rapports.some((r) => r.date === demandee && r.statut === "REJETE"),
  );
  const jour =
    aujourdhui && demandee && (estRejeteDemande || jourSaisissable(demandee, aujourdhui, fenetreServeur))
      ? demandee
      : aujourdhui;

  const enAttente = aujourdhui
    ? rapportsEnAttente(
        projet.dateDebutReelle ?? projet.dateDebutPrevue,
        aujourdhui,
        rapports.data?.rapports ?? [],
        {
          estJourOuvreAujourdhui: rapports.data?.estJourOuvre,
          joursSaisissables: fenetreServeur,
        },
      )
    : [];
  const autres = enAttente.filter((rapport) => rapport.date !== jour);
  const duJour = rapports.data?.rapports.find((rapport) => rapport.date === jour) ?? null;
  const estJourNonOuvreSansRapport =
    jour !== null && jour === aujourdhui && rapports.data?.estJourOuvre === false && !duJour;

  const naviguer = (changement: { date?: string; projet?: string }) => {
    const parametres = new URLSearchParams();
    const date = changement.date ?? (changement.projet ? null : jour);
    if (date) parametres.set("date", date);
    parametres.set("projet", changement.projet ?? projet.id);
    setAffiches(PAR_PAGE);
    router.replace(`/rapports/saisie?${parametres.toString()}`);
  };
  const lienSaisie = (date: string) => `/rapports/saisie/${projet.id}?date=${date}`;

  return (
    <div className="grid w-full gap-x-6 gap-y-5 xl:grid-cols-[minmax(0,48rem)_minmax(18rem,1fr)] xl:items-start">
      <div className="flex w-full max-w-3xl flex-col gap-5 xl:col-start-1">
        <EnTetePage
          titre={t("choix.titre")}
          description={
            rapports.isSuccess
              ? enAttente.length > 0
                ? t("choix.restants", { n: enAttente.length })
                : t("choix.aJour")
              : undefined
          }
        />

        <div className="grid gap-3 rounded-cadre border border-primary-200 bg-primary-50 p-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="saisie-jour" className="text-sm font-semibold text-primary-800">
              {t("choix.jour")}
            </label>
            <SelecteurDate
              id="saisie-jour"
              valeur={jour ?? ""}
              onChange={(choisi) => choisi && naviguer({ date: choisi })}
              placeholder={t("choix.jourPlaceholder")}
              auPlusTot={aujourdhui ? joursSaisissables(aujourdhui, fenetreServeur).at(-1) : undefined}
              auPlusTard={aujourdhui ?? undefined}
              disabled={!aujourdhui}
              className={CHAMP}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="saisie-projet" className="text-sm font-semibold text-primary-800">
              {t("choix.projet")}
            </label>
            <Select value={projet.id} onValueChange={(choisi) => naviguer({ projet: choisi })}>
              <SelectTrigger id="saisie-projet" className={cn(CHAMP, "w-full bg-card")}>
                <SelectValue placeholder={t("choix.projetPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {projetsPourSaisie.map((candidat) => (
                  <SelectItem key={candidat.id} value={candidat.id}>
                    {t("choix.projetValeur", {
                      reference: candidat.reference,
                      nom: candidat.nom,
                    })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="flex w-full max-w-3xl flex-col gap-5 xl:col-start-1 xl:row-start-2">
        {rapports.isPending ? (
          <EtatChargement />
        ) : rapports.isError || !jour ? (
          <EtatErreur message={t("erreurChargement")} onReessayer={() => void rapports.refetch()} />
        ) : (
          <>
            <section aria-labelledby="rapport-du-jour" className="flex flex-col gap-2">
              <h2 id="rapport-du-jour" className="m-0 text-sm font-semibold text-neutral-700">
                {t("choix.rapportDuJour")}
              </h2>
              {estJourNonOuvreSansRapport ? (
                <div className="flex min-h-16 items-center gap-3 rounded-cadre border border-neutral-200 bg-neutral-50 p-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
                    <CalendarClock className="size-5" aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm font-semibold text-neutral-900">{t("choix.jourNonOuvre")}</span>
                    <span className="text-xs text-neutral-600">{t("choix.jourNonOuvreDetail")}</span>
                  </span>
                </div>
              ) : (
                <LigneRapport
                  projet={projet}
                  date={jour}
                  etat={duJour?.statut ?? "A_REDIGER"}
                  enregistreLe={duJour?.enregistreLe ?? null}
                  lien={
                    duJour && duJour.statut !== "BROUILLON" && duJour.statut !== "REJETE"
                      ? `/rapports/${duJour.id}`
                      : lienSaisie(jour)
                  }
                  enAvant
                />
              )}
            </section>

            <section aria-labelledby="rapports-en-attente" className="flex flex-col gap-2">
              <h2 id="rapports-en-attente" className="m-0 text-sm font-semibold text-neutral-700">
                {t("choix.enAttente", { n: autres.length })}
              </h2>
              {autres.length === 0 ? (
                <p className="m-0 rounded-cadre border border-dashed border-neutral-300 p-4 text-sm text-neutral-500">
                  {t("choix.aucunEnAttente")}
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {autres.slice(0, affiches).map((rapport) => (
                    <li key={rapport.date}>
                      <LigneRapport
                        projet={projet}
                        date={rapport.date}
                        etat={rapport.etat}
                        enregistreLe={rapport.enregistreLe}
                        lien={rapport.redigeable ? lienSaisie(rapport.date) : null}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {autres.length > affiches && (
                <Button
                  type="button"
                  variant="outline"
                  className="self-center"
                  onClick={() => setAffiches((n) => n + PAR_PAGE)}
                >
                  {t("choix.afficherPlus", {
                    n: Math.min(PAR_PAGE, autres.length - affiches),
                  })}
                </Button>
              )}
            </section>
          </>
        )}
      </div>

      <PanneauBrouillons projets={projetsPourSaisie} />
    </div>
  );
}

function PanneauBrouillons({ projets }: { projets: Projet[] }) {
  const t = useTranslations("journal.saisie");
  const requetes = useQueries({
    queries: projets.map((projet) => ({
      queryKey: cleRapportsProjet(projet.id),
      queryFn: ({ signal }: { signal: AbortSignal }) => lireRapportsProjet(projet.id, signal),
    })),
  });

  const enCours = requetes.some((requete) => requete.isPending);
  const enErreur = requetes.some((requete) => requete.isError);
  const brouillons = brouillonsEnCours(
    projets.flatMap((projet, i) => {
      const donnees = requetes[i]?.data;
      return donnees
        ? [
            {
              projet,
              aujourdhui: donnees.aujourdhui,
              joursSaisissables: donnees.joursSaisissables,
              rapports: donnees.rapports,
            },
          ]
        : [];
    }),
  );

  return (
    <aside
      aria-labelledby="mes-brouillons"
      className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-neutral-50 p-4 xl:sticky xl:top-4 xl:col-start-2 xl:row-start-2"
    >
      <h2 id="mes-brouillons" className="m-0 text-sm font-semibold text-neutral-700">
        {t("choix.brouillons.titre", { n: brouillons.length })}
      </h2>

      {enCours && brouillons.length === 0 ? (
        <EtatChargement />
      ) : brouillons.length === 0 ? (
        <p className="m-0 rounded-cadre border border-dashed border-neutral-300 p-4 text-sm text-neutral-500">
          {t("choix.brouillons.aucun")}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {brouillons.map(({ projet, rapport, redigeable }) => (
            <li key={`${projet.id}-${rapport.date}`}>
              <LigneBrouillon projet={projet} rapport={rapport} redigeable={redigeable} />
            </li>
          ))}
        </ul>
      )}
      {enErreur && <p className="m-0 text-xs text-erreur">{t("choix.brouillons.incomplet")}</p>}
    </aside>
  );
}

function LigneBrouillon({
  projet,
  rapport,
  redigeable,
}: {
  projet: Projet;
  rapport: RapportDuJour;
  redigeable: boolean;
}) {
  const t = useTranslations("journal.saisie");
  const format = useFormatter();

  const contenu = (
    <>
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full",
          redigeable ? "bg-primary-50 text-primary-700" : "bg-neutral-100 text-neutral-500",
        )}
      >
        <CircleDashed className="size-4" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-semibold text-neutral-900">{projet.nom}</span>
        <span className="text-xs text-neutral-600">
          {format.dateTime(new Date(`${rapport.date}T00:00:00Z`), {
            weekday: "short",
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          })}
        </span>
        <span className="text-xs text-neutral-500">
          {redigeable
            ? t("choix.enregistreA", {
                heure: format.dateTime(new Date(rapport.enregistreLe), { hour: "2-digit", minute: "2-digit" }),
              })
            : t("choix.horsDelai")}
        </span>
      </span>
      {redigeable && <ChevronRight className="size-4 shrink-0 text-neutral-400" aria-hidden="true" />}
    </>
  );

  const classe = cn("flex items-center gap-3 rounded-cadre border border-neutral-200 bg-card p-3 no-underline");

  return redigeable ? (
    <Link
      href={`/rapports/saisie/${projet.id}?date=${rapport.date}`}
      className={cn(classe, "transition-colors hover:bg-neutral-50")}
    >
      {contenu}
    </Link>
  ) : (
    <div className={cn(classe, "opacity-80")}>{contenu}</div>
  );
}

function LigneRapport({
  projet,
  date,
  etat,
  enregistreLe,
  lien,
  enAvant = false,
}: {
  projet: Projet;
  date: string;
  etat: EtatRapport;
  enregistreLe: string | null;
  lien: string | null;
  enAvant?: boolean;
}) {
  const t = useTranslations("journal.saisie");
  const format = useFormatter();
  const fini = etat === "SOUMIS" || etat === "VALIDE" || etat === "APPROUVE";
  const horsDelai = lien === null;
  const Icone = horsDelai ? CalendarClock : fini ? FileCheck2 : etat === "REJETE" ? Undo2 : FilePen;
  const jour = format.dateTime(new Date(`${date}T00:00:00Z`), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const contenu = (
    <>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          horsDelai
            ? "bg-neutral-100 text-neutral-500"
            : fini
              ? "bg-succes-fond text-succes"
              : etat === "REJETE"
                ? "bg-erreur-fond text-erreur"
                : "bg-primary-50 text-primary-700",
        )}
      >
        <Icone className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-semibold text-neutral-900">{projet.nom}</span>
        <span className="text-xs text-neutral-600">{t("choix.prevuLe", { jour })}</span>
        <span className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
          {horsDelai ? (
            <Badge variante="neutre">{t("choix.horsDelai")}</Badge>
          ) : (
            <Badge variante={TON_ETAT[etat]}>{t(`etatsLot.${etat}`)}</Badge>
          )}
          {!horsDelai && etat === "BROUILLON" && enregistreLe && (
            <span>
              {t("choix.enregistreA", {
                heure: format.dateTime(new Date(enregistreLe), { hour: "2-digit", minute: "2-digit" }),
              })}
            </span>
          )}
          {horsDelai && <span>{t("choix.horsDelaiDetail")}</span>}
        </span>
      </span>
      {!horsDelai && <ChevronRight className="size-5 shrink-0 text-neutral-400" aria-hidden="true" />}
    </>
  );

  const classe = cn(
    "flex min-h-16 items-center gap-3 rounded-cadre border bg-card p-3 no-underline",
    enAvant ? "border-primary-300" : etat === "REJETE" && !horsDelai ? "border-erreur" : "border-neutral-200",
  );

  return lien ? (
    <Link href={lien} className={cn(classe, "transition-colors hover:bg-neutral-50")}>
      {contenu}
    </Link>
  ) : (
    <div className={cn(classe, "opacity-80")}>{contenu}</div>
  );
}
