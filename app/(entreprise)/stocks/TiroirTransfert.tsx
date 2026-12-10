"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ZoneDepotFichiers } from "@/components/ui/zone-depot-fichiers";
import { LONGUEUR_MIN_MOTIF, type TransfertStock } from "@/features/stocks";
import { confirmerTransfert, expedierTransfert } from "@/features/stocks/adaptateur";
import {
  lireQuantite,
  refusJustificatif,
  schemaTransfert,
  type FormulaireTransfert,
} from "@/features/stocks/validations";
import { formaterQuantite } from "@/lib/format";

import { Requis, TIROIR_CORPS, TIROIR_ENTETE, TIROIR_PIED } from "./composants";
import { useEcriture, useStock } from "./contexte";

const FORM_TRANSFERT = "form-transfert-interchantier";

export function TiroirTransfert({
  ouverte,
  onFermer,
}: {
  ouverte: boolean;
  onFermer: () => void;
}) {
  const t = useTranslations("stocks.transfert");
  const { donnees, projets, tousProjets, gestesDe } = useStock();
  const ecrire = useEcriture();
  const [bonExpedition, setBonExpedition] = useState<File[]>([]);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const projetsSources = projets.filter((p) => gestesDe(p.id).transfertInterChantiers);
  const articles = donnees.articles.filter((a) => a.actif);

  const form = useForm<FormulaireTransfert>({
    resolver: zodResolver(schemaTransfert),
    defaultValues: {
      projetSourceId: projetsSources.length === 1 ? projetsSources[0].id : "",
      projetDestinationId: "",
      articleId: "",
      quantiteExpediee: "",
      motif: "",
    },
  });

  const sourceId = useWatch({ control: form.control, name: "projetSourceId" });
  const articleId = useWatch({ control: form.control, name: "articleId" });
  const soldeSource = donnees.soldes.find(
    (s) => s.projetId === sourceId && s.articleId === articleId,
  );
  const enCours = form.formState.isSubmitting;

  function demanderFermeture() {
    if (enCours) return;
    if (form.formState.isDirty || bonExpedition.length > 0) {
      setConfirmAbandon(true);
      return;
    }
    onFermer();
  }

  async function soumettre(v: FormulaireTransfert) {
    const fait = await ecrire(
      () =>
        expedierTransfert({
          projetSourceId: v.projetSourceId,
          projetDestinationId: v.projetDestinationId,
          articleId: v.articleId,
          quantiteExpediee: lireQuantite(v.quantiteExpediee) ?? 0,
          motif: v.motif,
          fichierBonExpedition: bonExpedition[0] ?? null,
        }),
      t("succesExpedition"),
    );
    if (fait !== null) onFermer();
  }

  return (
    <>
      <Sheet open={ouverte} onOpenChange={(o) => !o && demanderFermeture()}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          <SheetHeader className={TIROIR_ENTETE}>
            <SheetTitle>{t("titre")}</SheetTitle>
            <SheetDescription>{t("sousTitre")}</SheetDescription>
          </SheetHeader>

          <Form {...form}>
            <form
              id={FORM_TRANSFERT}
              onSubmit={form.handleSubmit(soumettre)}
              noValidate
              className={TIROIR_CORPS}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="projetSourceId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t("chantierSource")} <Requis />
                      </FormLabel>
                      <Select value={field.value} onValueChange={field.onChange} disabled={enCours}>
                        <FormControl>
                          <SelectTrigger size="champ" className="w-full">
                            <SelectValue placeholder={t("choisir")} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {projetsSources.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.nom}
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
                  name="projetDestinationId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t("chantierDestination")} <Requis />
                      </FormLabel>
                      <Select value={field.value} onValueChange={field.onChange} disabled={enCours}>
                        <FormControl>
                          <SelectTrigger size="champ" className="w-full">
                            <SelectValue placeholder={t("choisir")} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {tousProjets
                            .filter((p) => p.id !== sourceId)
                            .map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.nom}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="articleId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("article")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <Combobox
                        options={articles.map((a) => ({
                          valeur: a.id,
                          libelle: `${a.code} - ${a.designation}`,
                        }))}
                        valeur={field.value}
                        onChange={field.onChange}
                        placeholder={t("articlePlaceholder")}
                        placeholderRecherche={t("articleRecherche")}
                        aucunResultat={t("aucunArticle")}
                        disabled={enCours}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {soldeSource && (
                <p className="m-0 text-xs text-neutral-600 tabular-nums">
                  {t("disponible", { n: formaterQuantite(soldeSource.quantite) })}
                </p>
              )}

              <FormField
                control={form.control}
                name="quantiteExpediee"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("quantiteExpediee")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <Input {...field} inputMode="decimal" disabled={enCours} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="motif"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {t("motif")} <Requis />
                    </FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        rows={3}
                        placeholder={t("motifPlaceholder")}
                        disabled={enCours}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-neutral-900">{t("bonExpedition")}</span>
                <ZoneDepotFichiers
                  fichiers={bonExpedition}
                  onChange={setBonExpedition}
                  refuser={refusJustificatif}
                  consigne={t("consigneBon")}
                  accept="image/*,application/pdf"
                  disabled={enCours}
                />
              </div>
            </form>
          </Form>

          <SheetFooter className={TIROIR_PIED}>
            <Button type="button" variant="outline" onClick={demanderFermeture} disabled={enCours}>
              {t("annuler")}
            </Button>
            <Button type="submit" form={FORM_TRANSFERT} disabled={enCours}>
              {enCours && <LoaderCircle className="animate-spin" />}
              <span>{t("expedier")}</span>
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmAbandon} onOpenChange={setConfirmAbandon}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("abandonTitre")}</AlertDialogTitle>
            <AlertDialogDescription>{t("abandonMessage")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("continuerEdition")}</AlertDialogCancel>
            <AlertDialogAction onClick={onFermer}>{t("quitterSansEnregistrer")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function ModaleConfirmationTransfert({
  transfert,
  onFermer,
}: {
  transfert: TransfertStock | null;
  onFermer: () => void;
}) {
  const t = useTranslations("stocks.transfert");
  const { libelleArticle } = useStock();
  const ecrire = useEcriture();
  const [quantiteTexte, setQuantiteTexte] = useState("");
  const [motifEcart, setMotifEcart] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const qteDefaut = transfert?.quantiteExpediee ?? 0;
  const qteEffectif =
    quantiteTexte.trim() === "" ? qteDefaut : (lireQuantite(quantiteTexte) ?? 0);
  const ecart = transfert !== null && qteEffectif !== transfert.quantiteExpediee;

  async function confirmer() {
    if (!transfert) return;
    if (qteEffectif <= 0) {
      setErreur(t("erreurQuantite"));
      return;
    }
    if (ecart && motifEcart.trim().length < LONGUEUR_MIN_MOTIF) {
      setErreur(t("erreurMotifEcart", { min: LONGUEUR_MIN_MOTIF }));
      return;
    }
    setErreur(null);
    setEnCours(true);
    try {
      const fait = await ecrire(
        () => confirmerTransfert(transfert.id, qteEffectif, motifEcart),
        t("succesArrivee"),
      );
      if (fait !== null) {
        setQuantiteTexte("");
        setMotifEcart("");
        onFermer();
      }
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Dialog
      open={transfert !== null}
      onOpenChange={(o) => {
        if (!o && !enCours) {
          setQuantiteTexte("");
          setMotifEcart("");
          setErreur(null);
          onFermer();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("titreArrivee", { ref: transfert?.reference ?? "" })}
          </DialogTitle>
          <DialogDescription>
            {transfert
              ? t("detailArrivee", {
                  article: libelleArticle(transfert.articleId),
                  source: transfert.projetSourceNom,
                  qte: formaterQuantite(transfert.quantiteExpediee),
                })
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="qte-recue-transfert" className="text-sm font-medium text-neutral-800">
              {t("quantiteRecue")}
            </label>
            <Input
              id="qte-recue-transfert"
              inputMode="decimal"
              placeholder={String(qteDefaut)}
              value={quantiteTexte}
              disabled={enCours}
              onChange={(e) => setQuantiteTexte(e.target.value)}
            />
          </div>
          {ecart && (
            <div className="flex flex-col gap-1">
              <label htmlFor="motif-ecart-transfert" className="text-sm font-medium text-neutral-800">
                {t("motifEcart")} <Requis />
              </label>
              <Textarea
                id="motif-ecart-transfert"
                rows={3}
                value={motifEcart}
                disabled={enCours}
                onChange={(e) => setMotifEcart(e.target.value)}
              />
            </div>
          )}
          {erreur && <p className="m-0 text-sm text-erreur">{erreur}</p>}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFermer} disabled={enCours}>
            {t("annuler")}
          </Button>
          <Button type="button" onClick={() => void confirmer()} disabled={enCours}>
            {enCours && <LoaderCircle className="animate-spin" />}
            <span>{t("confirmerArrivee")}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
