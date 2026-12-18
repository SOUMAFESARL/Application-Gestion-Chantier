"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Download, FileUp, ListChecks, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge, EtatChargement, EtatErreur, EtatVide, TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChampFormulaire } from "@/components/ui/champ-formulaire";
import { Combobox, type OptionCombobox } from "@/components/ui/combobox";
import { DialogueConfirmation } from "@/components/ui/dialogue-confirmation";
import { MenuExport } from "@/components/ui/export-tableau";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PERMISSIONS, useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";
import { cn } from "@/lib/utils";

import {
  ajouterValeursListe,
  creerListeValeurs,
  importerValeursListe,
  listerListes,
  modifierListeValeurs,
  retirerValeurListe,
  supprimerListeValeurs,
  telechargerModeleExcelListe,
} from "../adaptateur";
import { CLE_LISTES } from "../cles";
import type { ListeValeurs, ValeurListe } from "../types";

const LONGUEUR_MAX_GROUPE = 100;

function cleSelectionListe(liste: Pick<ListeValeurs, "origine" | "id">): string {
  return `${liste.origine}:${liste.id}`;
}

function telechargerFichierBlob(blob: Blob, nomFichier: string): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nomFichier;
  lien.click();
  URL.revokeObjectURL(url);
}

/**
 * Gestion des listes de valeurs pour les niveaux de découpage côté Entreprise.
 *
 * L'entreprise consulte les listes de la plateforme (et peut les enrichir avec ses propres
 * valeurs), ou crée ses propres listes de valeurs de A à Z, avec saisie rapide ou import Excel/CSV.
 */
export function GestionListesValeurs() {
  const t = useTranslations("decoupage.listes");
  const cache = useQueryClient();
  const { peutCode } = useDroits();
  const peutGerer = peutCode(PERMISSIONS.MODELES_GERER);

  const requete = useQuery({
    queryKey: CLE_LISTES,
    queryFn: ({ signal }) => listerListes(signal),
  });

  const listes = useMemo(() => requete.data ?? [], [requete.data]);
  const [cleChoisie, setCleChoisie] = useState<string | null>(null);
  const [rechercheValeur, setRechercheValeur] = useState("");
  const [saisieValeur, setSaisieValeur] = useState("");
  const [groupeValeur, setGroupeValeur] = useState("");
  const [erreurValeur, setErreurValeur] = useState<string | null>(null);

  const [modaleListe, setModaleListe] = useState<
    | { mode: "creer" }
    | { mode: "modifier"; liste: ListeValeurs }
    | null
  >(null);
  const [libelleListe, setLibelleListe] = useState("");
  const [descriptionListe, setDescriptionListe] = useState("");
  const [valeursInitiales, setValeursInitiales] = useState("");
  const [erreurModaleListe, setErreurModaleListe] = useState<string | null>(null);

  const [listeASupprimer, setListeASupprimer] = useState<ListeValeurs | null>(null);
  const [valeurARetirer, setValeurARetirer] = useState<ValeurListe | null>(null);

  const champFichierRef = useRef<HTMLInputElement | null>(null);

  const listeActive = useMemo<ListeValeurs | null>(() => {
    if (listes.length === 0) return null;
    if (cleChoisie) {
      const trouvee = listes.find((l) => cleSelectionListe(l) === cleChoisie);
      if (trouvee) return trouvee;
    }
    return listes[0] ?? null;
  }, [listes, cleChoisie]);

  const groupesPresents = useMemo<OptionCombobox[]>(() => {
    if (!listeActive) return [{ valeur: "", libelle: t("groupeAucun") }];
    const distincts = [...new Set(listeActive.valeurs.map((v) => v.groupe).filter(Boolean))];
    return [
      { valeur: "", libelle: t("groupeAucun") },
      ...distincts.map((valeur) => ({ valeur, libelle: valeur })),
    ];
  }, [listeActive, t]);

  const valeursFiltrees = useMemo<ValeurListe[]>(() => {
    if (!listeActive) return [];
    const terme = rechercheValeur.trim().toLowerCase();
    if (!terme) return listeActive.valeurs;
    return listeActive.valeurs.filter((v) =>
      `${v.libelle} ${v.groupe}`.toLowerCase().includes(terme),
    );
  }, [listeActive, rechercheValeur]);

  function messageErreur(cause: unknown): string {
    return cause instanceof ErreurApi && cause.message ? cause.message : t("erreur");
  }

  function ouvrirCreationListe() {
    setLibelleListe("");
    setDescriptionListe("");
    setValeursInitiales("");
    setErreurModaleListe(null);
    setModaleListe({ mode: "creer" });
  }

  function ouvrirModificationListe(liste: ListeValeurs) {
    setLibelleListe(liste.libelle);
    setDescriptionListe(liste.description);
    setValeursInitiales("");
    setErreurModaleListe(null);
    setModaleListe({ mode: "modifier", liste });
  }

  const enregistrementListe = useMutation({
    mutationFn: async () => {
      if (!modaleListe) return null;
      if (modaleListe.mode === "creer") {
        const valeurs = valeursInitiales
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        return creerListeValeurs({
          libelle: libelleListe,
          description: descriptionListe,
          valeurs,
        });
      }
      return modifierListeValeurs(modaleListe.liste.origine, modaleListe.liste.id, {
        libelle: libelleListe.trim(),
        description: descriptionListe.trim(),
      });
    },
    onSuccess: (creeeOuModifiee) => {
      const etaitCreation = modaleListe?.mode === "creer";
      setModaleListe(null);
      setErreurModaleListe(null);
      if (creeeOuModifiee) {
        setCleChoisie(cleSelectionListe(creeeOuModifiee));
      }
      toast.success(etaitCreation ? t("succesCreationListe") : t("succesModificationListe"));
      void cache.invalidateQueries({ queryKey: CLE_LISTES });
    },
    onError: (cause) => setErreurModaleListe(messageErreur(cause)),
  });

  const suppressionListe = useMutation({
    mutationFn: (liste: ListeValeurs) => supprimerListeValeurs(liste.origine, liste.id),
    onSuccess: () => {
      setListeASupprimer(null);
      setCleChoisie(null);
      toast.success(t("succesSuppressionListe"));
      void cache.invalidateQueries({ queryKey: CLE_LISTES });
    },
    onError: (cause) => {
      setListeASupprimer(null);
      toast.error(messageErreur(cause));
    },
  });

  const ajoutValeur = useMutation({
    mutationFn: async (cible: ListeValeurs) => {
      const valeurs = saisieValeur
        .split(/\r?\n/)
        .map((v) => v.trim())
        .filter(Boolean);
      return ajouterValeursListe(cible.origine, cible.id, {
        valeurs,
        groupe: groupeValeur,
      });
    },
    onSuccess: (resultat) => {
      setSaisieValeur("");
      setGroupeValeur("");
      setErreurValeur(null);
      toast.success(
        t("succesAjoutValeurs", {
          ajoutees: resultat.ajoutees.length,
          ignorees: resultat.ignorees.length,
        }),
      );
      void cache.invalidateQueries({ queryKey: CLE_LISTES });
    },
    onError: (cause) => setErreurValeur(messageErreur(cause)),
  });

  const importFichier = useMutation({
    mutationFn: async ({ cible, fichier }: { cible: ListeValeurs; fichier: File }) => {
      return importerValeursListe(cible.origine, cible.id, fichier);
    },
    onSuccess: (resultat) => {
      setErreurValeur(null);
      toast.success(
        t("succesImportValeurs", {
          ajoutees: resultat.ajoutees.length,
          ignorees: resultat.ignorees.length,
        }),
      );
      void cache.invalidateQueries({ queryKey: CLE_LISTES });
    },
    onError: (cause) => setErreurValeur(messageErreur(cause)),
  });

  const telechargementModele = useMutation({
    mutationFn: async () => {
      const blob = await telechargerModeleExcelListe();
      telechargerFichierBlob(blob, "modele-import-liste-valeurs.xlsx");
    },
    onError: (cause) => toast.error(messageErreur(cause)),
  });

  const retraitValeur = useMutation({
    mutationFn: (valeur: ValeurListe) => retirerValeurListe(valeur.id),
    onSuccess: () => {
      setValeurARetirer(null);
      toast.success(t("succesRetraitValeur"));
      void cache.invalidateQueries({ queryKey: CLE_LISTES });
    },
    onError: (cause) => {
      setValeurARetirer(null);
      toast.error(messageErreur(cause));
    },
  });

  return (
    <section className="flex flex-col gap-4 rounded-cadre border border-neutral-200 bg-neutral-0 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="text-sm text-neutral-600">{t("description")}</p>
        </div>
        {peutGerer && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              enCours={telechargementModele.isPending}
              disabled={telechargementModele.isPending}
              onClick={() => telechargementModele.mutate()}
            >
              <Download size={16} aria-hidden="true" />
              {t("telechargerModeleExcel")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={ouvrirCreationListe}
            >
              <Plus size={16} aria-hidden="true" />
              {t("nouvelleListe")}
            </Button>
          </div>
        )}
      </div>

      {requete.isPending ? (
        <EtatChargement />
      ) : requete.isError ? (
        <EtatErreur onReessayer={() => void requete.refetch()} />
      ) : listes.length === 0 ? (
        <EtatVide titre={t("aucuneListe")} description={t("aucuneListeDescription")} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Colonne gauche : catalogue des listes */}
          <div className="flex flex-col gap-2 lg:col-span-4">
            <span className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              {t("catalogueListes", { n: listes.length })}
            </span>
            <ul className="flex max-h-[28rem] flex-col gap-1.5 overflow-y-auto pr-1">
              {listes.map((liste) => {
                const cle = cleSelectionListe(liste);
                const estActive = listeActive ? cleSelectionListe(listeActive) === cle : false;
                return (
                  <li key={cle}>
                    <button
                      type="button"
                      onClick={() => {
                        setCleChoisie(cle);
                        setErreurValeur(null);
                      }}
                      className={cn(
                        "flex w-full flex-col gap-1 rounded-cadre border p-3 text-left transition-colors",
                        estActive
                          ? "border-primary-600 bg-primary-50/50"
                          : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-neutral-900">
                          {liste.libelle}
                        </span>
                        <Badge variante={liste.origine === "PLATEFORME" ? "neutre" : "information"}>
                          {liste.origine === "PLATEFORME" ? t("originePlateforme") : t("origineEntreprise")}
                        </Badge>
                      </div>
                      {liste.description && (
                        <p className="line-clamp-2 text-xs text-neutral-600">{liste.description}</p>
                      )}
                      <span className="text-xs text-neutral-500">
                        {t("nbValeurs", { n: liste.valeurs.length })}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Colonne droite : détail et valeurs de la liste sélectionnée */}
          <div className="flex flex-col gap-4 rounded-cadre border border-neutral-200 bg-neutral-50/40 p-4 lg:col-span-8">
            {listeActive ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 pb-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ListChecks className="size-4 text-primary-700" aria-hidden="true" />
                      <h3 className="text-base font-semibold text-neutral-900">
                        {listeActive.libelle}
                      </h3>
                      <Badge variante={listeActive.origine === "PLATEFORME" ? "neutre" : "information"}>
                        {listeActive.origine === "PLATEFORME" ? t("originePlateforme") : t("origineEntreprise")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-neutral-600">
                      {listeActive.description ||
                        (listeActive.origine === "PLATEFORME"
                          ? t("aideListePlateforme")
                          : t("aideListeEntreprise"))}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MenuExport
                      exporter={{
                        titre: listeActive.libelle,
                        nomFichier: `liste-${listeActive.id}`,
                        colonnes: [
                          { entete: t("export.libelle"), valeur: (v) => v.libelle },
                          { entete: t("export.groupe"), valeur: (v) => v.groupe || "" },
                          {
                            entete: t("export.origine"),
                            valeur: (v) =>
                              v.origine === "PLATEFORME"
                                ? t("originePlateforme")
                                : t("origineEntreprise"),
                          },
                        ],
                      }}
                      lignes={valeursFiltrees}
                      compact
                    />
                    {peutGerer && listeActive.modifiable && (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => ouvrirModificationListe(listeActive)}
                        >
                          <Pencil size={15} aria-hidden="true" />
                          {t("modifierListe")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-erreur"
                          onClick={() => setListeASupprimer(listeActive)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          {t("supprimerListe")}
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {peutGerer && (
                  <form
                    className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-neutral-0 p-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (saisieValeur.trim()) ajoutValeur.mutate(listeActive);
                    }}
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-semibold text-neutral-800">
                          {t("champNouvelleValeur")}
                        </label>
                        <Input
                          value={saisieValeur}
                          maxLength={200}
                          placeholder={t("placeholderNouvelleValeur")}
                          disabled={ajoutValeur.isPending}
                          onChange={(e) => setSaisieValeur(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-neutral-800">
                          {t("champGroupe")}
                        </span>
                        <Combobox
                          options={groupesPresents}
                          valeur={groupeValeur}
                          onChange={(v) => setGroupeValeur(v.slice(0, LONGUEUR_MAX_GROUPE))}
                          placeholder={t("placeholderGroupe")}
                          placeholderRecherche={t("rechercherGroupe")}
                          aucunResultat={t("aucunGroupe")}
                          libelleSaisieLibre={(saisie) => t("creerGroupe", { saisie })}
                          aria-label={t("champGroupe")}
                          className="h-[var(--input-height-md)]"
                          disabled={ajoutValeur.isPending}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!saisieValeur.trim() || ajoutValeur.isPending}
                        enCours={ajoutValeur.isPending}
                      >
                        <Plus size={16} aria-hidden="true" />
                        {t("ajouterValeur")}
                      </Button>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={champFichierRef}
                          type="file"
                          accept=".xlsx,.csv"
                          className="hidden"
                          onChange={(e) => {
                            const fichier = e.target.files?.[0];
                            e.target.value = "";
                            if (fichier) importFichier.mutate({ cible: listeActive, fichier });
                          }}
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          enCours={importFichier.isPending}
                          disabled={importFichier.isPending}
                          onClick={() => champFichierRef.current?.click()}
                        >
                          <FileUp size={15} aria-hidden="true" />
                          {t("importerExcel")}
                        </Button>
                      </div>
                    </div>
                  </form>
                )}

                {erreurValeur && (
                  <Alert variant="erreur">
                    <AlertCircle aria-hidden="true" />
                    <AlertDescription>{erreurValeur}</AlertDescription>
                  </Alert>
                )}

                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-neutral-400"
                    aria-hidden="true"
                  />
                  <Input
                    value={rechercheValeur}
                    placeholder={t("rechercherValeur")}
                    aria-label={t("rechercherValeur")}
                    className="pl-9"
                    onChange={(e) => setRechercheValeur(e.target.value)}
                  />
                </div>

                {valeursFiltrees.length === 0 ? (
                  <p className="py-6 text-center text-sm text-neutral-500">
                    {rechercheValeur.trim() ? t("aucuneValeurRecherche") : t("aucuneValeurDansListe")}
                  </p>
                ) : (
                  <ul className="flex max-h-80 flex-col divide-y divide-neutral-200/70 overflow-y-auto rounded-cadre border border-neutral-200 bg-neutral-0 px-3">
                    {valeursFiltrees.map((valeur) => (
                      <li key={valeur.id} className="flex items-center justify-between gap-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-neutral-900">
                            {valeur.libelle}
                          </p>
                          {valeur.groupe && (
                            <p className="truncate text-xs text-neutral-500">{valeur.groupe}</p>
                          )}
                        </div>
                        {valeur.origine === "PLATEFORME" ? (
                          <Badge variante="neutre" title={t("aideValeurPlateforme")}>
                            {t("originePlateforme")}
                          </Badge>
                        ) : (
                          peutGerer && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-erreur"
                              aria-label={t("retirerValeur")}
                              onClick={() => setValeurARetirer(valeur)}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </Button>
                          )
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* Tiroir de création ou modification d'une liste */}
      <TiroirFormulaire
        ouverte={modaleListe !== null}
        onFermer={() => setModaleListe(null)}
        modifie={
          modaleListe?.mode === "modifier"
            ? libelleListe !== modaleListe.liste.libelle ||
              descriptionListe !== modaleListe.liste.description
            : Boolean(libelleListe.trim() || descriptionListe.trim() || valeursInitiales.trim())
        }
        taille="md"
        titre={
          modaleListe?.mode === "modifier" ? t("titreModifierListe") : t("titreCreerListe")
        }
        onValider={() => enregistrementListe.mutate()}
        enCours={enregistrementListe.isPending}
        desactiverValidation={!libelleListe.trim()}
        libelleAnnuler={t("annuler")}
        libelleValider={t("enregistrer")}
      >
            <ChampFormulaire
              libelle={t("champLibelleListe")}
              placeholder={t("placeholderLibelleListe")}
              value={libelleListe}
              maxLength={150}
              disabled={enregistrementListe.isPending}
              onChange={(e) => setLibelleListe(e.target.value)}
            />
            <ChampFormulaire
              libelle={t("champDescriptionListe")}
              placeholder={t("placeholderDescriptionListe")}
              value={descriptionListe}
              maxLength={300}
              disabled={enregistrementListe.isPending}
              onChange={(e) => setDescriptionListe(e.target.value)}
            />
            {modaleListe?.mode === "creer" && (
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-semibold text-neutral-800">
                  {t("champValeursInitiales")}
                </label>
                <Textarea
                  rows={4}
                  value={valeursInitiales}
                  placeholder={t("placeholderValeursInitiales")}
                  disabled={enregistrementListe.isPending}
                  onChange={(e) => setValeursInitiales(e.target.value)}
                />
                <span className="text-xs text-neutral-500">{t("aideValeursInitiales")}</span>
              </div>
            )}
            {erreurModaleListe && (
              <Alert variant="erreur">
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{erreurModaleListe}</AlertDescription>
              </Alert>
            )}
      </TiroirFormulaire>

      {/* Modale de suppression d'une liste */}
      <DialogueConfirmation
        ouvert={listeASupprimer !== null}
        onFermer={() => {
          if (!suppressionListe.isPending) setListeASupprimer(null);
        }}
        titre={t("titreSupprimerListe")}
        description={t("confirmationSupprimerListe", { libelle: listeASupprimer?.libelle ?? "" })}
        libelleConfirmer={t("supprimerListe")}
        libelleAnnuler={t("annuler")}
        variante="destructive"
        enCours={suppressionListe.isPending}
        onConfirmer={() => {
          if (listeASupprimer) suppressionListe.mutate(listeASupprimer);
        }}
      />

      {/* Modale de retrait d'une valeur */}
      <DialogueConfirmation
        ouvert={valeurARetirer !== null}
        onFermer={() => {
          if (!retraitValeur.isPending) setValeurARetirer(null);
        }}
        titre={t("titreRetirerValeur")}
        description={t("confirmationRetirerValeur", { libelle: valeurARetirer?.libelle ?? "" })}
        libelleConfirmer={t("retirerValeur")}
        libelleAnnuler={t("annuler")}
        variante="destructive"
        enCours={retraitValeur.isPending}
        onConfirmer={() => {
          if (valeurARetirer) retraitValeur.mutate(valeurARetirer);
        }}
      />
    </section>
  );
}
