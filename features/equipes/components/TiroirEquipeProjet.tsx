"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  LoaderCircle,
  LogOut,
  MapPin,
  Pencil,
  Power,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import {
  Badge,
  BoutonActionTableau,
  DialogueConfirmation,
  TiroirFormulaire,
} from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import {
  lireCalendrierProjet,
  lireRotationEquipe,
  modifierRotationEquipe,
} from "@/features/calendrier/adaptateur";
import { cleCalendrierProjet } from "@/features/calendrier/cles";
import { cleDecoupage } from "@/features/decoupage/cles";
import { SelecteurPerimetre } from "@/features/decoupage/components/SelecteurPerimetre";
import { BoutonPermis, PERMISSIONS, useDroits } from "@/features/habilitations";
import { cleEquipes } from "@/features/projets/cles";
import { ComboboxReferentiel } from "@/features/projets/components/ComboboxReferentiel";
import {
  REFERENTIEL_CORPS_ETAT,
  REFERENTIEL_FONCTIONS_EQUIPE,
  useReferentiel,
} from "@/features/projets/referentiels";
import type { Projet } from "@/features/projets/types";
import { listerTiers } from "@/features/tiers/adaptateur";
import { ErreurApi } from "@/lib/api";
import { formaterDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  affecterEquipeCase,
  ajouterMembres,
  creerEquipeProjet,
  listerPersonnes,
  listerUtilisateursEntreprise,
  modifierEquipeProjet,
  modifierMembre,
  retirerAffectationEquipe,
  retirerMembre,
  supprimerEquipeProjet,
} from "../adaptateur";
import { cleEquipesProjet, CLE_PARTENAIRES, cleRegistre, cleUtilisateursEntreprise } from "../cles";
import {
  aujourdhuiIso,
  filtrerPartenairesEligibles,
  personnesAjoutables,
  resoudreCodeFonctionDepuisMetier,
  trierPersonnesPourEquipe,
} from "../regles";
import type {
  Avertissement,
  EquipeProjet,
  FonctionMembre,
  MembreEquipe,
  Personne,
  SaisieMembre,
} from "../types";
import { FONCTION_MEMBRE_DEFAUT } from "../types";
import { FenetrePersonne } from "./FenetrePersonne";

const FORM_IDENTITE_EQUIPE_ID = "form-identite-equipe";
const POSTE_TOUS_VALEUR = "__TOUS_POSTES__";
const ASTERISQUE = "*";
const SEPARATEUR_METIER = " · ";

type OrigineEquipe = "interne" | "partenaire";

interface MembreBrouillon extends SaisieMembre {
  nomComplet: string;
  roleOuMetier?: string;
  estUtilisateur?: boolean;
  personne?: Personne;
  /** Entreprise d'appartenance : `null` pour notre entreprise, UUID pour un partenaire. */
  entrepriseId: string | null;
  entrepriseNom?: string;
}

function cleMembre(m: { utilisateurId?: string; personneId?: string }): string {
  return m.utilisateurId ? `u:${m.utilisateurId}` : `p:${m.personneId}`;
}

function Ast() {
  return (
    <span className="ml-0.5 text-erreur" aria-hidden="true">
      {ASTERISQUE}
    </span>
  );
}

/**
 * Le tiroir d'une équipe du projet (création et édition) :
 * - Identité claire : cartes radio « Notre entreprise » / « Entreprise partenaire », nom obligatoire (*), corps d'état.
 * - Membres inline sans empilement de tiroirs : respect automatique du métier de chacun, filtre par entreprise porteuse
 *   avec option explicite « Inclure les autres entreprises (renfort externe) », bouton clair pour nommer le chef.
 * - Tâches de travaux assignables dès la création (optionnel) et en édition (multi-sélection).
 */
export function TiroirEquipeProjet({
  projet,
  equipe,
  onCreee,
  onFermer,
}: {
  projet: Projet;
  /** `null` : une nouvelle équipe. */
  equipe: EquipeProjet | null;
  onCreee: (equipe: EquipeProjet) => void;
  onFermer: () => void;
}) {
  const t = useTranslations("equipes.tiroir");
  const tRotation = useTranslations("equipes.rotation");
  const tEquipes = useTranslations("equipes");
  const tUi = useTranslations("uiGenerique");
  const cache = useQueryClient();
  const { peutSurProjet } = useDroits();
  const permis = peutSurProjet(PERMISSIONS.GERER_EQUIPES, projet);
  const { libelle: libelleFonction } = useReferentiel(REFERENTIEL_FONCTIONS_EQUIPE);
  const actualiser = useActualiser(projet.id);

  const origineInitiale: OrigineEquipe =
    equipe && !equipe.entreprise.interne ? "partenaire" : "interne";
  const partenaireInitial = equipe && !equipe.entreprise.interne ? (equipe.entreprise.id ?? "") : "";
  const posteInitial = equipe?.posteTravail ?? "";

  const [origine, setOrigine] = useState<OrigineEquipe>(origineInitiale);
  const [partenaireId, setPartenaireId] = useState<string>(partenaireInitial);
  const [nom, setNom] = useState(equipe?.nom ?? "");
  const [corpsEtat, setCorpsEtat] = useState(equipe?.corpsEtat ?? "");
  const [posteTravail, setPosteTravail] = useState(posteInitial);
  const [membresInitiaux, setMembresInitiaux] = useState<MembreBrouillon[]>([]);
  const [ajoutMembresOuvert, setAjoutMembresOuvert] = useState(false);
  const [cleMembreEnEdition, setCleMembreEnEdition] = useState<string | null>(null);
  const [tachesInitiales, setTachesInitiales] = useState<string[]>([]);
  const [sectionTachesOuverte, setSectionTachesOuverte] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const requeteCalendrier = useQuery({
    queryKey: cleCalendrierProjet(projet.id),
    queryFn: ({ signal }) => lireCalendrierProjet(projet.id, signal),
  });
  const postesProjet = useMemo(
    () =>
      requeteCalendrier.data?.postesDisponibles ??
      requeteCalendrier.data?.postesTravail ??
      [],
    [requeteCalendrier.data],
  );
  const normaliserCodeOption = (code: string) => {
    const brut = code.trim().toUpperCase();
    return brut === "JOUR" ? "JOURNEE" : brut;
  };
  const posteDansListe =
    !posteTravail || postesProjet.some((p) => normaliserCodeOption(p.code) === posteTravail);

  const partenaires = useQuery({
    queryKey: CLE_PARTENAIRES,
    queryFn: ({ signal }) => listerTiers(undefined, signal),
  });

  const partenairesEligibles = useMemo(() => {
    const filtres = filtrerPartenairesEligibles(partenaires.data ?? []);
    if (
      equipe &&
      !equipe.entreprise.interne &&
      equipe.entreprise.id &&
      !filtres.some((p) => p.id === equipe.entreprise.id)
    ) {
      return [...filtres, { id: equipe.entreprise.id, raisonSociale: equipe.entreprise.nom }];
    }
    return filtres;
  }, [partenaires.data, equipe]);

  const entrepriseSelectionValide = origine === "interne" || Boolean(partenaireId);
  const equipeEntrepriseId: string | null =
    origine === "partenaire" ? (partenaireId || null) : null;

  function retirerChefSiIneligible(nouvEntrepriseId: string | null) {
    if (equipe) return;
    const chefIneligible = membresInitiaux.find(
      (m) => m.estChef && m.entrepriseId !== nouvEntrepriseId,
    );
    if (chefIneligible) {
      setMembresInitiaux((courants) =>
        courants.map((m) =>
          m.estChef && m.entrepriseId !== nouvEntrepriseId ? { ...m, estChef: false } : m,
        ),
      );
      toast.warning(t("chefRetireChangementEntreprise", { nom: chefIneligible.nomComplet }));
    }
  }

  function changerOrigine(nouvelleOrigine: OrigineEquipe) {
    setOrigine(nouvelleOrigine);
    if (nouvelleOrigine === "interne") {
      retirerChefSiIneligible(null);
    } else if (partenaireId) {
      retirerChefSiIneligible(partenaireId);
    }
  }

  function changerPartenaire(nouvelId: string) {
    setPartenaireId(nouvelId);
    retirerChefSiIneligible(nouvelId || null);
  }

  const ecriture = useMutation({
    mutationFn: () => {
      const entreprisePartenaireId = origine === "partenaire" ? partenaireId || null : null;
      const saisie = {
        nom,
        corpsEtat,
        entreprisePartenaireId,
        posteTravail,
        membres: equipe
          ? undefined
          : membresInitiaux.map((m) => ({
              personneId: m.personneId,
              utilisateurId: m.utilisateurId,
              fonction: m.fonction,
              estChef: m.estChef,
              dateArrivee: m.dateArrivee,
            })),
        elementIds: equipe ? undefined : tachesInitiales,
      };
      return equipe
        ? modifierEquipeProjet(projet.id, equipe.id, saisie)
        : creerEquipeProjet(projet.id, saisie);
    },
    onSuccess: async ({ resultat, avertissements }) => {
      if (equipe) {
        await cache.invalidateQueries({
          queryKey: ["calendrier", "rotation", projet.id, equipe.id],
        });
      }
      setErreur(null);
      if (equipe) {
        toast.success(t("enregistree", { nom: resultat.nom }));
      } else if (resultat.membres.length > 0 || resultat.cases.length > 0) {
        toast.success(
          t("creeeAvecDetails", {
            nom: resultat.nom,
            membres: resultat.membres.length,
            taches: resultat.cases.length,
          }),
        );
      } else {
        toast.success(t("creee", { nom: resultat.nom }));
      }
      signaler(avertissements);
      await actualiser();
      if (!equipe) onCreee(resultat);
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });

  function ajouterMembresBrouillon(nouveaux: MembreBrouillon[]) {
    setMembresInitiaux((courants) => {
      const base = [...courants];
      const clesPresentes = new Set(base.map(cleMembre));
      for (const n of nouveaux) {
        const k = cleMembre(n);
        if (!clesPresentes.has(k)) {
          base.push(n);
          clesPresentes.add(k);
        }
      }
      return base;
    });
  }

  function basculerChefBrouillon(cle: string) {
    setMembresInitiaux((courants) => {
      const cible = courants.find((m) => cleMembre(m) === cle);
      if (!cible) return courants;
      if (!cible.estChef && (!entrepriseSelectionValide || cible.entrepriseId !== equipeEntrepriseId)) {
        return courants;
      }
      const devientChef = !cible.estChef;
      return courants.map((m) => ({
        ...m,
        estChef: cleMembre(m) === cle ? devientChef : false,
      }));
    });
  }

  function modifierMembreBrouillon(
    cle: string,
    modification: { fonction: FonctionMembre; dateArrivee: string | null },
  ) {
    setMembresInitiaux((courants) =>
      courants.map((m) =>
        cleMembre(m) === cle
          ? { ...m, fonction: modification.fonction, dateArrivee: modification.dateArrivee }
          : m,
      ),
    );
    setCleMembreEnEdition(null);
  }

  function retirerMembreBrouillon(cle: string) {
    setMembresInitiaux((courants) => courants.filter((m) => cleMembre(m) !== cle));
    if (cleMembreEnEdition === cle) setCleMembreEnEdition(null);
  }

  const identiteModifiee = equipe
    ? nom !== equipe.nom ||
      corpsEtat !== equipe.corpsEtat ||
      posteTravail !== posteInitial ||
      origine !== origineInitiale ||
      (origine === "partenaire" && partenaireId !== partenaireInitial)
    : Boolean(
        nom.trim() ||
          corpsEtat.trim() ||
          posteTravail ||
          origine !== "interne" ||
          membresInitiaux.length > 0 ||
          tachesInitiales.length > 0,
      );

  const validationDesactivee =
    ecriture.isPending ||
    !nom.trim() ||
    !entrepriseSelectionValide ||
    (Boolean(equipe) && !identiteModifiee);

  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      modifie={permis && identiteModifiee}
      taille={equipe ? "xl" : "lg"}
      afficherMentionObligatoire={permis}
      titre={
        <>
          <span>{equipe ? equipe.nom : t("titreNouvelle")}</span>
          {equipe && !equipe.estActive && (
            <Badge variante="neutre">{tEquipes("inactive")}</Badge>
          )}
        </>
      }
      description={equipe ? t("descriptionEdition") : t("descriptionCreation")}
      formId={permis ? FORM_IDENTITE_EQUIPE_ID : undefined}
      afficherValidation={permis}
      libelleAnnuler={equipe ? tUi("fermer") : t("annuler")}
      libelleValider={equipe ? t("enregistrerIdentite") : t("creer")}
      enCours={ecriture.isPending}
      desactiverValidation={validationDesactivee}
      classeCorps="gap-6"
    >
      <form
        id={FORM_IDENTITE_EQUIPE_ID}
        noValidate
        onSubmit={(evenement) => {
          evenement.preventDefault();
          if (permis && nom.trim() && entrepriseSelectionValide) ecriture.mutate();
        }}
        className="flex flex-col gap-6"
      >
        <Section titre={t("identite")}>
          {/* Choix de l'entreprise porteuse en 2 cartes radio (modèle Études) */}
          <div className="flex flex-col gap-1.5">
            <Label>
              {t("entreprisePorteuse")}
              <Ast />
            </Label>
            <div
              role="radiogroup"
              aria-label={t("entreprisePorteuse")}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={origine === "interne"}
                disabled={!permis || ecriture.isPending}
                onClick={() => changerOrigine("interne")}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-cadre border border-solid p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                  origine === "interne"
                    ? "border-primary-500 bg-primary-50/70"
                    : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
                )}
              >
                <Building2
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    origine === "interne" ? "text-primary-600" : "text-neutral-400",
                  )}
                  aria-hidden="true"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-neutral-900">
                    {t("origineInterneTitre")}
                  </span>
                  <span className="text-xs text-neutral-600">{t("origineInterneDesc")}</span>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={origine === "partenaire"}
                disabled={!permis || ecriture.isPending}
                onClick={() => changerOrigine("partenaire")}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-cadre border border-solid p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                  origine === "partenaire"
                    ? "border-primary-500 bg-primary-50/70"
                    : "border-neutral-200 bg-neutral-0 hover:bg-neutral-50",
                )}
              >
                <Briefcase
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    origine === "partenaire" ? "text-primary-600" : "text-neutral-400",
                  )}
                  aria-hidden="true"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-neutral-900">
                    {t("originePartenaireTitre")}
                  </span>
                  <span className="text-xs text-neutral-600">{t("originePartenaireDesc")}</span>
                </span>
              </button>
            </div>
          </div>

          {origine === "partenaire" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="equipe-partenaire">
                {t("partenaireLabel")}
                <Ast />
              </Label>
              {!partenaires.isPending && partenairesEligibles.length === 0 ? (
                <p className="m-0 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                  {t("aucunPartenaireEligible")}
                </p>
              ) : (
                <Combobox
                  id="equipe-partenaire"
                  options={partenairesEligibles.map((tiers) => ({
                    valeur: tiers.id,
                    libelle: tiers.raisonSociale,
                  }))}
                  valeur={partenaireId}
                  onChange={changerPartenaire}
                  disabled={!permis || ecriture.isPending}
                  placeholder={t("choisirPartenaire")}
                  aria-label={t("partenaireLabel")}
                />
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="equipe-nom">
                {t("nom")}
                <Ast />
              </Label>
              <Input
                id="equipe-nom"
                value={nom}
                maxLength={200}
                placeholder={t("nomPlaceholder")}
                onChange={(e) => setNom(e.target.value)}
                disabled={!permis || ecriture.isPending}
                autoFocus={!equipe}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="equipe-corps-etat">{t("corpsEtat")}</Label>
              <ComboboxReferentiel
                id="equipe-corps-etat"
                categorie={REFERENTIEL_CORPS_ETAT}
                valeurPar="libelle"
                valeur={corpsEtat}
                onChange={setCorpsEtat}
                placeholder={t("corpsEtatPlaceholder")}
                optionVideLibelle={t("aucunCorpsEtat")}
                longueurMax={200}
                disabled={!permis || ecriture.isPending}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="equipe-poste-travail">{t("posteTravail")}</Label>
            <Select
              value={posteTravail || POSTE_TOUS_VALEUR}
              onValueChange={(val) =>
                setPosteTravail(val === POSTE_TOUS_VALEUR ? "" : val)
              }
              disabled={!permis || ecriture.isPending}
            >
              <SelectTrigger id="equipe-poste-travail" className="w-full text-sm">
                <SelectValue placeholder={t("tousPostes")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={POSTE_TOUS_VALEUR}>{t("tousPostes")}</SelectItem>
                {postesProjet.map((p) => {
                  const codeNorm = normaliserCodeOption(p.code);
                  return (
                    <SelectItem key={codeNorm} value={codeNorm}>
                      {tRotation("optionPoste", {
                        libelle: p.libelle,
                        debut: p.debut,
                        fin: p.fin,
                      })}
                    </SelectItem>
                  );
                })}
                {!posteDansListe && posteTravail && (
                  <SelectItem value={posteTravail}>
                    {equipe?.posteTravailLibelle || posteTravail}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            <p className="m-0 text-xs text-neutral-500">{t("posteTravailAide")}</p>
          </div>

          {erreur && (
            <Alert variant="erreur">
              <AlertDescription>{erreur}</AlertDescription>
            </Alert>
          )}
        </Section>

        {/* Composition initiale (création uniquement — panneau inline sans empilement de tiroirs) */}
        {!equipe && (
          <Section
            titre={t("membres", { nombre: membresInitiaux.length })}
            action={
              <BoutonPermis
                type="button"
                size="sm"
                variant="outline"
                permis={permis}
                permission={PERMISSIONS.GERER_EQUIPES}
                onClick={() => setAjoutMembresOuvert((v) => !v)}
              >
                <UserPlus />
                {ajoutMembresOuvert ? t("fermerAjoutMembres") : t("ajouterMembre")}
              </BoutonPermis>
            }
          >
            {ajoutMembresOuvert && (
              <PanneauAjoutMembres
                projet={projet}
                origine={origine}
                entrepriseId={equipeEntrepriseId}
                idsDejaPresents={membresInitiaux.map((m) => m.personneId).filter(Boolean) as string[]}
                utilisateursDejaPresents={
                  membresInitiaux.map((m) => m.utilisateurId).filter(Boolean) as string[]
                }
                onAjouterBrouillon={(nouveaux) => {
                  ajouterMembresBrouillon(nouveaux);
                  setAjoutMembresOuvert(false);
                }}
                onFermer={() => setAjoutMembresOuvert(false)}
              />
            )}

            {membresInitiaux.length === 0 ? (
              !ajoutMembresOuvert && (
                <p className="m-0 text-xs text-neutral-500">{t("aucunMembre")}</p>
              )
            ) : (
              <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 rounded-cadre border border-neutral-200 bg-neutral-0 p-0">
                {membresInitiaux.map((membre) => {
                  const cle = cleMembre(membre);
                  const memeEntreprise =
                    entrepriseSelectionValide && membre.entrepriseId === equipeEntrepriseId;
                  const bloqueChef = !membre.estChef && !memeEntreprise;
                  const enEdition = cleMembreEnEdition === cle;
                  const entrepriseExterne =
                    membre.entrepriseId === null
                      ? t("notreEntreprise")
                      : (membre.entrepriseNom ?? "");

                  return (
                    <li key={cle} className="flex flex-col gap-2 px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-neutral-900">
                            {membre.nomComplet}
                            {membre.estUtilisateur && (
                              <Badge variante="neutre">{t("avecCompte")}</Badge>
                            )}
                            {!memeEntreprise && entrepriseSelectionValide && (
                              <Badge variante="avertissement">
                                {t("renfortBadge", { entreprise: entrepriseExterne })}
                              </Badge>
                            )}
                          </span>
                          <span className="text-xs text-neutral-500">
                            {t("periodeMembre", {
                              fonction: libelleFonction(membre.fonction || FONCTION_MEMBRE_DEFAUT),
                              debut: formaterDate(membre.dateArrivee ?? aujourdhuiIso()),
                            })}
                            {membre.roleOuMetier ? `${SEPARATEUR_METIER}${membre.roleOuMetier}` : ""}
                          </span>
                        </span>
                        {permis && (
                          <span className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant={membre.estChef ? "secondary" : "outline"}
                              disabled={bloqueChef}
                              title={
                                bloqueChef
                                  ? t("chefMemeEntreprise")
                                  : membre.estChef
                                    ? t("retirerChef")
                                    : t("nommerChef")
                              }
                              onClick={() => basculerChefBrouillon(cle)}
                              className={cn(
                                "h-7 gap-1 px-2 text-xs",
                                membre.estChef && "border-primary-300 bg-primary-50 text-primary-700",
                              )}
                            >
                              <Crown className="size-3.5" aria-hidden="true" />
                              {membre.estChef ? t("chefBadgeAction") : t("nommerChefCourt")}
                            </Button>
                            <BoutonActionTableau
                              icone={<Pencil />}
                              libelle={t("modifierMembre")}
                              onClick={() => setCleMembreEnEdition(enEdition ? null : cle)}
                            />
                            <BoutonActionTableau
                              icone={<X />}
                              libelle={t("retirerMembreBrouillon")}
                              ton="erreur"
                              onClick={() => retirerMembreBrouillon(cle)}
                            />
                          </span>
                        )}
                      </div>

                      {enEdition && (
                        <EditionInlineMembre
                          fonctionInitiale={membre.fonction || FONCTION_MEMBRE_DEFAUT}
                          dateArriveeInitiale={membre.dateArrivee}
                          enCours={false}
                          erreur={null}
                          onEnregistrer={(modif) => modifierMembreBrouillon(cle, modif)}
                          onAnnuler={() => setCleMembreEnEdition(null)}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        )}

        {/* Tâches de travaux initiales (création uniquement, optionnel et repliable) */}
        {!equipe && projet.decoupageCree && (
          <Section
            titre={
              tachesInitiales.length > 0
                ? t("tachesInitialesTitreCompte", { nombre: tachesInitiales.length })
                : t("tachesInitialesTitre")
            }
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-expanded={sectionTachesOuverte}
                onClick={() => setSectionTachesOuverte((v) => !v)}
              >
                <MapPin className="size-3.5" aria-hidden="true" />
                {sectionTachesOuverte ? t("masquerTachesBouton") : t("affecterTachesBouton")}
                {sectionTachesOuverte ? (
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                )}
              </Button>
            }
          >
            <p className="m-0 text-xs text-neutral-500">{t("feuillesUniquementAide")}</p>
            {sectionTachesOuverte ? (
              <div className="rounded-cadre border border-neutral-200 bg-neutral-50/40 p-3">
                <SelecteurPerimetre
                  projetId={projet.id}
                  valeur={tachesInitiales}
                  onChange={setTachesInitiales}
                  feuillesUniquement
                  exclureEtudes
                  texteVide={t("aucuneTacheSelectionnee")}
                />
              </div>
            ) : (
              tachesInitiales.length > 0 && (
                <p className="m-0 text-xs font-medium text-primary-700">
                  {t("tachesSelectionnees", { nombre: tachesInitiales.length })}
                </p>
              )
            )}
          </Section>
        )}
      </form>

      {equipe && (
        <>
          <Membres projet={projet} equipe={equipe} permis={permis} />
          <Cases projet={projet} equipe={equipe} permis={permis} />
          <SectionRotationEquipe projet={projet} equipe={equipe} permis={permis} />
          {permis && <ActionsEquipe projet={projet} equipe={equipe} onSupprimee={onFermer} />}
        </>
      )}
    </TiroirFormulaire>
  );
}

function useActualiser(projetId: string) {
  const client = useQueryClient();
  return async () => {
    await client.invalidateQueries({ queryKey: cleEquipesProjet(projetId) });
    // L'arbre porte les équipes de chaque tâche ; la synthèse, l'effectif du projet.
    await client.invalidateQueries({ queryKey: cleDecoupage(projetId) });
    await client.invalidateQueries({ queryKey: cleEquipes(projetId) });
  };
}

/** Les avertissements du serveur (deux équipes le même jour, renfort externe…) : affichés, jamais bloquants. */
function signaler(avertissements: Avertissement[]) {
  for (const avertissement of avertissements) toast.warning(avertissement.message);
}

function messageErreur(erreur: unknown, repli: string): string {
  if (erreur instanceof ErreurApi) {
    const champs = Object.values(erreur.erreursParChamp);
    return erreur.code === "validation" && champs.length > 0 ? champs.join(" ") : erreur.message || repli;
  }
  return repli;
}

function Section({ titre, action, children }: { titre: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-base font-semibold text-neutral-900">{titre}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Édition légère en ligne d'un membre (fonction + date d'arrivée).
 * ------------------------------------------------------------------ */

function EditionInlineMembre({
  fonctionInitiale,
  dateArriveeInitiale,
  enCours,
  erreur,
  onEnregistrer,
  onAnnuler,
}: {
  fonctionInitiale: FonctionMembre;
  dateArriveeInitiale: string | null;
  enCours: boolean;
  erreur: string | null;
  onEnregistrer: (valeurs: { fonction: FonctionMembre; dateArrivee: string | null }) => void;
  onAnnuler: () => void;
}) {
  const t = useTranslations("equipes.tiroir");
  const tCreationProjet = useTranslations("projets.tiroirCreation");
  const [fonction, setFonction] = useState<FonctionMembre>(
    fonctionInitiale || FONCTION_MEMBRE_DEFAUT,
  );
  const [arrivee, setArrivee] = useState(dateArriveeInitiale ?? aujourdhuiIso());

  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-neutral-200 bg-neutral-50/70 p-2.5">
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-1">
          <Label className="text-xs">{t("fonction")}</Label>
          <ComboboxReferentiel
            categorie={REFERENTIEL_FONCTIONS_EQUIPE}
            valeurPar="code"
            valeur={fonction}
            onChange={setFonction}
            disabled={enCours}
            taille="sm"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <Label className="text-xs">{t("arrivee")}</Label>
          <SelecteurDate
            valeur={arrivee}
            onChange={setArrivee}
            placeholder={tCreationProjet("champDateChoisir")}
            disabled={enCours}
          />
        </div>
      </div>
      {erreur && (
        <Alert variant="erreur">
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onAnnuler} disabled={enCours}>
          {t("annuler")}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={enCours || !fonction}
          onClick={() => onEnregistrer({ fonction, dateArrivee: arrivee || null })}
        >
          {enCours ? <LoaderCircle className="animate-spin" /> : <Check className="size-3.5" />}
          {t("validerEditionMembre")}
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Membres d'une équipe existante.
 * ------------------------------------------------------------------ */

function Membres({ projet, equipe, permis }: { projet: Projet; equipe: EquipeProjet; permis: boolean }) {
  const t = useTranslations("equipes.tiroir");
  const { libelle: libelleFonction } = useReferentiel(REFERENTIEL_FONCTIONS_EQUIPE);
  const actualiser = useActualiser(projet.id);
  const [ajout, setAjout] = useState(false);
  const [depart, setDepart] = useState<MembreEquipe | null>(null);
  const [idEnEdition, setIdEnEdition] = useState<string | null>(null);
  const [erreurEdition, setErreurEdition] = useState<string | null>(null);
  const [membreASupprimer, setMembreASupprimer] = useState<MembreEquipe | null>(null);

  const chef = useMutation({
    mutationFn: (membre: MembreEquipe) =>
      modifierMembre(projet.id, equipe.id, membre.id, { estChef: !membre.estChef }),
    onSuccess: async ({ avertissements }) => {
      signaler(avertissements);
      await actualiser();
    },
    onError: (e) => toast.error(messageErreur(e, t("erreur"))),
  });

  const edition = useMutation({
    mutationFn: ({
      membre,
      fonction,
      dateArrivee,
    }: {
      membre: MembreEquipe;
      fonction: FonctionMembre;
      dateArrivee: string | null;
    }) => modifierMembre(projet.id, equipe.id, membre.id, { fonction, dateArrivee }),
    onSuccess: async ({ avertissements }) => {
      setErreurEdition(null);
      toast.success(t("membreModifie"));
      signaler(avertissements);
      setIdEnEdition(null);
      await actualiser();
    },
    onError: (e) => setErreurEdition(messageErreur(e, t("erreur"))),
  });

  const suppression = useMutation({
    mutationFn: (membre: MembreEquipe) =>
      retirerMembre(projet.id, equipe.id, membre.id, { supprimer: true }),
    onSuccess: async () => {
      setMembreASupprimer(null);
      await actualiser();
    },
    onError: (e) => toast.error(messageErreur(e, t("erreur"))),
  });

  const origineEquipe: OrigineEquipe = equipe.entreprise.interne ? "interne" : "partenaire";

  return (
    <Section
      titre={t("membres", { nombre: equipe.effectif })}
      action={
        <BoutonPermis
          type="button"
          size="sm"
          variant="outline"
          permis={permis}
          permission={PERMISSIONS.GERER_EQUIPES}
          onClick={() => setAjout((v) => !v)}
        >
          <UserPlus />
          {ajout ? t("fermerAjoutMembres") : t("ajouterMembre")}
        </BoutonPermis>
      }
    >
      {ajout && (
        <PanneauAjoutMembres
          projet={projet}
          equipe={equipe}
          origine={origineEquipe}
          entrepriseId={equipe.entreprise.id}
          idsDejaPresents={equipe.membres.filter((m) => m.enCours).map((m) => m.personne.id)}
          utilisateursDejaPresents={equipe.membres
            .filter((m) => m.enCours && m.personne.utilisateurId)
            .map((m) => m.personne.utilisateurId as string)}
          onFermer={() => setAjout(false)}
        />
      )}

      {equipe.membres.length === 0 ? (
        !ajout && <p className="m-0 text-sm text-neutral-500">{t("aucunMembre")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 rounded-cadre border border-solid border-neutral-200 p-0">
          {equipe.membres.map((membre) => {
            const memeEntreprise = membre.personne.entreprise.id === equipe.entreprise.id;
            const bloqueChef = !membre.estChef && !memeEntreprise;
            const libelleFct = membre.fonctionLibelle || libelleFonction(membre.fonction);
            const enEdition = idEnEdition === membre.id;
            const entrepriseExterne = membre.personne.entreprise.interne
              ? t("notreEntreprise")
              : membre.personne.entreprise.nom;

            return (
              <li key={membre.id} className="flex flex-col gap-2 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex flex-wrap items-center gap-1.5 font-medium text-neutral-900">
                      {membre.personne.nomComplet}
                      {membre.estChef && !membre.enCours && (
                        <Badge variante="primaire">{t("chef")}</Badge>
                      )}
                      {membre.personne.aUnCompte && (
                        <Badge variante="neutre">{t("avecCompte")}</Badge>
                      )}
                      {!memeEntreprise && (
                        <Badge variante="avertissement">
                          {t("renfortBadge", { entreprise: entrepriseExterne })}
                        </Badge>
                      )}
                    </span>
                    <span className="text-xs text-neutral-500">
                      {membre.dateDepart
                        ? t("periodeMembreFinie", {
                            fonction: libelleFct,
                            debut: formaterDate(membre.dateArrivee),
                            fin: formaterDate(membre.dateDepart),
                          })
                        : t("periodeMembre", {
                            fonction: libelleFct,
                            debut: formaterDate(membre.dateArrivee),
                          })}
                    </span>
                  </span>
                  {permis && (
                    <span className="flex items-center gap-1">
                      {membre.enCours && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant={membre.estChef ? "secondary" : "outline"}
                            disabled={bloqueChef || chef.isPending}
                            title={
                              bloqueChef
                                ? t("chefMemeEntreprise")
                                : membre.estChef
                                  ? t("retirerChef")
                                  : t("nommerChef")
                            }
                            onClick={() => chef.mutate(membre)}
                            className={cn(
                              "h-7 gap-1 px-2 text-xs",
                              membre.estChef && "border-primary-300 bg-primary-50 text-primary-700",
                            )}
                          >
                            <Crown className="size-3.5" aria-hidden="true" />
                            {membre.estChef ? t("chefBadgeAction") : t("nommerChefCourt")}
                          </Button>
                          <BoutonActionTableau
                            icone={<Pencil />}
                            libelle={t("modifierMembre")}
                            onClick={() => {
                              setErreurEdition(null);
                              setIdEnEdition(enEdition ? null : membre.id);
                            }}
                          />
                          <BoutonActionTableau
                            icone={<LogOut />}
                            libelle={t("fairePartir")}
                            onClick={() => setDepart(membre)}
                          />
                        </>
                      )}
                      <BoutonActionTableau
                        icone={<Trash2 />}
                        libelle={t("supprimerMembre")}
                        ton="erreur"
                        onClick={() => setMembreASupprimer(membre)}
                        disabled={suppression.isPending}
                      />
                    </span>
                  )}
                </div>

                {enEdition && membre.enCours && (
                  <EditionInlineMembre
                    fonctionInitiale={membre.fonction}
                    dateArriveeInitiale={membre.dateArrivee}
                    enCours={edition.isPending}
                    erreur={erreurEdition}
                    onEnregistrer={({ fonction, dateArrivee }) =>
                      edition.mutate({ membre, fonction, dateArrivee })
                    }
                    onAnnuler={() => !edition.isPending && setIdEnEdition(null)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {depart && (
        <FenetreDepart projet={projet} equipe={equipe} membre={depart} onFermer={() => setDepart(null)} />
      )}
      {membreASupprimer && (
        <DialogueConfirmation
          ouvert
          onFermer={() => setMembreASupprimer(null)}
          titre={t("confirmerSuppressionMembre.titre", {
            nom: membreASupprimer.personne.nomComplet,
          })}
          description={t("confirmerSuppressionMembre.description")}
          libelleAnnuler={t("confirmerSuppressionMembre.annuler")}
          libelleConfirmer={t("confirmerSuppressionMembre.confirmer")}
          variante="destructive"
          enCours={suppression.isPending}
          onConfirmer={() => suppression.mutate(membreASupprimer)}
        >
          {membreASupprimer.enCours && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={suppression.isPending}
                onClick={() => {
                  const cible = membreASupprimer;
                  setMembreASupprimer(null);
                  setDepart(cible);
                }}
              >
                <LogOut className="size-4" aria-hidden="true" />
                {t("confirmerSuppressionMembre.prefererDepart")}
              </Button>
            </div>
          )}
        </DialogueConfirmation>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ *
 * Panneau inline d'ajout de membres (création & édition).
 * - Respecte automatiquement le métier de chaque personne par défaut.
 * - Filtre sur l'entreprise porteuse par défaut, avec option explicite
 *   « Inclure les autres entreprises (renfort externe) » pour les équipes mixtes.
 * ------------------------------------------------------------------ */

function PanneauAjoutMembres({
  projet,
  equipe,
  origine,
  entrepriseId,
  idsDejaPresents,
  utilisateursDejaPresents = [],
  onAjouterBrouillon,
  onFermer,
}: {
  projet: Projet;
  equipe?: EquipeProjet;
  origine: OrigineEquipe;
  entrepriseId: string | null;
  idsDejaPresents: string[];
  utilisateursDejaPresents?: string[];
  onAjouterBrouillon?: (membres: MembreBrouillon[]) => void;
  onFermer: () => void;
}) {
  const t = useTranslations("equipes.tiroir");
  const tCreationProjet = useTranslations("projets.tiroirCreation");
  const { peutCode } = useDroits();
  const actualiser = useActualiser(projet.id);
  const { entrees: fonctions } = useReferentiel(REFERENTIEL_FONCTIONS_EQUIPE);

  const estPartenaire = origine === "partenaire";
  const partenaireManquant = estPartenaire && !entrepriseId;

  const [inclureAutresEntreprises, setInclureAutresEntreprises] = useState(false);
  const [onglet, setOnglet] = useState<"utilisateurs" | "registre">(
    estPartenaire ? "registre" : "utilisateurs",
  );
  const [personneIds, setPersonneIds] = useState<string[]>([]);
  const [utilisateurIds, setUtilisateurIds] = useState<string[]>([]);
  const [recherchePersonne, setRecherchePersonne] = useState("");
  const [rechercheUtilisateur, setRechercheUtilisateur] = useState("");
  /** Chaîne vide = déduction automatique selon le métier de chaque personne. */
  const [fonctionCommune, setFonctionCommune] = useState<string>("");
  const [arrivee, setArrivee] = useState(aujourdhuiIso());
  const [ajoutRapide, setAjoutRapide] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const afficherOngletCollaborateurs = !estPartenaire || inclureAutresEntreprises;
  const ongletEffectif: "utilisateurs" | "registre" = afficherOngletCollaborateurs
    ? onglet
    : "registre";

  const registre = useQuery({
    queryKey: cleRegistre(),
    queryFn: ({ signal }) => listerPersonnes({}, signal),
  });

  const utilisateurs = useQuery({
    queryKey: cleUtilisateursEntreprise(),
    queryFn: ({ signal }) => listerUtilisateursEntreprise(signal),
    enabled: afficherOngletCollaborateurs,
  });

  const ensemblePersonnesPresentes = useMemo(() => new Set(idsDejaPresents), [idsDejaPresents]);
  const ensembleUtilisateursPresents = useMemo(
    () => new Set(utilisateursDejaPresents),
    [utilisateursDejaPresents],
  );

  const utilisateursProposes = useMemo(() => {
    if (!afficherOngletCollaborateurs) return [];
    return (utilisateurs.data ?? []).filter((u) => {
      if (ensembleUtilisateursPresents.has(u.id)) return false;
      if (u.personneId && ensemblePersonnesPresentes.has(u.personneId)) return false;
      return true;
    });
  }, [
    afficherOngletCollaborateurs,
    utilisateurs.data,
    ensembleUtilisateursPresents,
    ensemblePersonnesPresentes,
  ]);

  const utilisateursFiltres = useMemo(() => {
    const terme = rechercheUtilisateur.trim().toLowerCase();
    if (!terme) return utilisateursProposes;
    return utilisateursProposes.filter(
      (u) =>
        (u.nomComplet || `${u.prenom ?? ""} ${u.nom}`).toLowerCase().includes(terme) ||
        (u.role || "").toLowerCase().includes(terme) ||
        u.email.toLowerCase().includes(terme),
    );
  }, [utilisateursProposes, rechercheUtilisateur]);

  const proposees = useMemo(() => {
    if (partenaireManquant && !inclureAutresEntreprises) return [];
    const base = equipe
      ? personnesAjoutables(registre.data ?? [], equipe.membres)
      : (registre.data ?? []).filter((p) => p.estActive);
    const filtrables = base.filter((p) => {
      if (p.aUnCompte || p.utilisateurId) return false;
      if (ensemblePersonnesPresentes.has(p.id)) return false;
      if (!inclureAutresEntreprises) {
        return estPartenaire ? p.entreprise.id === entrepriseId : p.entreprise.interne;
      }
      return true;
    });
    return trierPersonnesPourEquipe(filtrables, entrepriseId);
  }, [
    partenaireManquant,
    inclureAutresEntreprises,
    registre.data,
    equipe,
    ensemblePersonnesPresentes,
    estPartenaire,
    entrepriseId,
  ]);

  const proposeesFiltrees = useMemo(() => {
    const terme = recherchePersonne.trim().toLowerCase();
    if (!terme) return proposees;
    return proposees.filter(
      (p) =>
        p.nomComplet.toLowerCase().includes(terme) ||
        p.metier.toLowerCase().includes(terme) ||
        p.entreprise.nom.toLowerCase().includes(terme),
    );
  }, [proposees, recherchePersonne]);

  function basculerUtilisateur(id: string, coche: boolean) {
    if (coche) {
      const u = (utilisateurs.data ?? []).find((x) => x.id === id);
      if (u?.personneId) {
        setPersonneIds((courants) => courants.filter((pid) => pid !== u.personneId));
      }
      setUtilisateurIds((courants) => (courants.includes(id) ? courants : [...courants, id]));
    } else {
      setUtilisateurIds((courants) => courants.filter((x) => x !== id));
    }
  }

  function basculerPersonne(id: string, coche: boolean, personneCreee?: Personne) {
    if (coche) {
      const p = personneCreee ?? (registre.data ?? []).find((x) => x.id === id);
      if (p?.utilisateurId) {
        setUtilisateurIds((courants) => courants.filter((uid) => uid !== p.utilisateurId));
      }
      setPersonneIds((courants) => (courants.includes(id) ? courants : [...courants, id]));
    } else {
      setPersonneIds((courants) => courants.filter((x) => x !== id));
    }
  }

  function basculerTousUtilisateursVisibles() {
    const idsVisibles = utilisateursFiltres.map((u) => u.id);
    const toutEstCoche =
      idsVisibles.length > 0 && idsVisibles.every((id) => utilisateurIds.includes(id));
    if (toutEstCoche) {
      const ensembleVisible = new Set(idsVisibles);
      setUtilisateurIds((courants) => courants.filter((id) => !ensembleVisible.has(id)));
    } else {
      const personnesARetirer = new Set(
        utilisateursFiltres.filter((u) => u.personneId).map((u) => u.personneId as string),
      );
      setPersonneIds((courants) => courants.filter((id) => !personnesARetirer.has(id)));
      setUtilisateurIds((courants) => Array.from(new Set([...courants, ...idsVisibles])));
    }
  }

  function basculerToutVisible() {
    const idsVisibles = proposeesFiltrees.map((p) => p.id);
    const toutEstCoche =
      idsVisibles.length > 0 && idsVisibles.every((id) => personneIds.includes(id));
    if (toutEstCoche) {
      const ensembleVisible = new Set(idsVisibles);
      setPersonneIds((courants) => courants.filter((id) => !ensembleVisible.has(id)));
    } else {
      setPersonneIds((courants) => Array.from(new Set([...courants, ...idsVisibles])));
    }
  }

  const ecriture = useMutation({
    mutationFn: async () => {
      if (onAjouterBrouillon) {
        const dictionnairePersonnes = new Map((registre.data ?? []).map((p) => [p.id, p]));
        const dictionnaireUtilisateurs = new Map((utilisateurs.data ?? []).map((u) => [u.id, u]));
        const nouveaux: MembreBrouillon[] = [];

        for (const uid of utilisateurIds) {
          const u = dictionnaireUtilisateurs.get(uid);
          if (u) {
            nouveaux.push({
              utilisateurId: uid,
              nomComplet: u.nomComplet || `${u.prenom ?? ""} ${u.nom}`.trim(),
              roleOuMetier: u.role || u.roleCode || "",
              estUtilisateur: true,
              entrepriseId: null,
              fonction: fonctionCommune || FONCTION_MEMBRE_DEFAUT,
              estChef: false,
              dateArrivee: arrivee || null,
            });
          }
        }

        for (const pid of personneIds) {
          const p = dictionnairePersonnes.get(pid);
          if (p) {
            const fonctionResolue =
              fonctionCommune ||
              resoudreCodeFonctionDepuisMetier(p.metier, fonctions) ||
              FONCTION_MEMBRE_DEFAUT;
            nouveaux.push({
              personneId: pid,
              personne: p,
              nomComplet: p.nomComplet,
              roleOuMetier: p.metier,
              estUtilisateur: Boolean(p.utilisateurId || p.aUnCompte),
              entrepriseId: p.entreprise.id,
              entrepriseNom: p.entreprise.nom,
              fonction: fonctionResolue,
              estChef: false,
              dateArrivee: arrivee || null,
            });
          }
        }

        onAjouterBrouillon(nouveaux);
        return null;
      }

      if (!equipe) return null;
      return ajouterMembres(projet.id, equipe.id, {
        personneIds: personneIds.length > 0 ? personneIds : undefined,
        utilisateurIds: utilisateurIds.length > 0 ? utilisateurIds : undefined,
        // Chaîne vide => le serveur déduit individuellement la fonction depuis le métier de chacun.
        fonction: fonctionCommune,
        estChef: false,
        dateArrivee: arrivee || null,
      });
    },
    onSuccess: async (reponse) => {
      if (!reponse) return;
      const { resultat, avertissements } = reponse;
      if (resultat.length === 1 && resultat[0]) {
        toast.success(t("membreAjoute", { nom: resultat[0].personne.nomComplet }));
      } else if (resultat.length > 1) {
        toast.success(t("membresAjoutes", { nombre: resultat.length }));
      }
      signaler(avertissements);
      onFermer();
      await actualiser();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });

  const idsVisiblesPersonnes = proposeesFiltrees.map((p) => p.id);
  const toutVisibleCoche =
    idsVisiblesPersonnes.length > 0 && idsVisiblesPersonnes.every((id) => personneIds.includes(id));

  const idsVisiblesUtilisateurs = utilisateursFiltres.map((u) => u.id);
  const tousUtilisateursVisiblesCoches =
    idsVisiblesUtilisateurs.length > 0 &&
    idsVisiblesUtilisateurs.every((id) => utilisateurIds.includes(id));

  const totalSelectionnes = personneIds.length + utilisateurIds.length;

  return (
    <>
      <div className="flex flex-col gap-3 rounded-cadre border border-neutral-200 bg-neutral-50/50 p-3">
        <div className="grid min-w-0 grid-cols-2 gap-3 max-sm:grid-cols-1">
          <div className="flex min-w-0 flex-col gap-1">
            <Label className="text-xs">{t("fonction")}</Label>
            <ComboboxReferentiel
              categorie={REFERENTIEL_FONCTIONS_EQUIPE}
              valeurPar="code"
              valeur={fonctionCommune}
              onChange={setFonctionCommune}
              placeholder={t("fonctionAutomatique")}
              optionVideLibelle={t("fonctionAutomatique")}
              disabled={ecriture.isPending}
              taille="sm"
            />
            <span className="text-[11px] text-neutral-500">{t("fonctionAide")}</span>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <Label className="text-xs">{t("arrivee")}</Label>
            <SelecteurDate
              valeur={arrivee}
              onChange={setArrivee}
              placeholder={tCreationProjet("champDateChoisir")}
              disabled={ecriture.isPending}
            />
          </div>
        </div>

        {/* Option explicite pour composer une équipe mixte (renfort externe) */}
        <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-700">
          <Checkbox
            checked={inclureAutresEntreprises}
            onCheckedChange={(v) => {
              const coche = v === true;
              setInclureAutresEntreprises(coche);
              if (!coche && estPartenaire) {
                setUtilisateurIds([]);
              }
            }}
          />
          <span>{t("inclureAutresEntreprises")}</span>
        </label>

        {/* Onglets Collaborateurs / Registre (Collaborateurs masqué si partenaire sans renfort externe) */}
        {afficherOngletCollaborateurs && (
          <div className="flex min-w-0 border-b border-neutral-200">
            <button
              type="button"
              onClick={() => setOnglet("utilisateurs")}
              className={cn(
                "cursor-pointer border-0 border-b-2 bg-transparent px-3 py-1.5 text-xs font-medium transition-colors",
                ongletEffectif === "utilisateurs"
                  ? "border-primary-600 text-primary-600"
                  : "border-transparent text-neutral-500 hover:text-neutral-700",
              )}
            >
              {estPartenaire
                ? t("ongletCollaborateursExternes", { nombre: utilisateursProposes.length })
                : t("ongletUtilisateurs", { nombre: utilisateursProposes.length })}
            </button>
            <button
              type="button"
              onClick={() => setOnglet("registre")}
              className={cn(
                "cursor-pointer border-0 border-b-2 bg-transparent px-3 py-1.5 text-xs font-medium transition-colors",
                ongletEffectif === "registre"
                  ? "border-primary-600 text-primary-600"
                  : "border-transparent text-neutral-500 hover:text-neutral-700",
              )}
            >
              {t("ongletRegistre", { nombre: proposees.length })}
            </button>
          </div>
        )}

        {/* Liste de sélection */}
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-neutral-700">
              {t("totalMembresSelectionnes", { nombre: totalSelectionnes })}
            </span>
            {ongletEffectif === "utilisateurs"
              ? utilisateursFiltres.length > 1 && (
                  <button
                    type="button"
                    onClick={basculerTousUtilisateursVisibles}
                    className="cursor-pointer border-0 bg-transparent text-xs font-medium text-primary-600 hover:underline"
                  >
                    {tousUtilisateursVisiblesCoches
                      ? t("toutDeselectionner")
                      : t("toutSelectionner")}
                  </button>
                )
              : proposeesFiltrees.length > 1 && (
                  <button
                    type="button"
                    onClick={basculerToutVisible}
                    className="cursor-pointer border-0 bg-transparent text-xs font-medium text-primary-600 hover:underline"
                  >
                    {toutVisibleCoche ? t("toutDeselectionner") : t("toutSelectionner")}
                  </button>
                )}
          </div>

          {ongletEffectif === "utilisateurs" ? (
            <>
              <div className="relative min-w-0">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <Input
                  value={rechercheUtilisateur}
                  onChange={(e) => setRechercheUtilisateur(e.target.value)}
                  placeholder={t("rechercherUtilisateur")}
                  className="pl-9"
                />
              </div>

              <div className="max-h-52 min-w-0 divide-y divide-neutral-100 overflow-x-hidden overflow-y-auto rounded-cadre border border-neutral-200 bg-neutral-0">
                {utilisateurs.isPending ? (
                  <p className="m-0 p-3 text-xs text-neutral-500">{t("chargement")}</p>
                ) : utilisateursFiltres.length === 0 ? (
                  <p className="m-0 p-3 text-xs text-neutral-500">{t("aucunUtilisateurDisponible")}</p>
                ) : (
                  utilisateursFiltres.map((u) => {
                    const coche = utilisateurIds.includes(u.id);
                    const nomAffiche = u.nomComplet || `${u.prenom ?? ""} ${u.nom}`.trim();
                    return (
                      <label
                        key={u.id}
                        className="flex min-w-0 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-neutral-50"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2.5">
                          <Checkbox
                            checked={coche}
                            onCheckedChange={(v) => basculerUtilisateur(u.id, v === true)}
                          />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate font-medium text-neutral-900">
                              {u.role
                                ? t("utilisateurRole", { nom: nomAffiche, role: u.role })
                                : nomAffiche}
                            </span>
                            <span className="truncate text-xs text-neutral-500">{u.email}</span>
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          {estPartenaire && (
                            <Badge variante="avertissement">
                              {t("renfortBadge", { entreprise: t("notreEntreprise") })}
                            </Badge>
                          )}
                          <Badge variante="neutre">{t("avecCompte")}</Badge>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </>
          ) : partenaireManquant && !inclureAutresEntreprises ? (
            <p className="m-0 rounded-cadre border border-neutral-200 bg-neutral-0 p-3 text-xs text-neutral-500">
              {t("selectionnerPartenaireDabord")}
            </p>
          ) : (
            <>
              <div className="relative min-w-0">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <Input
                  value={recherchePersonne}
                  onChange={(e) => setRecherchePersonne(e.target.value)}
                  placeholder={t("rechercherPersonne")}
                  className="pl-9"
                />
              </div>

              <div className="max-h-52 min-w-0 divide-y divide-neutral-100 overflow-x-hidden overflow-y-auto rounded-cadre border border-neutral-200 bg-neutral-0">
                {registre.isPending ? (
                  <p className="m-0 p-3 text-xs text-neutral-500">{t("chargement")}</p>
                ) : proposeesFiltrees.length === 0 ? (
                  <p className="m-0 p-3 text-xs text-neutral-500">
                    {recherchePersonne.trim() || inclureAutresEntreprises
                      ? t("aucunePersonneDisponible")
                      : t("aucunePersonneEntreprise")}
                  </p>
                ) : (
                  proposeesFiltrees.map((personne) => {
                    const coche = personneIds.includes(personne.id);
                    const estExterne = estPartenaire
                      ? personne.entreprise.id !== entrepriseId
                      : !personne.entreprise.interne;
                    const nomEntreprise = personne.entreprise.interne
                      ? t("notreEntreprise")
                      : personne.entreprise.nom;
                    return (
                      <label
                        key={personne.id}
                        className="flex min-w-0 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-neutral-50"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2.5">
                          <Checkbox
                            checked={coche}
                            onCheckedChange={(v) => basculerPersonne(personne.id, v === true)}
                          />
                          <span className="truncate font-medium text-neutral-900">
                            {personne.metier
                              ? t("personneMetier", {
                                  nom: personne.nomComplet,
                                  metier: personne.metier,
                                })
                              : personne.nomComplet}
                          </span>
                        </span>
                        {estExterne && (
                          <span className="flex shrink-0 items-center gap-1.5">
                            <Badge variante="avertissement">
                              {t("renfortBadge", { entreprise: nomEntreprise })}
                            </Badge>
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>

              <BoutonPermis
                type="button"
                size="sm"
                variant="link"
                className="self-start px-0"
                permis={peutCode(PERMISSIONS.MAIN_OEUVRE_GERER)}
                permission={PERMISSIONS.MAIN_OEUVRE_GERER}
                onClick={() => setAjoutRapide(true)}
              >
                {t("ajoutRapide")}
              </BoutonPermis>
            </>
          )}
        </div>

        {erreur && (
          <Alert variant="erreur">
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onFermer}
            disabled={ecriture.isPending}
          >
            {t("annuler")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={ecriture.isPending || totalSelectionnes === 0}
            onClick={() => ecriture.mutate()}
          >
            {ecriture.isPending && <LoaderCircle className="animate-spin" />}
            {totalSelectionnes > 1
              ? t("ajouterPlusieurs", { nombre: totalSelectionnes })
              : t("ajouter")}
          </Button>
        </div>
      </div>

      {ajoutRapide && (
        <FenetrePersonne
          personne={null}
          entrepriseParDefaut={entrepriseId}
          onFermer={() => setAjoutRapide(false)}
          onEnregistree={(personne) => {
            basculerPersonne(personne.id, true, personne);
          }}
        />
      )}
    </>
  );
}

function FenetreDepart({
  projet,
  equipe,
  membre,
  onFermer,
}: {
  projet: Projet;
  equipe: EquipeProjet;
  membre: MembreEquipe;
  onFermer: () => void;
}) {
  const t = useTranslations("equipes.tiroir");
  const tCreationProjet = useTranslations("projets.tiroirCreation");
  const actualiser = useActualiser(projet.id);
  const [date, setDate] = useState(aujourdhuiIso());
  const [erreur, setErreur] = useState<string | null>(null);
  const ecriture = useMutation({
    mutationFn: () =>
      retirerMembre(projet.id, equipe.id, membre.id, { dateDepart: date || null }),
    onSuccess: async () => {
      toast.success(t("parti", { nom: membre.personne.nomComplet }));
      onFermer();
      await actualiser();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });
  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      taille="md"
      titre={t("titreDepart", { nom: membre.personne.nomComplet })}
      description={t("descriptionDepart")}
      onValider={() => ecriture.mutate()}
      enCours={ecriture.isPending}
      libelleAnnuler={t("annuler")}
      libelleValider={t("fairePartir")}
    >
      <div className="flex flex-col gap-1.5">
        <Label>{t("dateDepart")}</Label>
        <SelecteurDate
          valeur={date}
          onChange={setDate}
          placeholder={tCreationProjet("champDateChoisir")}
          disabled={ecriture.isPending}
        />
      </div>
      {erreur && (
        <Alert variant="erreur">
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
      )}
    </TiroirFormulaire>
  );
}

/* ------------------------------------------------------------------ *
 * Tâches de travaux affectées (édition — multi-sélection).
 * ------------------------------------------------------------------ */

function Cases({ projet, equipe, permis }: { projet: Projet; equipe: EquipeProjet; permis: boolean }) {
  const t = useTranslations("equipes.tiroir");
  const actualiser = useActualiser(projet.id);
  const [choix, setChoix] = useState<string[] | null>(null);

  const idsDejaAffectes = useMemo(
    () => new Set(equipe.cases.map((une) => une.caseId)),
    [equipe.cases],
  );
  const nouveauxIds = useMemo(
    () => (choix ?? []).filter((id) => !idsDejaAffectes.has(id)),
    [choix, idsDejaAffectes],
  );

  const affectation = useMutation({
    mutationFn: async (ids: string[]) => {
      const tousAvertissements: Avertissement[] = [];
      for (const id of ids) {
        const avert = await affecterEquipeCase(projet.id, equipe.id, id);
        tousAvertissements.push(...avert);
      }
      return { nombre: ids.length, avertissements: tousAvertissements };
    },
    onSuccess: async ({ nombre, avertissements }) => {
      toast.success(
        nombre > 1 ? t("affecteesPlusieurs", { nombre }) : t("affectee"),
      );
      signaler(avertissements);
      setChoix(null);
      await actualiser();
    },
    onError: (e) => toast.error(messageErreur(e, t("erreur"))),
  });

  const retrait = useMutation({
    mutationFn: (affectationId: string) => retirerAffectationEquipe(projet.id, affectationId),
    onSuccess: actualiser,
    onError: (e) => toast.error(messageErreur(e, t("erreur"))),
  });

  return (
    <Section
      titre={t("casesTitre")}
      action={
        choix === null && (
          <BoutonPermis
            type="button"
            size="sm"
            variant="outline"
            permis={permis}
            permission={PERMISSIONS.GERER_EQUIPES}
            onClick={() => setChoix([])}
            disabled={!projet.decoupageCree}
          >
            <MapPin />
            {t("affecterCase")}
          </BoutonPermis>
        )
      }
    >
      <p className="m-0 text-xs text-neutral-500">{t("feuillesUniquementAide")}</p>
      {equipe.cases.length === 0 ? (
        <p className="m-0 text-sm text-neutral-500">{t("aucuneCase")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {equipe.cases.map((une) => (
            <li key={une.affectationId}>
              <span className="inline-flex items-center gap-1 rounded-md border border-solid border-neutral-200 bg-neutral-50 py-1 pr-1 pl-2 text-sm">
                <span className="text-xs text-neutral-500">{une.niveau}</span>
                {une.libelle}
                {permis && (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("retirerCase", { libelle: une.libelle })}
                    onClick={() => retrait.mutate(une.affectationId)}
                    disabled={retrait.isPending}
                  >
                    <X />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {choix !== null && (
        <div className="flex flex-col gap-2 rounded-cadre border border-solid border-neutral-200 p-3">
          <SelecteurPerimetre
            projetId={projet.id}
            valeur={choix}
            onChange={setChoix}
            feuillesUniquement
            exclureEtudes
            texteVide={t("aucuneTacheSelectionnee")}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setChoix(null)}>
              {t("annuler")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => nouveauxIds.length > 0 && affectation.mutate(nouveauxIds)}
              disabled={nouveauxIds.length === 0 || affectation.isPending}
            >
              {affectation.isPending && <LoaderCircle className="animate-spin" />}
              {nouveauxIds.length > 1
                ? t("affecterPlusieurs", { nombre: nouveauxIds.length })
                : t("affecter")}
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}

function SectionRotationEquipe({
  projet,
  equipe,
  permis,
}: {
  projet: Projet;
  equipe: EquipeProjet;
  permis: boolean;
}) {
  const t = useTranslations("equipes.rotation");
  const cache = useQueryClient();
  const requete = useQuery({
    queryKey: ["calendrier", "rotation", projet.id, equipe.id],
    queryFn: ({ signal }) => lireRotationEquipe(projet.id, equipe.id, signal),
  });
  const requeteCalendrier = useQuery({
    queryKey: cleCalendrierProjet(projet.id),
    queryFn: ({ signal }) => lireCalendrierProjet(projet.id, signal),
  });

  const [brouillon, setBrouillon] = useState<{
    actif: boolean;
    posteTravail: string;
    heureDebut: string;
    heureFin: string;
    joursOn: number;
    joursOff: number;
    dateReference: string;
  } | null>(null);
  const [erreurRotation, setErreurRotation] = useState<string | null>(null);

  const postesProjet = useMemo(
    () =>
      requeteCalendrier.data?.postesDisponibles ??
      requeteCalendrier.data?.postesTravail ??
      [],
    [requeteCalendrier.data],
  );

  const donnees =
    brouillon ??
    (requete.data
      ? {
          actif: requete.data.actif,
          posteTravail: requete.data.posteTravail,
          heureDebut: requete.data.heureDebut,
          heureFin: requete.data.heureFin,
          joursOn: requete.data.joursOn,
          joursOff: requete.data.joursOff,
          dateReference: requete.data.dateReference ?? "",
        }
      : null);

  const enregistrement = useMutation({
    mutationFn: () =>
      modifierRotationEquipe(projet.id, equipe.id, {
        actif: donnees?.actif ?? false,
        posteTravail: donnees?.posteTravail ?? "JOUR",
        heureDebut: donnees?.heureDebut ?? "07:30",
        heureFin: donnees?.heureFin ?? "17:00",
        chevaucheMinuit: Boolean(donnees && donnees.heureFin < donnees.heureDebut),
        joursOn: donnees?.joursOn ?? 5,
        joursOff: donnees?.joursOff ?? 2,
        dateReference: donnees?.dateReference || null,
      }),
    onSuccess: async () => {
      setBrouillon(null);
      setErreurRotation(null);
      toast.success(t("succes"));
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["calendrier", "rotation", projet.id, equipe.id] }),
        cache.invalidateQueries({ queryKey: cleEquipesProjet(projet.id) }),
      ]);
    },
    onError: (e) => {
      const msg = messageErreur(e, t("erreur"));
      setErreurRotation(msg);
      toast.error(msg);
    },
  });

  if (!donnees) return null;

  const maj = (partiel: Partial<typeof donnees>) => {
    setErreurRotation(null);
    setBrouillon({ ...donnees, ...partiel });
  };

  function basculerActif(actif: boolean) {
    if (actif && !donnees?.dateReference) {
      const premierPoste = postesProjet[0];
      maj({
        actif: true,
        dateReference: aujourdhuiIso(),
        ...(premierPoste && donnees?.posteTravail === "JOUR"
          ? {
              posteTravail: premierPoste.code,
              heureDebut: premierPoste.debut,
              heureFin: premierPoste.fin,
            }
          : {}),
      });
      return;
    }
    maj({ actif });
  }

  function choisirPosteProjet(code: string) {
    const trouve = postesProjet.find((p) => p.code === code);
    if (trouve) {
      maj({
        posteTravail: trouve.code,
        heureDebut: trouve.debut,
        heureFin: trouve.fin,
      });
    } else {
      maj({ posteTravail: code });
    }
  }

  const dateReferenceRequise = donnees.actif && donnees.joursOff > 0;
  const dateReferenceManquante = dateReferenceRequise && !donnees.dateReference;
  const posteDansListe = postesProjet.some((p) => p.code === donnees.posteTravail);

  return (
    <Section titre={t("titre")}>
      <p className="m-0 text-xs text-neutral-500">{t("description")}</p>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
        <Checkbox
          checked={donnees.actif}
          onCheckedChange={(c) => basculerActif(c === true)}
          disabled={!permis}
        />
        <span>{t("activer")}</span>
      </label>
      {donnees.actif && (
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <div className="flex flex-col gap-1">
            <Label>{t("poste")}</Label>
            {postesProjet.length > 0 ? (
              <Select
                value={donnees.posteTravail || POSTE_TOUS_VALEUR}
                onValueChange={(val) =>
                  choisirPosteProjet(val === POSTE_TOUS_VALEUR ? "" : val)
                }
                disabled={!permis}
              >
                <SelectTrigger className="w-full text-sm">
                  <SelectValue placeholder={t("choisirPoste")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={POSTE_TOUS_VALEUR}>{t("tousPostes")}</SelectItem>
                  {postesProjet.map((p) => (
                    <SelectItem key={p.code} value={p.code}>
                      {t("optionPoste", { libelle: p.libelle, debut: p.debut, fin: p.fin })}
                    </SelectItem>
                  ))}
                  {!posteDansListe && donnees.posteTravail && (
                    <SelectItem value={donnees.posteTravail}>{donnees.posteTravail}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            ) : (
              <Input
                value={donnees.posteTravail}
                onChange={(e) => maj({ posteTravail: e.target.value })}
                disabled={!permis}
              />
            )}
          </div>
          <div className="flex flex-col gap-1">
            <Label>
              {t("dateReference")}
              {dateReferenceRequise && <Ast />}
            </Label>
            <SelecteurDate
              valeur={donnees.dateReference}
              onChange={(v) => maj({ dateReference: v ?? "" })}
              disabled={!permis}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label>{t("heureDebut")}</Label>
            <Input
              type="time"
              value={donnees.heureDebut}
              onChange={(e) => maj({ heureDebut: e.target.value })}
              disabled={!permis}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label>{t("heureFin")}</Label>
            <Input
              type="time"
              value={donnees.heureFin}
              onChange={(e) => maj({ heureFin: e.target.value })}
              disabled={!permis}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label>{t("joursOn")}</Label>
            <Input
              type="number"
              min={1}
              max={90}
              value={donnees.joursOn}
              onChange={(e) => maj({ joursOn: Math.max(1, Number(e.target.value) || 1) })}
              disabled={!permis}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label>{t("joursOff")}</Label>
            <Input
              type="number"
              min={0}
              max={90}
              value={donnees.joursOff}
              onChange={(e) => maj({ joursOff: Math.max(0, Number(e.target.value) || 0) })}
              disabled={!permis}
            />
          </div>
        </div>
      )}
      {donnees.actif && donnees.heureFin < donnees.heureDebut && (
        <Badge variante="information">{t("posteNuit")}</Badge>
      )}
      {dateReferenceManquante && (
        <p role="alert" className="m-0 text-xs font-medium text-erreur">
          {t("dateReferenceObligatoire")}
        </p>
      )}
      {erreurRotation && (
        <Alert variant="erreur">
          <AlertDescription>{erreurRotation}</AlertDescription>
        </Alert>
      )}
      {permis && brouillon && (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setBrouillon(null);
              setErreurRotation(null);
            }}
          >
            {t("annuler")}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => enregistrement.mutate()}
            disabled={enregistrement.isPending || dateReferenceManquante}
          >
            {enregistrement.isPending && <LoaderCircle className="animate-spin" />}
            {t("enregistrer")}
          </Button>
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ *
 * Désactivation / Réactivation et Suppression d'une équipe existante.
 * ------------------------------------------------------------------ */

function ActionsEquipe({
  projet,
  equipe,
  onSupprimee,
}: {
  projet: Projet;
  equipe: EquipeProjet;
  onSupprimee: () => void;
}) {
  const t = useTranslations("equipes.tiroir");
  const actualiser = useActualiser(projet.id);
  const [confirmation, setConfirmation] = useState<"etat" | "suppression" | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const basculerEtat = useMutation({
    mutationFn: (estActive: boolean) => modifierEquipeProjet(projet.id, equipe.id, { estActive }),
    onSuccess: async ({ resultat }) => {
      setErreur(null);
      setConfirmation(null);
      toast.success(
        resultat.estActive
          ? t("reactivee", { nom: resultat.nom })
          : t("desactivee", { nom: resultat.nom }),
      );
      await actualiser();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });

  const suppression = useMutation({
    mutationFn: () => supprimerEquipeProjet(projet.id, equipe.id),
    onSuccess: async () => {
      setErreur(null);
      setConfirmation(null);
      toast.success(t("supprimee", { nom: equipe.nom }));
      await actualiser();
      onSupprimee();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });

  const enCours = basculerEtat.isPending || suppression.isPending;

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-200 pt-4">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={enCours}
          onClick={() => {
            setErreur(null);
            if (equipe.estActive) {
              setConfirmation("etat");
            } else {
              basculerEtat.mutate(true);
            }
          }}
        >
          {basculerEtat.isPending && !equipe.estActive ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <Power />
          )}
          {equipe.estActive ? t("desactiverEquipe") : t("reactiverEquipe")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={enCours}
          onClick={() => {
            setErreur(null);
            setConfirmation("suppression");
          }}
        >
          <Trash2 />
          {t("supprimerEquipe")}
        </Button>
      </div>

      {confirmation && (
        <Dialog open onOpenChange={(ouvert) => !ouvert && !enCours && setConfirmation(null)}>
          <DialogContent className="sm:max-w-[440px]">
            <DialogHeader>
              <DialogTitle>
                {confirmation === "suppression"
                  ? t("titreSupprimerEquipe", { nom: equipe.nom })
                  : t("titreDesactiverEquipe", { nom: equipe.nom })}
              </DialogTitle>
              <DialogDescription>
                {confirmation === "suppression"
                  ? t("descriptionSupprimerEquipe")
                  : t("descriptionDesactiverEquipe")}
              </DialogDescription>
            </DialogHeader>
            {erreur && (
              <Alert variant="erreur">
                <AlertDescription>{erreur}</AlertDescription>
              </Alert>
            )}
            <DialogFooter className="gap-3">
              <Button variant="outline" onClick={() => setConfirmation(null)} disabled={enCours}>
                {t("annuler")}
              </Button>
              <Button
                variant={confirmation === "suppression" ? "destructive" : "default"}
                disabled={enCours}
                onClick={() =>
                  confirmation === "suppression"
                    ? suppression.mutate()
                    : basculerEtat.mutate(false)
                }
              >
                {enCours && <LoaderCircle className="animate-spin" />}
                {confirmation === "suppression"
                  ? t("confirmerSuppression")
                  : t("confirmerDesactivation")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
