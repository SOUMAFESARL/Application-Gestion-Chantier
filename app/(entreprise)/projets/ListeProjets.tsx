"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  Ban,
  Building2,
  CheckCheck,
  CheckCircle2,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  ClockAlert,
  Eye,
  FileText,
  HardHat,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import {
  Badge,
  EtatChargement,
  EtatErreur,
  EtatVide,
  GroupeActionsTableau,
  IconeStatutTableau,
  TexteTronque,
} from "@/components/ui";
import type { ActionMenuTableau } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { lireProfilLocal, obtenirProfilMoi } from "@/features/auth/api";
import { useDroits, useProjetsVisibles } from "@/features/habilitations";
import { useGestionProjet } from "@/features/projets/components/GestionProjet";
import { TiroirCreationProjet } from "@/features/projets/components/TiroirCreationProjet";
import {
  chefsDeProjet,
  COLONNES_EXPORT_PROJETS,
  compterParStatut,
  criteresActifs,
  CRITERES_VIDES,
  echeanceDepassee,
  estProjetEnRetard,
  filtrerProjets,
  largeurJauge,
  NATURES_PROJET,
  niveauAvancement,
  nomAbrege,
  peutExporterRapportPortefeuille,
  peutReprendre,
  peutSuspendre,
  projetModifiable,
  statutsPresents,
  valeursExportProjet,
} from "@/features/projets/regles";
import { REFERENTIEL_TYPES_PROJET, useReferentiel } from "@/features/projets/referentiels";
import type {
  CriteresProjets,
  FiltreStatutProjet,
  NiveauAvancement,
} from "@/features/projets/regles";
import type { NatureProjet, Projet, StatutProjet } from "@/features/projets/types";
import {
  ABSENT,
  couleurIndiceSante,
  formaterDate,
  formaterMontant,
  formaterMontantCourt,
  formaterPourcentage,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import { useGenerationDocumentPdf } from "../rapports/GenerationDocumentPdf";
import { TON_SANTE, TON_STATUT } from "./classes";
import { contenuPortefeuille } from "./contenuPortefeuillePdf";

/**
 * La liste des chantiers de l'entreprise.
 *
 * Le tableau est le `TableauListe` commun — recherche, filtres, cases à cocher
 * et pagination — et non le `Tableau` du tableau de bord : celui-ci montre les
 * chantiers *actifs* du jour, en pleine largeur et sans pagination ; celui-là
 * est le portefeuille complet, qui dépasse l'écran dès la première année
 * d'exploitation. Cet écran a servi de modèle au gabarit : toutes les listes
 * de la plateforme, back-office compris, en reprennent désormais l'allure.
 *
 * **Aucun calcul ici.** Le niveau d'avancement, l'échéance dépassée et le nom
 * abrégé du chef de projet viennent de `features/projets/regles` ; la couleur
 * de l'indice de santé, de `lib/format`. Ce sont les mêmes seuils que la fiche
 * projet et le tableau de bord, et une copie locale finirait par ne plus dire
 * la même chose qu'eux.
 *
 * La création passe par le **même tiroir que le tableau de bord**
 * (`features/projets/components`). Il en a été sorti le jour où deux écrans
 * l'ont ouvert : un formulaire recopié est un formulaire dont les deux
 * exemplaires n'exigent bientôt plus les mêmes champs.
 *
 * **Le filtrage n'est pas dans ce fichier non plus.** `filtrerProjets` vit
 * dans `regles.ts` : chercher un chantier par sa référence, son client ou sa
 * ville est une question du domaine, et le rapport de portefeuille la posera
 * dans les mêmes termes. Le composant ne garde que l'état des trois
 * contrôles.
 */

/** La clé de cache est partagée : un autre écran qui liste les chantiers lira celui-ci. */
const CLE_LISTE_PROJETS = ["projets", "liste"] as const;

/** Le ton du chiffre d'avancement réel. */
const TON_AVANCEMENT: Record<NiveauAvancement, string> = {
  conforme: "text-succes",
  retard: "text-avertissement",
  critique: "text-erreur",
};

const ICONE_STATUT_PROJET: Record<StatutProjet, LucideIcon> = {
  EN_ATTENTE: Clock,
  EN_COURS: Play,
  EN_RETARD: TriangleAlert,
  CRITIQUE: CircleAlert,
  SUSPENDU: Pause,
  RECEPTIONNE: CheckCheck,
  TERMINE: CircleCheck,
  BLOQUE: Ban,
  DESACTIVE: CircleDashed,
  RESILIE: CircleX,
  ARCHIVE: Archive,
};

const colonne = aideColonnes<Projet>();

export function ListeProjets() {
  const t = useTranslations("projets");
  const tRapport = useTranslations("projets.rapportPortefeuille");
  const { libelle: libelleType } = useReferentiel(REFERENTIEL_TYPES_PROJET);
  const clientRequetes = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const statutUrl = (searchParams.get("statut") ?? "") as FiltreStatutProjet;
  const typeUrl = searchParams.get("type") ?? "";
  const natureUrl = (searchParams.get("nature") ?? "") as NatureProjet | "";
  const chefUrl = searchParams.get("chef") ?? "";
  const qUrl = searchParams.get("q") ?? "";
  const cleUrl = `${statutUrl}|${typeUrl}|${natureUrl}|${chefUrl}|${qUrl}`;
  const [tiroirOuvert, setTiroirOuvert] = useState(false);
  const [saisieLocale, setSaisieLocale] = useState<{
    cleUrl: string;
    valeur: CriteresProjets;
  }>(() => ({
    cleUrl,
    valeur: {
      ...CRITERES_VIDES,
      statut: statutUrl,
      typeProjet: typeUrl,
      natureProjet: natureUrl,
      chefProjetId: chefUrl,
      recherche: qUrl,
    },
  }));

  const criteres: CriteresProjets = useMemo(
    () =>
      saisieLocale.cleUrl === cleUrl
        ? saisieLocale.valeur
        : {
            ...CRITERES_VIDES,
            statut: statutUrl,
            typeProjet: typeUrl,
            natureProjet: natureUrl,
            chefProjetId: chefUrl,
            recherche: qUrl,
          },
    [saisieLocale, cleUrl, statutUrl, typeUrl, natureUrl, chefUrl, qUrl],
  );

  const setCriteres = useCallback(
    (suivants: CriteresProjets) => {
      const params = new URLSearchParams();
      if (suivants.statut) params.set("statut", suivants.statut);
      if (suivants.typeProjet) params.set("type", suivants.typeProjet);
      if (suivants.natureProjet) params.set("nature", suivants.natureProjet);
      if (suivants.chefProjetId) params.set("chef", suivants.chefProjetId);
      if (suivants.recherche.trim()) params.set("q", suivants.recherche.trim());
      const nouvelleCle = `${suivants.statut}|${suivants.typeProjet ?? ""}|${suivants.natureProjet ?? ""}|${suivants.chefProjetId}|${suivants.recherche.trim()}`;
      setSaisieLocale({ cleUrl: nouvelleCle, valeur: suivants });
      const chaine = params.toString();
      router.replace(chaine ? `/projets?${chaine}` : "/projets", { scroll: false });
    },
    [router],
  );
  const { modifier, basculerSuspension, supprimer, modaux } = useGestionProjet();

  // Hors direction, seulement ses chantiers ; les gestes selon les accès du module.
  const requete = useProjetsVisibles();
  const { droits, peutCode, peutSurProjet, voitMontants } = useDroits();
  const peutCreer = peutCode("projets.creer");

  // Le profil dit si l'on est DO ; le chef de projet se lit sur les chantiers.
  const requeteProfil = useQuery({ queryKey: ["profil-moi"], queryFn: obtenirProfilMoi });
  const profil = useMemo(() => requeteProfil.data ?? lireProfilLocal(), [requeteProfil.data]);

  // Le repli tient dans un `useMemo` : un `?? []` rend un tableau neuf à
  // chaque rendu, donc recalcule les trois dérivations qui en dépendent.
  const projets = useMemo(() => requete.data ?? [], [requete.data]);

  const projetsFiltres = useMemo(() => filtrerProjets(projets, criteres), [projets, criteres]);
  const statutsOptions = useMemo(() => {
    const presents = statutsPresents(projets);
    const ajouts: Exclude<FiltreStatutProjet, "">[] = [
      "ACTIFS",
      "CRITIQUES",
      "EN_RETARD",
      "EN_COURS",
      "CLOS",
    ];
    return Array.from(new Set<Exclude<FiltreStatutProjet, "">>([...ajouts, ...presents]));
  }, [projets]);
  const typeFiltre = criteres.typeProjet;
  const typesPresents = useMemo(() => {
    const vus = new Map<string, string>();
    let sansType = false;
    for (const p of projets) {
      if (p.typeProjet) {
        vus.set(p.typeProjet, libelleType(p.typeProjet));
      } else {
        sansType = true;
      }
    }
    const options = Array.from(vus.entries()).map(([valeur, libelle]) => ({ valeur, libelle }));
    if (sansType || typeFiltre === "NON_CATEGORISE") {
      options.push({ valeur: "NON_CATEGORISE", libelle: t("filtreTypeNonCategorise") });
    }
    return options;
  }, [projets, libelleType, typeFiltre, t]);
  const chefs = useMemo(() => chefsDeProjet(projets), [projets]);
  const parStatut = useMemo(() => compterParStatut(projets), [projets]);
  const nbCritiques = parStatut.CRITIQUE + parStatut.BLOQUE;
  const nbEnRetard = useMemo(
    () => projets.filter((projet) => estProjetEnRetard(projet)).length,
    [projets],
  );
  const nbClos =
    parStatut.RECEPTIONNE +
    parStatut.TERMINE +
    parStatut.RESILIE +
    parStatut.ARCHIVE +
    parStatut.DESACTIVE;
  const filtresActifs = criteresActifs(criteres);
  const peutRapport = peutExporterRapportPortefeuille(droits, profil, projets);

  /**
   * Le rapport d'avancement du portefeuille (SFD F3 US-03) : les chantiers que
   * le tableau exporte, c'est-à-dire ceux qui passent la recherche et les
   * filtres du moment. Tout le contenu est construit par `contenuPortefeuille`.
   */
  const { pdf: rapport, indicateur: indicateurRapport } = useGenerationDocumentPdf(
    tRapport("action"),
    (source) =>
      contenuPortefeuille((cle, valeurs) => tRapport(cle, valeurs), {
        projets: projetsFiltres,
        criteres,
        chefFiltre: chefs.find((chef) => chef.id === criteres.chefProjetId)?.nomComplet ?? null,
        voitMontants,
        entreprise: source.entreprise,
        logo: source.logo,
        documents: source.documents,
        marque: source.marque,
        libelles: { statutProjet: (statut) => t(`statut.${statut}`) },
        maintenant: source.maintenant,
      }),
  );

  /**
   * Le chantier créé est posé **en tête du cache** avant tout rechargement :
   * la ligne apparaît au moment où le tiroir se referme, sans le battement
   * d'une seconde requête. L'invalidation qui suit reste nécessaire — c'est
   * le serveur qui fait foi sur la référence, le statut et l'ordre.
   */
  const surProjetCree = useCallback(
    (projet: Projet) => {
      clientRequetes.setQueryData<Projet[]>(CLE_LISTE_PROJETS, (anciens) => [
        projet,
        ...(anciens ?? []),
      ]);
      void clientRequetes.invalidateQueries({ queryKey: CLE_LISTE_PROJETS });
    },
    [clientRequetes],
  );

  const boutonNouveau = (
    <Button type="button" onClick={() => setTiroirOuvert(true)}>
      <Plus size={16} aria-hidden="true" />
      {t("actionNouveau")}
    </Button>
  );

  const boutonNouveauCompact = (
    <Button
      type="button"
      size="sm"
      aria-label={t("actionNouveau")}
      onClick={() => setTiroirOuvert(true)}
      className="max-sm:gap-0 max-sm:px-3"
    >
      <Plus size={16} aria-hidden="true" />
      <span className="max-sm:hidden">{t("actionNouveau")}</span>
    </Button>
  );

  /**
   * L'export garde les colonnes de `COLONNES_EXPORT_PROJETS`, plus larges que
   * l'écran (référence, client) : un fichier sorti de l'application se relit
   * sans elle.
   */
  const exporter = useMemo<ExportTableau<Projet>>(() => {
    const libelles = {
      statut: (statut: StatutProjet) => t(`statut.${statut}`),
      typeProjet: (type: NonNullable<Projet["typeProjet"]>) =>
        libelleType(type),
      formaterDate,
    };
    const colonnes = COLONNES_EXPORT_PROJETS.map((cle, rang) => ({ cle, rang }))
      .filter(({ cle }) => voitMontants || cle !== "budgetInitial")
      .map(({ cle, rang }) => ({
        entete: t(`export.colonnes.${cle}`),
        valeur: (projet: Projet) => valeursExportProjet(projet, libelles)[rang],
      }));
    return {
      titre: t("export.titrePdf"),
      nomFichier: t("export.nomFichier"),
      colonnes,
    };
  }, [t, voitMontants, libelleType]);

  const boutonRapport = (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      aria-label={tRapport("action")}
      enCours={rapport.enCours}
      onClick={rapport.telecharger}
      className="max-sm:gap-0 max-sm:px-3"
    >
      <FileText size={16} aria-hidden="true" />
      <span className="max-sm:hidden">{tRapport("action")}</span>
    </Button>
  );

  const actionsPourProjet = useCallback(
    (projetLigne: Projet): ActionMenuTableau[] => {
      const peutEcrire = peutSurProjet("projets.ecrire", projetLigne);
      const peutChangerStatut = peutSurProjet("projets.changer_statut", projetLigne);
      const peutResilier = peutSurProjet("projets.resilier_archiver", projetLigne);
      const liste: ActionMenuTableau[] = [
        {
          id: "consulter",
          icone: <Eye />,
          libelle: t("actionConsulter", { nom: projetLigne.nom }),
          href: `/projets/${projetLigne.id}`,
        },
      ];
      if (peutEcrire) {
        liste.push({
          id: "modifier",
          icone: <Pencil />,
          libelle: t("actionModifier", { nom: projetLigne.nom }),
          disabled: !projetModifiable(projetLigne),
          onClick: () => modifier(projetLigne),
        });
      }
      if (peutChangerStatut && peutSuspendre(projetLigne)) {
        liste.push({
          id: "suspendre",
          icone: <Pause />,
          libelle: t("actionSuspendre", { nom: projetLigne.nom }),
          ton: "avertissement",
          onClick: () => basculerSuspension(projetLigne),
        });
      }
      if (peutChangerStatut && peutReprendre(projetLigne)) {
        liste.push({
          id: "reprendre",
          icone: <Play />,
          libelle: t("actionReprendre", { nom: projetLigne.nom }),
          ton: "succes",
          onClick: () => basculerSuspension(projetLigne),
        });
      }
      if (peutResilier) {
        liste.push({
          id: "supprimer",
          icone: <Trash2 />,
          libelle: t("actionSupprimer", { nom: projetLigne.nom }),
          ton: "erreur",
          onClick: () => supprimer(projetLigne),
        });
      }
      return liste;
    },
    [t, peutSurProjet, modifier, basculerSuspension, supprimer],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("nom", {
          header: t("colonneNom"),
          meta: { largeur: "principaleCompacte" },
          cell: ({ row }) => (
            <Link href={`/projets/${row.original.id}`} className="flex w-full min-w-0 flex-col items-start no-underline">
              <span className="flex w-full min-w-0 items-center gap-2">
                <TexteTronque
                  texte={row.original.nom}
                  variante="colonne"
                  dansElementInteractif
                  className="font-semibold text-neutral-900 hover:text-primary-600 hover:underline"
                />
                {row.original.statut === "CRITIQUE" && (
                  <Badge variante="erreur" className="shrink-0" dansElementInteractif>
                    {t("statut.CRITIQUE")}
                  </Badge>
                )}
              </span>
              <TexteTronque
                texte={
                  row.original.quartier
                    ? t("localisation", { quartier: row.original.quartier, ville: row.original.ville })
                    : row.original.ville
                }
                variante="colonne"
                dansElementInteractif
                className="text-xs text-neutral-600"
              />
            </Link>
          ),
        }),
        colonne.accessor("typeProjet", {
          header: t("colonneType"),
          meta: { largeur: "badges" },
          cell: ({ row, getValue }) => {
            const type = getValue();
            const nature = row.original.natureProjet;
            if (!type && !nature) {
              return <span className="text-neutral-500">{ABSENT}</span>;
            }
            return (
              <span className="flex w-full min-w-0 items-center gap-1.5">
                {nature && (
                  <Badge variante={nature === "PUBLIC" ? "secondaire" : "primaire"} className="shrink-0">
                    {t(`natureProjet.${nature}`)}
                  </Badge>
                )}
                {type && (
                  <Badge variante="neutre" className="min-w-0 truncate">
                    {libelleType(type)}
                  </Badge>
                )}
              </span>
            );
          },
        }),
        colonne.accessor("chefProjet", {
          header: t("colonneChefProjet"),
          meta: { largeur: "courte", classe: "text-neutral-700" },
          cell: ({ getValue }) => (
            <TexteTronque
              texte={nomAbrege(getValue()) ?? t("sansChefProjet")}
              variante="colonne"
            />
          ),
        }),
        colonne.accessor("avancementReel", {
          header: t("colonneAvancementReel"),
          meta: { largeur: "indicateur" },
          cell: ({ row }) => (
            <span
              className={cn(
                "font-semibold tabular-nums",
                TON_AVANCEMENT[niveauAvancement(row.original)],
              )}
            >
              {formaterPourcentage(row.original.avancementReel)}
            </span>
          ),
        }),
        colonne.accessor("indiceSante", {
          header: t("colonneSante"),
          meta: { largeur: "icone", tronquer: false },
          cell: ({ getValue }) => <AnneauSante indice={getValue() ?? null} />,
        }),
        colonne.accessor("dateFinPrevue", {
          header: t("colonneEcheance"),
          meta: { largeur: "date" },
          cell: ({ row }) => (
            <span
              className={cn(
                "tabular-nums",
                echeanceDepassee(row.original) ? "font-semibold text-erreur" : "text-neutral-600",
              )}
            >
              {formaterDate(row.original.dateFinPrevue)}
            </span>
          ),
        }),
        ...(voitMontants
          ? [
              colonne.accessor("budgetInitial", {
                header: t("colonneBudget"),
                meta: { largeur: "montant" },
                cell: ({ getValue }) => {
                  const budget = getValue();
                  return budget === null ? (
                    <span className="text-xs text-neutral-500 italic">{t("budgetNonDefini")}</span>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span tabIndex={0} className="cursor-help whitespace-nowrap font-semibold tabular-nums text-neutral-900">
                          {formaterMontantCourt(budget)}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="tabular-nums">{formaterMontant(budget)}</TooltipContent>
                    </Tooltip>
                  );
                },
              }),
            ]
          : []),
        colonne.accessor("statut", {
          header: t("colonneStatut"),
          meta: { largeur: "statut" },
          cell: ({ getValue }) => (
            <IconeStatutTableau
              icone={ICONE_STATUT_PROJET[getValue()]}
              ton={TON_STATUT[getValue()]}
              libelle={t(`statut.${getValue()}`)}
            />
          ),
        }),
        colonne.display({
          id: "actions",
          header: t("colonneActions"),
          meta: { largeur: "actions", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => (
            <GroupeActionsTableau actions={actionsPourProjet(row.original)} />
          ),
        }),
      ]),
    [t, actionsPourProjet, voitMontants, libelleType],
  );

  return (
    <div className="flex flex-col gap-5">
      <EnTetePage
        titre={t("titre")}
        description={t("sousTitre", { nombre: projets.length })}
      />

      {requete.isPending && <EtatChargement />}

      {requete.isError && <EtatErreur onReessayer={() => void requete.refetch()} />}

      {requete.isSuccess &&
        (projets.length === 0 ? (
          // Un écran vide sans issue est un cul-de-sac : l'action y est reprise.
          <EtatVide titre={t("aucunTitre")} description={t("aucun")} action={peutCreer ? boutonNouveau : undefined} />
        ) : (
          <>
            <section
              aria-label={t("indicateurs.libelle")}
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
            >
              <TuileIndicateur
                libelle={t("indicateurs.total")}
                valeur={projets.length}
                icone={Building2}
                ton="primaire"
                actif={!criteres.statut}
                onClick={() => setCriteres({ ...criteres, statut: "" })}
              />
              <TuileIndicateur
                libelle={t("indicateurs.critiques")}
                valeur={nbCritiques}
                icone={AlertTriangle}
                ton={nbCritiques > 0 ? "erreur" : "neutre"}
                actif={criteres.statut === "CRITIQUES"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    statut: criteres.statut === "CRITIQUES" ? "" : "CRITIQUES",
                  })
                }
              />
              <TuileIndicateur
                libelle={t("indicateurs.enRetard")}
                valeur={nbEnRetard}
                icone={ClockAlert}
                ton={nbEnRetard > 0 ? "avertissement" : "neutre"}
                actif={criteres.statut === "EN_RETARD"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    statut: criteres.statut === "EN_RETARD" ? "" : "EN_RETARD",
                  })
                }
              />
              <TuileIndicateur
                libelle={t("statut.EN_COURS")}
                valeur={parStatut.EN_COURS}
                icone={HardHat}
                ton="primaire"
                actif={criteres.statut === "EN_COURS"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    statut: criteres.statut === "EN_COURS" ? "" : "EN_COURS",
                  })
                }
              />
              <TuileIndicateur
                libelle={t("indicateurs.clos")}
                valeur={nbClos}
                icone={CheckCircle2}
                ton="succes"
                actif={criteres.statut === "CLOS"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    statut: criteres.statut === "CLOS" ? "" : "CLOS",
                  })
                }
              />
            </section>

            <TableauListe
              colonnes={colonnes}
              donnees={projetsFiltres}
              cleLigne={(projet) => projet.id}
              messageVide={filtresActifs ? t("aucunResultat") : t("aucuneLigne")}
              filtresActifs={filtresActifs}
              onReinitialiser={() => {
                setCriteres(CRITERES_VIDES);
              }}
              cleCriteres={`${criteres.recherche}|${criteres.statut}|${criteres.chefProjetId}|${criteres.typeProjet ?? ""}|${criteres.natureProjet ?? ""}`}
              exporter={exporter}
              renduCarteMobile={(projetLigne) => {
                const lieu = projetLigne.quartier
                  ? t("localisation", { quartier: projetLigne.quartier, ville: projetLigne.ville })
                  : projetLigne.ville;
                return (
                  <article className="flex flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <Link
                          href={`/projets/${projetLigne.id}`}
                          className="truncate text-sm font-semibold text-neutral-900 no-underline hover:text-primary-600 hover:underline"
                        >
                          {projetLigne.nom}
                        </Link>
                        <span className="truncate text-xs text-neutral-600">
                          {`${projetLigne.reference} \u00b7 ${lieu}`}
                        </span>
                      </div>
                      <IconeStatutTableau
                        icone={ICONE_STATUT_PROJET[projetLigne.statut]}
                        ton={TON_STATUT[projetLigne.statut]}
                        libelle={t(`statut.${projetLigne.statut}`)}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {projetLigne.natureProjet && (
                        <Badge
                          variante={projetLigne.natureProjet === "PUBLIC" ? "secondaire" : "primaire"}
                        >
                          {t(`natureProjet.${projetLigne.natureProjet}`)}
                        </Badge>
                      )}
                      {projetLigne.typeProjet && (
                        <Badge variante="neutre">{libelleType(projetLigne.typeProjet)}</Badge>
                      )}
                      <span className="text-neutral-600">
                        {nomAbrege(projetLigne.chefProjet) ?? t("sansChefProjet")}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-neutral-100 pt-2.5">
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <AnneauSante indice={projetLigne.indiceSante ?? null} />
                        <div className="flex flex-col">
                          <span
                            className={cn(
                              "font-semibold",
                              TON_AVANCEMENT[niveauAvancement(projetLigne)],
                            )}
                          >
                            {formaterPourcentage(projetLigne.avancementReel)}
                          </span>
                          <span
                            className={cn(
                              echeanceDepassee(projetLigne) ? "text-erreur" : "text-neutral-500",
                            )}
                          >
                            {formaterDate(projetLigne.dateFinPrevue)}
                          </span>
                        </div>
                        {voitMontants && projetLigne.budgetInitial !== null && (
                          <span className="whitespace-nowrap font-semibold text-neutral-800">
                            {formaterMontantCourt(projetLigne.budgetInitial)}
                          </span>
                        )}
                      </div>
                      <GroupeActionsTableau actions={actionsPourProjet(projetLigne)} maxDirect={2} />
                    </div>
                  </article>
                );
              }}
              actions={
                peutRapport || peutCreer ? (
                  <>
                    {peutCreer && boutonNouveauCompact}
                    {peutRapport && boutonRapport}
                  </>
                ) : undefined
              }
              outils={
                <>
                  <RechercheTableau
                    valeur={criteres.recherche}
                    onChangement={(recherche) => setCriteres({ ...criteres, recherche })}
                    libelle={t("recherche")}
                    placeholder={t("recherchePlaceholder")}
                  />
                  <FiltreTableau
                    valeur={criteres.statut}
                    onChangement={(statut) =>
                      setCriteres({ ...criteres, statut: statut as FiltreStatutProjet })
                    }
                    libelle={t("filtreStatut")}
                    libelleTous={t("filtreStatutTous")}
                    options={statutsOptions.map((statut) => ({
                      valeur: statut,
                      libelle: t(`statut.${statut}`),
                    }))}
                  />
                  <FiltreTableau
                    valeur={criteres.natureProjet ?? ""}
                    onChangement={(natureProjet) =>
                      setCriteres({ ...criteres, natureProjet: natureProjet as NatureProjet | "" })
                    }
                    libelle={t("filtreNature")}
                    libelleTous={t("filtreNatureTous")}
                    options={NATURES_PROJET.map((nature) => ({
                      valeur: nature,
                      libelle: t(`natureProjet.${nature}`),
                    }))}
                  />
                  <FiltreTableau
                    valeur={criteres.typeProjet ?? ""}
                    onChangement={(typeProjet) => setCriteres({ ...criteres, typeProjet })}
                    libelle={t("filtreType")}
                    libelleTous={t("filtreTypeTous")}
                    options={typesPresents}
                  />
                  <FiltreTableau
                    valeur={criteres.chefProjetId}
                    onChangement={(chefProjetId) => setCriteres({ ...criteres, chefProjetId })}
                    libelle={t("filtreChefProjet")}
                    libelleTous={t("filtreChefProjetTous")}
                    options={chefs.map((chef) => ({ valeur: chef.id, libelle: chef.nomComplet }))}
                  />
                </>
              }
            />
          </>
        ))}

      {modaux}

      {indicateurRapport}

      <TiroirCreationProjet
        ouverte={tiroirOuvert}
        onFermer={() => setTiroirOuvert(false)}
        onProjetCree={surProjetCree}
      />
    </div>
  );
}

/** Le rayon de l'anneau, dans un repère SVG de 36 × 36. */
const RAYON_ANNEAU = 15;
const CIRCONFERENCE_ANNEAU = 2 * Math.PI * RAYON_ANNEAU;

/**
 * L'indice de santé en anneau : la part tracée est l'indice, la couleur suit
 * `couleurIndiceSante` (les seuils de la charte, pas ceux de l'écran).
 */
function AnneauSante({ indice }: { indice: number | null }) {
  const t = useTranslations("projets");

  if (indice === null) {
    return <span className="text-neutral-500">{ABSENT}</span>;
  }

  const trace = (largeurJauge(indice) / 100) * CIRCONFERENCE_ANNEAU;

  return (
    <span
      className={cn(
        "relative inline-flex size-9 items-center justify-center",
        TON_SANTE[couleurIndiceSante(indice)],
      )}
      role="img"
      aria-label={t("santeSur100", { indice })}
    >
      <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r={RAYON_ANNEAU} fill="none" strokeWidth="4" className="stroke-neutral-200" />
        <circle
          cx="18"
          cy="18"
          r={RAYON_ANNEAU}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={`${trace} ${CIRCONFERENCE_ANNEAU}`}
        />
      </svg>
      <span className="text-xs font-semibold tabular-nums">{indice}</span>
    </span>
  );
}
