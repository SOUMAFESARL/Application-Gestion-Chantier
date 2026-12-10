"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  PackagePlus,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Badge, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import type {
  AchatDirectTerrain,
  TacheStock,
  TransfertStock,
} from "@/features/stocks";
import { controlerAchatDirect } from "@/features/stocks/adaptateur";
import { formaterDate, formaterMontant, formaterQuantite } from "@/lib/format";

import { FLECHE, ModaleMotif, SEP } from "./composants";
import { useEcriture, useStock } from "./contexte";
import { TiroirDemande } from "./TiroirDemande";
import { ModaleConfirmationTransfert } from "./TiroirTransfert";

export function OngletAFaire({ taches }: { taches: TacheStock[] }) {
  const t = useTranslations("stocks.afaire");
  const { donnees, voirMontants, gestesDe, libelleArticle, ouvrir } = useStock();
  const ecrire = useEcriture();

  const [daPreremplie, setDaPreremplie] = useState<{
    projetId: string;
    articleId: string;
    quantite: number;
  } | null>(null);
  const [achatARejeter, setAchatARejeter] = useState<AchatDirectTerrain | null>(null);
  const [transfertAConfirmer, setTransfertAConfirmer] = useState<TransfertStock | null>(null);

  const ruptures = donnees.ruptures;
  const achatsAControler = donnees.achatsDirects.filter(
    (ad) => ad.statutControle === "A_CONTROLER" && gestesDe(ad.projetId).controlerAchatDirect,
  );
  const transfertsEnTransit = donnees.transferts.filter(
    (tr) => tr.enTransit && gestesDe(tr.projetDestinationId).confirmerTransfert,
  );
  const autresTaches = taches.filter(
    (tc) =>
      tc.type !== "RUPTURE_PREVISIONNELLE" &&
      tc.type !== "CONTROLER_ACHAT_DIRECT" &&
      tc.type !== "CONFIRMER_TRANSFERT",
  );

  if (
    ruptures.length === 0 &&
    achatsAControler.length === 0 &&
    transfertsEnTransit.length === 0 &&
    autresTaches.length === 0
  ) {
    return (
      <EtatVide
        titre={t("vide.titre")}
        description={t("vide.description")}
        icone={<CheckCircle2 className="size-8 text-succes" aria-hidden="true" />}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {ruptures.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-erreur" aria-hidden="true" />
            <h2 className="text-base font-semibold text-neutral-900">
              {t("ruptures.titre", { n: ruptures.length })}
            </h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {ruptures.map((r) => (
              <div
                key={r.id}
                className="flex flex-col justify-between gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-neutral-900">
                      {r.articleCode} - {r.articleLibelle}
                    </span>
                    <Badge variante={r.critique ? "erreur" : "avertissement"}>
                      {r.critique ? t("ruptures.critique") : t("ruptures.attention")}
                    </Badge>
                  </div>
                  <p className="text-xs text-neutral-600">
                    {[r.projetNom, r.elementLibelle].join(SEP)}
                  </p>
                  <p className="text-xs text-neutral-500 tabular-nums">
                    {t("ruptures.manque", {
                      manque: formaterQuantite(r.quantiteManquante),
                      unite: r.unite,
                      dispo: formaterQuantite(r.quantiteDisponible),
                      prevu: formaterQuantite(r.quantitePrevue),
                    })}
                  </p>
                  {r.dateDebutTache && (
                    <p className="text-xs text-neutral-500 tabular-nums">
                      {t("ruptures.echeance", { date: formaterDate(r.dateDebutTache) })}
                    </p>
                  )}
                </div>
                {gestesDe(r.projetId).emettreDemande && (
                  <div className="flex justify-end border-t border-neutral-100 pt-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        setDaPreremplie({
                          projetId: r.projetId,
                          articleId: r.articleId,
                          quantite: r.quantiteManquante,
                        })
                      }
                    >
                      <PackagePlus aria-hidden="true" />
                      <span>{t("ruptures.creerDa")}</span>
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {achatsAControler.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ShoppingCart className="size-4 text-avertissement" aria-hidden="true" />
            <h2 className="text-base font-semibold text-neutral-900">
              {t("achatsControler.titre", { n: achatsAControler.length })}
            </h2>
          </div>
          <div className="flex flex-col gap-2">
            {achatsAControler.map((ad) => (
              <div
                key={ad.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-neutral-900 tabular-nums">
                    {ad.reference} - {libelleArticle(ad.articleId)}
                  </p>
                  <p className="text-xs text-neutral-500 tabular-nums">
                    {[
                      ad.projetNom,
                      ad.fournisseurNom,
                      formaterQuantite(ad.quantite),
                      voirMontants && ad.montantTotalCentimes != null
                        ? formaterMontant(ad.montantTotalCentimes)
                        : "",
                    ]
                      .filter(Boolean)
                      .join(SEP)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAchatARejeter(ad)}
                  >
                    {t("achatsControler.signaler")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      void ecrire(
                        () => controlerAchatDirect(ad.id, true),
                        t("achatsControler.succesConforme"),
                      )
                    }
                  >
                    <CheckCircle2 aria-hidden="true" />
                    <span>{t("achatsControler.conforme")}</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {transfertsEnTransit.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Truck className="size-4 text-primary-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-neutral-900">
              {t("transfertsTransit.titre", { n: transfertsEnTransit.length })}
            </h2>
          </div>
          <div className="flex flex-col gap-2">
            {transfertsEnTransit.map((tr) => (
              <div
                key={tr.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-neutral-900 tabular-nums">
                    {tr.reference} - {libelleArticle(tr.articleId)}
                  </p>
                  <p className="text-xs text-neutral-500 tabular-nums">
                    {[
                      `${tr.projetSourceNom}${FLECHE}${tr.projetDestinationNom}`,
                      formaterQuantite(tr.quantiteExpediee),
                    ].join(SEP)}
                  </p>
                </div>
                <Button type="button" size="sm" onClick={() => setTransfertAConfirmer(tr)}>
                  <ClipboardCheck aria-hidden="true" />
                  <span>{t("transfertsTransit.confirmerArrivee")}</span>
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {autresTaches.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-neutral-900">
            {t("autresTaches.titre", { n: autresTaches.length })}
          </h2>
          <div className="flex flex-col divide-y divide-neutral-200 rounded-cadre border border-neutral-200 bg-card">
            {autresTaches.map((tc) => (
              <div
                key={tc.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variante={tc.urgente ? "avertissement" : "neutre"}>
                      {t(`types.${tc.type}`)}
                    </Badge>
                    <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                      {tc.objet}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {[tc.projetNom, tc.detail].filter(Boolean).join(SEP)}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    ouvrir({
                      onglet: tc.onglet,
                      type: tc.type,
                      cibleId: tc.cibleId,
                    })
                  }
                >
                  <span>{t("autresTaches.ouvrir")}</span>
                  <ArrowRight aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {daPreremplie && (
        <TiroirDemande
          ouverte
          prerempli={daPreremplie}
          onFermer={() => setDaPreremplie(null)}
        />
      )}

      <ModaleMotif
        ouverte={achatARejeter !== null}
        titre={t("achatsControler.titreRejet")}
        description={t("achatsControler.descRejet")}
        labelBouton={t("achatsControler.validerRejet")}
        ton="destructeur"
        onFermer={() => setAchatARejeter(null)}
        onValider={async (motif) => {
          if (!achatARejeter) return;
          await ecrire(
            () => controlerAchatDirect(achatARejeter.id, false, motif),
            t("achatsControler.succesRejet"),
          );
        }}
      />

      <ModaleConfirmationTransfert
        transfert={transfertAConfirmer}
        onFermer={() => setTransfertAConfirmer(null)}
      />
    </div>
  );
}
