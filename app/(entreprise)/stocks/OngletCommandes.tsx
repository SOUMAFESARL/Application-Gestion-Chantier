"use client";

import {
  Ban,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Plus,
  Send,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Badge, EtatVide } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { MenuExport } from "@/components/ui/export-tableau";
import {
  commandeCloturable,
  commandeReceptionnable,
  commandeTransmissible,
  correspondRechercheStock,
  type BonCommande,
} from "@/features/stocks";
import {
  annulerCommande,
  cloturerCommande,
  transmettreCommande,
} from "@/features/stocks/adaptateur";
import { formaterDate, formaterMontant, formaterQuantite } from "@/lib/format";

import { ModaleMotif, SEP } from "./composants";
import { useEcriture, useStock } from "./contexte";
import { TiroirCommande } from "./TiroirCommande";
import { TiroirReception } from "./TiroirReception";

function varianteStatutBc(statut: BonCommande["statut"]) {
  switch (statut) {
    case "EMIS":
      return "neutre" as const;
    case "EN_ATTENTE_LIVRAISON":
      return "avertissement" as const;
    case "RECU_PARTIELLEMENT":
      return "information" as const;
    case "LIVRE":
      return "succes" as const;
    case "ANNULE":
      return "erreur" as const;
  }
}

export function OngletCommandes({ recherche = "" }: { recherche?: string }) {
  const t = useTranslations("stocks.commandes");
  const { donnees, gestes, gestesDe, voirMontants, libelleArticle, ouvrir } = useStock();
  const ecrire = useEcriture();

  const [tiroirDirect, setTiroirDirect] = useState(false);
  const [bcAReceptionner, setBcAReceptionner] = useState<BonCommande | null>(null);
  const [bcACloturer, setBcACloturer] = useState<BonCommande | null>(null);
  const [bcAAnnuler, setBcAAnnuler] = useState<BonCommande | null>(null);

  const commandes = donnees.commandes.filter((bc) =>
    correspondRechercheStock(
      recherche,
      bc.reference,
      bc.fournisseurNom,
      bc.projetNom,
      bc.demandeReference,
    ),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <MenuExport
          exporter={{
            titre: t("export.titre"),
            nomFichier: t("export.nomFichier"),
            colonnes: [
              { entete: t("export.reference"), valeur: (bc) => bc.reference },
              { entete: t("export.demande"), valeur: (bc) => bc.demandeReference ?? "" },
              { entete: t("export.chantier"), valeur: (bc) => bc.projetNom },
              { entete: t("export.fournisseur"), valeur: (bc) => bc.fournisseurNom },
              { entete: t("export.emisLe"), valeur: (bc) => bc.emisLe },
              { entete: t("export.livraisonPrevue"), valeur: (bc) => bc.dateLivraisonPrevue },
              { entete: t("export.statut"), valeur: (bc) => t(`statut.${bc.statut}`) },
              ...(voirMontants
                ? [
                    {
                      entete: t("export.montant"),
                      valeur: (bc: BonCommande) =>
                        bc.montantTotalCentimes != null
                          ? Math.round(bc.montantTotalCentimes / 100)
                          : "",
                    },
                  ]
                : []),
              {
                entete: t("export.articles"),
                valeur: (bc) =>
                  bc.lignes
                    .map((l) => `${libelleArticle(l.articleId)} (${formaterQuantite(l.quantiteCommandee)})`)
                    .join(", "),
              },
            ],
          }}
          lignes={commandes}
          compact
        />
        {gestes.emettreCommande && (
          <Button type="button" size="sm" onClick={() => setTiroirDirect(true)}>
            <Plus aria-hidden="true" />
            <span>{t("nouvelleDirecte")}</span>
          </Button>
        )}
      </div>

      {commandes.length === 0 ? (
        <EtatVide
          titre={t("vide.titre")}
          description={t("vide.description")}
          icone={<FileText className="size-8 text-neutral-400" aria-hidden="true" />}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {commandes.map((bc) => {
            const g = gestesDe(bc.projetId);
            const sansReception = bc.receptionsIds.length === 0;
            return (
              <div
                key={bc.id}
                className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                        {bc.reference}
                      </span>
                      <Badge variante={varianteStatutBc(bc.statut)}>
                        {t(`statut.${bc.statut}`)}
                      </Badge>
                      {bc.demandeReference && (
                        <Badge variante="neutre">{bc.demandeReference}</Badge>
                      )}
                      {bc.receptionsIds.length > 0 && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            ouvrir({
                              onglet: "receptions",
                              type: "VALIDER_CT",
                              cibleId: bc.receptionsIds[0],
                            })
                          }
                        >
                          {t("receptionsLiees", { n: bc.receptionsIds.length })}
                        </Button>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                      {[
                        bc.projetNom,
                        bc.fournisseurNom,
                        bc.dateLivraisonPrevue ? formaterDate(bc.dateLivraisonPrevue) : "",
                        voirMontants && bc.montantTotalCentimes != null
                          ? formaterMontant(bc.montantTotalCentimes)
                          : "",
                      ]
                        .filter(Boolean)
                        .join(SEP)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {g.emettreCommande && commandeTransmissible(bc) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void ecrire(() => transmettreCommande(bc.id), t("succesTransmission"))
                        }
                      >
                        <Send aria-hidden="true" />
                        <span>{t("transmettre")}</span>
                      </Button>
                    )}
                    {g.saisirReception && commandeReceptionnable(bc) && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setBcAReceptionner(bc)}
                      >
                        <ClipboardCheck aria-hidden="true" />
                        <span>{t("receptionner")}</span>
                      </Button>
                    )}
                    {g.cloturerCommande && commandeCloturable(bc) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setBcACloturer(bc)}
                      >
                        <CheckCircle2 aria-hidden="true" />
                        <span>{t("cloturer")}</span>
                      </Button>
                    )}
                    {g.emettreCommande &&
                      sansReception &&
                      bc.statut !== "LIVRE" &&
                      bc.statut !== "ANNULE" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-erreur"
                          onClick={() => setBcAAnnuler(bc)}
                        >
                          <Ban aria-hidden="true" />
                          <span>{t("annuler")}</span>
                        </Button>
                      )}
                  </div>
                </div>

                <ul className="flex flex-wrap gap-2 text-xs text-neutral-700 tabular-nums">
                  {bc.lignes.map((lig) => (
                    <li
                      key={lig.id}
                      className="rounded-md bg-neutral-100 px-2.5 py-1"
                    >
                      {libelleArticle(lig.articleId)} :{" "}
                      <strong>
                        {formaterQuantite(lig.quantiteLivree)} /{" "}
                        {formaterQuantite(lig.quantiteCommandee)}
                      </strong>
                      {voirMontants && lig.prixUnitaireCentimes != null && (
                        <span>{`${SEP}${formaterMontant(lig.prixUnitaireCentimes)}`}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {tiroirDirect && (
        <TiroirCommande ouverte onFermer={() => setTiroirDirect(false)} />
      )}
      {bcAReceptionner && (
        <TiroirReception
          commande={bcAReceptionner}
          onFermer={() => setBcAReceptionner(null)}
        />
      )}
      <ModaleMotif
        ouverte={bcACloturer !== null}
        titre={t("titreCloture", { ref: bcACloturer?.reference ?? "" })}
        description={t("descCloture")}
        labelBouton={t("confirmerCloture")}
        onFermer={() => setBcACloturer(null)}
        onValider={async (motif) => {
          if (!bcACloturer) return;
          await ecrire(() => cloturerCommande(bcACloturer.id, motif), t("succesCloture"));
        }}
      />
      <ModaleMotif
        ouverte={bcAAnnuler !== null}
        titre={t("titreAnnulation", { ref: bcAAnnuler?.reference ?? "" })}
        labelBouton={t("confirmerAnnulation")}
        ton="destructeur"
        onFermer={() => setBcAAnnuler(null)}
        onValider={async (motif) => {
          if (!bcAAnnuler) return;
          await ecrire(() => annulerCommande(bcAAnnuler.id, motif), t("succesAnnulation"));
        }}
      />
    </div>
  );
}
