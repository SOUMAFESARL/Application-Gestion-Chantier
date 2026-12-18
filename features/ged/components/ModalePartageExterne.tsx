"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2Off,
  LoaderCircle,
  MessageSquareShare,
  Share2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Badge, EtatChargement, EtatVide } from "@/components/ui";
import type { VarianteBadge } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DialogueConfirmation } from "@/components/ui/dialogue-confirmation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ErreurApi } from "@/lib/api";
import { formaterDateHeure } from "@/lib/format";

import {
  creerPartageDocumentGed,
  listerPartagesDocumentGed,
  revoquerPartageDocumentGed,
} from "../adaptateur";
import {
  CLE_TOUS_PARTAGES_GLOBAUX_GED,
  CLE_TOUTES_LISTES_DOCUMENTS_GED,
  CLE_TOUTES_STATISTIQUES_GED,
  cleDetailDocumentGed,
  cleHistoriqueDocumentGed,
  clePartagesDocumentGed,
} from "../cles";
import {
  DUREE_PARTAGE_HEURES,
  DUREES_PARTAGE_HEURES_GED,
  estApiGedIndisponible,
  statutLienPartage,
  urlCompletePartage,
} from "../regles";
import type {
  DocumentGed,
  DureePartageHeuresGed,
  LienPartageGed,
  StatutLienPartageGed,
} from "../types";
import {
  LONGUEUR_MAX_DESTINATAIRE_PARTAGE,
  LONGUEUR_MAX_NOTE_PARTAGE,
  schemaPartageExterne,
} from "../validations";

interface Props {
  ouverte: boolean;
  document: DocumentGed | null;
  onFermer: () => void;
}

const BADGE_STATUT_PARTAGE: Record<StatutLienPartageGed, VarianteBadge> = {
  actif: "succes",
  expire: "neutre",
  revoque: "erreur",
};

/**
 * Tiroir de partage externe temporaire (24 h, 72 h ou 7 j) avec copie de lien/message
 * et confirmation explicite (AlertDialog) avant révocation d'un accès actif.
 */
export function ModalePartageExterne({ ouverte, document, onFermer }: Props) {
  const t = useTranslations("ged");
  const clientRequetes = useQueryClient();

  const [destinataire, setDestinataire] = useState("");
  const [note, setNote] = useState("");
  const [dureeHeures, setDureeHeures] = useState<DureePartageHeuresGed>(DUREE_PARTAGE_HEURES);
  const [lienGenere, setLienGenere] = useState<LienPartageGed | null>(null);
  const [idCopie, setIdCopie] = useState<string | null>(null);
  const [partageARevoquer, setPartageARevoquer] = useState<LienPartageGed | null>(null);
  const [erreursChamps, setErreursChamps] = useState<Record<string, string>>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);

  const documentId = document?.id ?? "";

  const requetePartages = useQuery({
    queryKey: clePartagesDocumentGed(documentId),
    queryFn: ({ signal }) => listerPartagesDocumentGed(documentId, signal),
    enabled: ouverte && Boolean(documentId),
    retry: false,
  });

  const mutationCreation = useMutation({
    mutationFn: async (donnees: {
      destinataire: string;
      note: string;
      dureeHeures: DureePartageHeuresGed;
    }) => {
      if (!document) throw new Error("document");
      return creerPartageDocumentGed(document.id, donnees);
    },
    onSuccess: (cree) => {
      setLienGenere(cree);
      setDestinataire("");
      setNote("");
      setErreursChamps({});
      setErreurGlobale(null);
      if (document) {
        void clientRequetes.invalidateQueries({ queryKey: clePartagesDocumentGed(document.id) });
        void clientRequetes.invalidateQueries({ queryKey: cleHistoriqueDocumentGed(document.id) });
        void clientRequetes.invalidateQueries({ queryKey: cleDetailDocumentGed(document.id) });
        void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
        void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_STATISTIQUES_GED });
        void clientRequetes.invalidateQueries({ queryKey: CLE_TOUS_PARTAGES_GLOBAUX_GED });
      }
      toast.success(t("partage.succesCreation"));
    },
    onError: (erreur) => {
      if (erreur instanceof ErreurApi) {
        if (erreur.code === "projet_clos_lecture_seule") {
          setErreurGlobale(t("erreurs.projetClosLectureSeule"));
          return;
        }
        setErreurGlobale(erreur.message);
        return;
      }
      setErreurGlobale(t("erreurs.partageEchoue"));
    },
  });

  const mutationRevocation = useMutation({
    mutationFn: (partageId: string) => revoquerPartageDocumentGed(partageId),
    onSuccess: () => {
      setPartageARevoquer(null);
      if (document) {
        void clientRequetes.invalidateQueries({ queryKey: clePartagesDocumentGed(document.id) });
        void clientRequetes.invalidateQueries({ queryKey: cleHistoriqueDocumentGed(document.id) });
        void clientRequetes.invalidateQueries({ queryKey: cleDetailDocumentGed(document.id) });
        void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_LISTES_DOCUMENTS_GED });
        void clientRequetes.invalidateQueries({ queryKey: CLE_TOUTES_STATISTIQUES_GED });
        void clientRequetes.invalidateQueries({ queryKey: CLE_TOUS_PARTAGES_GLOBAUX_GED });
      }
      toast.success(t("partage.succesRevocation"));
    },
    onError: (erreur) => {
      setErreurGlobale(
        erreur instanceof ErreurApi ? erreur.message : t("erreurs.revocationEchouee"),
      );
    },
  });

  if (!document) return null;

  const origine = typeof window !== "undefined" ? window.location.origin : "";
  const partages = requetePartages.data ?? [];
  const projetClos = document.projetModifiable === false;

  async function copierTexte(texte: string, idMarqueur: string, messageToast: string) {
    try {
      await navigator.clipboard.writeText(texte);
      setIdCopie(idMarqueur);
      toast.success(messageToast);
      window.setTimeout(() => setIdCopie((actuel) => (actuel === idMarqueur ? null : actuel)), 2000);
    } catch {
      toast.error(t("partage.erreurCopie"));
    }
  }

  function copierLien(partage: LienPartageGed) {
    const url = urlCompletePartage(partage.urlPublique, origine);
    void copierTexte(url, partage.id, t("partage.lienCopie"));
  }

  function copierMessage(partage: LienPartageGed) {
    if (!document) return;
    const url = urlCompletePartage(partage.urlPublique, origine);
    const dest = partage.destinataire ? ` ${partage.destinataire}` : "";
    const message = t("partage.modeleMessage", {
      destinataire: dest,
      nom: document.nom,
      projet: document.projetNom || document.projetReference,
      expiration: formaterDateHeure(partage.expireLe),
      lien: url,
    });
    void copierTexte(message, `${partage.id}-msg`, t("partage.messageCopie"));
  }

  function soumettre(evenement: React.FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setErreurGlobale(null);

    const schema = schemaPartageExterne({
      destinataireTropLong: t("validation.champTropLong", {
        max: LONGUEUR_MAX_DESTINATAIRE_PARTAGE,
      }),
      noteTropLongue: t("validation.champTropLong", {
        max: LONGUEUR_MAX_NOTE_PARTAGE,
      }),
    });

    const analyse = schema.safeParse({ destinataire, note });
    if (!analyse.success) {
      const parChamp: Record<string, string> = {};
      for (const issue of analyse.error.issues) {
        const cle = String(issue.path[0] ?? "");
        if (cle && !parChamp[cle]) parChamp[cle] = issue.message;
      }
      setErreursChamps(parChamp);
      return;
    }

    setErreursChamps({});
    mutationCreation.mutate({
      destinataire: analyse.data.destinataire,
      note: analyse.data.note,
      dureeHeures,
    });
  }

  function fermerProprement() {
    setLienGenere(null);
    setPartageARevoquer(null);
    setErreurGlobale(null);
    setErreursChamps({});
    onFermer();
  }

  return (
    <>
      <Sheet open={ouverte} onOpenChange={(etat) => !etat && fermerProprement()}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-b border-neutral-200 px-5 py-4 text-left">
            <SheetTitle className="flex items-center gap-2 text-base">
              <Share2 className="size-4.5 shrink-0 text-primary-600" aria-hidden="true" />
              <span>{t("partage.titre")}</span>
            </SheetTitle>
            <SheetDescription className="truncate">{document.nom}</SheetDescription>
          </SheetHeader>

          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
            <Alert variant="information">
              <Clock aria-hidden="true" />
              <AlertDescription>{t("partage.infoDuree")}</AlertDescription>
            </Alert>

            {projetClos && (
              <Alert variant="avertissement" fermable={false}>
                <AlertDescription>{t("erreurs.projetClosLectureSeule")}</AlertDescription>
              </Alert>
            )}

            {erreurGlobale && (
              <Alert variant="erreur" fermable={false}>
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{erreurGlobale}</AlertDescription>
              </Alert>
            )}

            {lienGenere && (
              <Alert variant="succes">
                <AlertTitle>{t("partage.lienGenereTitre")}</AlertTitle>
                <AlertDescription className="mt-2 flex flex-col gap-2.5">
                  <Input
                    readOnly
                    value={urlCompletePartage(lienGenere.urlPublique, origine)}
                    onClick={(e) => e.currentTarget.select()}
                    aria-label={t("partage.lienGenereTitre")}
                    className="h-9 bg-white font-mono text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => copierLien(lienGenere)}
                    >
                      {idCopie === lienGenere.id ? (
                        <Check aria-hidden="true" />
                      ) : (
                        <Copy aria-hidden="true" />
                      )}
                      {idCopie === lienGenere.id ? t("partage.copie") : t("partage.copier")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copierMessage(lienGenere)}
                    >
                      {idCopie === `${lienGenere.id}-msg` ? (
                        <Check aria-hidden="true" />
                      ) : (
                        <MessageSquareShare aria-hidden="true" />
                      )}
                      {t("partage.copierMessagePret")}
                    </Button>
                    <Button type="button" variant="outline" size="sm" asChild>
                      <a
                        href={urlCompletePartage(lienGenere.urlPublique, origine)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink aria-hidden="true" />
                        {t("partage.ouvrirLien")}
                      </a>
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {!projetClos && (
              <form
                onSubmit={soumettre}
                className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-neutral-50/70 p-4"
              >
                <h3 className="m-0 text-sm font-semibold text-neutral-900">
                  {t("partage.sectionNouveau")}
                </h3>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ged-partage-duree">{t("partage.champDuree")}</Label>
                  <Select
                    value={String(dureeHeures)}
                    onValueChange={(v) =>
                      setDureeHeures(Number(v) as DureePartageHeuresGed)
                    }
                    disabled={mutationCreation.isPending}
                  >
                    <SelectTrigger id="ged-partage-duree" className="max-w-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DUREES_PARTAGE_HEURES_GED.map((h) => (
                        <SelectItem key={h} value={String(h)}>
                          {t(`partage.durees.${h}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ged-partage-destinataire">
                    {t("partage.champDestinataire")}
                  </Label>
                  <Input
                    id="ged-partage-destinataire"
                    value={destinataire}
                    onChange={(e) => {
                      setDestinataire(e.target.value);
                      if (erreursChamps.destinataire) {
                        setErreursChamps((p) => ({ ...p, destinataire: "" }));
                      }
                    }}
                    placeholder={t("partage.placeholderDestinataire")}
                    disabled={mutationCreation.isPending}
                    aria-invalid={Boolean(erreursChamps.destinataire)}
                  />
                  {erreursChamps.destinataire && (
                    <p className="m-0 text-xs font-medium text-erreur">
                      {erreursChamps.destinataire}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ged-partage-note">{t("partage.champNote")}</Label>
                  <Textarea
                    id="ged-partage-note"
                    value={note}
                    onChange={(e) => {
                      setNote(e.target.value);
                      if (erreursChamps.note) {
                        setErreursChamps((p) => ({ ...p, note: "" }));
                      }
                    }}
                    placeholder={t("partage.placeholderNote")}
                    disabled={mutationCreation.isPending}
                    aria-invalid={Boolean(erreursChamps.note)}
                  />
                  {erreursChamps.note && (
                    <p className="m-0 text-xs font-medium text-erreur">{erreursChamps.note}</p>
                  )}
                </div>

                <div className="flex justify-end pt-1">
                  <Button type="submit" disabled={mutationCreation.isPending}>
                    {mutationCreation.isPending ? (
                      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Share2 aria-hidden="true" />
                    )}
                    {t("partage.generer")}
                  </Button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-2.5">
              <h3 className="m-0 text-sm font-semibold text-neutral-900">
                {t("partage.sectionExistants", { count: partages.length })}
              </h3>

              {requetePartages.isPending ? (
                <EtatChargement />
              ) : requetePartages.isError ? (
                <Alert variant="information" fermable={false}>
                  <AlertDescription>
                    {estApiGedIndisponible(requetePartages.error)
                      ? t("partage.indisponible")
                      : t("erreurs.chargementPartages")}
                  </AlertDescription>
                </Alert>
              ) : partages.length === 0 ? (
                <EtatVide
                  titre={t("partage.aucunLienTitre")}
                  description={t("partage.aucunLienDescription")}
                />
              ) : (
                <div className="flex flex-col gap-2">
                  {partages.map((partage) => {
                    const statut = statutLienPartage(partage);
                    const estActif = statut === "actif";
                    return (
                      <div
                        key={partage.id}
                        className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-white p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <Badge variante={BADGE_STATUT_PARTAGE[statut]}>
                              {t(`partage.statuts.${statut}`)}
                            </Badge>
                            <span className="truncate text-sm font-medium text-neutral-900">
                              {partage.destinataire || t("partagesGlobaux.aucunDestinataire")}
                            </span>
                          </div>
                          <span className="text-xs text-neutral-500 tabular-nums">
                            {t("partage.consultations", { count: partage.consultations })}
                          </span>
                        </div>

                        <p className="m-0 text-xs text-neutral-500 tabular-nums">
                          {t("partage.expireLe", { date: formaterDateHeure(partage.expireLe) })}
                          {partage.creePar?.nomComplet
                            ? ` · ${t("partage.creePar", { auteur: partage.creePar.nomComplet })}`
                            : ""}
                        </p>

                        {estActif && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => copierLien(partage)}
                            >
                              <Copy aria-hidden="true" />
                              {t("partage.copier")}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => copierMessage(partage)}
                            >
                              <MessageSquareShare aria-hidden="true" />
                              {t("partage.copierMessagePret")}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setPartageARevoquer(partage)}
                              className="text-erreur hover:bg-erreur/10 hover:text-erreur"
                            >
                              <Link2Off aria-hidden="true" />
                              {t("partage.revoquer")}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <DialogueConfirmation
        ouvert={Boolean(partageARevoquer)}
        onFermer={() => setPartageARevoquer(null)}
        titre={t("partage.confirmationRevocationTitre")}
        description={t("partage.confirmationRevocationDescription")}
        libelleConfirmer={t("partage.confirmerRevocation")}
        libelleAnnuler={t("actions.annuler")}
        variante="destructive"
        enCours={mutationRevocation.isPending}
        onConfirmer={() => {
          if (partageARevoquer) {
            mutationRevocation.mutate(partageARevoquer.id);
          }
        }}
      />
    </>
  );
}
