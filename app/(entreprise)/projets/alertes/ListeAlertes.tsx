"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ClockAlert, Eye, Settings } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import { BoutonActionTableau, EtatChargement, EtatErreur, EtatVide, TexteTronque } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { listerAlertes, listerCategoriesAlertes } from "@/features/alertes/adaptateur";
import { BadgeEtatAlerte, BadgeNiveauAlerte } from "@/features/alertes/components/BadgesAlerte";
import { TiroirAlerte } from "@/features/alertes/components/TiroirAlerte";
import { CLE_LISTE_ALERTES } from "@/features/alertes/cles";
import {
  alerteOuverte,
  COLONNES_EXPORT_ALERTES,
  criteresActifs,
  CRITERES_PAR_DEFAUT,
  filtrerAlertes,
  ORDRE_ETATS,
  ORDRE_NIVEAUX,
  peutCloturerAlerte,
  projetsPresents,
  valeursExportAlerte,
} from "@/features/alertes/regles";
import type { CriteresAlertes } from "@/features/alertes/regles";
import type { AlerteRetard, FiltreEtatAlerte, NiveauAlerte } from "@/features/alertes/types";
import { lireProfilLocal, obtenirProfilMoi } from "@/features/auth/api";
import { useDroits, useProjetsVisibles } from "@/features/habilitations";
import { ABSENT, formaterDate, formaterEcartAvancement } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * L'écran des alertes de retard : ce que le serveur a détecté comme lots (ou
 * chantiers) en retard sur leur avancement temporel, à traiter par le chef de
 * projet ou le Directeur des Opérations.
 *
 * Le tableau est le `TableauListe` commun, sans case à cocher : aucune action
 * ne porte sur une sélection. L'écran s'ouvre sur les alertes **ouvertes** —
 * c'est ce qu'on vient y chercher —, l'historique est un clic de filtre plus loin.
 *
 * **Aucune règle ici.** La teinte des pastilles, le filtrage, la recherche et
 * le droit de clôturer viennent de `features/alertes/regles` ; ce fichier ne
 * garde que l'état des contrôles et celui des deux volets (détail, clôture).
 * Le détail et la clôture sont des **identifiants**, pas des copies : la ligne
 * clôturée est relue dans le cache, donc le tiroir se met à jour tout seul.
 */

const colonne = aideColonnes<AlerteRetard>();

export function ListeAlertes() {
  const t = useTranslations("alertes");
  const clientRequetes = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const niveauUrl = (searchParams.get("niveau") ?? "") as NiveauAlerte | "";
  const projetUrl = searchParams.get("projet") ?? "";
  const etatUrl = (searchParams.get("etat") ?? "") as FiltreEtatAlerte | "";
  const qUrl = searchParams.get("q") ?? "";
  const cleUrl = `${niveauUrl}|${projetUrl}|${etatUrl}|${qUrl}`;
  const [saisieLocale, setSaisieLocale] = useState<{
    cleUrl: string;
    valeur: CriteresAlertes;
  }>(() => ({
    cleUrl,
    valeur: {
      ...CRITERES_PAR_DEFAUT,
      niveau: niveauUrl,
      projetId: projetUrl,
      etat: etatUrl,
      recherche: qUrl,
    },
  }));
  const criteres: CriteresAlertes = useMemo(
    () =>
      saisieLocale.cleUrl === cleUrl
        ? saisieLocale.valeur
        : {
            ...CRITERES_PAR_DEFAUT,
            niveau: niveauUrl,
            projetId: projetUrl,
            etat: etatUrl,
            recherche: qUrl,
          },
    [saisieLocale, cleUrl, niveauUrl, projetUrl, etatUrl, qUrl],
  );
  const setCriteres = useCallback(
    (suivants: CriteresAlertes) => {
      const params = new URLSearchParams();
      if (suivants.niveau) params.set("niveau", suivants.niveau);
      if (suivants.projetId) params.set("projet", suivants.projetId);
      if (suivants.etat) params.set("etat", suivants.etat);
      if (suivants.recherche.trim()) params.set("q", suivants.recherche.trim());
      const nouvelleCle = `${suivants.niveau}|${suivants.projetId}|${suivants.etat}|${suivants.recherche.trim()}`;
      setSaisieLocale({ cleUrl: nouvelleCle, valeur: suivants });
      const chaine = params.toString();
      router.replace(chaine ? `/projets/alertes?${chaine}` : "/projets/alertes", { scroll: false });
    },
    [router],
  );
  const [detailId, setDetailId] = useState<string | null>(null);

  const requete = useQuery({
    queryKey: CLE_LISTE_ALERTES,
    queryFn: ({ signal }) => listerAlertes(signal),
  });

  const requeteCategories = useQuery({
    queryKey: ["alertes", "categories", "entreprise"] as const,
    queryFn: ({ signal }) => listerCategoriesAlertes(null, signal),
    staleTime: 5 * 60_000,
  });

  const categoriesParCode = useMemo(() => {
    const map = new Map<string, { libelle: string; couleur: "neutre" | "information" | "avertissement" | "erreur" }>();
    for (const cat of requeteCategories.data ?? []) {
      map.set(cat.code, { libelle: cat.libelle, couleur: cat.couleur });
    }
    return map;
  }, [requeteCategories.data]);

  // Le repli tient dans un `useMemo` : un `?? []` rend un tableau neuf à chaque rendu.
  const alertes = useMemo(() => requete.data ?? [], [requete.data]);
  const alertesFiltrees = useMemo(() => filtrerAlertes(alertes, criteres), [alertes, criteres]);
  const projets = useMemo(() => projetsPresents(alertes), [alertes]);
  const nombreOuvertes = useMemo(() => alertes.filter(alerteOuverte).length, [alertes]);
  const nombreCritiquesActives = useMemo(
    () => alertes.filter((a) => alerteOuverte(a) && a.niveau === "CRITIQUE").length,
    [alertes],
  );
  const nombreResolues = useMemo(
    () => alertes.filter((a) => a.statut === "RESOLUE").length,
    [alertes],
  );
  const filtresActifs = criteresActifs(criteres);

  // Le profil et les chantiers : de quoi décider si le bouton de clôture est proposé.
  const { droits, estDirection, peutCode } = useDroits();
  const peutConfigurerAlertes = estDirection || peutCode("projets.alertes_configurer");
  const peutTraiterPermission = peutCode("projets.alertes_traiter");
  const requeteProfil = useQuery({ queryKey: ["profil-moi"], queryFn: obtenirProfilMoi });
  const profil = useMemo(() => requeteProfil.data ?? lireProfilLocal(), [requeteProfil.data]);
  const chantiers = useProjetsVisibles().data;

  const niveauxDisponibles = useMemo(() => {
    const vus = new Set<string>(ORDRE_NIVEAUX);
    for (const a of alertes) vus.add(a.niveau);
    return [...vus];
  }, [alertes]);

  const alerteDetail = alertes.find((alerte) => alerte.id === detailId) ?? null;
  const detailCloturable =
    alerteDetail !== null &&
    peutCloturerAlerte(
      alerteDetail,
      chantiers?.find((chantier) => chantier.id === alerteDetail.projet.id),
      droits,
      profil,
      peutTraiterPermission,
    );

  /**
   * L'alerte clôturée remplace sa ligne dans le cache avant tout rechargement :
   * le tableau et le tiroir la montrent résolue aussitôt. L'invalidation qui
   * suit reste nécessaire — le serveur fait foi sur la liste.
   */
  const surCloturee = useCallback(
    (cloturee: AlerteRetard) => {
      clientRequetes.setQueryData<AlerteRetard[]>(CLE_LISTE_ALERTES, (anciennes) =>
        (anciennes ?? []).map((alerte) => (alerte.id === cloturee.id ? cloturee : alerte)),
      );
      void clientRequetes.invalidateQueries({ queryKey: CLE_LISTE_ALERTES });
    },
    [clientRequetes],
  );

  /** Le fichier garde la référence du chantier et l'indice de santé, que l'écran range dans le détail. */
  const exporter = useMemo<ExportTableau<AlerteRetard>>(() => {
    const libelles = {
      niveau: (niveau: AlerteRetard["niveau"]) =>
        categoriesParCode.get(niveau)?.libelle ?? (t.has(`niveau.${niveau}`) ? t(`niveau.${niveau}`) : niveau),
      statut: (statut: AlerteRetard["statut"]) => t(`statut.${statut}`),
      formaterDate,
    };
    return {
      titre: t("export.titrePdf"),
      nomFichier: t("export.nomFichier"),
      colonnes: COLONNES_EXPORT_ALERTES.map((cle, rang) => ({
        entete: t(`export.colonnes.${cle}`),
        valeur: (alerte: AlerteRetard) => valeursExportAlerte(alerte, libelles)[rang],
      })),
    };
  }, [t, categoriesParCode]);

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.display({
          id: "projet",
          header: t("colonne.projet"),
          meta: { largeur: "principale" },
          cell: ({ row }) => (
            <button
              type="button"
              onClick={() => setDetailId(row.original.id)}
              className="flex w-full min-w-0 cursor-pointer appearance-none flex-col items-start border-0 bg-transparent p-0 text-left"
            >
              <TexteTronque
                texte={row.original.projet.nom}
                variante="colonne"
                dansElementInteractif
                className="font-semibold text-neutral-900 hover:text-primary-600 hover:underline"
              />
              <TexteTronque
                texte={row.original.projet.reference}
                variante="colonne"
                dansElementInteractif
                className="text-xs text-neutral-600"
              />
            </button>
          ),
        }),
        colonne.display({
          id: "lot",
          header: t("colonne.lot"),
          meta: { largeur: "secondaire" },
          cell: ({ row }) =>
            row.original.lot ? (
              <span className="flex w-full min-w-0 flex-col items-start">
                <TexteTronque
                  texte={row.original.lot.code}
                  variante="colonne"
                  className="font-medium text-neutral-900"
                />
                <TexteTronque
                  texte={row.original.lot.libelle}
                  variante="colonne"
                  className="text-xs text-neutral-600"
                />
              </span>
            ) : (
              <TexteTronque texte={t("lotProjet")} variante="colonne" className="text-neutral-600" />
            ),
        }),
        colonne.display({
          id: "niveau",
          header: t("colonne.niveau"),
          meta: { largeur: "statut" },
          cell: ({ row }) => {
            const cat = categoriesParCode.get(row.original.niveau);
            return (
              <BadgeNiveauAlerte
                niveau={row.original.niveau}
                couleur={cat?.couleur}
                libelle={cat?.libelle}
              />
            );
          },
        }),
        colonne.display({
          id: "retard",
          header: t("colonne.retard"),
          meta: { largeur: "nombre" },
          cell: ({ row }) => {
            if (row.original.deltaPts === null) {
              return <span className="text-neutral-500">{ABSENT}</span>;
            }
            const ecart =
              row.original.deltaPts > 0 ? -row.original.deltaPts : row.original.deltaPts;
            return (
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  ecart < 0 ? "text-erreur" : "text-neutral-900",
                )}
              >
                {formaterEcartAvancement(ecart, { signe: true })}
              </span>
            );
          },
        }),
        colonne.display({
          id: "dateDetection",
          header: t("colonne.dateDetection"),
          meta: { largeur: "date" },
          cell: ({ row }) => (
            <span className="tabular-nums text-neutral-600">
              {formaterDate(row.original.dateDetection)}
            </span>
          ),
        }),
        colonne.display({
          id: "etat",
          header: t("colonne.etat"),
          meta: { largeur: "statut" },
          cell: ({ row }) => <BadgeEtatAlerte statut={row.original.statut} mode="icone" />,
        }),
        colonne.display({
          id: "actions",
          header: t("colonne.actions"),
          meta: { largeur: "actionsCompactes", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => (
            <BoutonActionTableau
              icone={<Eye />}
              libelle={t("actionDetail", { projet: row.original.projet.nom })}
              onClick={() => setDetailId(row.original.id)}
            />
          ),
        }),
      ]),
    [t, categoriesParCode],
  );

  return (
    <div className="flex flex-col gap-5">
      <EnTetePage
        titre={t("titre")}
        description={t("sousTitre", { nombre: nombreOuvertes })}
        actions={
          peutConfigurerAlertes ? (
            <Button variant="outline" asChild>
              <Link href="/parametres/alertes">
                <Settings className="size-4" aria-hidden="true" />
                {t("categories.configurer")}
              </Link>
            </Button>
          ) : undefined
        }
      />

      {requete.isPending && <EtatChargement />}

      {requete.isError && <EtatErreur onReessayer={() => void requete.refetch()} />}

      {requete.isSuccess &&
        (alertes.length === 0 ? (
          <EtatVide titre={t("aucuneTitre")} description={t("aucune")} />
        ) : (
          <>
            <section
              aria-label={t("kpis.libelle")}
              className="grid grid-cols-1 gap-4 sm:grid-cols-3"
            >
              <TuileIndicateur
                libelle={t("kpis.ouvertes")}
                valeur={nombreOuvertes}
                icone={ClockAlert}
                ton={nombreOuvertes > 0 ? "avertissement" : "neutre"}
                actif={criteres.etat === "OUVERTES"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    etat: criteres.etat === "OUVERTES" ? "" : "OUVERTES",
                  })
                }
              />
              <TuileIndicateur
                libelle={t("kpis.critiques")}
                valeur={nombreCritiquesActives}
                icone={AlertTriangle}
                ton={nombreCritiquesActives > 0 ? "erreur" : "neutre"}
                actif={criteres.niveau === "CRITIQUE"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    niveau: criteres.niveau === "CRITIQUE" ? "" : "CRITIQUE",
                  })
                }
              />
              <TuileIndicateur
                libelle={t("kpis.resolues")}
                valeur={nombreResolues}
                icone={CheckCircle2}
                ton="succes"
                actif={criteres.etat === "RESOLUE"}
                onClick={() =>
                  setCriteres({
                    ...criteres,
                    etat: criteres.etat === "RESOLUE" ? "" : "RESOLUE",
                  })
                }
              />
            </section>

            <TableauListe
              colonnes={colonnes}
              donnees={alertesFiltrees}
              cleLigne={(alerte) => alerte.id}
              messageVide={filtresActifs ? t("aucunResultat") : t("aucuneLigne")}
              filtresActifs={filtresActifs}
              onReinitialiser={() => setCriteres(CRITERES_PAR_DEFAUT)}
              cleCriteres={`${criteres.recherche}|${criteres.niveau}|${criteres.projetId}|${criteres.etat}`}
              exporter={exporter}
              renduCarteMobile={(alerte) => {
                const ecart =
                  alerte.deltaPts === null
                    ? null
                    : alerte.deltaPts > 0
                      ? -alerte.deltaPts
                      : alerte.deltaPts;
                return (
                  <article className="flex flex-col gap-2.5 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setDetailId(alerte.id)}
                        className="flex min-w-0 flex-1 cursor-pointer appearance-none flex-col items-start border-0 bg-transparent p-0 text-left"
                      >
                        <span className="truncate text-sm font-semibold text-neutral-900">
                          {alerte.projet.nom}
                        </span>
                        <span className="truncate text-xs text-neutral-600">
                          {alerte.projet.reference}
                          {alerte.lot
                            ? ` · ${alerte.lot.code} ${alerte.lot.libelle}`
                            : ` · ${t("lotProjet")}`}
                        </span>
                      </button>
                      <BadgeEtatAlerte statut={alerte.statut} mode="icone" />
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-xs">
                      <div className="flex items-center gap-2.5">
                        <BadgeNiveauAlerte
                          niveau={alerte.niveau}
                          couleur={categoriesParCode.get(alerte.niveau)?.couleur}
                          libelle={categoriesParCode.get(alerte.niveau)?.libelle}
                        />
                        {ecart !== null && (
                          <span
                            className={cn(
                              "font-semibold tabular-nums",
                              ecart < 0 ? "text-erreur" : "text-neutral-900",
                            )}
                          >
                            {formaterEcartAvancement(ecart, { signe: true })}
                          </span>
                        )}
                        <span className="tabular-nums text-neutral-500">
                          {formaterDate(alerte.dateDetection)}
                        </span>
                      </div>
                      <BoutonActionTableau
                        icone={<Eye />}
                        libelle={t("actionDetail", { projet: alerte.projet.nom })}
                        onClick={() => setDetailId(alerte.id)}
                      />
                    </div>
                  </article>
                );
              }}
              outils={
                <>
                  <RechercheTableau
                    valeur={criteres.recherche}
                    onChangement={(recherche) => setCriteres({ ...criteres, recherche })}
                    libelle={t("recherche")}
                    placeholder={t("recherchePlaceholder")}
                  />
                  <FiltreTableau
                    valeur={criteres.niveau}
                    onChangement={(niveau) =>
                      setCriteres({ ...criteres, niveau: niveau as NiveauAlerte | "" })
                    }
                    libelle={t("filtreNiveau")}
                    libelleTous={t("filtreNiveauTous")}
                    options={niveauxDisponibles.map((niveau) => ({
                      valeur: niveau,
                      libelle:
                        categoriesParCode.get(niveau)?.libelle ??
                        (t.has(`niveau.${niveau}`) ? t(`niveau.${niveau}`) : niveau),
                    }))}
                  />
                  <FiltreTableau
                    valeur={criteres.projetId}
                    onChangement={(projetId) => setCriteres({ ...criteres, projetId })}
                    libelle={t("filtreProjet")}
                    libelleTous={t("filtreProjetTous")}
                    options={projets.map((projet) => ({
                      valeur: projet.id,
                      libelle: t("projetOption", { reference: projet.reference, nom: projet.nom }),
                    }))}
                  />
                  <FiltreTableau
                    valeur={criteres.etat}
                    onChangement={(etat) =>
                      setCriteres({ ...criteres, etat: etat as FiltreEtatAlerte | "" })
                    }
                    libelle={t("filtreEtat")}
                    libelleTous={t("filtreEtatTous")}
                    options={ORDRE_ETATS.map((etat) => ({
                      valeur: etat,
                      libelle: t(`statut.${etat}`),
                    }))}
                  />
                </>
              }
            />
          </>
        ))}

      <TiroirAlerte
        alerte={alerteDetail}
        onFermer={() => setDetailId(null)}
        peutCloturer={detailCloturable}
        onCloturee={surCloturee}
      />
    </div>
  );
}
