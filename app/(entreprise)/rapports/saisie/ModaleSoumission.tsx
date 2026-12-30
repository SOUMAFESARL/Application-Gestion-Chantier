"use client";

import { CloudOff, LoaderCircle, Send, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MOTIFS_ARRET } from "@/features/chantier/validations";
import { SEUIL_ALERTE_PRESENCE } from "@/features/chantier";
import type { ResumeSaisie } from "@/features/chantier";
import { formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * La confirmation de soumission : le résumé de ce que le rédacteur certifie.
 * Une fois soumis, le rapport entre dans le circuit de validation.
 */
export function ModaleSoumission({
  resume,
  chantier,
  jour,
  poste,
  enLigne = true,
  ouverte,
  enCours,
  onFermer,
  onConfirmer,
}: {
  resume: ResumeSaisie | null;
  chantier: string;
  jour: string;
  poste?: string;
  enLigne?: boolean;
  ouverte: boolean;
  enCours: boolean;
  onFermer: () => void;
  onConfirmer: () => void;
}) {
  const t = useTranslations("journal.saisie.soumission");
  const tSaisie = useTranslations("journal.saisie");

  const valeurEffectifs = (r: ResumeSaisie): string => {
    const renfort =
      r.manawasEtJournaliers > 0
        ? t("effectifsRenfortNombre", { n: r.manawasEtJournaliers })
        : r.aJournaliersSansNombre
          ? t("effectifsRenfortSansNombre")
          : "";
    if (r.effectifPrevu > 0) {
      const base = t("effectifsValeur", {
        presents: r.effectifNominatifPresent,
        prevus: r.effectifPrevu,
        taux: r.taux ?? 0,
      });
      return renfort ? `${base} ${renfort}` : base;
    }
    if (r.manawasEtJournaliers > 0) {
      return t("effectifsRenfortSeulNombre", { n: r.manawasEtJournaliers });
    }
    return t("effectifsRenfortSeulSansNombre");
  };

  const motifArretLibelle = (motif: string | null): string => {
    const valide = MOTIFS_ARRET.find((item) => item === motif);
    return valide ? tSaisie(`motifsArret.${valide}`) : t("arretDeclare");
  };

  const lignes: { libelle: string; valeur: string; alerte?: boolean }[] = resume
    ? [
        ...(resume.arret
          ? [
              {
                libelle: t("journeeArret"),
                valeur: motifArretLibelle(resume.motifArret),
                alerte: true,
              },
            ]
          : [
              ...(resume.effectifPrevu > 0 ||
              resume.effectifPresent > 0 ||
              resume.aJournaliersSansNombre
                ? [
                    {
                      libelle: t("effectifs"),
                      valeur: valeurEffectifs(resume),
                      alerte:
                        resume.taux !== null && resume.taux < SEUIL_ALERTE_PRESENCE,
                    },
                    ...(resume.heures > 0
                      ? [
                          {
                            libelle: t("heures"),
                            valeur: tSaisie("heures", {
                              valeur: formaterQuantite(resume.heures),
                            }),
                          },
                        ]
                      : []),
                  ]
                : []),
              {
                libelle: t("activites"),
                valeur: t("activitesValeur", {
                  avancees: resume.activitesAvancees,
                  total: resume.activites,
                }),
              },
              ...(resume.avancementLot !== null
                ? [
                    {
                      libelle: t("avancementLot"),
                      valeur: tSaisie("pourcent", { valeur: resume.avancementLot }),
                    },
                  ]
                : []),
            ]),
        {
          libelle: t("equipements"),
          valeur:
            resume.equipementsEnPanne > 0
              ? t("equipementsPannes", {
                  n: resume.equipements,
                  pannes: resume.equipementsEnPanne,
                })
              : String(resume.equipements),
          alerte: resume.equipementsEnPanne > 0,
        },
        { libelle: t("materiaux"), valeur: String(resume.materiaux) },
        { libelle: t("livraisons"), valeur: String(resume.livraisons) },
        ...(resume.besoins > 0
          ? [{ libelle: t("besoins"), valeur: String(resume.besoins) }]
          : []),
        {
          libelle: t("incidents"),
          valeur:
            resume.incidentsGraves > 0
              ? t("incidentsValeur", {
                  n: resume.incidents,
                  graves: resume.incidentsGraves,
                })
              : String(resume.incidents),
          alerte: resume.incidentsGraves > 0,
        },
        {
          libelle: t("blocages"),
          valeur:
            resume.blocagesBloquants > 0
              ? t("blocagesValeur", {
                  n: resume.blocages,
                  bloquants: resume.blocagesBloquants,
                })
              : String(resume.blocages),
          alerte: resume.blocagesBloquants > 0,
        },
        { libelle: t("photos"), valeur: String(resume.photos) },
        ...(resume.piecesJointes > 0
          ? [{ libelle: t("piecesJointes"), valeur: String(resume.piecesJointes) }]
          : []),
        { libelle: t("previsions"), valeur: String(resume.previsions) },
      ]
    : [];

  return (
    <Dialog open={ouverte} onOpenChange={(ouvert) => !ouvert && !enCours && onFermer()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{t("titre")}</DialogTitle>
          <DialogDescription>
            {poste
              ? t("descriptionAvecPoste", { chantier, jour, poste })
              : t("description", { chantier, jour })}
          </DialogDescription>
        </DialogHeader>

        <dl className="m-0 divide-y divide-neutral-100 rounded-cadre border border-neutral-200">
          {lignes.map((ligne) => (
            <div key={ligne.libelle} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <dt className="text-neutral-600">{ligne.libelle}</dt>
              <dd
                className={cn(
                  "m-0 text-right font-semibold tabular-nums",
                  ligne.alerte ? "text-erreur" : "text-neutral-900",
                )}
              >
                {ligne.valeur}
              </dd>
            </div>
          ))}
        </dl>

        <p
          className={cn(
            "m-0 flex items-start gap-2 rounded-cadre px-3 py-2 text-sm",
            enLigne ? "bg-avertissement-fond text-avertissement" : "bg-information-fond text-information",
          )}
        >
          {enLigne ? (
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          {enLigne ? t("immuable") : t("horsLigneInfo")}
        </p>

        <DialogFooter className="grid grid-cols-2 gap-3 sm:flex">
          <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>
            {t("relire")}
          </Button>
          <Button type="button" onClick={onConfirmer} disabled={enCours}>
            {enCours ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
            {enLigne ? t("confirmer") : t("confirmerHorsLigne")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
