"use client";

import { Ban, Pencil, Plus, ShoppingCart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Badge, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { MenuExport } from "@/components/ui/export-tableau";
import {
  correspondRechercheStock,
  demandeACommander,
  demandeModifiable,
  type DemandeAppro,
} from "@/features/stocks";
import { annulerDemande } from "@/features/stocks/adaptateur";
import { formaterDate, formaterQuantite } from "@/lib/format";

import { ModaleMotif, SEP } from "./composants";
import { useEcriture, useStock } from "./contexte";
import { TiroirCommande } from "./TiroirCommande";
import { TiroirDemande } from "./TiroirDemande";

function varianteStatutDemande(statut: DemandeAppro["statut"]) {
  switch (statut) {
    case "EN_ATTENTE":
      return "avertissement" as const;
    case "COMMANDEE_PARTIELLEMENT":
      return "information" as const;
    case "COMMANDEE":
    case "SOLDEE":
      return "succes" as const;
    case "ANNULEE":
      return "erreur" as const;
  }
}

export function OngletDemandes({ recherche = "" }: { recherche?: string }) {
  const t = useTranslations("stocks.demandes");
  const { donnees, gestes, gestesDe, libelleArticle, ouvrir } = useStock();
  const ecrire = useEcriture();

  const [tiroirNouveau, setTiroirNouveau] = useState(false);
  const [daAModifier, setDaAModifier] = useState<DemandeAppro | null>(null);
  const [daACommander, setDaACommander] = useState<DemandeAppro | null>(null);
  const [daAAnnuler, setDaAAnnuler] = useState<DemandeAppro | null>(null);

  const demandes = donnees.demandes.filter((d) =>
    correspondRechercheStock(recherche, d.reference, d.projetNom, d.observation),
  );
  const bcsParDa = new Map(
    donnees.commandes
      .filter((bc) => bc.demandeId)
      .map((bc) => [bc.demandeId as string, bc]),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <MenuExport
          exporter={{
            titre: t("export.titre"),
            nomFichier: t("export.nomFichier"),
            colonnes: [
              { entete: t("export.reference"), valeur: (d) => d.reference },
              { entete: t("export.chantier"), valeur: (d) => d.projetNom },
              { entete: t("export.emetteur"), valeur: (d) => d.emetteur?.nom ?? "" },
              { entete: t("export.emiseLe"), valeur: (d) => d.emiseLe },
              { entete: t("export.dateSouhaitee"), valeur: (d) => d.dateSouhaitee },
              { entete: t("export.statut"), valeur: (d) => t(`statut.${d.statut}`) },
              {
                entete: t("export.articles"),
                valeur: (d) =>
                  d.lignes
                    .map((l) => `${libelleArticle(l.articleId)} (${formaterQuantite(l.quantiteDemandee)})`)
                    .join(", "),
              },
              { entete: t("export.observation"), valeur: (d) => d.observation },
            ],
          }}
          lignes={demandes}
          compact
        />
        {gestes.emettreDemande && (
          <Button type="button" size="sm" onClick={() => setTiroirNouveau(true)}>
            <Plus aria-hidden="true" />
            <span>{t("nouvelle")}</span>
          </Button>
        )}
      </div>

      {demandes.length === 0 ? (
        <EtatVide
          titre={t("vide.titre")}
          description={t("vide.description")}
          icone={<ShoppingCart className="size-8 text-neutral-400" aria-hidden="true" />}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {demandes.map((da) => {
            const g = gestesDe(da.projetId);
            const bcLie = bcsParDa.get(da.id);
            return (
              <div
                key={da.id}
                className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                        {da.reference}
                      </span>
                      <Badge variante={varianteStatutDemande(da.statut)}>
                        {t(`statut.${da.statut}`)}
                      </Badge>
                      {bcLie && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            ouvrir({
                              onglet: "appros",
                              type: "RECEPTIONNER",
                              cibleId: bcLie.id,
                            })
                          }
                        >
                          {bcLie.reference}
                        </Button>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                      {[
                        da.projetNom,
                        da.emetteur?.nom,
                        da.dateSouhaitee ? formaterDate(da.dateSouhaitee) : "",
                      ]
                        .filter(Boolean)
                        .join(SEP)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {g.modifierDemande && demandeModifiable(da) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDaAModifier(da)}
                      >
                        <Pencil aria-hidden="true" />
                        <span>{t("modifier")}</span>
                      </Button>
                    )}
                    {g.emettreCommande && demandeACommander(da) && (
                      <Button type="button" size="sm" onClick={() => setDaACommander(da)}>
                        <ShoppingCart aria-hidden="true" />
                        <span>{t("commander")}</span>
                      </Button>
                    )}
                    {g.annulerDemande && demandeModifiable(da) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-erreur"
                        onClick={() => setDaAAnnuler(da)}
                      >
                        <Ban aria-hidden="true" />
                        <span>{t("annuler")}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <ul className="flex flex-wrap gap-2 text-xs text-neutral-700 tabular-nums">
                  {da.lignes.map((lig) => (
                    <li
                      key={lig.articleId}
                      className="rounded-md bg-neutral-100 px-2.5 py-1"
                    >
                      {libelleArticle(lig.articleId)} :{" "}
                      <strong>{formaterQuantite(lig.quantiteDemandee)}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {tiroirNouveau && (
        <TiroirDemande ouverte onFermer={() => setTiroirNouveau(false)} />
      )}
      {daAModifier && (
        <TiroirDemande
          ouverte
          demande={daAModifier}
          onFermer={() => setDaAModifier(null)}
        />
      )}
      {daACommander && (
        <TiroirCommande
          ouverte
          demande={daACommander}
          onFermer={() => setDaACommander(null)}
        />
      )}
      <ModaleMotif
        ouverte={daAAnnuler !== null}
        titre={t("titreAnnulation", { ref: daAAnnuler?.reference ?? "" })}
        labelBouton={t("confirmerAnnulation")}
        ton="destructeur"
        onFermer={() => setDaAAnnuler(null)}
        onValider={async (motif) => {
          if (!daAAnnuler) return;
          await ecrire(() => annulerDemande(daAAnnuler.id, motif), t("succesAnnulation"));
        }}
      />
    </div>
  );
}
