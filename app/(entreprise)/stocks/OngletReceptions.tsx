"use client";

import {
  CheckCircle2,
  Download,
  FileUp,
  PackageCheck,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Badge, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { MenuExport } from "@/components/ui/export-tableau";
import {
  correspondRechercheStock,
  etapeAttendueReception,
  type ReceptionChantier,
} from "@/features/stocks";
import {
  deposerJustificatif,
  rejeterReception,
  validerReception,
} from "@/features/stocks/adaptateur";
import { refusJustificatif } from "@/features/stocks/validations";
import { formaterDateHeure, formaterQuantite } from "@/lib/format";

import { useGenerationDocumentPdf } from "../rapports/GenerationDocumentPdf";
import { contenuBrv } from "./brvPdf";
import { ModaleMotif, SEP } from "./composants";
import { useEcriture, useStock } from "./contexte";

function varianteStatutReception(statut: ReceptionChantier["statut"]) {
  switch (statut) {
    case "EN_ATTENTE_VALIDATION_CT":
      return "avertissement" as const;
    case "EN_ATTENTE_VALIDATION_CP":
      return "information" as const;
    case "VALIDE_WORKFLOW":
      return "neutre" as const;
    case "VALIDE_AVEC_JUSTIFICATIF":
      return "succes" as const;
    case "REJETE":
      return "erreur" as const;
  }
}

export function OngletReceptions({ recherche = "" }: { recherche?: string }) {
  const t = useTranslations("stocks.receptions");
  const tPdf = useTranslations("stocks.receptions.pdf");
  const {
    donnees,
    droits,
    gestesDe,
    voirMontants,
    article,
    libelleArticle,
  } = useStock();
  const ecrire = useEcriture();

  const [receptionARejeter, setReceptionARejeter] = useState<ReceptionChantier | null>(null);
  const [brvPourPdf, setBrvPourPdf] = useState<ReceptionChantier | null>(null);
  const inputBlRef = useRef<HTMLInputElement | null>(null);
  const [cibleUploadId, setCibleUploadId] = useState<string | null>(null);

  const { pdf, indicateur } = useGenerationDocumentPdf(tPdf("titreGeneration"), (source) => {
    const rec = brvPourPdf!;
    const bc = donnees.commandes.find((c) => c.id === rec.bonCommandeId);
    const prixMap = new Map<string, number>();
    if (voirMontants && bc) {
      for (const l of bc.lignes) {
        if (l.prixUnitaireCentimes != null) {
          prixMap.set(l.articleId, l.prixUnitaireCentimes);
        }
      }
    }
    return contenuBrv(tPdf, {
      ...source,
      livraison: rec,
      projet: rec.projetNom,
      nature: rec.estEquipement ? t("nature.equipement") : t("nature.materiau"),
      voirMontants,
      prixParArticle: prixMap,
      libelleMateriau: libelleArticle,
      unite: (id) => article(id)?.unite ?? "",
    });
  });

  const receptions = donnees.receptions.filter((r) =>
    correspondRechercheStock(
      recherche,
      r.reference,
      r.numeroBrv,
      r.bonCommandeReference,
      r.fournisseurNom,
      r.projetNom,
    ),
  );

  function lancerUpload(recId: string) {
    setCibleUploadId(recId);
    inputBlRef.current?.click();
  }

  async function onFichierBl(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = "";
    if (!fichier || !cibleUploadId) return;
    const refus = refusJustificatif(fichier);
    if (refus) return;
    await ecrire(() => deposerJustificatif(cibleUploadId, fichier), t("succesBl"));
    setCibleUploadId(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={inputBlRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => void onFichierBl(e)}
      />

      {indicateur}

      {receptions.length > 0 && (
        <div className="flex justify-end">
          <MenuExport
            exporter={{
              titre: t("export.titre"),
              nomFichier: t("export.nomFichier"),
              colonnes: [
                { entete: t("export.reference"), valeur: (r) => r.reference },
                { entete: t("export.brv"), valeur: (r) => r.numeroBrv ?? "" },
                { entete: t("export.bonCommande"), valeur: (r) => r.bonCommandeReference },
                { entete: t("export.chantier"), valeur: (r) => r.projetNom },
                { entete: t("export.fournisseur"), valeur: (r) => r.fournisseurNom },
                {
                  entete: t("export.nature"),
                  valeur: (r) =>
                    r.estEquipement ? t("nature.equipement") : t("nature.materiau"),
                },
                { entete: t("export.recueLe"), valeur: (r) => r.recueLe },
                { entete: t("export.statut"), valeur: (r) => t(`statut.${r.statut}`) },
                {
                  entete: t("export.articles"),
                  valeur: (r) =>
                    r.lignes
                      .map((l) => `${libelleArticle(l.articleId)} (${formaterQuantite(l.quantiteRecue)})`)
                      .join(", "),
                },
              ],
            }}
            lignes={receptions}
            compact
          />
        </div>
      )}

      {receptions.length === 0 ? (
        <EtatVide
          titre={t("vide.titre")}
          description={t("vide.description")}
          icone={<PackageCheck className="size-8 text-neutral-400" aria-hidden="true" />}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {receptions.map((rec) => {
            const g = gestesDe(rec.projetId);
            const etape = etapeAttendueReception(rec);
            const utilisateurId =
              droits?.portee.type === "PERSONNE" ? droits.portee.collaborateurId : "";
            const memeAuteur =
              !donnees.reglages.modeEquipeReduite &&
              Boolean(rec.magasinier?.id && utilisateurId && rec.magasinier.id === utilisateurId);
            const peutValider =
              ((etape === "CT" && g.validerCT) || (etape === "CP" && g.validerCP)) &&
              !memeAuteur;

            return (
              <div
                key={rec.id}
                className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                        {rec.numeroBrv ?? rec.reference}
                      </span>
                      <Badge variante={varianteStatutReception(rec.statut)}>
                        {t(`statut.${rec.statut}`)}
                      </Badge>
                      <Badge variante="neutre">{rec.bonCommandeReference}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                      {[
                        rec.projetNom,
                        rec.fournisseurNom,
                        rec.magasinier?.nom,
                        formaterDateHeure(rec.recueLe),
                      ]
                        .filter(Boolean)
                        .join(SEP)}
                    </p>
                    {memeAuteur && etape !== null && (
                      <p className="mt-1 text-xs text-avertissement">
                        {t("antiAutoValidation")}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {!rec.justificatifPresent &&
                      rec.statut !== "REJETE" &&
                      g.deposerJustificatif && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => lancerUpload(rec.id)}
                        >
                          <FileUp aria-hidden="true" />
                          <span>{t("deposerBl")}</span>
                        </Button>
                      )}
                    {peutValider && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void ecrire(
                              () => validerReception(rec.id),
                              t("succesValidation"),
                            )
                          }
                        >
                          <CheckCircle2 aria-hidden="true" />
                          <span>
                            {etape === "CP" ? t("validerCp") : t("validerCt")}
                          </span>
                        </Button>
                        {!rec.numeroBrv && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-erreur"
                            onClick={() => setReceptionARejeter(rec)}
                          >
                            <XCircle aria-hidden="true" />
                            <span>{t("rejeter")}</span>
                          </Button>
                        )}
                      </>
                    )}
                    {rec.numeroBrv && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setBrvPourPdf(rec);
                          setTimeout(() => pdf.telecharger(), 0);
                        }}
                      >
                        <Download aria-hidden="true" />
                        <span>{t("telechargerBrv")}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <ul className="flex flex-wrap gap-2 text-xs text-neutral-700 tabular-nums">
                  {rec.lignes.map((lig) => (
                    <li
                      key={lig.articleId}
                      className="rounded-md bg-neutral-100 px-2.5 py-1"
                    >
                      {libelleArticle(lig.articleId)} :{" "}
                      <strong>
                        {formaterQuantite(lig.quantiteRecue)} /{" "}
                        {formaterQuantite(lig.quantiteAttendue)}
                      </strong>
                      {lig.surplus && (
                        <span className="ml-1 text-avertissement">({t("surplus")})</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <ModaleMotif
        ouverte={receptionARejeter !== null}
        titre={t("titreRejet", { ref: receptionARejeter?.reference ?? "" })}
        labelBouton={t("confirmerRejet")}
        ton="destructeur"
        onFermer={() => setReceptionARejeter(null)}
        onValider={async (motif) => {
          if (!receptionARejeter) return;
          await ecrire(
            () => rejeterReception(receptionARejeter.id, motif),
            t("succesRejet"),
          );
        }}
      />
    </div>
  );
}
