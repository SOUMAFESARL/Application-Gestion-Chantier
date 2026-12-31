"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Eye,
  FileDown,
  History,
  ListChecks,
  Lock,
  Mail,
  Pencil,
  Phone,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { ReactNode } from "react";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { lireProfilLocal, obtenirProfilMoi } from "@/features/auth/api";
import { lireJournal } from "@/features/chantier/adaptateur";
import { cleJournalProjet } from "@/features/chantier/cles";
import { dernierRapportSoumis } from "@/features/chantier/regles";
import type { EntreeJournal } from "@/features/chantier/types";
import { lireVerrouEtudes } from "@/features/etudes/adaptateur";
import { cleVerrouEtudes } from "@/features/etudes/cles";
import type { VerrouEtudesProjet } from "@/features/etudes/types";
import {
  PERMISSIONS,
  peutCadrerProjet,
  peutDesignerChefProjet,
  useDroits,
} from "@/features/habilitations";
import {
  lireHistoriqueSante,
  lireProjet,
  lireSanteProjet,
  lireStatistiques,
  listerAffectationsCollaborateurs,
  listerEquipes,
  telechargerContratProjet,
  telechargerOrdreServiceProjet,
} from "@/features/projets/adaptateur";
import {
  cleAffectationsCollaborateurs,
  cleEquipes,
  cleHistoriqueSante,
  cleProjet,
  cleSanteProjet,
  cleStatistiques,
} from "@/features/projets/cles";
import { useGestionProjet } from "@/features/projets/components/GestionProjet";
import {
  aDureeContractuelle,
  aProlongationContractuelle,
  budgetEnVigueur,
  budgetRestant,
  depassementDecoupage,
  dureeContractuelleTotale,
  ecartAvancement,
  echeancierProjet,
  effectifProjet,
  estEnRetard,
  largeurJauge,
  niveauBudget,
  nombreBlocagesOuverts,
  nomFichierSansExtension,
  principalePenalite,
  ratioConsommationBudget,
  ROLE_PROJET_PAR_FONCTION,
  sourcePlafondBudget,
  tonSante,
} from "@/features/projets/regles";
import type { NiveauBudget } from "@/features/projets/regles";
import type {
  AffectationCollaborateur,
  BadgeSante,
  ContratProjet,
  Equipe,
  Projet,
  SanteProjet,
  StatistiquesProjet,
} from "@/features/projets/types";
import { afficherTelephone } from "@/features/referentiels/telephone";
import {
  ABSENT,
  ecartDepuisRetard,
  formaterDate,
  formaterDuree,
  formaterDureeCalendaire,
  formaterEcartAvancement,
  formaterMontant,
  formaterMontantCourt,
  formaterPourcentage,
  tonEcartAvancement,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  BLOC,
  FOND_INDICATEUR,
  type FondIndicateur,
} from "../classes";
import {
  AffectationsCollaborateurs,
  FenetreRemplacement,
  TiroirAffectationCollaborateur,
} from "./AffectationsCollaborateurs";
import { EquipeEncadrement } from "./EquipeEncadrement";

/**
 * La synthèse d'un chantier : quatre indicateurs de pilotage épurés
 * (échéancier, budget, avancement, santé), les informations essentielles et
 * pièces contractuelles, le suivi terrain en temps réel (tâches, équipes,
 * blocages, dernier rapport et verrou d'études sur marché public), puis la
 * section unifiée de l'équipe du chantier.
 *
 * Aucun calcul métier ici : tous vivent dans `features/projets/regles` et
 * `features/chantier/regles`.
 */

const JAUGE_BUDGET: Record<NiveauBudget, string> = {
  conforme: "bg-succes",
  alerte: "bg-avertissement",
  depassement: "bg-erreur",
};

const TEXTE_BUDGET: Record<NiveauBudget, string> = {
  conforme: "text-succes",
  alerte: "text-avertissement",
  depassement: "text-erreur",
};

const ICONE: Record<Exclude<FondIndicateur, "neutre">, string> = {
  primaire: "text-primary-600",
  secondaire: "text-secondary-700",
  succes: "text-succes",
  avertissement: "text-avertissement",
  erreur: "text-erreur",
  information: "text-information",
};

/** Le filet qui sépare les chiffres secondaires, lisible sur n'importe quel fond. */
const FILET = "mt-auto border-0 border-t border-solid border-neutral-900/10 pt-3";

export function FicheProjet({ projetId }: { projetId: string }) {
  const t = useTranslations("ficheProjet");
  const tApercu = useTranslations("uiGenerique.apercuDocument");

  const requete = useQuery({
    queryKey: cleProjet(projetId),
    queryFn: () => lireProjet(projetId),
  });
  const requeteEquipes = useQuery({
    queryKey: cleEquipes(projetId),
    queryFn: ({ signal }) => listerEquipes(projetId, signal),
  });
  const requeteStatistiques = useQuery({
    queryKey: cleStatistiques(projetId),
    queryFn: ({ signal }) => lireStatistiques(projetId, signal),
  });
  const requeteSante = useQuery({
    queryKey: cleSanteProjet(projetId),
    queryFn: () => lireSanteProjet(projetId),
  });

  const { retirerEncadrement, cadrer, modaux } = useGestionProjet(() => undefined);
  const { droits, peutSurProjet, voitMontants } = useDroits();

  const [ajout, setAjout] = useState<{ role: string; rang: number } | null>(null);
  const [remplacement, setRemplacement] = useState<AffectationCollaborateur | null>(null);
  const [apercuPiece, setApercuPiece] = useState<CibleApercuDocument | null>(null);

  const requeteAffectations = useQuery({
    queryKey: cleAffectationsCollaborateurs(projetId),
    queryFn: ({ signal }) => listerAffectationsCollaborateurs(projetId, signal),
  });

  const projet = requete.data;
  const peutLireJournal = Boolean(
    projet && peutSurProjet(PERMISSIONS.CHANTIER_LIRE, projet),
  );
  const peutLireVerrouEtudes = Boolean(
    projet &&
      projet.natureProjet === "PUBLIC" &&
      peutSurProjet(PERMISSIONS.ETUDES_LIRE, projet),
  );

  const requeteJournal = useQuery({
    queryKey: cleJournalProjet(projetId),
    queryFn: ({ signal }) => lireJournal(signal, { projetId }),
    enabled: peutLireJournal,
  });

  const requeteVerrouEtudes = useQuery({
    queryKey: cleVerrouEtudes(projetId),
    queryFn: ({ signal }) => lireVerrouEtudes(projetId, signal),
    enabled: peutLireVerrouEtudes,
  });

  const requeteProfil = useQuery({
    queryKey: ["profil-moi"],
    queryFn: obtenirProfilMoi,
  });
  const profilRetrait = useMemo(() => {
    const p = requeteProfil.data ?? lireProfilLocal();
    if (!p) return null;
    return {
      id: p.id,
      estDg: Boolean(p.is_dg || p.role_global === "DG"),
      estAdministrateur: Boolean(p.role_global === "AD" || p.role_global === "ADMIN"),
    };
  }, [requeteProfil.data]);

  const synthese = requeteStatistiques.data ?? projet?.statistiques ?? null;
  const dernierRapport = useMemo(
    () => (requeteJournal.data ? dernierRapportSoumis(requeteJournal.data.entrees) : null),
    [requeteJournal.data],
  );

  // Le cadre (`CadreFicheProjet`) n'affiche l'onglet qu'une fois le projet lu et visible.
  if (!projet) return null;

  const lieu = [projet.quartier, projet.ville].filter(Boolean).join(", ");
  const cadrable = peutCadrerProjet(projet, droits);
  const contratActif = projet.contratActif ?? projet.contrats[0] ?? null;
  const anciennesVersions = projet.historiqueContrats.filter(
    (c) => !c.estActif && c.id !== contratActif?.id,
  );

  async function telechargerContrat(contrat: ContratProjet) {
    try {
      const blob = await telechargerContratProjet(projetId, contrat.id);
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(blob);
      lien.download = contrat.nom;
      lien.click();
      URL.revokeObjectURL(lien.href);
    } catch {
      toast.error(t("informations.erreurTelechargement"));
    }
  }

  function apercevoirContrat(contrat: ContratProjet) {
    setApercuPiece({
      id: `fiche-contrat:${contrat.id}`,
      nom: contrat.nomSansExtension || nomFichierSansExtension(contrat.nom),
      nomFichier: contrat.nom,
      chargerApercu: () => telechargerContratProjet(projetId, contrat.id),
      onTelecharger: () => void telechargerContrat(contrat),
    });
  }

  return (
    <div className="flex w-full flex-col gap-6">
      {/* Indicateurs de pilotage : échéancier, budget, avancement, santé. */}
      <section
        className={cn(
          "grid gap-4 max-lg:grid-cols-1",
          voitMontants
            ? "grid-cols-4 max-2xl:grid-cols-2"
            : "grid-cols-3 max-xl:grid-cols-2",
        )}
      >
        <CarteCalendrier
          projet={projet}
          onDefinir={cadrable ? () => cadrer(projet, "planning") : undefined}
        />
        {voitMontants && (
          <CarteBudget
            projet={projet}
            onDefinir={cadrable ? () => cadrer(projet, "budget") : undefined}
          />
        )}
        <CarteAvancement
          projet={projet}
          avancementReel={
            requeteStatistiques.data?.avancement ??
            projet.statistiques?.avancement ??
            undefined
          }
        />
        <CarteSante projet={projet} sante={requeteSante.data} />
      </section>

      <div className="grid grid-cols-2 items-start gap-6 max-[1100px]:grid-cols-1">
        <Bloc titre={t("informations.titre")}>
          <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 max-sm:grid-cols-1">
            <Information libelle={t("informations.reference")}>
              <span className="font-mono">{projet.reference}</span>
            </Information>
            <Information libelle={t("informations.localisation")}>
              {lieu || ABSENT}
            </Information>
            <Information libelle={t("informations.maitreOuvrage")}>
              <span className="font-semibold">{projet.client.raisonSociale}</span>
              {(projet.client.telephone || projet.client.email) && (
                <span className="mt-1 flex flex-col gap-0.5 text-xs text-neutral-600">
                  {projet.client.telephone && (
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Phone size={12} aria-hidden="true" />
                      {afficherTelephone(projet.client.telephone)}
                    </span>
                  )}
                  {projet.client.email && (
                    <a
                      href={`mailto:${projet.client.email}`}
                      className="inline-flex items-center gap-1.5 text-primary-600 no-underline hover:underline"
                    >
                      <Mail size={12} aria-hidden="true" />
                      {projet.client.email}
                    </a>
                  )}
                </span>
              )}
            </Information>
            <Information libelle={t("informations.maitreOeuvre")}>
              {projet.maitreOeuvre ?? (
                <span className="text-neutral-600">
                  {t("informations.nonRenseigne")}
                </span>
              )}
            </Information>
            <Information libelle={t("informations.ordreService")}>
              {projet.ordreService ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      projet.ordreService &&
                      setApercuPiece({
                        id: `fiche-os:${projet.id}`,
                        nom: projet.ordreService.nom,
                        nomFichier:
                          projet.ordreService.nom ||
                          `ordre-service-${projet.reference}`,
                        chargerApercu: () =>
                          telechargerOrdreServiceProjet(projet.id),
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left text-sm font-medium text-primary-600 hover:underline"
                  >
                    <Eye size={14} aria-hidden="true" />
                    <span className="truncate">{projet.ordreService.nom}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const blob = await telechargerOrdreServiceProjet(projet.id);
                        const lien = document.createElement("a");
                        lien.href = URL.createObjectURL(blob);
                        lien.download =
                          projet.ordreService?.nom ||
                          `ordre-service-${projet.reference}`;
                        lien.click();
                        URL.revokeObjectURL(lien.href);
                      } catch {
                        toast.error(t("informations.erreurTelechargement"));
                      }
                    }}
                    aria-label={tApercu("telecharger")}
                    title={tApercu("telecharger")}
                    className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs font-medium text-neutral-600 hover:text-primary-600 hover:underline"
                  >
                    <FileDown size={13} aria-hidden="true" />
                    <span>{tApercu("telecharger")}</span>
                  </button>
                </div>
              ) : (
                <span className="text-neutral-600">
                  {t("informations.nonRenseigne")}
                </span>
              )}
            </Information>
            {(contratActif || anciennesVersions.length > 0) && (
              <Information libelle={t("informations.contrats")} large>
                <div className="flex flex-wrap items-center gap-2">
                  {contratActif && (
                    <>
                      <button
                        type="button"
                        onClick={() => apercevoirContrat(contratActif)}
                        className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left text-sm font-medium text-primary-600 hover:underline"
                      >
                        <Eye size={14} aria-hidden="true" />
                        <span>
                          {contratActif.nomSansExtension ||
                            nomFichierSansExtension(contratActif.nom)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void telechargerContrat(contratActif)}
                        className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs font-medium text-neutral-600 hover:text-primary-600 hover:underline"
                      >
                        <FileDown size={13} aria-hidden="true" />
                        <span>{tApercu("telecharger")}</span>
                      </button>
                      {(contratActif.version > 1 ||
                        anciennesVersions.length > 0) && (
                        <Badge variante="primaire">
                          {t("informations.versionContrat", {
                            version: contratActif.version,
                          })}
                        </Badge>
                      )}
                    </>
                  )}
                  {anciennesVersions.length > 0 && (
                    <Link
                      href={`/projets/${projet.id}/avenants`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 no-underline transition-colors hover:text-primary-600 hover:underline"
                    >
                      <History size={13} aria-hidden="true" />
                      <span>
                        {t("informations.voirHistoriqueContrats", {
                          nombre: anciennesVersions.length,
                        })}
                      </span>
                    </Link>
                  )}
                </div>
              </Information>
            )}
            {projet.description && (
              <Information libelle={t("informations.description")} large>
                <span className="text-pretty text-neutral-700">
                  {projet.description}
                </span>
              </Information>
            )}
          </dl>
        </Bloc>

        <BlocSuiviTerrain
          projet={projet}
          synthese={synthese}
          statistiquesEnCours={requeteStatistiques.isPending}
          statistiquesEnErreur={requeteStatistiques.isError}
          onReessayerStatistiques={() => void requeteStatistiques.refetch()}
          equipes={requeteEquipes.data}
          equipesChargees={requeteEquipes.isSuccess}
          sante={requeteSante.data}
          peutLireJournal={peutLireJournal}
          journalCharge={requeteJournal.isSuccess}
          dernierRapport={dernierRapport}
          peutLireVerrouEtudes={peutLireVerrouEtudes}
          verrouEtudes={requeteVerrouEtudes.data}
        />
      </div>

      {/* Section unifiée : contact chef de projet + tableau unique des collaborateurs. */}
      <section className={cn(BLOC, "flex flex-col gap-5 p-4 shadow-md sm:p-5")}>
        <EquipeEncadrement
          embarque
          projet={projet}
          profil={profilRetrait}
          peutDesigner={peutDesignerChefProjet(projet, droits)}
          onDesignerChefProjet={() => {
            const chef = projet.chefProjet;
            const affectationChef = chef
              ? requeteAffectations.data?.find((a) => a.utilisateur.id === chef.id)
              : undefined;
            if (affectationChef) {
              setRemplacement(affectationChef);
              return;
            }
            setAjout((courant) => ({
              role: ROLE_PROJET_PAR_FONCTION.CHEF_PROJET,
              rang: (courant?.rang ?? 0) + 1,
            }));
          }}
          onRetirerChefProjet={(intervenant, affectationId, roleLibelle) =>
            retirerEncadrement({
              projet,
              fonction: "CHEF_PROJET",
              intervenant,
              affectationId,
              roleLibelle,
            })
          }
        />
        <AffectationsCollaborateurs projet={projet} embarque />
      </section>

      {ajout && (
        <TiroirAffectationCollaborateur
          key={ajout.rang}
          projet={projet}
          affectation={null}
          roleInitial={ajout.role}
          onFermer={() => setAjout(null)}
        />
      )}
      {remplacement && (
        <FenetreRemplacement
          projet={projet}
          affectation={remplacement}
          onFermer={() => setRemplacement(null)}
        />
      )}

      {modaux}

      <VisionneuseDocumentModal
        cible={apercuPiece}
        onFermer={() => setApercuPiece(null)}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Les cartes de chiffres clés.
 * ------------------------------------------------------------------ */

function CarteCle({
  icone,
  titre,
  pastille,
  mention,
  children,
}: {
  icone: ReactNode;
  titre: string;
  pastille: keyof typeof ICONE;
  /** Ce qui se lit à droite du titre : un badge d'état. */
  mention?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "@container flex min-w-0 flex-col gap-4 rounded-cadre border border-solid p-4 shadow-md sm:p-5",
        FOND_INDICATEUR[pastille],
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-cadre",
              "bg-neutral-0 shadow-xs",
              ICONE[pastille],
            )}
            aria-hidden="true"
          >
            {icone}
          </span>
          <h2 className="m-0 text-base font-semibold text-balance text-neutral-900">
            {titre}
          </h2>
        </div>
        {mention}
      </header>
      {children}
    </section>
  );
}

/** Une barre de progression, avec un repère facultatif (l'avancement théorique). */
function Jauge({
  valeur,
  className,
  repere,
  libelleRepere,
}: {
  valeur: number;
  className: string;
  repere?: number;
  libelleRepere?: string;
}) {
  return (
    <div className="relative h-2.5 rounded-full bg-neutral-0">
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-300",
          className,
        )}
        style={{ width: `${largeurJauge(valeur)}%` }}
      />
      {repere !== undefined && (
        <div
          title={libelleRepere}
          className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 rounded-sm bg-neutral-900"
          style={{ left: `${largeurJauge(repere)}%` }}
        />
      )}
    </div>
  );
}

/** Un chiffre secondaire sous le chiffre principal d'une carte. */
function Detail({
  libelle,
  valeur,
  className,
}: {
  libelle: string;
  valeur: string;
  className?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-neutral-600">{libelle}</span>
      <span
        className={cn(
          "text-sm font-semibold tabular-nums text-neutral-900",
          className,
        )}
      >
        {valeur}
      </span>
    </div>
  );
}

function BoutonCadrage({
  defini,
  onClick,
  libelle,
}: {
  defini: boolean;
  onClick: () => void;
  libelle?: string;
}) {
  const t = useTranslations("projets.cadrage");
  return (
    <Button
      type="button"
      size="sm"
      variant={defini ? "ghost" : "default"}
      className={cn(defini && "h-7 px-2 text-xs")}
      onClick={onClick}
    >
      <Pencil aria-hidden="true" />
      {libelle ?? (defini ? t("modifier") : t("definir"))}
    </Button>
  );
}

function NonDefini({ onDefinir }: { onDefinir?: () => void }) {
  const t = useTranslations("projets.cadrage");
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xl font-bold text-neutral-600 @[17rem]:text-2xl">
        {t("nonDefini")}
      </span>
      {!onDefinir && (
        <span className="text-xs text-neutral-600">{t("attenteChefProjet")}</span>
      )}
    </div>
  );
}

function CarteCalendrier({
  projet,
  onDefinir,
}: {
  projet: Projet;
  onDefinir?: () => void;
}) {
  const t = useTranslations("ficheProjet.calendrier");
  const tReprog = useTranslations("projets.reprogrammation");
  const echeancier = echeancierProjet(projet);
  const depasse =
    echeancier.joursRestants !== null && echeancier.joursRestants < 0;
  const aDebutContractuel = Boolean(projet.dateDebutContractuelle);
  const aDuree = aDureeContractuelle(projet);
  const aProlongation = aProlongationContractuelle(projet);
  const dureeTotale = dureeContractuelleTotale(projet);
  const aPrevisionnel = Boolean(projet.dateDebutPrevue && projet.dateFinPrevue);

  let mention: ReactNode;
  if (projet.dateFinReelle) {
    mention = (
      <Badge variante="succes">
        {t("termineLe", { date: formaterDate(projet.dateFinReelle) })}
      </Badge>
    );
  } else if (!aPrevisionnel) {
    mention = onDefinir ? (
      <BoutonCadrage defini={false} onClick={onDefinir} />
    ) : undefined;
  } else if (echeancier.joursRestants === null) {
    mention = <Badge variante="neutre">{t("clos")}</Badge>;
  } else if (depasse) {
    mention = (
      <Badge variante="erreur">
        {t("echeanceDepassee", { jours: Math.abs(echeancier.joursRestants) })}
      </Badge>
    );
  } else {
    mention = (
      <Badge variante="primaire">
        {t("joursRestants", { jours: echeancier.joursRestants })}
      </Badge>
    );
  }

  return (
    <CarteCle
      icone={<CalendarDays size={18} />}
      titre={t("titre")}
      pastille={depasse ? "erreur" : "primaire"}
      mention={mention}
    >
      {aPrevisionnel ? (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-neutral-600">{t("debutPrevu")}</span>
              <span className="whitespace-nowrap text-lg font-bold tabular-nums text-neutral-900 @[20rem]:text-xl">
                {formaterDate(projet.dateDebutPrevue)}
              </span>
            </div>
            <ArrowRight
              size={16}
              className="mt-4 shrink-0 text-neutral-600"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-neutral-600">{t("finPrevue")}</span>
              <span
                className={cn(
                  "whitespace-nowrap text-lg font-bold tabular-nums @[20rem]:text-xl",
                  depasse ? "text-erreur" : "text-neutral-900",
                )}
              >
                {formaterDate(projet.dateFinPrevue)}
              </span>
            </div>
          </div>

          {echeancier.tempsEcoule !== null && (
            <div className="flex flex-col gap-1">
              <Jauge
                valeur={echeancier.tempsEcoule}
                className={depasse ? "bg-erreur" : "bg-primary-500"}
              />
              <span className="text-xs tabular-nums text-neutral-600">
                {t("tempsEcoule", { valeur: echeancier.tempsEcoule })}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
            <span>
              {t("duree", {
                duree: formaterDuree(projet.duree ?? echeancier.duree),
              })}
            </span>
            <span>
              {projet.dateDebutReelle
                ? t("debutReel", { date: formaterDate(projet.dateDebutReelle) })
                : t("nonDemarre")}
            </span>
          </div>
        </>
      ) : (
        <NonDefini onDefinir={onDefinir} />
      )}

      {/* Ligne de synthèse contractuelle compacte renvoyant vers Contrat & Avenants. */}
      <div className={cn(FILET, "flex flex-wrap items-center justify-between gap-2 text-xs")}>
        <Link
          href={`/projets/${projet.id}/avenants`}
          className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-neutral-700 no-underline transition-colors hover:text-primary-700 hover:underline"
        >
          {aDebutContractuel && projet.dateFinContractuelle ? (
            <>
              <span className="font-medium tabular-nums">
                {t("resumeFinContractuelle", {
                  date: formaterDate(projet.dateFinContractuelle),
                })}
              </span>
              {aProlongation && (
                <span className="font-semibold text-primary-700">
                  {t("avenantsDelaiCourt", {
                    duree: formaterDureeCalendaire({
                      annees: projet.prolongationAnnees,
                      mois: projet.prolongationMois,
                      jours: projet.prolongationJours,
                    }),
                  })}
                </span>
              )}
            </>
          ) : (
            <span className="text-neutral-600">
              {!aDebutContractuel && !aDuree
                ? t("attenteCadreContractuel")
                : !aDebutContractuel
                  ? t("attenteOs")
                  : dureeTotale
                    ? t("dureeContractuelle", {
                        duree: formaterDureeCalendaire(dureeTotale),
                      })
                    : t("attenteDuree")}
            </span>
          )}
          <ChevronRight size={13} className="shrink-0" aria-hidden="true" />
        </Link>
        {aPrevisionnel && onDefinir && (
          <BoutonCadrage
            defini
            onClick={onDefinir}
            libelle={tReprog("modifierDates")}
          />
        )}
      </div>
    </CarteCle>
  );
}

function CarteBudget({
  projet,
  onDefinir,
}: {
  projet: Projet;
  onDefinir?: () => void;
}) {
  const t = useTranslations("ficheProjet.budget");
  const ratio = ratioConsommationBudget(
    budgetEnVigueur(projet),
    projet.budgetConsomme,
  );
  const niveau = niveauBudget(ratio);
  const restant = budgetRestant(projet);
  const depasseDecoupage = depassementDecoupage(projet);
  const sourcePlafond = sourcePlafondBudget(projet);
  const aBudgetContractuel = projet.budgetCourant !== null;
  const boutonEnTete =
    !ratio && onDefinir && !aBudgetContractuel && projet.budgetInitial === null;

  return (
    <CarteCle
      icone={<Wallet size={18} />}
      titre={t("titre")}
      pastille={
        niveau === "depassement" || (depasseDecoupage ?? 0) > 0
          ? "erreur"
          : "secondaire"
      }
      mention={
        ratio !== null && niveau ? (
          <span
            className={cn(
              "text-sm font-semibold tabular-nums",
              TEXTE_BUDGET[niveau],
            )}
          >
            {t("ratio", { valeur: ratio })}
          </span>
        ) : (
          boutonEnTete && <BoutonCadrage defini={false} onClick={onDefinir} />
        )
      }
    >
      <div className="flex flex-col gap-1">
        {aBudgetContractuel ? (
          <>
            <span className="text-xs text-neutral-600">{t("contractuel")}</span>
            <span className="whitespace-nowrap text-xl font-bold tabular-nums text-neutral-900 @[17rem]:text-2xl">
              {formaterMontant(projet.budgetCourant)}
            </span>
            {projet.montantAvenants > 0 && (
              <Link
                href={`/projets/${projet.id}/avenants`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 no-underline hover:underline"
              >
                <span className="tabular-nums">
                  {t("dontAvenants", {
                    montant: formaterMontantCourt(projet.montantAvenants),
                  })}
                </span>
                <ChevronRight size={12} aria-hidden="true" />
              </Link>
            )}
          </>
        ) : (
          <>
            <span className="text-xs text-neutral-600">{t("initial")}</span>
            {projet.budgetInitial !== null ? (
              <span className="whitespace-nowrap text-xl font-bold tabular-nums text-neutral-900 @[17rem]:text-2xl">
                {formaterMontant(projet.budgetInitial)}
              </span>
            ) : (
              <NonDefini onDefinir={onDefinir} />
            )}
            <Link
              href={`/projets/${projet.id}/avenants`}
              className="inline-flex items-center gap-1 text-xs text-neutral-600 no-underline hover:text-primary-700 hover:underline"
            >
              <span>{t("sansContratCourt")}</span>
              <ChevronRight size={12} aria-hidden="true" />
            </Link>
          </>
        )}
      </div>

      {ratio !== null && niveau && (
        <Jauge valeur={ratio} className={JAUGE_BUDGET[niveau]} />
      )}

      <div className={cn(FILET, "flex flex-col gap-2.5")}>
        <div className="grid grid-cols-2 gap-3">
          <Detail
            libelle={t("consomme")}
            valeur={
              projet.budgetConsomme === null
                ? ABSENT
                : formaterMontantCourt(projet.budgetConsomme)
            }
          />
          <Detail
            libelle={restant !== null && restant < 0 ? t("depasse") : t("restant")}
            valeur={
              restant === null ? ABSENT : formaterMontantCourt(Math.abs(restant))
            }
            className={cn(restant !== null && restant < 0 && "text-erreur")}
          />
        </div>

        {projet.budgetDecoupage !== null && projet.budgetDecoupage > 0 && (
          <div className="flex flex-col gap-1">
            <Link
              href={`/projets/${projet.id}/etudes-dqe`}
              className={cn(
                "inline-flex items-center justify-between gap-2 text-xs no-underline transition-colors hover:underline",
                (depasseDecoupage ?? 0) > 0
                  ? "font-medium text-erreur"
                  : "text-neutral-600 hover:text-primary-700",
              )}
            >
              <span>{t("decoupage")}</span>
              <span className="inline-flex items-center gap-0.5 font-semibold tabular-nums">
                {formaterMontantCourt(projet.budgetDecoupage)}
                <ChevronRight size={12} aria-hidden="true" />
              </span>
            </Link>
            {(depasseDecoupage ?? 0) > 0 && (
              <p className="m-0 text-xs text-erreur">
                {t(
                  sourcePlafond === "CONTRACTUEL"
                    ? "decoupageDepasseContractuel"
                    : "decoupageDepassePrevisionnel",
                  { montant: formaterMontantCourt(depasseDecoupage ?? 0) },
                )}
              </p>
            )}
          </div>
        )}

        {onDefinir && !boutonEnTete && (
          <div className="flex justify-end">
            <BoutonCadrage
              defini={projet.budgetInitial !== null}
              onClick={onDefinir}
            />
          </div>
        )}
      </div>
    </CarteCle>
  );
}

function CarteAvancement({
  projet,
  avancementReel,
}: {
  projet: Projet;
  avancementReel?: number;
}) {
  const t = useTranslations("ficheProjet");
  const reel = avancementReel ?? projet.avancementReel;
  const ecartBrut = ecartAvancement(reel, projet.avancementTheorique);
  const ecart =
    projet.deltaRetard != null
      ? (ecartDepuisRetard(projet.deltaRetard) ?? ecartBrut)
      : ecartBrut;
  const tonEcart = tonEcartAvancement(ecart);
  const retard = estEnRetard(ecart);

  return (
    <CarteCle
      icone={<TrendingUp size={18} />}
      titre={t("avancement.titre")}
      pastille={retard ? "avertissement" : "succes"}
      mention={
        <Badge variante={retard ? "avertissement" : "succes"}>
          {retard ? t("avancement.enRetard") : t("avancement.conforme")}
        </Badge>
      }
    >
      <div className="flex flex-col gap-0.5">
        <span className="text-xs text-neutral-600">{t("avancement.reel")}</span>
        <span
          className={cn(
            "text-xl font-bold tabular-nums @[17rem]:text-2xl",
            retard ? "text-avertissement" : "text-neutral-900",
          )}
        >
          {formaterPourcentage(reel)}
        </span>
      </div>

      <Jauge
        valeur={reel}
        className={retard ? "bg-avertissement" : "bg-succes"}
        repere={projet.avancementTheorique}
        libelleRepere={t("avancement.repereTheorique")}
      />

      <div className={cn(FILET, "grid grid-cols-2 gap-3")}>
        <Detail
          libelle={t("avancement.theorique")}
          valeur={formaterPourcentage(projet.avancementTheorique)}
        />
        <Detail
          libelle={t("avancement.ecart")}
          valeur={formaterEcartAvancement(ecart)}
          className={cn(
            tonEcart === "erreur" && "text-erreur",
            tonEcart === "succes" && "text-succes",
            tonEcart === "neutre" && "text-neutral-900",
          )}
        />
      </div>
    </CarteCle>
  );
}

function CourbeSante({
  points,
  badge,
}: {
  points: number[];
  badge?: BadgeSante | string | null;
}) {
  if (points.length < 2) return null;

  const min = 0;
  const max = 100;
  const width = 80;
  const height = 30;
  const padding = 2;

  const coords = points.map((p, i) => {
    const x = padding + (i / (points.length - 1)) * (width - 2 * padding);
    const y = height - padding - ((p - min) / (max - min)) * (height - 2 * padding);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const couleurStroke =
    badge === "VERT"
      ? "stroke-succes"
      : badge === "ORANGE"
        ? "stroke-avertissement"
        : badge === "ROUGE"
          ? "stroke-erreur"
          : "stroke-neutral-500";

  return (
    <svg
      width={width}
      height={height}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={couleurStroke}
        points={coords.join(" ")}
      />
    </svg>
  );
}

function CarteSante({
  projet,
  sante,
}: {
  projet: Projet;
  sante: SanteProjet | undefined;
}) {
  const t = useTranslations("ficheProjet");
  const requeteHistorique = useQuery({
    queryKey: cleHistoriqueSante(projet.id),
    queryFn: () => lireHistoriqueSante(projet.id),
  });

  const points = useMemo(() => {
    const historique = requeteHistorique.data ?? [];
    if (!historique.length) return [];
    return [...historique].reverse().map((h) => h.score);
  }, [requeteHistorique.data]);

  const pastille: keyof typeof ICONE =
    sante?.badge === "VERT"
      ? "succes"
      : sante?.badge === "ORANGE"
        ? "avertissement"
        : sante?.badge === "ROUGE"
          ? "erreur"
          : "primaire";

  const mention = sante?.badge ? (
    <Badge variante={tonSante(sante.badge)}>
      {t(`sante.badge.${sante.badge}`)}
    </Badge>
  ) : (
    <Badge variante="neutre">{t("sante.nonCalcule")}</Badge>
  );

  const penalitePrincipale = sante ? principalePenalite(sante) : "aucune";
  const explication =
    penalitePrincipale === "delais"
      ? t("sante.explication", { penalite: t("sante.penaliteDelais") })
      : penalitePrincipale === "blocages"
        ? t("sante.explication", { penalite: t("sante.penaliteBlocages") })
        : penalitePrincipale === "reporting"
          ? t("sante.explication", { penalite: t("sante.penaliteReporting") })
          : t("sante.aucunePenalite");

  const estNonDemarre = sante?.etatCalcul === "NON_DEMARRE";
  const estFige = sante?.etatCalcul === "FIGE";

  return (
    <CarteCle
      icone={<Activity size={18} />}
      titre={t("sante.titre")}
      pastille={pastille}
      mention={mention}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-neutral-600">
            {t("sante.scoreGlobal")}
          </span>
          <span
            className={cn(
              "text-xl font-bold tabular-nums @[17rem]:text-2xl",
              sante?.score !== null && sante?.score !== undefined
                ? sante.score < 50
                  ? "text-erreur"
                  : sante.score < 80
                    ? "text-avertissement"
                    : "text-neutral-900"
                : "text-neutral-600",
            )}
          >
            {sante?.score !== null && sante?.score !== undefined
              ? t("sante.score", { score: sante.score })
              : t("sante.nonCalcule")}
          </span>
        </div>
        {points.length >= 2 && (
          <CourbeSante points={points} badge={sante?.badge} />
        )}
      </div>

      {estNonDemarre ? (
        <p className="m-0 text-xs text-neutral-600">{t("sante.nonDemarre")}</p>
      ) : estFige ? (
        <p className="m-0 text-xs text-neutral-600">{t("sante.fige")}</p>
      ) : sante ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-neutral-600">{t("sante.delais")}</span>
                <span className="font-semibold tabular-nums text-neutral-800">
                  {t("sante.points", { points: Math.round(sante.penaliteDelais) })}
                </span>
              </div>
              <Jauge
                valeur={(sante.penaliteDelais / 40) * 100}
                className={
                  sante.penaliteDelais > 0 ? "bg-erreur" : "bg-neutral-300"
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-neutral-600">{t("sante.blocages")}</span>
                <span className="font-semibold tabular-nums text-neutral-800">
                  {t("sante.points", {
                    points: Math.round(sante.penaliteBlocages),
                  })}
                </span>
              </div>
              <Jauge
                valeur={(sante.penaliteBlocages / 35) * 100}
                className={
                  sante.penaliteBlocages > 0 ? "bg-erreur" : "bg-neutral-300"
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-neutral-600">{t("sante.reporting")}</span>
                <span className="font-semibold tabular-nums text-neutral-800">
                  {t("sante.points", {
                    points: Math.round(sante.penaliteReporting),
                  })}
                </span>
              </div>
              <Jauge
                valeur={(sante.penaliteReporting / 25) * 100}
                className={
                  sante.penaliteReporting > 0 ? "bg-erreur" : "bg-neutral-300"
                }
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className={cn(FILET, "text-xs text-neutral-600")}>
        {sante?.score !== null && sante?.score !== undefined ? (
          <span>{explication}</span>
        ) : (
          <span>{t("sante.nonDemarre")}</span>
        )}
      </div>
    </CarteCle>
  );
}

/* ------------------------------------------------------------------ *
 * Bloc Suivi terrain & points d'attention.
 * ------------------------------------------------------------------ */

function BlocSuiviTerrain({
  projet,
  synthese,
  statistiquesEnCours,
  statistiquesEnErreur,
  onReessayerStatistiques,
  equipes,
  equipesChargees,
  sante,
  peutLireJournal,
  journalCharge,
  dernierRapport,
  peutLireVerrouEtudes,
  verrouEtudes,
}: {
  projet: Projet;
  synthese: StatistiquesProjet | null;
  statistiquesEnCours: boolean;
  statistiquesEnErreur: boolean;
  onReessayerStatistiques: () => void;
  equipes: Equipe[] | undefined;
  equipesChargees: boolean;
  sante: SanteProjet | undefined;
  peutLireJournal: boolean;
  journalCharge: boolean;
  dernierRapport: EntreeJournal | null;
  peutLireVerrouEtudes: boolean;
  verrouEtudes: VerrouEtudesProjet | undefined;
}) {
  const t = useTranslations("ficheProjet.suiviTerrain");

  const nbBlocages = nombreBlocagesOuverts(sante);
  const teinteBlocages: FondIndicateur =
    sante && sante.blocagesCritiques > 0
      ? "erreur"
      : nbBlocages > 0
        ? "avertissement"
        : "neutre";
  const detailBlocages = !sante
    ? t("enAttenteDonnees")
    : sante.blocagesCritiques > 0
      ? t("dontCritiques", { nombre: sante.blocagesCritiques })
      : nbBlocages > 0
        ? t("blocagesATraiter")
        : t("aucunBlocage");

  const verrouActif = Boolean(
    verrouEtudes &&
      (verrouEtudes.bloqueGlobal || verrouEtudes.dossiersBloquants.length > 0),
  );

  return (
    <Bloc titre={t("titre")}>
      {!synthese && statistiquesEnCours && <EtatChargement />}
      {!synthese && statistiquesEnErreur && (
        <EtatErreur onReessayer={onReessayerStatistiques} />
      )}

      {(synthese || !statistiquesEnCours) && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <TuileOperationnelle
              href={`/projets/${projet.id}/planning`}
              icone={<ListChecks size={16} aria-hidden="true" />}
              libelle={t("tachesActives")}
              valeur={synthese ? String(synthese.taches) : ABSENT}
              detail={
                synthese
                  ? synthese.enRetard > 0
                    ? t("tachesEnRetard", { nombre: synthese.enRetard })
                    : t("aucuneTacheEnRetard")
                  : t("nonDecoupe")
              }
              teinte={synthese && synthese.enRetard > 0 ? "erreur" : "neutre"}
            />

            <TuileOperationnelle
              href={`/projets/${projet.id}/equipes`}
              icone={<Users size={16} aria-hidden="true" />}
              libelle={t("equipesTerrain")}
              valeur={
                equipesChargees && equipes ? String(equipes.length) : ABSENT
              }
              detail={
                equipesChargees && equipes
                  ? t("membresEquipes", { nombre: effectifProjet(equipes) })
                  : t("enAttenteDonnees")
              }
              teinte="neutre"
            />

            <TuileOperationnelle
              href="/rapports"
              icone={<ShieldAlert size={16} aria-hidden="true" />}
              libelle={t("blocagesOuverts")}
              valeur={sante ? String(nbBlocages) : ABSENT}
              detail={detailBlocages}
              teinte={teinteBlocages}
            />

            {peutLireJournal ? (
              <TuileOperationnelle
                href="/rapports"
                icone={<ClipboardCheck size={16} aria-hidden="true" />}
                libelle={t("dernierRapport")}
                valeur={
                  journalCharge
                    ? dernierRapport
                      ? formaterDate(dernierRapport.date)
                      : t("aucunRapport")
                    : ABSENT
                }
                detail={
                  journalCharge
                    ? dernierRapport
                      ? t(`situationRapport.${dernierRapport.situation}`)
                      : t("aucunRapportDetail")
                    : t("enAttenteDonnees")
                }
                teinte={
                  dernierRapport?.situation === "REJETE"
                    ? "avertissement"
                    : "neutre"
                }
              />
            ) : (
              <TuileOperationnelle
                href="/rapports"
                icone={<ClipboardCheck size={16} aria-hidden="true" />}
                libelle={t("suiviRapports")}
                valeur={
                  sante && sante.etatCalcul === "ACTIF"
                    ? formaterPourcentage(sante.tauxReporting)
                    : ABSENT
                }
                detail={t("tauxReporting")}
                teinte="neutre"
              />
            )}
          </div>

          {peutLireVerrouEtudes && verrouEtudes && (
            <Link
              href={`/projets/${projet.id}/etudes-dqe?vue=etudes`}
              className={cn(
                "flex items-center justify-between gap-3 rounded-cadre border border-solid px-3.5 py-3 text-sm no-underline transition-colors hover:border-primary-300",
                verrouActif
                  ? FOND_INDICATEUR.avertissement
                  : verrouEtudes.demarreSousDerogation
                    ? FOND_INDICATEUR.information
                    : "border-neutral-200 bg-neutral-50",
              )}
            >
              <span className="flex min-w-0 items-start gap-2.5">
                {verrouActif ? (
                  <Lock
                    size={16}
                    className="mt-0.5 shrink-0 text-avertissement"
                    aria-hidden="true"
                  />
                ) : verrouEtudes.demarreSousDerogation ? (
                  <ShieldAlert
                    size={16}
                    className="mt-0.5 shrink-0 text-information"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    size={16}
                    className="mt-0.5 shrink-0 text-succes"
                    aria-hidden="true"
                  />
                )}
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-semibold text-neutral-900">
                    {verrouActif
                      ? t("verrouEtudes.actifTitre")
                      : verrouEtudes.demarreSousDerogation
                        ? t("verrouEtudes.derogationTitre")
                        : t("verrouEtudes.aucunTitre")}
                  </span>
                  <span className="text-xs text-pretty text-neutral-600">
                    {verrouActif
                      ? verrouEtudes.bloqueGlobal
                        ? t("verrouEtudes.globalDetail", {
                            nombre: verrouEtudes.dossiersBloquants.length,
                          })
                        : t("verrouEtudes.cibleDetail", {
                            nombre: verrouEtudes.dossiersBloquants.length,
                          })
                      : verrouEtudes.demarreSousDerogation
                        ? t("verrouEtudes.derogationDetail")
                        : t("verrouEtudes.aucunDetail")}
                  </span>
                </span>
              </span>
              <ChevronRight
                size={16}
                className="shrink-0 text-neutral-600"
                aria-hidden="true"
              />
            </Link>
          )}
        </div>
      )}
    </Bloc>
  );
}

function TuileOperationnelle({
  href,
  icone,
  libelle,
  valeur,
  detail,
  teinte,
}: {
  href: string;
  icone: ReactNode;
  libelle: string;
  valeur: string;
  detail: string;
  teinte: FondIndicateur;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex min-w-0 flex-col gap-1.5 rounded-cadre border border-solid p-3.5 no-underline transition-colors hover:border-primary-300",
        FOND_INDICATEUR[teinte],
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-neutral-600">
          <span
            className={cn(
              "shrink-0",
              teinte === "neutre" ? "text-neutral-600" : ICONE[teinte],
            )}
          >
            {icone}
          </span>
          <span className="truncate">{libelle}</span>
        </span>
        <ChevronRight
          size={14}
          className="shrink-0 text-neutral-600 transition-transform duration-150 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>
      <span
        className={cn(
          "text-xl font-bold tabular-nums",
          teinte === "neutre" ? "text-neutral-900" : ICONE[teinte],
        )}
      >
        {valeur}
      </span>
      <span
        className={cn(
          "truncate text-xs",
          teinte === "erreur"
            ? "font-medium text-erreur"
            : teinte === "avertissement"
              ? "font-medium text-avertissement"
              : "text-neutral-600",
        )}
      >
        {detail}
      </span>
    </Link>
  );
}

/* ------------------------------------------------------------------ *
 * Les blocs du détail.
 * ------------------------------------------------------------------ */

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className={cn(BLOC, "p-4 shadow-md sm:p-5")}>
      <h2 className="m-0 mb-4 text-base font-semibold text-balance text-neutral-900">
        {titre}
      </h2>
      {children}
    </section>
  );
}

function Information({
  libelle,
  large = false,
  children,
}: {
  libelle: string;
  large?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1", large && "col-span-full")}>
      <dt className="text-xs font-medium text-neutral-600">{libelle}</dt>
      <dd className="m-0 flex flex-col text-sm text-neutral-900">{children}</dd>
    </div>
  );
}
