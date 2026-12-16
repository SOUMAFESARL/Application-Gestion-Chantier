"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Building2, CheckCircle2, Eye, FileText, HardHat, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { Badge, EtatChargement, EtatErreur, EtatVide, TexteTronque } from "@/components/ui";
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
  estProjetASurveiller,
  filtrerProjets,
  largeurJauge,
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
import type { Projet, StatutProjet } from "@/features/projets/types";
import { ABSENT, couleurIndiceSante, formaterDate, formaterMillions, formaterMontant } from "@/lib/format";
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
  const cleUrl = `${statutUrl}|${typeUrl}`;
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
          },
    [saisieLocale, cleUrl, statutUrl, typeUrl],
  );

  const setCriteres = useCallback(
    (suivants: CriteresProjets) => {
      setSaisieLocale({ cleUrl, valeur: suivants });
    },
    [cleUrl],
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
    const ajouts: Exclude<FiltreStatutProjet, "">[] = ["ACTIFS", "A_SURVEILLER", "EN_RETARD", "TERMINES"];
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
  const nombreASurveiller = useMemo(
    () => projets.filter((projet) => estProjetASurveiller(projet)).length,
    [projets],
  );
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

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("nom", {
          header: t("colonneNom"),
          meta: { largeur: "principale" },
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
          meta: { largeur: "secondaire" },
          cell: ({ row, getValue }) => {
            const type = getValue();
            const nature = row.original.natureProjet;
            if (!type && !nature) {
              return <span className="text-neutral-500">{ABSENT}</span>;
            }
            return (
              <span className="flex w-full min-w-0 items-center gap-2">
                {nature && (
                  <Badge variante={nature === "PUBLIC" ? "secondaire" : "primaire"} className="shrink-0">
                    {t(`natureProjet.${nature}`)}
                  </Badge>
                )}
                {type && (
                  <Badge variante="neutre">
                    {libelleType(type)}
                  </Badge>
                )}
              </span>
            );
          },
        }),
        colonne.accessor("chefProjet", {
          header: t("colonneChefProjet"),
          meta: { largeur: "secondaire", classe: "text-neutral-700" },
          cell: ({ getValue }) => (
            <TexteTronque
              texte={nomAbrege(getValue()) ?? t("sansChefProjet")}
              variante="colonne"
            />
          ),
        }),
        colonne.accessor("avancementReel", {
          header: t("colonneAvancementReel"),
          meta: { largeur: "nombre" },
          cell: ({ row }) => (
            <span
              className={cn(
                "font-semibold tabular-nums",
                TON_AVANCEMENT[niveauAvancement(row.original)],
              )}
            >
              {t("pourcentage", { valeur: row.original.avancementReel })}
            </span>
          ),
        }),
        colonne.accessor("indiceSante", {
          header: t("colonneSante"),
          meta: { largeur: "nombre" },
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
                        <span tabIndex={0} className="cursor-help font-semibold tabular-nums text-neutral-900">
                          {formaterMillions(budget)}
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
            <Badge variante={TON_STATUT[getValue()]}>{t(`statut.${getValue()}`)}</Badge>
          ),
        }),
        colonne.display({
          id: "actions",
          header: t("colonneActions"),
          meta: { largeur: "actionsLarges", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const projetLigne = row.original;
            const peutEcrire = peutSurProjet("projets.ecrire", projetLigne);
            const peutChangerStatut = peutSurProjet("projets.changer_statut", projetLigne);
            const peutResilier = peutSurProjet("projets.resilier_archiver", projetLigne);
            return (
              <span className="flex items-center gap-1">
                <Button variant="ghost" size="icon-sm" asChild>
                  <Link
                    href={`/projets/${projetLigne.id}`}
                    aria-label={t("actionConsulter", { nom: projetLigne.nom })}
                    title={t("actionConsulter", { nom: projetLigne.nom })}
                  >
                    <Eye />
                  </Link>
                </Button>
                {peutEcrire && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => modifier(projetLigne)}
                    disabled={!projetModifiable(projetLigne)}
                    aria-label={t("actionModifier", { nom: projetLigne.nom })}
                    title={t("actionModifier", { nom: projetLigne.nom })}
                  >
                    <Pencil />
                  </Button>
                )}
                {peutChangerStatut && peutSuspendre(projetLigne) && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => basculerSuspension(projetLigne)}
                    aria-label={t("actionSuspendre", { nom: projetLigne.nom })}
                    title={t("actionSuspendre", { nom: projetLigne.nom })}
                    className="text-avertissement hover:text-avertissement"
                  >
                    <Pause />
                  </Button>
                )}
                {peutChangerStatut && peutReprendre(projetLigne) && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => basculerSuspension(projetLigne)}
                    aria-label={t("actionReprendre", { nom: projetLigne.nom })}
                    title={t("actionReprendre", { nom: projetLigne.nom })}
                    className="text-succes hover:text-succes"
                  >
                    <Play />
                  </Button>
                )}
                {peutResilier && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => supprimer(projetLigne)}
                    aria-label={t("actionSupprimer", { nom: projetLigne.nom })}
                    title={t("actionSupprimer", { nom: projetLigne.nom })}
                    className="text-erreur hover:text-erreur"
                  >
                    <Trash2 />
                  </Button>
                )}
              </span>
            );
          },
        }),
      ]),
    [t, modifier, basculerSuspension, supprimer, peutSurProjet, voitMontants, libelleType],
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
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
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
                libelle={t("indicateurs.aSurveiller")}
                valeur={nombreASurveiller}
                sousLigne={
                  nombreASurveiller > 0
                    ? t("indicateurs.aSurveillerDetail", {
                        critiques: parStatut.CRITIQUE + parStatut.BLOQUE,
                        suspendus: parStatut.SUSPENDU,
                      })
                    : t("indicateurs.aucuneAlerte")
                }
                icone={AlertTriangle}
                ton={nombreASurveiller > 0 ? "avertissement" : "neutre"}
                actif={criteres.statut === "A_SURVEILLER"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    statut: criteres.statut === "A_SURVEILLER" ? "" : "A_SURVEILLER",
                  })
                }
              />
              <TuileIndicateur
                libelle={t("statut.TERMINES")}
                valeur={parStatut.TERMINE}
                icone={CheckCircle2}
                ton="succes"
                actif={criteres.statut === "TERMINES" || criteres.statut === "TERMINE"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    statut:
                      criteres.statut === "TERMINES" || criteres.statut === "TERMINE"
                        ? ""
                        : "TERMINES",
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
                if (statutUrl || typeUrl) router.replace("/projets", { scroll: false });
              }}
              cleCriteres={`${criteres.recherche}|${criteres.statut}|${criteres.chefProjetId}|${criteres.typeProjet ?? ""}`}
              exporter={exporter}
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
