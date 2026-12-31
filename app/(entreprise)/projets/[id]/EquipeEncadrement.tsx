"use client";

import { Mail, MessageCircle, Phone, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui";
import { Button } from "@/components/ui/button";
import {
  initiales,
  lienWhatsApp,
  peutRetirerDuProjet,
} from "@/features/projets/regles";
import type { Intervenant, Projet } from "@/features/projets/types";
import { afficherTelephone } from "@/features/referentiels/telephone";
import { ABSENT } from "@/lib/format";
import { cn } from "@/lib/utils";

import { BLOC } from "../classes";

interface Props {
  projet: Projet;
  profil: { id: string; estDg: boolean; estAdministrateur: boolean } | null;
  /** Désigner ou remplacer le chef de projet — la direction. */
  peutDesigner: boolean;
  onDesignerChefProjet: () => void;
  onRetirerChefProjet: (
    intervenant: Intervenant,
    affectationId: string,
    roleLibelle?: string,
  ) => void;
  embarque?: boolean;
}

/**
 * En-tête de la section équipe du chantier et carte contact du chef de projet.
 *
 * Les autres membres (conducteurs de travaux, chefs de chantier, équipe
 * complémentaire) vivent directement dans le tableau unifié des affectations
 * juste en dessous, afin d'éviter tout doublon de liste et de bouton d'ajout.
 */
export function EquipeEncadrement({
  projet,
  profil,
  peutDesigner,
  onDesignerChefProjet,
  onRetirerChefProjet,
  embarque = false,
}: Props) {
  const t = useTranslations("ficheProjet.encadrement");
  const chef = projet.chefProjet;
  const whatsapp = chef ? lienWhatsApp(chef.lienWhatsApp, chef.telephone) : null;
  const precisionChef = chef ? chef.fonctionEntreprise || chef.roleLibelle || undefined : undefined;
  const peutRetirerChef = Boolean(
    chef &&
      profil &&
      projet.chefProjetModifiable &&
      peutRetirerDuProjet(profil, projet, chef.id) &&
      chef.affectationId,
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        !embarque && cn(BLOC, "p-4 shadow-md sm:p-5"),
      )}
    >
      <header className="flex flex-col gap-1">
        <h2 className="m-0 text-base font-semibold text-balance text-neutral-900">
          {t("titre")}
        </h2>
        <p className="m-0 text-sm text-pretty text-neutral-600">
          {t("sousTitre")}
        </p>
      </header>

      {chef ? (
        <div className="flex flex-col gap-3 rounded-cadre border border-solid border-primary-200 bg-primary-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-base font-semibold text-primary-800"
                aria-hidden="true"
              >
                {initiales(chef.prenom, chef.nom) ?? ABSENT}
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-neutral-900">
                    {chef.nomComplet || chef.email}
                  </span>
                  <Badge variante="primaire">{t("contactPrincipal")}</Badge>
                  {chef.statut === "INVITE" && (
                    <Badge variante="avertissement">{t("invite")}</Badge>
                  )}
                </div>
                {precisionChef && (
                  <span className="truncate text-xs text-neutral-600">
                    {precisionChef}
                  </span>
                )}
              </div>
            </div>

            {(chef.email || chef.telephone) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-700">
                {chef.email && (
                  <a
                    href={`mailto:${chef.email}`}
                    aria-label={t("email", { nom: chef.nomComplet })}
                    className="inline-flex items-center gap-1.5 text-primary-700 no-underline hover:underline"
                  >
                    <Mail size={14} aria-hidden="true" />
                    <span>{chef.email}</span>
                  </a>
                )}
                {chef.telephone && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Phone size={14} aria-hidden="true" />
                    <span>{afficherTelephone(chef.telephone)}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-whatsapp px-3.5 py-2 text-sm font-semibold text-neutral-0 no-underline transition-colors hover:bg-whatsapp-survol max-sm:w-full"
              >
                <MessageCircle size={16} aria-hidden="true" />
                <span>{t("whatsapp")}</span>
              </a>
            )}
            {peutDesigner && projet.chefProjetModifiable && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onDesignerChefProjet}
              >
                {t("changerChefProjet")}
              </Button>
            )}
            {peutRetirerChef && chef.affectationId && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-neutral-600 hover:text-erreur"
                onClick={() =>
                  onRetirerChefProjet(chef, chef.affectationId ?? "", precisionChef)
                }
              >
                {t("retirerBouton")}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variante="primaire">{t("contactPrincipal")}</Badge>
            <span className="text-sm text-neutral-700">{t("aucunChefProjet")}</span>
          </div>
          {peutDesigner ? (
            <Button type="button" size="sm" onClick={onDesignerChefProjet}>
              <UserPlus aria-hidden="true" />
              {t("designerChefProjet")}
            </Button>
          ) : (
            <span className="text-xs text-neutral-600">{t("attenteDirection")}</span>
          )}
        </div>
      )}
    </div>
  );
}
