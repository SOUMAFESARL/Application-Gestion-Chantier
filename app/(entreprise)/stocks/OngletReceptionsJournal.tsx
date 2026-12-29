"use client";

import {
  ArrowLeftRight,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  ShoppingBag,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { Badge, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { MenuExport } from "@/components/ui/export-tableau";
import { RechercheTableau } from "@/components/ui/tableau-liste";
import {
  correspondRechercheStock,
  type AchatDirectTerrain,
  type TransfertStock,
} from "@/features/stocks";
import { controlerAchatDirect } from "@/features/stocks/adaptateur";
import { formaterDate, formaterMontant, formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

import { FLECHE, ModaleMotif, SEP } from "./composants";
import { useEcriture, useStock } from "./contexte";
import { OngletMouvements } from "./OngletMouvements";
import { OngletReceptions } from "./OngletReceptions";
import { TiroirAchatDirect } from "./TiroirAchatDirect";
import { ModaleConfirmationTransfert, TiroirTransfert } from "./TiroirTransfert";

export function OngletReceptionsJournal({
  sousVueInitiale = "brv",
}: {
  sousVueInitiale?: "brv" | "flux" | "mouvements";
}) {
  const t = useTranslations("stocks.receptionsJournal");
  const tDt = useTranslations("dataTable");
  const { donnees, gestes, gestesDe, voirMontants, libelleArticle } = useStock();
  const ecrire = useEcriture();

  const [sousVue, setSousVue] = useState<"brv" | "flux" | "mouvements">(sousVueInitiale);
  const [recherche, setRecherche] = useState("");
  const [tiroirAchat, setTiroirAchat] = useState(false);
  const [tiroirTransfert, setTiroirTransfert] = useState(false);
  const [achatARejeter, setAchatARejeter] = useState<AchatDirectTerrain | null>(null);
  const [transfertAConfirmer, setTransfertAConfirmer] = useState<TransfertStock | null>(null);
  const [apercuJustificatif, setApercuJustificatif] = useState<CibleApercuDocument | null>(null);

  function ouvrirApercuJustificatif(ad: AchatDirectTerrain) {
    if (!ad.justificatifUrl) return;
    const chemin = ad.justificatifUrl.split("?")[0]?.split("#")[0] ?? "";
    const nomExtrait = decodeURIComponent(chemin.split("/").pop() ?? "").trim();
    setApercuJustificatif({
      id: `achat-justificatif:${ad.id}`,
      nom: `${ad.reference} — ${t("voirTicket")}`,
      nomFichier: nomExtrait || `${ad.reference}`,
      urlDirecte: ad.justificatifUrl,
    });
  }

  const achats = donnees.achatsDirects.filter((ad) =>
    correspondRechercheStock(
      recherche,
      ad.reference,
      ad.projetNom,
      ad.fournisseurNom,
      libelleArticle(ad.articleId),
    ),
  );
  const transferts = donnees.transferts.filter((tr) =>
    correspondRechercheStock(
      recherche,
      tr.reference,
      tr.projetSourceNom,
      tr.projetDestinationNom,
      libelleArticle(tr.articleId),
    ),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t("sousVuesAria")}
          className="inline-flex flex-wrap rounded-cadre border border-neutral-200 bg-neutral-100 p-1"
        >
          {(["brv", "flux", "mouvements"] as const).map((cle) => (
            <button
              key={cle}
              type="button"
              role="tab"
              aria-selected={sousVue === cle}
              onClick={() => setSousVue(cle)}
              className={cn(
                "min-h-[44px] cursor-pointer rounded-md border-0 px-3 py-1.5 text-sm font-medium transition-colors",
                sousVue === cle
                  ? "bg-card text-neutral-900 shadow-xs"
                  : "bg-transparent text-neutral-600 hover:text-neutral-900",
              )}
            >
              {t(`sousVues.${cle}`)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <RechercheTableau
            valeur={recherche}
            onChangement={setRecherche}
            libelle={t("rechercheLabel")}
            placeholder={t("recherchePlaceholder")}
          />
          {recherche.trim() !== "" && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setRecherche("")}>
              {tDt("reinitialiserFiltres")}
            </Button>
          )}
          {gestes.saisirAchatDirect && (
            <Button type="button" size="sm" onClick={() => setTiroirAchat(true)}>
              <ShoppingBag aria-hidden="true" />
              <span>{t("nouvelAchatDirect")}</span>
            </Button>
          )}
          {gestes.transfertInterChantiers && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTiroirTransfert(true)}
            >
              <ArrowLeftRight aria-hidden="true" />
              <span>{t("nouveauTransfert")}</span>
            </Button>
          )}
        </div>
      </div>

      {sousVue === "brv" && <OngletReceptions recherche={recherche} />}
      {sousVue === "mouvements" && (
        <OngletMouvements
          recherche={recherche}
          onReinitialiserRecherche={() => setRecherche("")}
        />
      )}

      {sousVue === "flux" && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-neutral-900">
                {t("achatsTitre", { n: achats.length })}
              </h2>
              <MenuExport
                exporter={{
                  titre: t("exportAchats.titre"),
                  nomFichier: t("exportAchats.nomFichier"),
                  colonnes: [
                    { entete: t("exportAchats.reference"), valeur: (ad) => ad.reference },
                    { entete: t("exportAchats.chantier"), valeur: (ad) => ad.projetNom },
                    { entete: t("exportAchats.article"), valeur: (ad) => libelleArticle(ad.articleId) },
                    { entete: t("exportAchats.fournisseur"), valeur: (ad) => ad.fournisseurNom },
                    { entete: t("exportAchats.date"), valeur: (ad) => ad.dateAchat },
                    { entete: t("exportAchats.quantite"), valeur: (ad) => ad.quantite },
                    ...(voirMontants
                      ? [
                          {
                            entete: t("exportAchats.montant"),
                            valeur: (ad: AchatDirectTerrain) =>
                              ad.montantTotalCentimes != null
                                ? Math.round(ad.montantTotalCentimes / 100)
                                : "",
                          },
                        ]
                      : []),
                    {
                      entete: t("exportAchats.statut"),
                      valeur: (ad) => t(`statutControle.${ad.statutControle}`),
                    },
                  ],
                }}
                lignes={achats}
                compact
              />
            </div>
            {achats.length === 0 ? (
              <EtatVide
                titre={t("achatsVide")}
                description={t("achatsVideDesc")}
                icone={<ShoppingBag className="size-8 text-neutral-400" aria-hidden="true" />}
              />
            ) : (
              <div className="flex flex-col gap-2">
                {achats.map((ad) => {
                  const g = gestesDe(ad.projetId);
                  return (
                    <div
                      key={ad.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                            {ad.reference} - {libelleArticle(ad.articleId)}
                          </span>
                          <Badge
                            variante={
                              ad.statutControle === "A_CONTROLER"
                                ? "avertissement"
                                : ad.statutControle === "REJETE"
                                  ? "erreur"
                                  : "succes"
                            }
                          >
                            {t(`statutControle.${ad.statutControle}`)}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                          {[
                            ad.projetNom,
                            ad.fournisseurNom,
                            formaterDate(ad.dateAchat),
                            formaterQuantite(ad.quantite),
                            voirMontants && ad.montantTotalCentimes != null
                              ? formaterMontant(ad.montantTotalCentimes)
                              : "",
                          ]
                            .filter(Boolean)
                            .join(SEP)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {ad.justificatifUrl && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => ouvrirApercuJustificatif(ad)}
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            <span>{t("voirTicket")}</span>
                          </Button>
                        )}
                        {g.controlerAchatDirect && ad.statutControle === "A_CONTROLER" && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setAchatARejeter(ad)}
                            >
                              {t("signalerAnomalie")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                void ecrire(
                                  () => controlerAchatDirect(ad.id, true),
                                  t("succesControle"),
                                )
                              }
                            >
                              <CheckCircle2 aria-hidden="true" />
                              <span>{t("marquerConforme")}</span>
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-neutral-900">
                {t("transfertsTitre", { n: transferts.length })}
              </h2>
              <MenuExport
                exporter={{
                  titre: t("exportTransferts.titre"),
                  nomFichier: t("exportTransferts.nomFichier"),
                  colonnes: [
                    { entete: t("exportTransferts.reference"), valeur: (tr) => tr.reference },
                    { entete: t("exportTransferts.article"), valeur: (tr) => libelleArticle(tr.articleId) },
                    { entete: t("exportTransferts.source"), valeur: (tr) => tr.projetSourceNom },
                    { entete: t("exportTransferts.destination"), valeur: (tr) => tr.projetDestinationNom },
                    { entete: t("exportTransferts.qteExpediee"), valeur: (tr) => tr.quantiteExpediee },
                    { entete: t("exportTransferts.qteRecue"), valeur: (tr) => tr.quantiteRecue ?? "" },
                    { entete: t("exportTransferts.expedieLe"), valeur: (tr) => tr.dateExpedition },
                    {
                      entete: t("exportTransferts.statut"),
                      valeur: (tr) => t(`statutTransfert.${tr.statut}`),
                    },
                  ],
                }}
                lignes={transferts}
                compact
              />
            </div>
            {transferts.length === 0 ? (
              <EtatVide
                titre={t("transfertsVide")}
                description={t("transfertsVideDesc")}
                icone={<ArrowLeftRight className="size-8 text-neutral-400" aria-hidden="true" />}
              />
            ) : (
              <div className="flex flex-col gap-2">
                {transferts.map((tr) => {
                  const gDst = gestesDe(tr.projetDestinationId);
                  return (
                    <div
                      key={tr.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                            {tr.reference} - {libelleArticle(tr.articleId)}
                          </span>
                          <Badge
                            variante={
                              tr.statut === "EN_TRANSIT"
                                ? "avertissement"
                                : tr.statut === "RECU"
                                  ? "succes"
                                  : "erreur"
                            }
                          >
                            {t(`statutTransfert.${tr.statut}`)}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                          {[
                            `${tr.projetSourceNom}${FLECHE}${tr.projetDestinationNom}`,
                            formaterQuantite(tr.quantiteExpediee),
                          ].join(SEP)}
                        </p>
                      </div>
                      {tr.enTransit && gDst.confirmerTransfert && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setTransfertAConfirmer(tr)}
                        >
                          <ClipboardCheck aria-hidden="true" />
                          <span>{t("confirmerArrivee")}</span>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {tiroirAchat && <TiroirAchatDirect ouverte onFermer={() => setTiroirAchat(false)} />}
      {tiroirTransfert && <TiroirTransfert ouverte onFermer={() => setTiroirTransfert(false)} />}

      <ModaleMotif
        ouverte={achatARejeter !== null}
        titre={t("titreAnomalie")}
        labelBouton={t("confirmerAnomalie")}
        ton="destructeur"
        onFermer={() => setAchatARejeter(null)}
        onValider={async (motif) => {
          if (!achatARejeter) return;
          await ecrire(
            () => controlerAchatDirect(achatARejeter.id, false, motif),
            t("succesAnomalie"),
          );
        }}
      />

      <ModaleConfirmationTransfert
        transfert={transfertAConfirmer}
        onFermer={() => setTransfertAConfirmer(null)}
      />

      <VisionneuseDocumentModal
        cible={apercuJustificatif}
        onFermer={() => setApercuJustificatif(null)}
      />
    </div>
  );
}
