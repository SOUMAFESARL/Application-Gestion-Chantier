"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Truck,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import {
  Badge,
  EtatChargement,
  EtatErreur,
  GroupeActionsTableau,
  IconeStatutTableau,
  TexteTronque,
} from "@/components/ui";
import type { ActionMenuTableau } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { paysEntreprise } from "@/features/configuration/api";
import {
  calculerIndicateursParc,
  CLE_EQUIPEMENTS,
  criteresEquipementsActifs,
  filtrerEquipements,
  PERMISSIONS_GESTION_PARC,
  STATUTS_EQUIPEMENT_PARC,
  TYPES_DETENTION_EQUIPEMENT,
  TYPES_EQUIPEMENT_PARC,
  type CriteresEquipements,
  type EquipementParc,
  type FiltreStatutEquipementParc,
  type StatutEquipementParc,
  type TypeDetentionEquipement,
  type TypeEquipementParc,
} from "@/features/equipements";
import { listerEquipements } from "@/features/equipements/adaptateur";
import { PERMISSIONS, peutCode, useDroits } from "@/features/habilitations";
import { listerProjets } from "@/features/projets/adaptateur";
import { CLE_LISTE_PROJETS } from "@/features/projets/cles";
import { PAYS_TELEPHONE_DEFAUT } from "@/features/referentiels/telephone";
import { formaterMontant } from "@/lib/format";

import { TiroirDetailEquipement } from "./TiroirDetailEquipement";
import { TiroirEquipement } from "./TiroirEquipement";

const SEP = " \u00b7 ";
const colonne = aideColonnes<EquipementParc>();

const ICONE_STATUT_EQUIPEMENT: Record<StatutEquipementParc, LucideIcon> = {
  DISPONIBLE: CheckCircle2,
  AFFECTE: Truck,
  MAINTENANCE: Wrench,
  EN_PANNE: AlertCircle,
};

function badgeStatutVariante(statut: StatutEquipementParc) {
  switch (statut) {
    case "DISPONIBLE":
      return "succes" as const;
    case "AFFECTE":
      return "information" as const;
    case "MAINTENANCE":
      return "avertissement" as const;
    case "EN_PANNE":
      return "erreur" as const;
  }
}

export function GestionEquipements() {
  const t = useTranslations("equipements");
  const tDt = useTranslations("dataTable");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { droits } = useDroits();

  const peutGerer = PERMISSIONS_GESTION_PARC.some((code) => peutCode(droits, code));
  const peutVoirMontantsDroit = peutCode(droits, PERMISSIONS.VOIR_MONTANTS);

  const [pays, setPays] = useState("");
  const [equipementDetailId, setEquipementDetailId] = useState<string | null>(null);
  const [tiroirForm, setTiroirForm] = useState<
    { mode: "creer" } | { mode: "modifier"; equipement: EquipementParc } | null
  >(null);

  useEffect(() => {
    let vivant = true;
    paysEntreprise().then((code) => {
      if (vivant) setPays(code);
    });
    return () => {
      vivant = false;
    };
  }, []);

  const criteres: CriteresEquipements = useMemo(
    () => ({
      recherche: params.get("q") ?? "",
      typeEquipement: (params.get("type") as TypeEquipementParc | "") ?? "",
      statut: (params.get("statut") as FiltreStatutEquipementParc | "") ?? "",
      detention: (params.get("detention") as TypeDetentionEquipement | "") ?? "",
      projetId: params.get("projet") ?? "",
    }),
    [params],
  );

  const majCriteres = useCallback(
    (patch: Partial<CriteresEquipements>) => {
      const next = { ...criteres, ...patch };
      const nextParams = new URLSearchParams(params.toString());
      if (next.recherche) nextParams.set("q", next.recherche);
      else nextParams.delete("q");
      if (next.typeEquipement) nextParams.set("type", next.typeEquipement);
      else nextParams.delete("type");
      if (next.statut) nextParams.set("statut", next.statut);
      else nextParams.delete("statut");
      if (next.detention) nextParams.set("detention", next.detention);
      else nextParams.delete("detention");
      if (next.projetId) nextParams.set("projet", next.projetId);
      else nextParams.delete("projet");
      const query = nextParams.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [criteres, params, pathname, router],
  );

  const requeteParc = useQuery({
    queryKey: CLE_EQUIPEMENTS,
    queryFn: ({ signal }) => listerEquipements(signal),
  });

  const requeteProjets = useQuery({
    queryKey: CLE_LISTE_PROJETS,
    queryFn: ({ signal }) => listerProjets(signal),
  });

  const voirMontants = Boolean(requeteParc.data?.peutVoirMontants) && peutVoirMontantsDroit;
  const tous = useMemo(() => requeteParc.data?.equipements ?? [], [requeteParc.data]);
  const filtres = useMemo(() => filtrerEquipements(tous, criteres), [tous, criteres]);
  const filtresActifs = criteresEquipementsActifs(criteres);
  const kpis = useMemo(() => calculerIndicateursParc(tous), [tous]);
  const detailCourant = useMemo(
    () => tous.find((e) => e.id === equipementDetailId) ?? null,
    [tous, equipementDetailId],
  );

  const paysEffectif = pays || PAYS_TELEPHONE_DEFAUT;
  const projets = useMemo(() => requeteProjets.data ?? [], [requeteProjets.data]);

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("code", {
          id: "engin",
          header: t("colonnes.engin"),
          meta: { largeur: "principaleCompacte" },
          cell: ({ row }) => {
            const item = row.original;
            return (
              <div className="flex w-full min-w-0 flex-col items-start">
                <button
                  type="button"
                  onClick={() => setEquipementDetailId(item.id)}
                  className="max-w-full cursor-pointer border-0 bg-transparent p-0 text-left font-semibold text-neutral-900 hover:text-primary-600 hover:underline"
                >
                  <TexteTronque
                    texte={item.designation}
                    variante="colonne"
                    dansElementInteractif
                  />
                </button>
                <TexteTronque
                  texte={[item.code, item.categorie, item.immatriculationSerie]
                    .filter(Boolean)
                    .join(SEP)}
                  variante="colonne"
                  className="text-xs text-neutral-500 tabular-nums"
                />
              </div>
            );
          },
        }),
        colonne.accessor("typeEquipement", {
          id: "type",
          header: t("colonnes.type"),
          meta: { largeur: "indicateur" },
          cell: ({ row }) => (
            <Badge
              variante={row.original.typeEquipement === "ENGIN" ? "information" : "neutre"}
            >
              {t(`typesEquipement.${row.original.typeEquipement}`)}
            </Badge>
          ),
        }),
        colonne.accessor("typeDetention", {
          id: "detention",
          header: t("colonnes.detention"),
          meta: { largeur: "moyenne" },
          cell: ({ row }) => {
            const item = row.original;
            return (
              <div className="flex w-full min-w-0 flex-col items-start">
                <TexteTronque
                  texte={t(`detention.${item.typeDetention}`)}
                  variante="colonne"
                  className="text-sm font-medium text-neutral-900"
                />
                {item.typeDetention === "LOCATION" && item.loueurNom && (
                  <TexteTronque
                    texte={item.loueurNom}
                    variante="colonne"
                    className="text-xs text-neutral-500"
                  />
                )}
              </div>
            );
          },
        }),
        colonne.accessor("statut", {
          id: "statut",
          header: t("colonnes.statut"),
          meta: { largeur: "statut" },
          cell: ({ row }) => (
            <IconeStatutTableau
              icone={ICONE_STATUT_EQUIPEMENT[row.original.statut]}
              ton={badgeStatutVariante(row.original.statut)}
              libelle={t(`statuts.${row.original.statut}`)}
            />
          ),
        }),
        colonne.accessor("projetActuelNom", {
          id: "chantier",
          header: t("colonnes.chantier"),
          meta: { largeur: "moyenne" },
          cell: ({ row }) =>
            row.original.projetActuelNom ? (
              <TexteTronque texte={row.original.projetActuelNom} variante="colonne" />
            ) : (
              <span className="text-neutral-400">{t("sansDonnee")}</span>
            ),
        }),
        ...(voirMontants
          ? [
              colonne.display({
                id: "tarif",
                header: t("colonnes.tarifJour"),
                meta: { largeur: "montant", classe: "tabular-nums whitespace-nowrap" },
                cell: ({ row }) =>
                  row.original.tarifJournalierCentimes !== undefined &&
                  row.original.tarifJournalierCentimes !== null ? (
                    <span className="font-medium text-neutral-900">
                      {formaterMontant(row.original.tarifJournalierCentimes)}
                    </span>
                  ) : (
                    <span className="text-neutral-400">{t("sansDonnee")}</span>
                  ),
              }),
            ]
          : []),
        colonne.display({
          id: "actions",
          header: t("colonnes.actions"),
          meta: { largeur: "actionsCompactes", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const item = row.original;
            const actionsLigne: ActionMenuTableau[] = [
              {
                id: "consulter",
                icone: <Eye />,
                libelle: t("actions.consulter", { nom: item.designation }),
                onClick: () => setEquipementDetailId(item.id),
              },
            ];
            if (peutGerer) {
              actionsLigne.push({
                id: "modifier",
                icone: <Pencil />,
                libelle: t("actions.modifier", { nom: item.designation }),
                onClick: () => setTiroirForm({ mode: "modifier", equipement: item }),
              });
            }
            return <GroupeActionsTableau actions={actionsLigne} />;
          },
        }),
      ]),
    [t, voirMontants, peutGerer],
  );

  const exporter = useMemo<ExportTableau<EquipementParc>>(
    () => ({
      nomFichier: t("export.nomFichier"),
      titre: t("titre"),
      colonnes: [
        { entete: t("export.code"), valeur: (e) => e.code },
        { entete: t("export.type"), valeur: (e) => t(`typesEquipement.${e.typeEquipement}`) },
        { entete: t("export.designation"), valeur: (e) => e.designation },
        { entete: t("export.categorie"), valeur: (e) => e.categorie },
        { entete: t("export.detention"), valeur: (e) => t(`detention.${e.typeDetention}`) },
        { entete: t("export.loueur"), valeur: (e) => e.loueurNom },
        { entete: t("export.statut"), valeur: (e) => t(`statuts.${e.statut}`) },
        { entete: t("export.chantier"), valeur: (e) => e.projetActuelNom },
        ...(voirMontants
          ? [
              {
                entete: t("export.tarifJour"),
                valeur: (e: EquipementParc) =>
                  e.tarifJournalierCentimes !== undefined && e.tarifJournalierCentimes !== null
                    ? Math.round(e.tarifJournalierCentimes / 100)
                    : "",
              },
            ]
          : []),
      ],
    }),
    [t, voirMontants],
  );

  const outilsFiltres = (
    <>
      <RechercheTableau
        valeur={criteres.recherche}
        onChangement={(recherche) => majCriteres({ recherche })}
        libelle={t("filtres.rechercheLabel")}
        placeholder={t("filtres.recherchePlaceholder")}
      />
      <FiltreTableau<TypeEquipementParc>
        valeur={criteres.typeEquipement}
        onChangement={(typeEquipement) => majCriteres({ typeEquipement })}
        libelle={t("filtres.typeLabel")}
        libelleTous={t("filtres.typeTous")}
        options={TYPES_EQUIPEMENT_PARC.map((tp) => ({
          valeur: tp,
          libelle: t(`typesEquipement.${tp}`),
        }))}
      />
      <FiltreTableau<FiltreStatutEquipementParc>
        valeur={criteres.statut}
        onChangement={(statut) => majCriteres({ statut })}
        libelle={t("filtres.statutLabel")}
        libelleTous={t("filtres.statutTous")}
        options={[
          ...STATUTS_EQUIPEMENT_PARC.map((s) => ({
            valeur: s as FiltreStatutEquipementParc,
            libelle: t(`statuts.${s}`),
          })),
          {
            valeur: "EN_PANNE_OU_MAINTENANCE",
            libelle: t("statuts.EN_PANNE_OU_MAINTENANCE"),
          },
        ]}
      />
      <FiltreTableau<TypeDetentionEquipement>
        valeur={criteres.detention}
        onChangement={(detention) => majCriteres({ detention })}
        libelle={t("filtres.detentionLabel")}
        libelleTous={t("filtres.detentionTous")}
        options={TYPES_DETENTION_EQUIPEMENT.map((d) => ({
          valeur: d,
          libelle: t(`detention.${d}`),
        }))}
      />
      {projets.length > 0 && (
        <FiltreTableau<string>
          valeur={criteres.projetId}
          onChangement={(projetId) => majCriteres({ projetId })}
          libelle={t("filtres.chantierLabel")}
          libelleTous={t("filtres.chantierTous")}
          options={projets.map((p) => ({ valeur: p.id, libelle: p.nom }))}
        />
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <EnTetePage titre={t("titre")} description={t("sousTitre")} />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TuileIndicateur
          libelle={t("kpi.total")}
          valeur={kpis.total}
          sousLigne={t("kpi.detailNature", {
            engins: kpis.totalEngins,
            materiels: kpis.totalMateriels,
          })}
          icone={Truck}
          ton="neutre"
          actif={criteres.statut === ""}
          onClick={() => majCriteres({ statut: "" })}
        />
        <TuileIndicateur
          libelle={t("kpi.disponibles")}
          valeur={kpis.disponibles}
          sousLigne={t("kpi.detailNature", {
            engins: kpis.disponiblesEngins,
            materiels: kpis.disponiblesMateriels,
          })}
          icone={CheckCircle2}
          ton="succes"
          actif={criteres.statut === "DISPONIBLE"}
          onClick={() =>
            majCriteres({
              statut: criteres.statut === "DISPONIBLE" ? "" : "DISPONIBLE",
            })
          }
        />
        <TuileIndicateur
          libelle={t("kpi.affectes")}
          valeur={kpis.affectes}
          sousLigne={t("kpi.detailNature", {
            engins: kpis.affectesEngins,
            materiels: kpis.affectesMateriels,
          })}
          icone={Truck}
          ton="primaire"
          actif={criteres.statut === "AFFECTE"}
          onClick={() =>
            majCriteres({
              statut: criteres.statut === "AFFECTE" ? "" : "AFFECTE",
            })
          }
        />
        <TuileIndicateur
          libelle={t("kpi.maintenance")}
          valeur={kpis.maintenanceOuPanne}
          sousLigne={t("kpi.detailPanne", {
            pannes: kpis.enPanne,
            entretiens: kpis.enMaintenance,
          })}
          icone={Wrench}
          ton={kpis.maintenanceOuPanne > 0 ? "avertissement" : "neutre"}
          actif={criteres.statut === "EN_PANNE_OU_MAINTENANCE"}
          onClick={() =>
            majCriteres({
              statut:
                criteres.statut === "EN_PANNE_OU_MAINTENANCE" ? "" : "EN_PANNE_OU_MAINTENANCE",
            })
          }
        />
      </section>

      {requeteParc.isPending ? (
        <EtatChargement message={t("chargement")} />
      ) : requeteParc.isError ? (
        <EtatErreur onReessayer={() => void requeteParc.refetch()} />
      ) : (
        <>
          <div className="hidden md:block">
            <TableauListe
              colonnes={colonnes}
              donnees={filtres}
              cleLigne={(item) => item.id}
              messageVide={filtresActifs ? t("aucunResultatFiltre") : t("aucunEquipement")}
              exporter={exporter}
              filtresActifs={filtresActifs}
              onReinitialiser={() =>
                majCriteres({
                  recherche: "",
                  typeEquipement: "",
                  statut: "",
                  detention: "",
                  projetId: "",
                })
              }
              cleCriteres={`${criteres.recherche}|${criteres.typeEquipement}|${criteres.statut}|${criteres.detention}|${criteres.projetId}`}
              outils={outilsFiltres}
              actions={
                peutGerer && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setTiroirForm({ mode: "creer" })}
                  >
                    <Plus aria-hidden="true" />
                    <span>{t("boutonAjouter")}</span>
                  </Button>
                )
              }
            />
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            <div className="flex flex-wrap items-center gap-2">
              {outilsFiltres}
              {filtresActifs && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    majCriteres({
                      recherche: "",
                      typeEquipement: "",
                      statut: "",
                      detention: "",
                      projetId: "",
                    })
                  }
                >
                  {tDt("reinitialiserFiltres")}
                </Button>
              )}
              {peutGerer && (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-[44px] w-full"
                  onClick={() => setTiroirForm({ mode: "creer" })}
                >
                  <Plus aria-hidden="true" />
                  <span>{t("boutonAjouter")}</span>
                </Button>
              )}
            </div>

            {filtres.length === 0 ? (
              <p className="rounded-cadre border border-neutral-200 bg-card p-4 text-center text-sm text-neutral-500">
                {filtresActifs ? t("aucunResultatFiltre") : t("aucunEquipement")}
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {filtres.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2.5 rounded-cadre border border-neutral-200 bg-card p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setEquipementDetailId(item.id)}
                        className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                      >
                        <p className="truncate text-sm font-semibold text-neutral-900">
                          {item.designation}
                        </p>
                        <p className="text-xs text-neutral-500 tabular-nums">
                          {[
                            item.code,
                            t(`typesEquipement.${item.typeEquipement}`),
                            t(`detention.${item.typeDetention}`),
                            item.loueurNom,
                          ]
                            .filter(Boolean)
                            .join(SEP)}
                        </p>
                      </button>
                      <Badge variante={badgeStatutVariante(item.statut)}>
                        {t(`statuts.${item.statut}`)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
                      <span>{item.projetActuelNom || t("nonAffecte")}</span>
                      {voirMontants &&
                        item.tarifJournalierCentimes !== undefined &&
                        item.tarifJournalierCentimes !== null && (
                          <span className="font-semibold text-neutral-900 tabular-nums">
                            {formaterMontant(item.tarifJournalierCentimes)}
                          </span>
                        )}
                    </div>
                    <div className="flex items-center justify-end gap-2 border-t border-neutral-100 pt-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-[44px]"
                        onClick={() => setEquipementDetailId(item.id)}
                      >
                        <Eye aria-hidden="true" />
                        <span>{t("actions.ouvrirFiche")}</span>
                      </Button>
                      {peutGerer && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("actions.modifier", { nom: item.designation })}
                          onClick={() => setTiroirForm({ mode: "modifier", equipement: item })}
                        >
                          <Pencil />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {tiroirForm && (
        <TiroirEquipement
          equipement={tiroirForm.mode === "modifier" ? tiroirForm.equipement : null}
          paysDefaut={paysEffectif}
          voirMontants={voirMontants}
          onFermer={() => setTiroirForm(null)}
        />
      )}

      {detailCourant && (
        <TiroirDetailEquipement
          equipement={detailCourant}
          peutGerer={peutGerer}
          voirMontants={voirMontants}
          onModifier={(cible) => {
            setEquipementDetailId(null);
            setTiroirForm({ mode: "modifier", equipement: cible });
          }}
          onFermer={() => setEquipementDetailId(null)}
        />
      )}
    </div>
  );
}
