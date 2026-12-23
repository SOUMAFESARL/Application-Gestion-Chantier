"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CircleCheck,
  CircleDashed,
  Download,
  Package,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Trash2,
  Upload,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";

import {
  Badge,
  ChampMontant,
  EtatVide,
  GroupeActionsTableau,
  IconeStatutTableau,
  TexteTronque,
  TiroirFormulaire,
} from "@/components/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { ComboboxReferentiel } from "@/features/projets/components/ComboboxReferentiel";
import { REFERENTIEL_FAMILLES_ARTICLES } from "@/features/projets/referentiels";
import { aideColonnes } from "@/components/ui/data-table";
import type { ExportTableau } from "@/components/ui/export-tableau";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BORD_DROIT_TABLEAU,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { Textarea } from "@/components/ui/textarea";
import { correspondRechercheStock, type ArticleCatalogue } from "@/features/stocks";
import {
  creerArticle,
  importerArticlesExcel,
  modifierArticle,
  supprimerArticle,
  telechargerModeleArticlesExcel,
} from "@/features/stocks/adaptateur";
import {
  CATEGORIES_ARTICLE,
  lireQuantite,
  schemaArticle,
  UNITES_ARTICLE,
  type FormulaireArticle,
} from "@/features/stocks/validations";
import { formaterMontant, formaterQuantite } from "@/lib/format";

import {
  Requis,
  SEP,
  useLibellesArticle,
} from "./composants";
import { useEcriture, useStock } from "./contexte";

const colonne = aideColonnes<ArticleCatalogue>();
const FORM_ARTICLE = "form-article-catalogue";

export function OngletReferentiel() {
  const t = useTranslations("stocks.referentiel");
  const tDt = useTranslations("dataTable");
  const libelles = useLibellesArticle();
  const { donnees, gestes, voirMontants } = useStock();
  const ecrire = useEcriture();

  const [recherche, setRecherche] = useState("");
  const [tiroir, setTiroir] = useState<
    { mode: "creer" } | { mode: "modifier"; article: ArticleCatalogue } | null
  >(null);
  const [aSupprimer, setASupprimer] = useState<ArticleCatalogue | null>(null);
  const inputImportExcelRef = useRef<HTMLInputElement | null>(null);

  async function telechargerModele() {
    try {
      const blob = await telechargerModeleArticlesExcel();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "modele-articles.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t("erreurModeleExcel"));
    }
  }

  async function surImportExcel(fichier: File | undefined) {
    if (!fichier) return;
    await ecrire(async () => {
      const res = await importerArticlesExcel(fichier);
      toast.success(
        t("succesImportExcel", { crees: res.crees, modifies: res.modifies }),
      );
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
    if (inputImportExcelRef.current) inputImportExcelRef.current.value = "";
  }

  const articles = useMemo(
    () =>
      donnees.articles.filter((a) =>
        correspondRechercheStock(recherche, a.code, a.designation, a.categorie, a.famille),
      ),
    [donnees.articles, recherche],
  );

  const colonnes = useMemo(
    () =>
      colonne.columns([
        colonne.accessor("code", {
          id: "code",
          header: t("colonnes.code"),
          meta: { largeur: "date", classe: "tabular-nums whitespace-nowrap font-semibold" },
        }),
        colonne.accessor("designation", {
          id: "designation",
          header: t("colonnes.designation"),
          meta: { largeur: "principale" },
          cell: ({ row }) => (
            <div className="flex w-full min-w-0 flex-col items-start">
              <TexteTronque
                texte={row.original.designation}
                variante="colonne"
                className="font-medium text-neutral-900"
              />
              {row.original.famille && (
                <TexteTronque
                  texte={row.original.famille}
                  variante="colonne"
                  className="text-xs text-neutral-500"
                />
              )}
            </div>
          ),
        }),
        colonne.accessor("categorie", {
          id: "categorie",
          header: t("colonnes.categorie"),
          meta: { largeur: "moyenne" },
          cell: ({ row }) => (
            <TexteTronque texte={libelles.categorie(row.original.categorie)} variante="colonne" />
          ),
        }),
        colonne.accessor("unite", {
          id: "unite",
          header: t("colonnes.unite"),
          meta: { largeur: "nombre" },
        }),
        colonne.accessor("seuilDefaut", {
          id: "seuil",
          header: t("colonnes.seuil"),
          meta: { largeur: "nombre", classe: "tabular-nums whitespace-nowrap" },
          cell: ({ row }) => formaterQuantite(row.original.seuilDefaut),
        }),
        ...(voirMontants
          ? [
              colonne.display({
                id: "prix",
                header: t("colonnes.prix"),
                meta: { largeur: "montant", classe: "tabular-nums whitespace-nowrap" },
                cell: ({ row }) =>
                  row.original.prixUnitaireIndicatifCentimes != null
                    ? formaterMontant(row.original.prixUnitaireIndicatifCentimes)
                    : "-",
              }),
            ]
          : []),
        colonne.accessor("actif", {
          id: "statut",
          header: t("colonnes.statut"),
          meta: { largeur: "statut" },
          cell: ({ row }) => (
            <IconeStatutTableau
              icone={row.original.actif ? CircleCheck : CircleDashed}
              ton={row.original.actif ? "succes" : "neutre"}
              libelle={t(`statut.${row.original.actif ? "ACTIF" : "INACTIF"}`)}
            />
          ),
        }),
        colonne.display({
          id: "actions",
          header: t("colonnes.actions"),
          meta: { largeur: "actions", classe: BORD_DROIT_TABLEAU },
          cell: ({ row }) => {
            const art = row.original;
            if (!gestes.gererReferentiel) return null;
            return (
              <GroupeActionsTableau
                actions={[
                  {
                    id: "modifier",
                    icone: <Pencil />,
                    libelle: t("actions.modifier", { nom: art.designation }),
                    onClick: () => setTiroir({ mode: "modifier", article: art }),
                  },
                  {
                    id: "basculerStatut",
                    icone: art.actif ? <PowerOff /> : <Power />,
                    libelle: t(art.actif ? "actions.desactiver" : "actions.activer", {
                      nom: art.designation,
                    }),
                    onClick: () =>
                      void ecrire(
                        () => modifierArticle(art.id, { estActif: !art.actif }),
                        art.actif ? t("succesDesactivation") : t("succesActivation"),
                      ),
                  },
                  {
                    id: "supprimer",
                    icone: <Trash2 />,
                    libelle: t("actions.supprimer", { nom: art.designation }),
                    ton: "erreur",
                    onClick: () => setASupprimer(art),
                  },
                ]}
              />
            );
          },
        }),
      ]),
    [t, libelles, voirMontants, gestes.gererReferentiel, ecrire],
  );

  const exporter = useMemo<ExportTableau<ArticleCatalogue>>(
    () => ({
      nomFichier: t("export.nomFichier"),
      titre: t("titre"),
      colonnes: [
        { entete: t("colonnes.code"), valeur: (a) => a.code },
        { entete: t("colonnes.designation"), valeur: (a) => a.designation },
        { entete: t("colonnes.categorie"), valeur: (a) => libelles.categorie(a.categorie) },
        { entete: t("colonnes.unite"), valeur: (a) => a.unite },
        { entete: t("colonnes.seuil"), valeur: (a) => a.seuilDefaut },
      ],
    }),
    [t, libelles],
  );

  return (
    <div className="flex flex-col gap-4">
      {articles.length === 0 && !recherche ? (
        <div className="flex flex-col gap-3">
          {gestes.gererReferentiel && (
            <div className="flex justify-end">
              <Button type="button" size="sm" onClick={() => setTiroir({ mode: "creer" })}>
                <Plus aria-hidden="true" />
                <span>{t("ajouter")}</span>
              </Button>
            </div>
          )}
          <EtatVide
            titre={t("vide.titre")}
            description={t("vide.description")}
            icone={<Package className="size-8 text-neutral-400" aria-hidden="true" />}
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <TableauListe
              colonnes={colonnes}
              donnees={articles}
              cleLigne={(a) => a.id}
              messageVide={t("vide.filtre")}
              exporter={exporter}
              actionsExportMenu={
                <DropdownMenuItem onSelect={() => void telechargerModele()}>
                  <Download className="size-4" aria-hidden="true" />
                  {t("exporterModele")}
                </DropdownMenuItem>
              }
              filtresActifs={recherche.trim() !== ""}
              onReinitialiser={() => setRecherche("")}
              cleCriteres={recherche}
              outils={
                <RechercheTableau
                  valeur={recherche}
                  onChangement={setRecherche}
                  libelle={t("rechercheLabel")}
                  placeholder={t("recherchePlaceholder")}
                />
              }
              actions={
                gestes.gererReferentiel && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={inputImportExcelRef}
                      type="file"
                      accept=".xlsx"
                      className="hidden"
                      onChange={(e) => void surImportExcel(e.target.files?.[0])}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => inputImportExcelRef.current?.click()}
                    >
                      <Upload aria-hidden="true" />
                      <span>{t("importerExcel")}</span>
                    </Button>
                    <Button type="button" size="sm" onClick={() => setTiroir({ mode: "creer" })}>
                      <Plus aria-hidden="true" />
                      <span>{t("ajouter")}</span>
                    </Button>
                  </div>
                )
              }
            />
          </div>

          <div className="flex flex-col gap-3 md:hidden">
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
              {gestes.gererReferentiel && (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-[44px] w-full"
                  onClick={() => setTiroir({ mode: "creer" })}
                >
                  <Plus aria-hidden="true" />
                  <span>{t("ajouter")}</span>
                </Button>
              )}
            </div>
            {articles.map((art) => (
              <div
                key={art.id}
                className="flex flex-col gap-2 rounded-cadre border border-neutral-200 bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-neutral-900">
                      {art.designation}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums">
                      {[art.code, libelles.categorie(art.categorie), art.unite].join(SEP)}
                    </p>
                  </div>
                  <Badge variante={art.actif ? "succes" : "neutre"}>
                    {t(`statut.${art.actif ? "ACTIF" : "INACTIF"}`)}
                  </Badge>
                </div>
                {voirMontants && art.prixUnitaireIndicatifCentimes != null && (
                  <p className="text-xs font-medium text-neutral-800 tabular-nums">
                    {formaterMontant(art.prixUnitaireIndicatifCentimes)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {tiroir && (
        <TiroirArticleCatalogue
          article={tiroir.mode === "modifier" ? tiroir.article : null}
          voirMontants={voirMontants}
          onFermer={() => setTiroir(null)}
        />
      )}

      <AlertDialog open={aSupprimer !== null} onOpenChange={(o) => !o && setASupprimer(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("titreSuppression")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("messageSuppression", { nom: aSupprimer?.designation ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("annuler")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (!aSupprimer) return;
                void ecrire(() => supprimerArticle(aSupprimer.id), t("succesSuppression"));
                setASupprimer(null);
              }}
            >
              {t("confirmerSuppression")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function TiroirArticleCatalogue({
  article,
  voirMontants,
  onFermer,
}: {
  article: ArticleCatalogue | null;
  voirMontants: boolean;
  onFermer: () => void;
}) {
  const t = useTranslations("stocks.referentiel.tiroir");
  const libelles = useLibellesArticle();
  const ecrire = useEcriture();

  const form = useForm<FormulaireArticle>({
    resolver: zodResolver(schemaArticle),
    defaultValues: article
      ? {
          code: article.code,
          designation: article.designation,
          categorie: article.categorie,
          famille: article.famille,
          uniteMesure: article.uniteCode || "UNITE",
          seuilDefaut: String(article.seuilDefaut),
          prixUnitaireIndicatifFcfa:
            article.prixUnitaireIndicatifCentimes != null
              ? String(Math.round(article.prixUnitaireIndicatifCentimes / 100))
              : "",
          description: article.description,
        }
      : {
          code: "",
          designation: "",
          categorie: "MATERIAU",
          famille: "",
          uniteMesure: "SAC",
          seuilDefaut: "0",
          prixUnitaireIndicatifFcfa: "",
          description: "",
        },
  });

  const enCours = form.formState.isSubmitting;

  async function soumettre(v: FormulaireArticle) {
    const pu = Number((v.prixUnitaireIndicatifFcfa || "").replace(/\s+/g, ""));
    const payload = {
      code: v.code,
      designation: v.designation,
      categorie: v.categorie,
      famille: v.famille,
      uniteMesure: v.uniteMesure,
      seuilDefaut: lireQuantite(v.seuilDefaut) ?? 0,
      description: v.description,
      ...(voirMontants &&
      v.prixUnitaireIndicatifFcfa.trim() !== "" &&
      !Number.isNaN(pu) &&
      pu >= 0
        ? { prixUnitaireIndicatifCentimes: Math.round(pu * 100) }
        : {}),
    };
    const fait = article
      ? await ecrire(() => modifierArticle(article.id, payload), t("succesModification"))
      : await ecrire(() => creerArticle(payload), t("succesCreation"));
    if (fait !== null) onFermer();
  }

  return (
    <Form {...form} preRempli={article !== null}>
      <TiroirFormulaire
        ouverte
        onFermer={onFermer}
        modifie={form.formState.isDirty}
        confirmationAbandon={{
          titre: t("abandonTitre"),
          message: t("abandonMessage"),
          continuer: t("continuerEdition"),
          quitter: t("quitterSansEnregistrer"),
        }}
        taille="md"
        titre={article ? t("titreModification") : t("titreCreation")}
        formId={FORM_ARTICLE}
        onSubmit={form.handleSubmit(soumettre)}
        enCours={enCours}
        libelleAnnuler={t("annuler")}
        libelleValider={t("enregistrer")}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="code"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("code")} <Requis />
                </FormLabel>
                <FormControl>
                  <Input {...field} maxLength={50} disabled={enCours} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="famille"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("famille")}</FormLabel>
                <FormControl>
                  <ComboboxReferentiel
                    categorie={REFERENTIEL_FAMILLES_ARTICLES}
                    valeurPar="libelle"
                    valeur={field.value}
                    onChange={field.onChange}
                    placeholder={t("famillePlaceholder")}
                    optionVideLibelle={t("aucuneFamille")}
                    longueurMax={100}
                    disabled={enCours}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="designation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {t("designation")} <Requis />
              </FormLabel>
              <FormControl>
                <Input {...field} maxLength={200} disabled={enCours} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="categorie"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("categorie")} <Requis />
                </FormLabel>
                <Select value={field.value} onValueChange={field.onChange} disabled={enCours}>
                  <FormControl>
                    <SelectTrigger size="champ" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CATEGORIES_ARTICLE.map((c) => (
                      <SelectItem key={c} value={c}>
                        {libelles.categorie(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="uniteMesure"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("unite")} <Requis />
                </FormLabel>
                <FormControl>
                  <Combobox
                    options={UNITES_ARTICLE.map((u) => ({
                      valeur: u,
                      libelle: libelles.unite(u),
                    }))}
                    valeur={field.value}
                    onChange={field.onChange}
                    placeholder={t("unite")}
                    disabled={enCours}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="seuilDefaut"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("seuil")} <Requis />
                </FormLabel>
                <FormControl>
                  <Input {...field} inputMode="decimal" disabled={enCours} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {voirMontants && (
            <FormField
              control={form.control}
              name="prixUnitaireIndicatifFcfa"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("prix")}</FormLabel>
                  <FormControl>
                    <ChampMontant
                      valeur={field.value}
                      onChange={(_n, brut) => field.onChange(brut)}
                      onBlur={field.onBlur}
                      name={field.name}
                      disabled={enCours}
                      unite="FCFA"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </div>

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("description")}</FormLabel>
              <FormControl>
                <Textarea {...field} rows={2} disabled={enCours} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </TiroirFormulaire>
    </Form>
  );
}
