"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Check, FilePen, LoaderCircle, PenLine, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { lireProfilLocal } from "@/features/auth/api";
import {
  LONGUEUR_MIN_COMMENTAIRE_REJET,
  LONGUEUR_MIN_MOTIF_CONFLIT,
} from "@/features/chantier";
import type { RapportJournalier } from "@/features/chantier";
import {
  approuverRapport,
  lireJournal,
  rejeterRapport,
  validerRapport,
} from "@/features/chantier/adaptateur";
import {
  CLE_JOURNAL,
  CLE_SUIVI_SYNTHESES,
  cleRapport,
  cleRapportsProjet,
} from "@/features/chantier/cles";
import { cleDecoupage } from "@/features/decoupage/cles";
import {
  etapeASigner,
  personneQuiSigne,
  peutArbitrerConflitsSurProjet,
  peutRedigerSurProjet,
  useDroits,
} from "@/features/habilitations";
import { CLE_LISTE_PROJETS, cleProjet } from "@/features/projets/cles";
import { CLE_TABLEAU_DE_BORD } from "@/features/tableauDeBord";
import { ErreurApi } from "@/lib/api";

type Geste = "signer" | "rejeter";

/**
 * Barre collante de signature en bas d'écran : rejeter, valider/approuver
 * (avec arbitrage obligatoire si conflit d'équipes), et enchaîner sur le
 * rapport suivant restant à signer.
 */
export function SignatureRapport({ rapport }: { rapport: RapportJournalier }) {
  const t = useTranslations("journal.signature");
  const router = useRouter();
  const { droits } = useDroits();
  const cache = useQueryClient();
  const [geste, setGeste] = useState<Geste | null>(null);
  const [texte, setTexte] = useState("");
  const [arbitrageTexte, setArbitrageTexte] = useState("");
  const [continuerApres, setContinuerApres] = useState(false);
  const idTexte = useId();
  const idArbitrage = useId();

  const moi = personneQuiSigne(droits, lireProfilLocal());
  const etape = etapeASigner(rapport.situation, rapport.circuit, moi);

  const journal = useQuery({
    queryKey: CLE_JOURNAL,
    queryFn: ({ signal }) => lireJournal(signal),
    enabled: Boolean(etape),
    staleTime: 30_000,
  });

  const suivants = (journal.data?.entrees ?? []).filter(
    (entree) =>
      entree.id !== rapport.id && etapeASigner(entree.situation, entree.circuit, moi) !== null,
  );
  const prochainId = suivants[0]?.id ?? null;

  const arbitrageRequis = Boolean(
    rapport.arbitrageConflit?.requis && !rapport.arbitrageConflit.acquitte,
  );
  const peutArbitrer =
    !arbitrageRequis || peutArbitrerConflitsSurProjet(droits, rapport.chantier.projetId);

  const mutation = useMutation({
    mutationFn: (choix: Geste) => {
      if (choix === "rejeter") return rejeterRapport(rapport.id, texte.trim());
      const motifArbitrage = arbitrageRequis ? arbitrageTexte.trim() : "";
      return etape === "APPROBATION"
        ? approuverRapport(rapport.id, texte.trim(), motifArbitrage)
        : validerRapport(rapport.id, texte.trim(), motifArbitrage);
    },
    onSuccess: (aJour, choix) => {
      const projetId = rapport.chantier.projetId;
      cache.setQueryData(cleRapport(rapport.id), aJour);
      void cache.invalidateQueries({ queryKey: CLE_JOURNAL });
      void cache.invalidateQueries({ queryKey: cleRapportsProjet(projetId) });
      if (choix === "signer" && (aJour.situation === "VALIDE" || aJour.situation === "APPROUVE")) {
        void cache.invalidateQueries({ queryKey: cleDecoupage(projetId) });
        void cache.invalidateQueries({ queryKey: cleProjet(projetId) });
        void cache.invalidateQueries({ queryKey: CLE_LISTE_PROJETS });
        void cache.invalidateQueries({ queryKey: CLE_TABLEAU_DE_BORD });
        void cache.invalidateQueries({ queryKey: ["chantier", "syntheses", projetId] });
        void cache.invalidateQueries({ queryKey: CLE_SUIVI_SYNTHESES });
      }
      toast.success(choix === "rejeter" ? t("succes.rejet") : t(`succes.${etape ?? "VALIDATION"}`));
      const allerSuivant = choix === "signer" && continuerApres && prochainId;
      fermer();
      if (allerSuivant) router.push(`/rapports/${allerSuivant}`);
    },
    onError: (err) => {
      toast.error(err instanceof ErreurApi && err.message ? err.message : t("erreur"));
    },
  });

  if (rapport.situation === "REJETE") {
    const etapeRejetee = rapport.circuit.find((e) => e.etat === "REJETE");
    const roleRejet = etapeRejetee?.role === "APPROBATION" ? "APPROBATION" : "VALIDATION";
    const rejeteur =
      etapeRejetee?.signataires?.find((s) => s.etat === "REJETE")?.nom ||
      etapeRejetee?.signataire ||
      "";
    const motif = etapeRejetee?.commentaire ?? "";
    const estAuteur = Boolean(
      moi && rapport.chantier.redacteurId && rapport.chantier.redacteurId === moi,
    );
    const peutCorriger =
      peutRedigerSurProjet(droits, rapport.chantier.projetId) &&
      (!rapport.chantier.redacteurId || estAuteur);
    const lienCorrection =
      rapport.poste && rapport.poste !== "JOURNEE"
        ? `/rapports/saisie/${rapport.chantier.projetId}?date=${rapport.date}&poste=${rapport.poste}`
        : `/rapports/saisie/${rapport.chantier.projetId}?date=${rapport.date}`;

    return (
      <section
        aria-labelledby="titre-rejet-rapport"
        className="flex flex-col gap-3 rounded-cadre border border-solid border-erreur bg-erreur-fond p-4 print:hidden sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <Undo2 className="mt-0.5 size-5 shrink-0 text-erreur" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h2 id="titre-rejet-rapport" className="m-0 text-sm font-semibold text-neutral-900">
              {t(`rejete.titre.${roleRejet}`)}
            </h2>
            {motif && (
              <p className="m-0 text-sm text-neutral-800">
                {rejeteur ? t("rejete.par", { nom: rejeteur, motif }) : t("rejete.motifSeul", { motif })}
              </p>
            )}
            <p className="m-0 text-xs text-neutral-600">{t("rejete.rappel")}</p>
          </div>
        </div>
        {peutCorriger && (
          <Button asChild className="shrink-0">
            <Link href={lienCorrection}>
              <FilePen aria-hidden="true" />
              {t("rejete.corriger")}
            </Link>
          </Button>
        )}
      </section>
    );
  }

  if (!etape) return null;

  function ouvrir(choix: Geste, enchainer = false) {
    setTexte("");
    setArbitrageTexte("");
    setContinuerApres(enchainer);
    setGeste(choix);
  }

  function fermer() {
    setGeste(null);
    setTexte("");
    setArbitrageTexte("");
    setContinuerApres(false);
  }

  const rejet = geste === "rejeter";
  const motifTropCourt = rejet && texte.trim().length < LONGUEUR_MIN_COMMENTAIRE_REJET;
  const arbitrageTropCourt =
    !rejet && arbitrageRequis && arbitrageTexte.trim().length < LONGUEUR_MIN_MOTIF_CONFLIT;

  return (
    <>
      <section
        aria-labelledby="titre-signature"
        className="sticky bottom-0 z-30 -mx-4 flex flex-col gap-3 border-t border-neutral-200 bg-card/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-collant-haut backdrop-blur print:hidden sm:-mx-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex min-w-0 items-start gap-3">
          {arbitrageRequis ? (
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-avertissement" aria-hidden="true" />
          ) : (
            <PenLine className="mt-0.5 size-5 shrink-0 text-primary-600" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <h2 id="titre-signature" className="m-0 text-sm font-semibold text-neutral-900">
              {t(`titre.${etape}`)}
            </h2>
            <p className="m-0 text-xs text-neutral-600">
              {arbitrageRequis
                ? peutArbitrer
                  ? t("arbitrage.requisBandeau")
                  : t("arbitrage.droitManquant")
                : t(`description.${etape}`)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1 sm:flex-initial"
            onClick={() => ouvrir("rejeter", false)}
          >
            <Undo2 aria-hidden="true" />
            {t("rejeter")}
          </Button>
          <Button
            type="button"
            variant={prochainId ? "outline" : "default"}
            className="min-h-11 flex-1 sm:flex-initial"
            disabled={!peutArbitrer}
            onClick={() => ouvrir("signer", false)}
          >
            <Check aria-hidden="true" />
            {t(`signer.${etape}`)}
          </Button>
          {prochainId && (
            <Button
              type="button"
              className="min-h-11 w-full sm:w-auto"
              disabled={!peutArbitrer}
              onClick={() => ouvrir("signer", true)}
            >
              <span>{t(`signerEtSuivant.${etape}`, { restants: suivants.length })}</span>
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </section>

      <Dialog open={geste !== null} onOpenChange={(ouvert) => !ouvert && !mutation.isPending && fermer()}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{rejet ? t("modale.titreRejet") : t(`modale.titre.${etape}`)}</DialogTitle>
            <DialogDescription>
              {rejet ? t("modale.descriptionRejet") : t(`modale.description.${etape}`)}
            </DialogDescription>
          </DialogHeader>

          {!rejet && arbitrageRequis && (
            <div className="flex flex-col gap-2 rounded-cadre border border-avertissement/50 bg-avertissement-fond p-3">
              <div className="flex items-start gap-2 text-xs font-semibold text-avertissement">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{t("arbitrage.titreModale")}</span>
              </div>
              {rapport.arbitrageConflit?.motifRedacteur && (
                <p className="m-0 text-xs text-neutral-800">
                  {t("arbitrage.motifRedacteur", {
                    motif: rapport.arbitrageConflit.motifRedacteur,
                  })}
                </p>
              )}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={idArbitrage}>{t("arbitrage.labelChamp")}</Label>
                <Textarea
                  id={idArbitrage}
                  value={arbitrageTexte}
                  onChange={(ev) => setArbitrageTexte(ev.target.value)}
                  rows={3}
                  maxLength={2000}
                  aria-invalid={arbitrageTropCourt && arbitrageTexte.length > 0}
                />
                <p className="m-0 text-xs text-neutral-600">
                  {t("arbitrage.aide", {
                    min: LONGUEUR_MIN_MOTIF_CONFLIT,
                    n: arbitrageTexte.trim().length,
                  })}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={idTexte}>{rejet ? t("modale.motif") : t("modale.commentaire")}</Label>
            <Textarea
              id={idTexte}
              value={texte}
              onChange={(evenement) => setTexte(evenement.target.value)}
              rows={4}
              maxLength={5000}
              aria-invalid={motifTropCourt && texte.length > 0}
            />
            <p className="m-0 text-xs text-neutral-500">
              {rejet
                ? t("modale.aideMotif", { min: LONGUEUR_MIN_COMMENTAIRE_REJET, n: texte.trim().length })
                : t("modale.aideCommentaire")}
            </p>
          </div>

          <DialogFooter className="grid grid-cols-2 gap-3 sm:flex">
            <Button type="button" variant="outline" onClick={fermer} disabled={mutation.isPending}>
              {t("modale.annuler")}
            </Button>
            <Button
              type="button"
              variant={rejet ? "destructive" : "default"}
              onClick={() => geste && mutation.mutate(geste)}
              disabled={mutation.isPending || motifTropCourt || arbitrageTropCourt}
            >
              {mutation.isPending ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : rejet ? (
                <Undo2 aria-hidden="true" />
              ) : (
                <Check aria-hidden="true" />
              )}
              {rejet
                ? t("modale.confirmerRejet")
                : continuerApres && prochainId
                  ? t(`signerEtSuivant.${etape}`, { restants: suivants.length })
                  : t(`signer.${etape}`)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

