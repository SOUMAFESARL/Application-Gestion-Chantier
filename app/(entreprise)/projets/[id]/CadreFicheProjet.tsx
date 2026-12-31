"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Ban,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  ClockAlert,
  FileSpreadsheet,
  FileText,
  HardHat,
  Landmark,
  LoaderCircle,
  Pause,
  Pencil,
  PackageCheck,
  Play,
  PowerOff,
  Printer,
  RotateCcw,
  Tag,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ReactNode } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Derive } from "@/features/decoupage/components/CellulesCase";
import { AccesNonAutorise, projetVisible, useDroits } from "@/features/habilitations";
import { lireProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";
import { useGestionProjet } from "@/features/projets/components/GestionProjet";
import { TiroirFicheClientMoa } from "@/features/projets/components/TiroirFicheClientMoa";
import { REFERENTIEL_TYPES_PROJET, useReferentiel } from "@/features/projets/referentiels";
import {
  changementsPossibles,
  PERMISSION_DU_CHANGEMENT,
  peutReprendre,
  peutSuspendre,
  projetModifiable,
} from "@/features/projets/regles";
import type { ChangementStatut } from "@/features/projets/regles";
import type { StatutProjet } from "@/features/projets/types";
import { cn } from "@/lib/utils";

import { BARRE_PROJET, BARRE_PROJET_COLLEE, TON_STATUT } from "../classes";
import { useEstColle } from "../EnteteChantier";
import { useGenerationFicheProjet } from "./GenerationFicheProjet";
import { OngletsProjet } from "./OngletsProjet";

const ICONE_STATUT_PROJET: Record<StatutProjet, ReactNode> = {
  EN_ATTENTE: <Clock className="size-4" aria-hidden="true" />,
  EN_COURS: <HardHat className="size-4" aria-hidden="true" />,
  EN_RETARD: <ClockAlert className="size-4" aria-hidden="true" />,
  CRITIQUE: <AlertTriangle className="size-4" aria-hidden="true" />,
  SUSPENDU: <Pause className="size-4" aria-hidden="true" />,
  RECEPTIONNE: <PackageCheck className="size-4" aria-hidden="true" />,
  TERMINE: <CheckCircle2 className="size-4" aria-hidden="true" />,
  BLOQUE: <Ban className="size-4" aria-hidden="true" />,
  DESACTIVE: <PowerOff className="size-4" aria-hidden="true" />,
  RESILIE: <Ban className="size-4" aria-hidden="true" />,
  ARCHIVE: <Archive className="size-4" aria-hidden="true" />,
};

const ICONE_CHANGEMENT: Record<ChangementStatut, ReactNode> = {
  receptionner: <PackageCheck aria-hidden="true" />,
  archiver: <Archive aria-hidden="true" />,
  desactiver: <PowerOff aria-hidden="true" />,
  resilier: <Ban className="text-erreur" aria-hidden="true" />,
  reactiver: <RotateCcw aria-hidden="true" />,
};

/**
 * Le cadre de la fiche d'un projet, commun à ses onglets (décision P5) : le lien de retour,
 * l'en-tête collant (nom, type, statut, actions du projet), puis la barre d'onglets.
 *
 * Le chargement, l'erreur et le refus d'accès se décident ici, une fois : un onglet ne s'affiche
 * qu'une fois le projet lu et visible, et lit ensuite le même cache (`cleProjet`).
 */
export function CadreFicheProjet({ projetId, children }: { projetId: string; children: ReactNode }) {
  const t = useTranslations("ficheProjet");
  const tProjets = useTranslations("projets");
  const { libelle: libelleType } = useReferentiel(REFERENTIEL_TYPES_PROJET);

  const requete = useQuery({
    queryKey: cleProjet(projetId),
    queryFn: () => lireProjet(projetId),
  });

  /**
   * L'en-tête reste collé sous celui de l'application, comme le sélecteur
   * des écrans de chantier : on sait toujours de quel projet on lit la fiche.
   */
  const [entete, setEntete] = useState<HTMLDivElement | null>(null);
  const colle = useEstColle(entete);
  const pathname = usePathname();
  const estApercuPleinePage = pathname.split("/").filter(Boolean)[2] === "fiche";
  const router = useRouter();
  // Un projet supprimé n'a plus de fiche : on revient au portefeuille.
  const { modifier, basculerSuspension, changerStatut, supprimer, modaux } = useGestionProjet(() =>
    router.replace("/projets"),
  );
  const fichePdf = useGenerationFicheProjet(requete.data);
  const { droits, peutSurProjet } = useDroits();
  const [tiroirMoaOuvert, setTiroirMoaOuvert] = useState(false);

  const retour = (
    <nav>
      <Link
        href="/projets"
        className="inline-flex items-center gap-2 text-sm font-medium text-neutral-600 no-underline transition-colors hover:text-primary-600 hover:underline"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        <span>{t("retourProjets")}</span>
      </Link>
    </nav>
  );

  if (requete.isPending) {
    return (
      <div className="flex flex-col gap-6">
        {retour}
        <EtatChargement />
      </div>
    );
  }

  if (requete.isError) {
    return (
      <div className="flex flex-col gap-6">
        {retour}
        <EtatErreur onReessayer={() => void requete.refetch()} />
      </div>
    );
  }

  const projet = requete.data;

  // Hors direction, un chantier dont on n'est pas n'a pas de fiche à montrer.
  if (!projetVisible(projet, droits)) {
    return (
      <div className="flex flex-col gap-6">
        {retour}
        <AccesNonAutorise />
      </div>
    );
  }

  // Sur la prévisualisation pleine page (/projets/[id]/fiche), l'écran porte sa propre barre
  // d'outils : on évite un double en-tête et la barre d'onglets.
  if (estApercuPleinePage) {
    return <>{children}</>;
  }

  const peutModifierProjet = peutSurProjet("projets.ecrire", projet);
  const peutChangerStatutProjet = peutSurProjet("projets.changer_statut", projet);
  const peutResilierProjet = peutSurProjet("projets.resilier_archiver", projet);
  // Les actes qui changent le statut (réceptionner, archiver…) : ceux qui ont un sens depuis le
  // statut actuel, et que ce compte a le droit de faire.
  const changementsOuverts = changementsPossibles(projet).filter((changement) =>
    peutSurProjet(PERMISSION_DU_CHANGEMENT[changement], projet),
  );
  const aActionsCycleVie =
    (peutChangerStatutProjet && (peutSuspendre(projet) || peutReprendre(projet))) ||
    changementsOuverts.length > 0;
  const compteursOnglets = {
    ...(projet.statistiques?.cases ? { "etudes-dqe": projet.statistiques.cases } : {}),
    ...(projet.syntheseAvenantsDelai?.nombreAvenants
      ? { avenants: projet.syntheseAvenantsDelai.nombreAvenants }
      : {}),
  };

  return (
    <div className="flex w-full flex-col gap-6">
      {retour}

      <div ref={setEntete} className={cn(BARRE_PROJET, colle && BARRE_PROJET_COLLEE)}>
        {/*
         * Sur téléphone, le nom d'un chantier est long : collé à droite, les
         * badges et boutons l'écrasaient sur trois lignes, et la
         * barre collante mangeait la moitié de l'écran. En dessous de `sm`,
         * les actions passent sous le titre, calées à gauche, et le titre
         * descend à `text-xl` (`!` : `.text-h3` est une classe globale hors
         * couche, qu'un utilitaire ne surclasse pas autrement).
         */}
        <EnTetePage
          className={cn(
            "max-sm:flex-col max-sm:gap-3",
            "max-sm:[&_h1]:text-xl!",
            "max-sm:[&_h1]:leading-snug!",
            "max-sm:[&>div:last-child]:justify-start max-sm:[&>div:last-child]:gap-2",
            !colle && "border-0 border-b border-solid border-neutral-200 pb-4",
          )}
          titre={projet.nom}
          description={
            <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {projet.natureProjet && (
                <Badge
                  variante={projet.natureProjet === "PUBLIC" ? "secondaire" : "primaire"}
                  taille="md"
                  icone={
                    projet.natureProjet === "PUBLIC" ? (
                      <Landmark className="size-4" aria-hidden="true" />
                    ) : (
                      <Building2 className="size-4" aria-hidden="true" />
                    )
                  }
                >
                  {tProjets(`natureProjet.${projet.natureProjet}`)}
                </Badge>
              )}
              {projet.typeProjet && (
                <Badge
                  variante="neutre"
                  taille="md"
                  className="text-neutral-800"
                  icone={<Tag className="size-4 text-neutral-600" aria-hidden="true" />}
                >
                  {libelleType(projet.typeProjet)}
                </Badge>
              )}
              <Badge
                variante={TON_STATUT[projet.statut]}
                taille="md"
                className={
                  projet.statut === "CRITIQUE" || projet.statut === "BLOQUE"
                    ? "font-bold"
                    : undefined
                }
                icone={ICONE_STATUT_PROJET[projet.statut]}
              >
                {tProjets(`statut.${projet.statut}`)}
              </Badge>
              {/* « +45 j sur l'origine, dont 30 accordés » (décision P9). */}
              <span className="text-sm">
                <Derive
                  finPrevue={projet.dateFinPrevue}
                  finOrigine={projet.dateFinBaseline}
                  joursAccordes={projet.joursAccordes}
                />
              </span>
            </span>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {peutModifierProjet && projetModifiable(projet) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => modifier(projet)}
                >
                  <Pencil aria-hidden="true" />
                  {t("modifier")}
                </Button>
              )}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" aria-busy={fichePdf.enCours}>
                    {fichePdf.enCours && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                    {t("actions")}
                    <ChevronDown aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="bottom" align="end" className="min-w-56">
                  <DropdownMenuLabel className="text-xs font-semibold text-neutral-600">
                    {t("menuActions.groupeFicheClient")}
                  </DropdownMenuLabel>
                  <DropdownMenuItem onSelect={fichePdf.generer}>
                    <FileText aria-hidden="true" />
                    {t("menuActions.apercuPdf")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={fichePdf.imprimer} disabled={fichePdf.enCours}>
                    <Printer aria-hidden="true" />
                    {t("menuActions.imprimerDirect")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setTiroirMoaOuvert(true)}>
                    <FileSpreadsheet aria-hidden="true" />
                    {t("menuActions.completerMoa")}
                  </DropdownMenuItem>
                  {aActionsCycleVie && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-xs font-semibold text-neutral-600">
                        {t("menuActions.groupeCycleVie")}
                      </DropdownMenuLabel>
                      {peutChangerStatutProjet && peutSuspendre(projet) && (
                        <DropdownMenuItem
                          onSelect={() => basculerSuspension(projet)}
                          className="text-avertissement focus:text-avertissement"
                        >
                          <Pause className="text-avertissement" aria-hidden="true" />
                          {t("suspendre")}
                        </DropdownMenuItem>
                      )}
                      {peutChangerStatutProjet && peutReprendre(projet) && (
                        <DropdownMenuItem
                          onSelect={() => basculerSuspension(projet)}
                          className="text-succes focus:text-succes"
                        >
                          <Play className="text-succes" aria-hidden="true" />
                          {t("reprendre")}
                        </DropdownMenuItem>
                      )}
                      {changementsOuverts.map((changement) => (
                        <DropdownMenuItem
                          key={changement}
                          onSelect={() => changerStatut(projet, changement)}
                          className={
                            changement === "resilier" ? "text-erreur focus:text-erreur" : undefined
                          }
                        >
                          {ICONE_CHANGEMENT[changement]}
                          {t(`changementStatut.${changement}`)}
                        </DropdownMenuItem>
                      ))}
                    </>
                  )}
                  {peutResilierProjet && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => supprimer(projet)}
                        className="text-erreur focus:text-erreur"
                      >
                        <Trash2 className="text-erreur" aria-hidden="true" />
                        {t("supprimer")}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />
      </div>

      {(projet.statut === "CRITIQUE" || projet.statut === "BLOQUE") && (
        <Alert variant="erreur">
          {projet.statut === "BLOQUE" ? (
            <Ban aria-hidden="true" />
          ) : (
            <AlertTriangle aria-hidden="true" />
          )}
          <AlertTitle>{t(`alerteStatut.${projet.statut}.titre`)}</AlertTitle>
          <AlertDescription>{t(`alerteStatut.${projet.statut}.description`)}</AlertDescription>
        </Alert>
      )}

      <OngletsProjet projetId={projet.id} compteurs={compteursOnglets} />

      {children}

      <TiroirFicheClientMoa
        projet={projet}
        ouverte={tiroirMoaOuvert}
        suspendre={fichePdf.ouvert}
        onApercuPdf={fichePdf.generer}
        onFermer={() => setTiroirMoaOuvert(false)}
      />

      {modaux}
      {fichePdf.indicateur}
    </div>
  );
}
