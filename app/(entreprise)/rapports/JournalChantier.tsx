"use client";

import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Clock, FileCheck2, FilePen, FileWarning, FolderPlus, TrendingUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { TuileIndicateur } from "@/components/metier/TuileIndicateur";
import { EtatChargement, EtatErreur, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { situationDuJour, tauxSoumission, validationsEnAttente } from "@/features/chantier";
import type { SituationRapport } from "@/features/chantier";
import { lireJournal, SYNTHESE_DISPONIBLE } from "@/features/chantier/adaptateur";
import { CLE_JOURNAL_COMPLET, CLE_JOURNAL_JOUR } from "@/features/chantier/cles";
import {
  estRedacteurJournal,
  peutRedigerJournal,
  useDroits,
  useProjetsVisibles,
} from "@/features/habilitations";

import { Onglets } from "../projets/EnteteChantier";
import { FileValidation } from "./FileValidation";
import { HistoriqueRapports } from "./HistoriqueRapports";
import { SituationDuJour } from "./SituationDuJour";
import { SynthesesPeriodiques } from "./SynthesesPeriodiques";

type Onglet = "jour" | "validations" | "historique" | "syntheses";
// Les synthèses n'apparaissent que servies par Django (`SYNTHESE_DISPONIBLE`).
const ONGLETS: readonly Onglet[] = SYNTHESE_DISPONIBLE
  ? ["jour", "validations", "historique", "syntheses"]
  : ["jour", "validations", "historique"];

/** Le taux de remise se lit sur une semaine de chantier. */
const JOURS_TAUX = 5;

/** Fenêtre légère chargée au premier clic et relue toutes les 60 s (Situation du jour). */
const JOURS_FENETRE_LEGERE = 10;

function dateIsoMoinsJours(jours: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - jours);
  return d.toISOString().slice(0, 10);
}

/**
 * Le journal de chantier, vu du Directeur Général (docs/PLAN_INTERFACES_DG.md §3).
 *
 * Les maquettes F2 décrivent l'écran du terrain : saisir, valider, consulter.
 * Le DG ne saisit pas et ne signe pas — le circuit est CC → CT → CP. Ce qu'il
 * lui faut, c'est savoir **si le terrain rend compte, et ce qu'il dit** :
 *
 * 1. **aujourd'hui** — chaque lot actif a-t-il son rapport, et que dit-il ;
 * 2. **le circuit** — quels rapports attendent une signature, lesquels sont
 *    hors délai (un rapport non approuvé ne compte ni dans l'avancement ni
 *    dans les bons de paiement) ;
 * 3. **l'historique** — tous les rapports, filtrables, exportables ;
 * 4. **les synthèses** — hebdomadaire, mensuelle ou personnalisée, agrégées
 *    des rapports journaliers ; masquées tant que Django ne les sert pas.
 *
 * Retirés de la maquette pour ce profil : l'onglet « Saisir un rapport » et
 * les boutons Valider / Rejeter. Ajoutée : la relance, seul geste du DG ici.
 */
export function JournalChantier() {
  const t = useTranslations("journal");
  const format = useFormatter();
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>("jour");
  const [completDemande, setCompletDemande] = useState(false);
  const [filtreJourInitial, setFiltreJourInitial] = useState<SituationRapport | "">("");
  const [filtreJourCle, setFiltreJourCle] = useState(0);

  function changerOnglet(suivant: Onglet) {
    if (suivant !== "jour") setCompletDemande(true);
    setOnglet(suivant);
  }

  function ouvrirOngletJour(situation: SituationRapport | "") {
    setFiltreJourInitial(situation);
    setFiltreJourCle((c) => c + 1);
    setOnglet("jour");
  }
  const { droits } = useDroits();
  const peutRediger = peutRedigerJournal(droits);
  const vueRedacteur = estRedacteurJournal(droits);

  // Pas de projet, pas de journal : sans chantier ouvert, aucun rapport ne
  // peut exister. La liste (même cache que l'écran Projets) est lue d'abord,
  // et le journal n'est demandé que s'il y a de quoi en tenir un — sinon un
  // espace neuf afficherait une erreur là où il n'y a simplement rien.
  // Hors direction, seulement ses chantiers — et le journal de ceux-là.
  const requeteProjets = useProjetsVisibles();
  const sansProjet = requeteProjets.isSuccess && requeteProjets.data.length === 0;
  const dateDebutLegere = useMemo(() => dateIsoMoinsJours(JOURS_FENETRE_LEGERE), []);

  // Premier clic : uniquement les 10 derniers jours (léger), rafraîchis toutes les 60 s.
  const requeteJour = useQuery({
    queryKey: [...CLE_JOURNAL_JOUR, dateDebutLegere],
    queryFn: ({ signal }) => lireJournal(signal, { dateDebut: dateDebutLegere }),
    enabled: !requeteProjets.isPending && !sansProjet,
    refetchInterval: onglet === "jour" ? 60_000 : false,
  });

  // Autres onglets : historique complet (62 jours) chargé uniquement à la demande.
  const requeteComplet = useQuery({
    queryKey: CLE_JOURNAL_COMPLET,
    queryFn: ({ signal }) => lireJournal(signal),
    enabled: !requeteProjets.isPending && !sansProjet && (completDemande || onglet !== "jour"),
    refetchInterval: false,
  });

  const requete =
    onglet !== "jour" && requeteComplet.data
      ? requeteComplet
      : requeteComplet.data
        ? requeteComplet
        : requeteJour;

  const journal = useMemo(() => {
    if (!requete.data || !requeteProjets.data) return requete.data;
    const visibles = new Set(requeteProjets.data.map((projet) => projet.id));
    return {
      ...requete.data,
      entrees: requete.data.entrees.filter((entree) => visibles.has(entree.chantier.projetId)),
    };
  }, [requete.data, requeteProjets.data]);
  const maintenant = useMemo(() => (journal ? new Date(journal.luLe) : null), [journal]);

  const chiffres = useMemo(() => {
    if (!journal || !maintenant) return null;
    const jour = situationDuJour(journal.entrees, journal.aujourdhui);
    const validations = validationsEnAttente(journal.entrees, maintenant);
    return {
      jour,
      validations: validations.length,
      horsDelai: validations.filter((validation) => validation.horsDelai).length,
      semaine: tauxSoumission(journal.entrees, journal.aujourdhui, JOURS_TAUX),
    };
  }, [journal, maintenant]);

  if (sansProjet) {
    return (
      <div className="flex flex-col gap-6">
        <EnTetePage titre={t("titre")} description={t("sansProjet.resume")} />
        <EtatVide
          titre={t("sansProjet.titre")}
          description={t("sansProjet.description")}
          action={
            <Button
              type="button"
              onClick={() => router.push("/projets")}
            >
              <FolderPlus size={16} aria-hidden="true" />
              {t("sansProjet.action")}
            </Button>
          }
        />
      </div>
    );
  }

  if (requeteProjets.isPending || requete.isPending) return <EtatChargement />;
  if (requete.isError || !journal || !chiffres || !maintenant) {
    return <EtatErreur message={t("erreurChargement")} onReessayer={() => void requete.refetch()} />;
  }

  const { jour, semaine } = chiffres;
  const dateDuJour = format.dateTime(new Date(`${journal.aujourdhui}T00:00:00Z`), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="flex flex-col gap-6">
      <EnTetePage
        titre={t("titre")}
        description={t("resume", {
          date: dateDuJour,
          heure: format.dateTime(maintenant, { hour: "2-digit", minute: "2-digit" }),
        })}
        actions={
          peutRediger ? (
            <Button
              type="button"
              onClick={() => router.push("/rapports/saisie")}
            >
              <FilePen size={16} aria-hidden="true" />
              {t("jour.redacteur.rediger")}
            </Button>
          ) : undefined
        }
      />

      <section
        aria-label={t("indicateurs.aria")}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        <TuileIndicateur
          libelle={t("indicateurs.attendus")}
          valeur={jour.attendus}
          sousLigne={t("indicateurs.detailAttendus", { chantiers: jour.chantiers })}
          icone={ClipboardList}
          ton="primaire"
          actif={onglet === "jour" && filtreJourInitial === ""}
          onClick={() => ouvrirOngletJour("")}
        />
        <TuileIndicateur
          libelle={t("indicateurs.deposes")}
          valeur={jour.deposes}
          sousLigne={
            jour.taux === null
              ? t("indicateurs.sansAttente")
              : t("indicateurs.detailDeposes", { taux: jour.taux })
          }
          icone={FileCheck2}
          ton="succes"
          onClick={() => ouvrirOngletJour("")}
        />
        <TuileIndicateur
          libelle={t("indicateurs.manquants")}
          valeur={jour.manquants}
          sousLigne={t("indicateurs.detailManquants", { heure: journal.heureAlerteNonSoumis })}
          icone={FileWarning}
          ton={jour.manquants > 0 ? "erreur" : "neutre"}
          actif={onglet === "jour" && filtreJourInitial === "NON_SOUMIS"}
          onClick={() => ouvrirOngletJour(jour.manquants > 0 ? "NON_SOUMIS" : "")}
        />
        <TuileIndicateur
          libelle={t("indicateurs.validations")}
          valeur={chiffres.validations}
          sousLigne={t("indicateurs.detailValidations", { n: chiffres.horsDelai })}
          icone={Clock}
          ton={chiffres.horsDelai > 0 ? "avertissement" : "neutre"}
          actif={onglet === "validations"}
          onClick={() => changerOnglet("validations")}
        />
        <TuileIndicateur
          libelle={t("indicateurs.taux")}
          valeur={
            semaine.taux === null
              ? t("indicateurs.sansDonnee")
              : t("pourcent", { valeur: semaine.taux })
          }
          sousLigne={t("indicateurs.detailTaux", {
            deposes: semaine.deposes,
            attendus: semaine.attendus,
            jours: JOURS_TAUX,
          })}
          icone={TrendingUp}
          ton={semaine.taux !== null && semaine.taux < 90 ? "avertissement" : "succes"}
          actif={onglet === "historique"}
          onClick={() => changerOnglet("historique")}
        />
      </section>

      <div className="flex flex-col gap-5">
        <div className="-mx-2 overflow-x-auto px-2 [scrollbar-width:none]">
          <Onglets
            onglets={ONGLETS}
            actif={onglet}
            onChanger={changerOnglet}
            libelle={t("onglets.aria")}
            libelleOnglet={(cle) =>
              cle === "validations" && chiffres.validations > 0
                ? t("onglets.validationsNombre", { n: chiffres.validations })
                : t(`onglets.${cle}`)
            }
          />
        </div>

        <div role="tabpanel" id={`panneau-${onglet}`} aria-labelledby={`onglet-${onglet}`}>
          {onglet === "jour" && (
            <SituationDuJour
              key={`jour-${filtreJourCle}`}
              journal={journal}
              vueRedacteur={vueRedacteur}
              peutRediger={peutRediger}
              filtreSituationInitial={filtreJourInitial}
            />
          )}
          {onglet !== "jour" && requeteComplet.isPending && <EtatChargement />}
          {onglet !== "jour" && requeteComplet.isError && (
            <EtatErreur
              message={t("erreurChargement")}
              onReessayer={() => void requeteComplet.refetch()}
            />
          )}
          {onglet === "validations" && requeteComplet.data && (
            <FileValidation journal={journal} maintenant={maintenant} />
          )}
          {onglet === "historique" && requeteComplet.data && (
            <HistoriqueRapports journal={journal} />
          )}
          {onglet === "syntheses" && requeteComplet.data && (
            <SynthesesPeriodiques journal={journal} />
          )}
        </div>
      </div>
    </div>
  );
}
