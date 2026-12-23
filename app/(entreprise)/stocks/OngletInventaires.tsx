"use client";

import { CheckCircle2, ClipboardList, Download, Plus, Save, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Badge, EtatVide, TexteTronque } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { MenuExport } from "@/components/ui/export-tableau";
import { Input } from "@/components/ui/input";
import type { LigneInventaire, SessionInventaire } from "@/features/stocks";
import {
  enregistrerComptage,
  importerInventaireExcel,
  ouvrirInventaire,
  telechargerModeleInventaireExcel,
  validerInventaire,
} from "@/features/stocks/adaptateur";
import { lireQuantite } from "@/features/stocks/validations";
import { formaterDateHeure, formaterQuantite } from "@/lib/format";

import { SEP } from "./composants";
import { useEcriture, useStock } from "./contexte";

export function OngletInventaires() {
  const t = useTranslations("stocks.inventaires");
  const { donnees, projets, gestesDe, libelleArticle } = useStock();
  const ecrire = useEcriture();

  const projetsInventaire = projets.filter((p) => gestesDe(p.id).realiserInventaire);
  const [projetOuverture, setProjetOuverture] = useState(
    projetsInventaire.length === 1 ? projetsInventaire[0].id : "",
  );
  const [comptages, setComptages] = useState<Record<string, Record<string, string>>>({});
  const inputsImportRef = useRef<Record<string, HTMLInputElement | null>>({});

  async function telechargerModeleInv(inv: SessionInventaire) {
    try {
      const blob = await telechargerModeleInventaireExcel(inv.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `modele-inventaire-${inv.reference}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t("erreurModeleExcel"));
    }
  }

  async function surImportInvExcel(inv: SessionInventaire, fichier: File | undefined) {
    if (!fichier) return;
    await ecrire(async () => {
      const res = await importerInventaireExcel(inv.id, fichier);
      toast.success(t("succesImportExcel", { nombre: res.misesAJour }));
      if (res.erreurs.length > 0) {
        const resume = res.erreurs
          .slice(0, 3)
          .map((e) => `L${e.ligne}: ${e.message}`)
          .join(" · ");
        toast.warning(
          t("avertissementImportExcel", { nombre: res.erreurs.length, detail: resume }),
        );
      }
    }, "");
    const el = inputsImportRef.current[inv.id];
    if (el) el.value = "";
  }

  function saisirLigne(invId: string, articleId: string, val: string) {
    setComptages((prev) => ({
      ...prev,
      [invId]: { ...(prev[invId] ?? {}), [articleId]: val },
    }));
  }

  async function enregistrerSession(inv: SessionInventaire) {
    const saisies = comptages[inv.id] ?? {};
    const lignes = inv.lignes.map((l) => {
      const brut = saisies[l.articleId];
      const qte = brut !== undefined ? lireQuantite(brut) : l.stockCompte;
      return {
        articleId: l.articleId,
        stockCompte: qte ?? l.stockCompte,
        commentaire: l.commentaire,
      };
    });
    await ecrire(
      () => enregistrerComptage(inv.id, lignes, inv.commentaire),
      t("succesComptage"),
    );
  }

  type LigneExportInventaire = { inv: SessionInventaire; lig: LigneInventaire | null };
  const lignesExport: LigneExportInventaire[] =
    donnees.inventaires.flatMap<LigneExportInventaire>((inv) =>
      inv.lignes.length > 0
        ? inv.lignes.map((lig) => ({ inv, lig }))
        : [{ inv, lig: null }],
    );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-cadre border border-neutral-200 bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          {projetsInventaire.length > 0 && (
            <>
              <Combobox
                options={projetsInventaire.map((p) => ({ valeur: p.id, libelle: p.nom }))}
                valeur={projetOuverture}
                onChange={setProjetOuverture}
                placeholder={t("choisirChantier")}
                className="w-64"
              />
              <Button
                type="button"
                disabled={!projetOuverture}
                onClick={() =>
                  void ecrire(
                    () => ouvrirInventaire(projetOuverture),
                    t("succesOuverture"),
                  )
                }
              >
                <Plus aria-hidden="true" />
                <span>{t("ouvrir")}</span>
              </Button>
            </>
          )}
        </div>
        <MenuExport
          exporter={{
            titre: t("export.titre"),
            nomFichier: t("export.nomFichier"),
            colonnes: [
              { entete: t("export.reference"), valeur: (row) => row.inv.reference },
              { entete: t("export.chantier"), valeur: (row) => row.inv.projetNom },
              { entete: t("export.ouverteLe"), valeur: (row) => row.inv.ouverteLe },
              { entete: t("export.statut"), valeur: (row) => t(`statut.${row.inv.statut}`) },
              {
                entete: t("colonnes.article"),
                valeur: (row) => (row.lig ? libelleArticle(row.lig.articleId) : ""),
              },
              {
                entete: t("colonnes.theorique"),
                valeur: (row) => (row.lig ? row.lig.stockTheorique : ""),
              },
              {
                entete: t("colonnes.compte"),
                valeur: (row) => (row.lig ? (row.lig.stockCompte ?? "") : ""),
              },
              {
                entete: t("colonnes.ecart"),
                valeur: (row) => (row.lig ? (row.lig.ecart ?? "") : ""),
              },
            ],
          }}
          lignes={lignesExport}
          compact
        />
      </div>

      {donnees.inventaires.length === 0 ? (
        <EtatVide
          titre={t("vide.titre")}
          description={t("vide.description")}
          icone={<ClipboardList className="size-8 text-neutral-400" aria-hidden="true" />}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {donnees.inventaires.map((inv) => {
            const g = gestesDe(inv.projetId);
            const modifiable = inv.statut === "BROUILLON" && g.realiserInventaire;
            return (
              <div
                key={inv.id}
                className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-card p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                        {inv.reference}
                      </span>
                      <Badge
                        variante={
                          inv.statut === "VALIDE"
                            ? "succes"
                            : inv.aDepassementSeuil
                              ? "avertissement"
                              : "information"
                        }
                      >
                        {t(`statut.${inv.statut}`)}
                      </Badge>
                      {inv.aDepassementSeuil && (
                        <Badge variante="erreur">{t("depassementSeuil")}</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
                      {[inv.projetNom, formaterDateHeure(inv.ouverteLe)].join(SEP)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {modifiable && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void telechargerModeleInv(inv)}
                        >
                          <Download aria-hidden="true" />
                          <span>{t("exporterModele")}</span>
                        </Button>
                        <input
                          ref={(el) => {
                            inputsImportRef.current[inv.id] = el;
                          }}
                          type="file"
                          accept=".xlsx"
                          className="hidden"
                          onChange={(e) => void surImportInvExcel(inv, e.target.files?.[0])}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => inputsImportRef.current[inv.id]?.click()}
                        >
                          <Upload aria-hidden="true" />
                          <span>{t("importerExcel")}</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void enregistrerSession(inv)}
                        >
                          <Save aria-hidden="true" />
                          <span>{t("enregistrerComptage")}</span>
                        </Button>
                      </>
                    )}
                    {inv.statut === "BROUILLON" && g.validerInventaire && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          void ecrire(() => validerInventaire(inv.id), t("succesValidation"))
                        }
                      >
                        <CheckCircle2 aria-hidden="true" />
                        <span>{t("valider")}</span>
                      </Button>
                    )}
                  </div>
                </div>

                {inv.lignes.length > 0 && (
                  <div className="overflow-x-auto [scrollbar-width:thin] [scrollbar-color:var(--color-neutral-200)_transparent]">
                    <table className="w-full min-w-[540px] table-fixed text-left text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 text-neutral-500">
                          <th className="w-[240px] overflow-hidden py-2 pr-3">
                            <TexteTronque texte={t("colonnes.article")} variante="colonne" />
                          </th>
                          <th className="w-[100px] overflow-hidden py-2 pr-3 text-right">
                            <TexteTronque texte={t("colonnes.theorique")} variante="colonne" />
                          </th>
                          <th className="w-[110px] overflow-hidden py-2 pr-3 text-right">
                            <TexteTronque texte={t("colonnes.compte")} variante="colonne" />
                          </th>
                          <th className="w-[90px] overflow-hidden py-2 text-right">
                            <TexteTronque texte={t("colonnes.ecart")} variante="colonne" />
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 tabular-nums">
                        {inv.lignes.map((lig) => {
                          const valeurSaisie =
                            comptages[inv.id]?.[lig.articleId] ?? String(lig.stockCompte);
                          return (
                            <tr key={lig.articleId}>
                              <td className="overflow-hidden py-2 pr-3 font-medium text-neutral-900">
                                <TexteTronque
                                  texte={libelleArticle(lig.articleId)}
                                  variante="colonne"
                                />
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {formaterQuantite(lig.stockTheorique)}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {modifiable ? (
                                  <Input
                                    value={valeurSaisie}
                                    inputMode="decimal"
                                    className="ml-auto h-8 w-24 text-right"
                                    onChange={(e) =>
                                      saisirLigne(inv.id, lig.articleId, e.target.value)
                                    }
                                  />
                                ) : (
                                  formaterQuantite(lig.stockCompte)
                                )}
                              </td>
                              <td className="py-2 text-right font-semibold">
                                {formaterQuantite(lig.ecart)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
