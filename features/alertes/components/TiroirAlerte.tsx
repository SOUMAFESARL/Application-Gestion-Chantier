"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ArrowUpRight, CircleCheck, CircleX } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { cloturerAlerte, ignorerAlerte, prendreEnChargeAlerte } from "@/features/alertes/adaptateur";
import type { AlerteRetard } from "@/features/alertes/types";
import {
  COMMENTAIRE_CLOTURE_MIN,
  schemaClotureAlerte,
  type SaisieClotureAlerte,
} from "@/features/alertes/validations";
import { ErreurApi } from "@/lib/api";
import {
  ABSENT,
  formaterDate,
  formaterDateHeure,
  formaterEcartAvancement,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import { BadgeEtatAlerte, BadgeNiveauAlerte } from "./BadgesAlerte";

const FORM_CLOTURE_ID = "form-cloture-alerte-inline";

interface Props {
  /** `null` : le tiroir est fermé. */
  alerte: AlerteRetard | null;
  onFermer: () => void;
  /** Le geste est proposé ou non : la règle est décidée par l'écran, dans `regles.ts`. */
  peutCloturer: boolean;
  onCloturee: (alerte: AlerteRetard) => void;
}

/** Un titre de section du détail. */
function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-neutral-900">{titre}</h3>
      {children}
    </section>
  );
}

/** Une ligne « libellé : valeur » du détail. */
function Ligne({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <dt className="text-neutral-600">{libelle}</dt>
      <dd className="m-0 text-right font-medium text-neutral-900">{children}</dd>
    </div>
  );
}

/**
 * Le détail d'une alerte de retard avec clôture intégrée dans le même tiroir (zéro fenêtre empilée)
 * et lien direct vers l'avancement du lot concerné.
 */
export function TiroirAlerte({ alerte, onFermer, peutCloturer, onCloturee }: Props) {
  if (!alerte) {
    return (
      <TiroirFormulaire
        ouverte={false}
        onFermer={onFermer}
        taille="md"
        titre=""
        afficherValidation={false}
      >
        {null}
      </TiroirFormulaire>
    );
  }
  return (
    <ContenuTiroirAlerte
      key={alerte.id}
      alerte={alerte}
      onFermer={onFermer}
      peutCloturer={peutCloturer}
      onCloturee={onCloturee}
    />
  );
}

function ContenuTiroirAlerte({
  alerte,
  onFermer,
  peutCloturer,
  onCloturee,
}: {
  alerte: AlerteRetard;
  onFermer: () => void;
  peutCloturer: boolean;
  onCloturee: (alerte: AlerteRetard) => void;
}) {
  const t = useTranslations("alertes.detail");
  const tCloture = useTranslations("alertes.cloture");
  const [enCloture, setEnCloture] = useState(false);
  const [modeIgnorer, setModeIgnorer] = useState(false);

  const form = useForm<SaisieClotureAlerte>({
    resolver: zodResolver(schemaClotureAlerte),
    defaultValues: { commentaire: "" },
    mode: "onTouched",
  });

  const mutation = useMutation({
    mutationFn: (saisie: SaisieClotureAlerte) =>
      modeIgnorer
        ? ignorerAlerte(alerte.id, saisie.commentaire)
        : cloturerAlerte(alerte.id, saisie.commentaire),
    onSuccess: (cloturee) => {
      toast.success(modeIgnorer ? tCloture("succesIgnorer") : tCloture("succes"));
      setEnCloture(false);
      setModeIgnorer(false);
      onCloturee(cloturee);
    },
    onError: (erreur) => {
      const champ =
        erreur instanceof ErreurApi ? erreur.erreursParChamp.commentaire_resolution : null;
      if (champ) form.setError("commentaire", { message: champ });
    },
  });

  const mutationEnCours = useMutation({
    mutationFn: () => prendreEnChargeAlerte(alerte.id),
    onSuccess: (maj) => {
      toast.success(tCloture("succesEnCours"));
      onCloturee(maj);
    },
    onError: (erreur) => {
      toast.error(erreur instanceof ErreurApi ? erreur.message : tCloture("erreurAction"));
    },
  });

  const commentaire = useWatch({ control: form.control, name: "commentaire" }) ?? "";
  const longueur = commentaire.trim().length;
  const erreur = mutation.error;

  const urlAvancement = alerte.lot
    ? `/projets/${alerte.projet.id}/avancement?lot=${encodeURIComponent(alerte.lot.id)}`
    : `/projets/${alerte.projet.id}/avancement`;

  const ecartSigne =
    alerte.deltaPts === null
      ? null
      : alerte.deltaPts > 0
        ? -alerte.deltaPts
        : alerte.deltaPts;

  const corps = (
    <>
      <Section titre={t("sectionAlerte")}>
        <dl className="m-0 flex flex-col gap-2">
          <Ligne libelle={t("projet")}>
            <Link
              href={`/projets/${alerte.projet.id}`}
              className="text-primary-600 no-underline hover:underline"
            >
              {t("projetValeur", {
                reference: alerte.projet.reference,
                nom: alerte.projet.nom,
              })}
            </Link>
          </Ligne>
          <Ligne libelle={t("lot")}>
            {alerte.lot
              ? t("lotValeur", { code: alerte.lot.code, libelle: alerte.lot.libelle })
              : t("lotProjet")}
          </Ligne>
          <Ligne libelle={t("retard")}>
            {ecartSigne === null ? (
              ABSENT
            ) : (
              <span className={cn(ecartSigne < 0 && "font-semibold text-erreur", "tabular-nums")}>
                {formaterEcartAvancement(ecartSigne, { signe: true })}
              </span>
            )}
          </Ligne>
          <Ligne libelle={t("dateDetection")}>{formaterDate(alerte.dateDetection)}</Ligne>
          <Ligne libelle={t("indiceSante")}>
            {alerte.indiceSante === null
              ? ABSENT
              : t("santeSur100", { indice: alerte.indiceSante })}
          </Ligne>
          <Ligne libelle={t("etat")}>
            <BadgeEtatAlerte statut={alerte.statut} />
          </Ligne>
        </dl>
      </Section>

      <Section titre={t("sectionCauses")}>
        <dl className="m-0 flex flex-col gap-2">
          <Ligne libelle={t("absences")}>{alerte.causes.absences}</Ligne>
          <Ligne libelle={t("incidents")}>{alerte.causes.incidents}</Ligne>
        </dl>
        <div className="flex flex-col gap-1">
          <p className="m-0 text-sm text-neutral-600">{t("blocagesOuverts")}</p>
          {alerte.causes.blocagesOuverts.length === 0 ? (
            <p className="m-0 text-sm text-neutral-500 italic">{t("aucunBlocage")}</p>
          ) : (
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm text-neutral-900">
              {alerte.causes.blocagesOuverts.map((blocage, rang) => (
                <li key={`${rang}-${blocage}`}>{blocage}</li>
              ))}
            </ul>
          )}
        </div>
      </Section>

      <Section titre={t("sectionActions")}>
        {alerte.actionsRecommandees.length === 0 ? (
          <p className="m-0 text-sm text-neutral-500 italic">{t("aucuneAction")}</p>
        ) : (
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm text-neutral-900">
            {alerte.actionsRecommandees.map((action) => (
              <li key={action}>{action}</li>
            ))}
          </ul>
        )}
      </Section>

      {alerte.commentaireResolution && (
        <Section titre={t("sectionResolution")}>
          <p className="m-0 flex items-center gap-2 text-sm text-neutral-600">
            <CircleCheck size={16} className="shrink-0 text-succes" aria-hidden="true" />
            {alerte.resoluePar
              ? t("resoluePar", {
                  nom: alerte.resoluePar,
                  date: formaterDateHeure(alerte.resolueLe),
                })
              : t("resolueLe", { date: formaterDateHeure(alerte.resolueLe) })}
          </p>
          <p className="m-0 rounded-cadre border border-neutral-200 bg-neutral-50 p-3 text-sm whitespace-pre-line text-neutral-800">
            {alerte.commentaireResolution}
          </p>
        </Section>
      )}

      {enCloture && peutCloturer && (
        <div className="flex flex-col gap-3 rounded-cadre border border-primary-200 bg-primary-50/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="m-0 text-sm font-semibold text-neutral-900">{tCloture("titre")}</h4>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={mutation.isPending}
              onClick={() => {
                setEnCloture(false);
                form.reset({ commentaire: "" });
              }}
            >
              {t("retourDetail")}
            </Button>
          </div>
          {erreur && (
            <Alert variant="erreur">
              <CircleX />
              <AlertDescription>
                {erreur instanceof ErreurApi && erreur.message
                  ? erreur.message
                  : tCloture("erreurGenerique")}
              </AlertDescription>
            </Alert>
          )}
          <FormField
            control={form.control}
            name="commentaire"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel>{tCloture("commentaire")}</FormLabel>
                  <span
                    className={cn(
                      "text-xs",
                      longueur >= COMMENTAIRE_CLOTURE_MIN
                        ? "text-neutral-500"
                        : "font-medium text-avertissement",
                    )}
                  >
                    {tCloture("compteur", { actuel: longueur, min: COMMENTAIRE_CLOTURE_MIN })}
                  </span>
                </div>
                <FormControl>
                  <Textarea
                    {...field}
                    rows={3}
                    placeholder={tCloture("commentairePlaceholder")}
                    disabled={mutation.isPending}
                  />
                </FormControl>
                <FormDescription>{tCloture("commentaireAide")}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}
    </>
  );

  return (
    <Form {...form}>
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        modifie={enCloture && longueur > 0}
        taille="md"
        titre={
          <>
            <span>
              {alerte.lot
                ? t("titreLot", { code: alerte.lot.code })
                : t("titreProjet")}
            </span>
            <BadgeNiveauAlerte niveau={alerte.niveau} />
          </>
        }
        description={t("sousTitre", {
          reference: alerte.projet.reference,
          nom: alerte.projet.nom,
        })}
        formId={enCloture ? FORM_CLOTURE_ID : undefined}
        onSubmit={enCloture ? form.handleSubmit((saisie) => mutation.mutate(saisie)) : undefined}
        afficherValidation={peutCloturer}
        libelleValider={
          enCloture
            ? modeIgnorer
              ? tCloture("confirmerIgnorer")
              : tCloture("confirmer")
            : t("cloturer")
        }
        onValider={
          !enCloture && peutCloturer
            ? () => {
                setModeIgnorer(false);
                setEnCloture(true);
              }
            : undefined
        }
        enCours={mutation.isPending || mutationEnCours.isPending}
        desactiverValidation={
          enCloture && (mutation.isPending || longueur < COMMENTAIRE_CLOTURE_MIN)
        }
        piedSupplementaire={
          <div className="flex flex-wrap items-center gap-2 sm:mr-auto">
            <Button type="button" variant="outline" asChild>
              <Link href={urlAvancement}>
                <span>{t("actionAvancement")}</span>
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
            {peutCloturer && !enCloture && alerte.statut === "OUVERTE" && (
              <Button
                type="button"
                variant="outline"
                disabled={mutationEnCours.isPending}
                onClick={() => mutationEnCours.mutate()}
              >
                {tCloture("prendreEnCharge")}
              </Button>
            )}
            {peutCloturer &&
              !enCloture &&
              (alerte.statut === "OUVERTE" || alerte.statut === "EN_COURS") && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setModeIgnorer(true);
                    setEnCloture(true);
                  }}
                >
                  {tCloture("ignorer")}
                </Button>
              )}
          </div>
        }
        classeCorps="gap-6"
      >
        {corps}
      </TiroirFormulaire>
    </Form>
  );
}
