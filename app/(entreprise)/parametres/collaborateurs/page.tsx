"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, Clock, Eye, Pause, Play, Send, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { EnTetePage } from "@/components/layout/EnTetePage";
import { ChampTelephone } from "@/components/metier/ChampTelephone";
import {
  Badge,
  EtatChargement,
  GroupeActionsTableau,
  TexteTronque,
  TiroirFormulaire,
} from "@/components/ui";
import type { ActionMenuTableau } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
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
  BORD_DROIT_TABLEAU,
  FiltreTableau,
  RechercheTableau,
  TableauListe,
} from "@/components/ui/tableau-liste";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { obtenirProfilMoi } from "@/features/auth/api";
import type { ProfilUtilisateur } from "@/features/auth/api";
import { paysEntreprise } from "@/features/configuration/api";
import { useGestionCollaborateur } from "@/features/invitations/components/GestionCollaborateur";
import {
  ajouterCollaborateur,
  CLE_COLLABORATEURS,
  erreursCreationParChamp,
  listerCollaborateurs,
} from "@/features/invitations/adaptateur";
import {
  chantiersPresents,
  FILTRE_SANS_CHANTIER,
  filtrerCollaborateurs,
  initiales,
  reactivationPossible,
  renvoiInvitationPossible,
  rolesPresents,
  suppressionPossible,
  suspensionPossible,
  type FiltreCollaborateurs,
} from "@/features/invitations/regles";
import type { Collaborateur, StatutCollaborateur } from "@/features/invitations/types";
import { listerProjets } from "@/features/projets/adaptateur";
import { CLE_LISTE_PROJETS } from "@/features/projets/cles";
import { listerRolesAttribuables } from "@/features/roles/api";
import { CLE_ROLES_ATTRIBUABLES } from "@/features/roles/cles";
import {
  LONGUEUR_MAX_NOM,
  saisieAjoutVide,
  schemaAjoutCollaborateur,
  versCreationCollaborateur,
  type SaisieAjoutCollaborateur,
  type ValeursAjoutCollaborateur,
} from "@/features/invitations/validations";
import { PAYS_TELEPHONE_DEFAUT, afficherTelephone } from "@/features/referentiels/telephone";
import { ErreurApi } from "@/lib/api";
import { formaterDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import { COULEUR_STATUT } from "./tons";

const ICONE_STATUT = {
  ACTIF: CheckCircle2,
  INVITE: Clock,
  DESACTIVE: Ban,
} as const;

function IconeStatutCollaborateur({ statut }: { statut: StatutCollaborateur }) {
  const t = useTranslations("gestionCollaborateurs");
  const Icone = ICONE_STATUT[statut];
  const libelle = t(`statut.${statut}`);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          aria-label={libelle}
          className={cn(
            "inline-flex size-7 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            COULEUR_STATUT[statut],
          )}
        >
          <Icone className="size-4" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{libelle}</TooltipContent>
    </Tooltip>
  );
}

const FORM_AJOUT_ID = "form-ajout-collaborateur";

/** L'astérisque des champs obligatoires — décoratif, le schéma fait foi. */
function Requis() {
  return (
    <span className="text-erreur" aria-hidden="true">
      *
    </span>
  );
}

const colonne = aideColonnes<Collaborateur>();

export default function PageCollaborateurs() {
  const t = useTranslations("gestionCollaborateurs");
  const router = useRouter();
  const cache = useQueryClient();

  const [moi, setMoi] = useState<ProfilUtilisateur | null>(null);
  const [filtre, setFiltre] = useState<FiltreCollaborateurs>("TOUS");
  const [recherche, setRecherche] = useState("");
  /** Libellé du rôle retenu ; vide : tous les rôles. */
  const [filtreRole, setFiltreRole] = useState("");
  /** Identifiant du chantier retenu (ou `FILTRE_SANS_CHANTIER`) ; vide : tous les chantiers. */
  const [filtreChantier, setFiltreChantier] = useState("");

  // Modale d'ajout
  const [modaleOuverte, setModaleOuverte] = useState(false);
  // Vide tant que le serveur ne l'a pas dit : l'indicatif proposé en dépend.
  const [pays, setPays] = useState("");

  const { suspendre, reactiver, supprimer, renvoyer, modaux } = useGestionCollaborateur();
  const moiId = moi?.id ?? null;

  const requete = useQuery({
    queryKey: CLE_COLLABORATEURS,
    queryFn: listerCollaborateurs,
  });

  const requeteProjets = useQuery({
    queryKey: CLE_LISTE_PROJETS,
    queryFn: ({ signal }) => listerProjets(signal),
    retry: false,
  });

  // Relue à chaque ouverture de la modale : la liste ne peut pas être périmée.
  const requeteRoles = useQuery({
    queryKey: CLE_ROLES_ATTRIBUABLES,
    queryFn: listerRolesAttribuables,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const { refetch: relireRoles } = requeteRoles;
  useEffect(() => {
    if (modaleOuverte) void relireRoles();
  }, [modaleOuverte, relireRoles]);

  const resolver = useMemo(
    () => zodResolver(schemaAjoutCollaborateur(pays || PAYS_TELEPHONE_DEFAUT)),
    [pays],
  );

  const form = useForm<SaisieAjoutCollaborateur, unknown, ValeursAjoutCollaborateur>({
    resolver,
    defaultValues: saisieAjoutVide(),
  });

  useEffect(() => {
    let vivant = true;

    // Le profil ne sert qu'à savoir si « Administrateur » peut être proposé :
    // illisible, il ne bloque pas l'écran.
    obtenirProfilMoi()
      .then((profil) => {
        if (vivant) setMoi(profil);
      })
      .catch(() => undefined);

    paysEntreprise().then((code) => {
      if (vivant) setPays(code);
    });

    return () => {
      vivant = false;
    };
  }, []);

  useEffect(() => {
    if (requete.isError) toast.error(t("erreurChargement"));
  }, [requete.isError, t]);

  /**
   * La saisie n'est remise à zéro qu'après un ajout réussi : un abandon
   * involontaire de la modale ne doit pas effacer ce qui a été tapé.
   */
  const ajout = useMutation({
    mutationFn: (valeurs: ValeursAjoutCollaborateur) =>
      ajouterCollaborateur(versCreationCollaborateur(valeurs)),
    onSuccess: ({ collaborateur, lienActivation }) => {
      // Un email déjà invité est réinvité : même identifiant, ligne remplacée.
      cache.setQueryData<Collaborateur[]>(CLE_COLLABORATEURS, (liste = []) => [
        collaborateur,
        ...liste.filter((c) => c.id !== collaborateur.id),
      ]);
      // Le serveur ne renvoie le lien qu'en développement : il permet de
      // dérouler l'écran d'activation sans passer par la boîte mail.
      toast.success(
        t("succesAjout", { nom: collaborateur.nomComplet, email: collaborateur.email }),
        lienActivation
          ? {
              action: {
                label: t("lienActivation"),
                onClick: () => router.push(lienActivation),
              },
            }
          : undefined,
      );
      form.reset(saisieAjoutVide());
      setModaleOuverte(false);
    },
    onError: (cause) => {
      // Une erreur rattachée à un champ s'affiche sous ce champ ; les autres
      // (quota, email déjà pris, droits) passent par un toast.
      const parChamp = Object.entries(erreursCreationParChamp(cause));
      for (const [champ, message] of parChamp) {
        form.setError(champ as keyof SaisieAjoutCollaborateur, { message });
      }
      if (parChamp.length > 0) return;
      toast.error(cause instanceof ErreurApi && cause.message ? cause.message : t("erreurAjout"));
    },
  });
  const ajoutEnCours = ajout.isPending;

  // Les rôles viennent du serveur, déjà réduits à ceux que je peux attribuer :
  // un rôle créé, renommé ou supprimé dans `parametres/roles` apparaît ici.
  const optionsRoles = useMemo(
    () => (requeteRoles.data ?? []).map((role) => ({ valeur: role.id, libelle: role.libelle })),
    [requeteRoles.data],
  );

  const collaborateurs = useMemo(() => requete.data ?? [], [requete.data]);

  // Les options du filtre viennent de l'annuaire, pas des rôles attribuables :
  // le serveur en retire le DG et, selon mes droits, d'autres rôles.
  const optionsFiltreRole = useMemo(
    () => rolesPresents(collaborateurs).map((libelle) => ({ valeur: libelle, libelle })),
    [collaborateurs],
  );

  const projetsEntreprise = requeteProjets.data;
  const optionsFiltreChantier = useMemo(() => {
    const options: { valeur: string; libelle: string }[] = [];
    const nbSansChantier = collaborateurs.filter((c) => c.projets.length === 0).length;
    if (nbSansChantier > 0) {
      options.push({
        valeur: FILTRE_SANS_CHANTIER,
        libelle: t("filtreAvecNombre", {
          libelle: t("filtreChantierSans"),
          nombre: nbSansChantier,
        }),
      });
    }
    for (const chantier of chantiersPresents(collaborateurs, projetsEntreprise)) {
      options.push({
        valeur: chantier.id,
        libelle: chantier.reference
          ? t("filtreChantierOption", { reference: chantier.reference, nom: chantier.nom })
          : chantier.nom,
      });
    }
    return options;
  }, [collaborateurs, projetsEntreprise, t]);

  const collaborateursFiltres = useMemo(
    () => filtrerCollaborateurs(collaborateurs, filtre, recherche, filtreRole, filtreChantier),
    [collaborateurs, filtre, recherche, filtreRole, filtreChantier],
  );

  const colonnes = useMemo(() => {
    // Le catalogue d'abord ; un code qu'il ne connaît pas garde le libellé du serveur.
    const libelleRole = (c: Collaborateur) => c.roleLibelle;

    return colonne.columns([
      colonne.accessor("nomComplet", {
        header: t("colonneNom"),
        meta: { largeur: "principale" },
        cell: ({ row }) => {
          const nom = row.original.nomComplet || t("collaborateurInvite");
          return (
            <div className="flex w-full min-w-0 items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[13px] font-bold text-primary-700">
                {initiales(nom)}
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-start">
                <Link
                  href={`/parametres/collaborateurs/${row.original.id}`}
                  className="max-w-full no-underline hover:underline"
                >
                  <TexteTronque
                    texte={nom}
                    variante="colonne"
                    dansElementInteractif
                    className="font-semibold text-neutral-900 hover:text-primary-600 hover:underline"
                  />
                </Link>
                <TexteTronque
                  texte={row.original.email}
                  variante="colonne"
                  className="text-xs text-neutral-500"
                />
              </div>
            </div>
          );
        },
      }),
      colonne.accessor("telephone", {
        header: t("colonneTelephone"),
        meta: { largeur: "moyenne", classe: "tabular-nums whitespace-nowrap text-neutral-700" },
        cell: ({ getValue }) => (
          <TexteTronque
            texte={afficherTelephone(getValue()) || t("telephoneInconnu")}
            variante="colonne"
          />
        ),
      }),
      colonne.accessor("role", {
        header: t("colonneRole"),
        meta: { largeur: "secondaire" },
        cell: ({ row }) => <Badge variante="neutre">{libelleRole(row.original)}</Badge>,
      }),
      colonne.accessor("statut", {
        header: t("colonneStatut"),
        meta: { largeur: "icone" },
        cell: ({ getValue }) => <IconeStatutCollaborateur statut={getValue()} />,
      }),
      colonne.accessor("creeLe", {
        header: t("colonneDate"),
        meta: { largeur: "date", classe: "tabular-nums whitespace-nowrap text-neutral-600" },
        cell: ({ getValue }) => formaterDate(getValue()),
      }),
      colonne.display({
        id: "actions",
        header: t("colonneActions"),
        meta: { largeur: "actions", classe: BORD_DROIT_TABLEAU },
        cell: ({ row }) => {
          const c = row.original;
          const nom = c.nomComplet || c.email;
          const actionsLigne: ActionMenuTableau[] = [
            {
              id: "consulter",
              icone: <Eye />,
              libelle: t("actionConsulter", { nom }),
              href: `/parametres/collaborateurs/${c.id}`,
            },
          ];
          if (suspensionPossible(c, moiId)) {
            actionsLigne.push({
              id: "suspendre",
              icone: <Pause />,
              libelle: t("actionSuspendre", { nom }),
              ton: "avertissement",
              onClick: () => suspendre(c),
            });
          }
          if (reactivationPossible(c, moiId)) {
            actionsLigne.push({
              id: "reactiver",
              icone: <Play />,
              libelle: t("actionReactiver", { nom }),
              ton: "succes",
              onClick: () => reactiver(c),
            });
          }
          if (renvoiInvitationPossible(c, moiId)) {
            actionsLigne.push({
              id: "renvoyer",
              icone: <Send />,
              libelle: t("actionRenvoyer", { nom }),
              onClick: () => renvoyer(c),
            });
          }
          if (suppressionPossible(c, moiId)) {
            actionsLigne.push({
              id: "supprimer",
              icone: <Trash2 />,
              libelle: t("actionSupprimer", { nom }),
              ton: "erreur",
              onClick: () => supprimer(c),
            });
          }
          return <GroupeActionsTableau actions={actionsLigne} />;
        },
      }),
    ]);
  }, [t, moiId, suspendre, reactiver, supprimer, renvoyer]);

  if (requete.isPending) {
    return (
      <div className="flex flex-col gap-8">
        <EtatChargement message={t("chargement")} />
      </div>
    );
  }

  const compte = (statut: StatutCollaborateur) =>
    collaborateurs.filter((c) => c.statut === statut).length;

  // « Tous » n'est pas une option : c'est l'entrée de tête du `FiltreTableau`.
  const filtres: {
    valeur: Exclude<FiltreCollaborateurs, "TOUS">;
    libelle: string;
    nombre: number;
  }[] = [
    { valeur: "ACTIFS", libelle: t("filtreActifs"), nombre: compte("ACTIF") },
    { valeur: "INVITES", libelle: t("filtreInvites"), nombre: compte("INVITE") },
    { valeur: "SUSPENDUS", libelle: t("filtreSuspendus"), nombre: compte("DESACTIVE") },
  ];

  const exporter: ExportTableau<Collaborateur> = {
    titre: t("export.titre"),
    nomFichier: t("export.nomFichier"),
    colonnes: [
      { entete: t("colonneNom"), valeur: (c) => c.nomComplet || t("collaborateurInvite") },
      { entete: t("export.email"), valeur: (c) => c.email },
      { entete: t("colonneTelephone"), valeur: (c) => afficherTelephone(c.telephone) },
      {
        entete: t("colonneRole"),
        valeur: (c) => c.roleLibelle,
      },
      { entete: t("colonneStatut"), valeur: (c) => t(`statut.${c.statut}`) },
      { entete: t("colonneDate"), valeur: (c) => formaterDate(c.creeLe) },
    ],
  };

  return (
    <div className="flex flex-col gap-5">
      <EnTetePage titre={t("titre")} description={t("sousTitre")} />

      <TableauListe
        colonnes={colonnes}
        donnees={collaborateursFiltres}
        cleLigne={(c) => c.id}
        messageVide={t("aucunResultat")}
        filtresActifs={
          filtre !== "TOUS" ||
          recherche.trim() !== "" ||
          filtreRole !== "" ||
          filtreChantier !== ""
        }
        onReinitialiser={() => {
          setFiltre("TOUS");
          setRecherche("");
          setFiltreRole("");
          setFiltreChantier("");
        }}
        cleCriteres={`${filtre}|${recherche}|${filtreRole}|${filtreChantier}`}
        exporter={exporter}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => setModaleOuverte(true)}
          >
            <UserPlus className="size-4" aria-hidden="true" />
            {t("boutonAjouter")}
          </Button>
        }
        outils={
          <>
            <RechercheTableau
              valeur={recherche}
              onChangement={setRecherche}
              libelle={t("recherchePlaceholder")}
              placeholder={t("recherchePlaceholder")}
            />
            <FiltreTableau
              valeur={filtre === "TOUS" ? "" : filtre}
              onChangement={(valeur) => setFiltre(valeur || "TOUS")}
              libelle={t("filtreStatut")}
              libelleTous={t("filtreAvecNombre", {
                libelle: t("filtreTous"),
                nombre: collaborateurs.length,
              })}
              options={filtres.map((f) => ({
                valeur: f.valeur,
                libelle: t("filtreAvecNombre", { libelle: f.libelle, nombre: f.nombre }),
              }))}
            />
            <FiltreTableau
              valeur={filtreRole}
              onChangement={setFiltreRole}
              libelle={t("filtreRole")}
              libelleTous={t("filtreRoleTous")}
              options={optionsFiltreRole}
            />
            <FiltreTableau
              valeur={filtreChantier}
              onChangement={setFiltreChantier}
              libelle={t("filtreChantier")}
              libelleTous={t("filtreChantierTous")}
              options={optionsFiltreChantier}
            />
          </>
        }
      />

      {modaux}

      {/* Tiroir unifié d'ajout de collaborateur */}
      <Form {...form}>
        <TiroirFormulaire
          ouverte={modaleOuverte}
          onFermer={() => {
            if (!ajoutEnCours) setModaleOuverte(false);
          }}
          modifie={form.formState.isDirty}
          taille="md"
          titre={t("ajouterTitre")}
          description={t("ajouterSousTitre")}
          formId={FORM_AJOUT_ID}
          onSubmit={form.handleSubmit((valeurs) => ajout.mutate(valeurs))}
          enCours={ajoutEnCours}
          libelleAnnuler={t("boutonAnnuler")}
          libelleValider={t("boutonValider")}
          libelleEnCours={t("ajoutEnCours")}
          classeCorps="gap-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="prenom"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("champPrenom")}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      autoComplete="off"
                      maxLength={LONGUEUR_MAX_NOM}
                      placeholder={t("placeholderPrenom")}
                      disabled={ajoutEnCours}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="nom"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {t("champNom")} <Requis />
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      autoComplete="off"
                      maxLength={LONGUEUR_MAX_NOM}
                      placeholder={t("placeholderNom")}
                      disabled={ajoutEnCours}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("champEmail")} <Requis />
                </FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder={t("placeholderEmail")}
                    disabled={ajoutEnCours}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* `ChampTelephone` porte son propre libellé et son message :
              il reçoit l'erreur du schéma plutôt que `FormLabel`. Il
              stocke du E.164, dont le serveur a besoin pour WhatsApp. */}
          <FormField
            control={form.control}
            name="telephone"
            render={({ field, fieldState }) => (
              <ChampTelephone
                libelle={t("champTelephone")}
                paysDefaut={pays || PAYS_TELEPHONE_DEFAUT}
                international
                valeur={field.value}
                onChange={field.onChange}
                erreur={fieldState.error?.message}
                disabled={ajoutEnCours}
                required
              />
            )}
          />

          <FormField
            control={form.control}
            name="role"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {t("champRole")} <Requis />
                </FormLabel>
                <FormControl>
                  <Combobox
                    options={optionsRoles}
                    valeur={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    placeholder={t("champRoleChoisir")}
                    placeholderRecherche={t("champRoleRecherche")}
                    aucunResultat={t("champRoleAucun")}
                    disabled={ajoutEnCours}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </TiroirFormulaire>
      </Form>
    </div>
  );
}
