"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Pencil, Repeat, Trash2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EtatChargement, EtatErreur, TexteTronque, TiroirFormulaire } from "@/components/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { aideColonnes } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ExportTableau } from "@/components/ui/export-tableau";
import { SelecteurDate } from "@/components/ui/SelecteurDate";
import { BORD_DROIT_TABLEAU, TableauListe } from "@/components/ui/tableau-liste";
import { SelecteurPerimetre } from "@/features/decoupage/components/SelecteurPerimetre";
import { BoutonActionPermis, BoutonPermis, PERMISSIONS, peutDesignerChefProjet, useDroits } from "@/features/habilitations";
import {
  affecterCollaborateur,
  changerChefChantier,
  listerAffectables,
  listerAffectationsCollaborateurs,
  modifierAffectationCollaborateur,
  remplacerTitulaire,
  retirerAffectationCollaborateur,
} from "@/features/projets/adaptateur";
import { cleAffectables, cleAffectationsCollaborateurs, cleProjet } from "@/features/projets/cles";
import { libellePerimetre } from "@/features/projets/regles";
import type { AffectationCollaborateur, Projet } from "@/features/projets/types";
import { listerRoles } from "@/features/roles/api";
import { CLE_ROLES } from "@/features/roles/cles";
import { ErreurApi } from "@/lib/api";
import { ABSENT, formaterDate } from "@/lib/format";

const colonne = aideColonnes<AffectationCollaborateur>();

/** Le code du rôle de chef de chantier (registre des rôles du serveur, `RoleProjet.CC`). */
const ROLE_CHEF_CHANTIER = "CC";
/** Celui du chef de projet (`RoleProjet.CP`) : seule la direction le désigne. */
const ROLE_CHEF_PROJET = "CP";
/** Le Directeur Général ne tient aucune fonction de chantier (décision du 14/10/2026). */
const ROLE_DIRECTEUR_GENERAL = "DG";

type Fenetre =
  | { type: "affecter" }
  | { type: "modifier"; affectation: AffectationCollaborateur }
  | { type: "remplacer"; affectation: AffectationCollaborateur }
  | { type: "chefChantier" }
  | { type: "retirer"; affectation: AffectationCollaborateur };

/**
 * Les collaborateurs affectés au projet (décision P13) : chacun avec **son rôle sur ce projet** —
 * qui peut différer de son rôle sur la plateforme — et **son périmètre**, des cases de l'arbre ou
 * tout le projet. On affecte, on modifie le rôle ou le périmètre, on **remplace** un titulaire
 * dans sa propre fenêtre (seul moyen pour un rôle unique par projet), on change de chef de
 * chantier, on retire.
 */
export function AffectationsCollaborateurs({
  projet,
  embarque = false,
}: {
  projet: Projet;
  embarque?: boolean;
}) {
  const t = useTranslations("ficheProjet.affectations");
  const { peutSurProjet } = useDroits();
  const [fenetre, setFenetre] = useState<Fenetre | null>(null);
  const peutAffecter = peutSurProjet(PERMISSIONS.AFFECTER_MEMBRES, projet);
  const peutRetirer = peutSurProjet(PERMISSIONS.RETIRER_MEMBRES, projet);

  const requete = useQuery({
    queryKey: cleAffectationsCollaborateurs(projet.id),
    queryFn: ({ signal }) => listerAffectationsCollaborateurs(projet.id, signal),
  });

  const colonnes = useMemo(
    () => [
      colonne.display({
        id: "collaborateur",
        header: t("colonnes.collaborateur"),
        meta: { largeur: "secondaire" },
        cell: ({ row }) => (
          <span className="flex w-full min-w-0 flex-col items-start">
            <TexteTronque
              texte={row.original.utilisateur.nomComplet}
              variante="colonne"
              className="font-medium text-neutral-900"
            />
            {row.original.utilisateur.email && (
              <TexteTronque
                texte={row.original.utilisateur.email}
                variante="colonne"
                className="text-xs text-neutral-500"
              />
            )}
          </span>
        ),
      }),
      colonne.display({
        id: "role",
        header: t("colonnes.role"),
        meta: { largeur: "moyenne" },
        cell: ({ row }) => {
          const libelleEntreprise =
            row.original.rolePlateformeLibelle ||
            row.original.fonctionEntreprise ||
            row.original.rolePlateforme;
          const afficherEntreprise =
            Boolean(libelleEntreprise) &&
            libelleEntreprise !== row.original.roleProjetLibelle &&
            row.original.rolePlateforme !== row.original.roleProjet;
          return (
            <span className="flex w-full min-w-0 flex-col items-start">
              <TexteTronque texte={row.original.roleProjetLibelle} variante="colonne" />
              {afficherEntreprise && (
                <TexteTronque
                  texte={t("rolePlateforme", { role: libelleEntreprise })}
                  variante="colonne"
                  className="text-xs text-neutral-500"
                />
              )}
            </span>
          );
        },
      }),
      colonne.display({
        id: "perimetre",
        header: t("colonnes.perimetre"),
        meta: { largeur: "secondaire" },
        cell: ({ row }) => (
          <TexteTronque
            texte={
              row.original.perimetres.length === 0
                ? t("toutLeProjet")
                : libellePerimetre(row.original.perimetres)
            }
            variante="colonne"
            className="text-neutral-700"
          />
        ),
      }),
      colonne.display({
        id: "depuis",
        header: t("colonnes.depuis"),
        meta: { largeur: "date", classe: "tabular-nums" },
        cell: ({ row }) => formaterDate(row.original.dateDebut),
      }),
      colonne.display({
        id: "actions",
        header: () => <span className="sr-only">{t("colonnes.actions")}</span>,
        cell: ({ row }) => (
          <span className="flex justify-end gap-1">
            <BoutonActionPermis
              icone={<Pencil />}
              libelle={t("modifier")}
              permis={peutAffecter && row.original.modifiable}
              permission={PERMISSIONS.AFFECTER_MEMBRES}
              onClick={() => setFenetre({ type: "modifier", affectation: row.original })}
            />
            <BoutonActionPermis
              icone={<Repeat />}
              libelle={t("remplacer")}
              permis={peutAffecter && row.original.modifiable}
              permission={PERMISSIONS.AFFECTER_MEMBRES}
              onClick={() => setFenetre({ type: "remplacer", affectation: row.original })}
            />
            <BoutonActionPermis
              icone={<Trash2 />}
              libelle={t("retirer")}
              ton="erreur"
              permis={peutRetirer && row.original.modifiable}
              permission={PERMISSIONS.RETIRER_MEMBRES}
              onClick={() => setFenetre({ type: "retirer", affectation: row.original })}
            />
          </span>
        ),
        meta: { largeur: "actions", classe: BORD_DROIT_TABLEAU },
      }),
    ],
    [t, peutAffecter, peutRetirer],
  );

  const exporter = useMemo<ExportTableau<AffectationCollaborateur>>(
    () => ({
      titre: t("export.titre", { projet: projet.nom }),
      nomFichier: t("export.nomFichier"),
      colonnes: [
        { entete: t("colonnes.collaborateur"), valeur: (a) => a.utilisateur.nomComplet },
        { entete: t("colonnes.role"), valeur: (a) => a.roleProjetLibelle },
        {
          entete: t("export.rolePlateforme"),
          valeur: (a) => a.rolePlateformeLibelle || a.fonctionEntreprise || a.rolePlateforme,
        },
        {
          entete: t("colonnes.perimetre"),
          valeur: (a) => (a.perimetres.length === 0 ? t("toutLeProjet") : libellePerimetre(a.perimetres)),
        },
        { entete: t("colonnes.depuis"), valeur: (a) => a.dateDebut ?? "" },
        { entete: t("export.jusqua"), valeur: (a) => a.dateFin ?? "" },
      ],
    }),
    [t, projet.nom],
  );

  return (
    <section className="flex flex-col gap-3">
      {!embarque && (
        <header>
          <h2 className="m-0 text-lg font-semibold text-neutral-900">{t("titre")}</h2>
          <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        </header>
      )}
      {requete.isPending && <EtatChargement />}
      {requete.isError && <EtatErreur onReessayer={() => void requete.refetch()} />}
      {requete.isSuccess && (
        <TableauListe
          colonnes={colonnes}
          donnees={requete.data}
          cleLigne={(a) => a.id}
          messageVide={t("vide")}
          exporter={exporter}
          actions={
            <BoutonPermis
              size="sm"
              permis={peutAffecter}
              permission={PERMISSIONS.AFFECTER_MEMBRES}
              onClick={() => setFenetre({ type: "affecter" })}
            >
              <UserPlus />
              {t("affecter")}
            </BoutonPermis>
          }
        />
      )}

      {(fenetre?.type === "affecter" || fenetre?.type === "modifier") && (
        <TiroirAffectationCollaborateur
          key={fenetre.type === "modifier" ? fenetre.affectation.id : "nouvelle"}
          projet={projet}
          affectation={fenetre.type === "modifier" ? fenetre.affectation : null}
          onFermer={() => setFenetre(null)}
        />
      )}
      {(fenetre?.type === "remplacer" || fenetre?.type === "chefChantier") && (
        <FenetreRemplacement
          projet={projet}
          affectation={fenetre.type === "remplacer" ? fenetre.affectation : null}
          onFermer={() => setFenetre(null)}
        />
      )}
      {fenetre?.type === "retirer" && (
        <FenetreRetrait projet={projet} affectation={fenetre.affectation} onFermer={() => setFenetre(null)} />
      )}
    </section>
  );
}

function useActualiser(projetId: string) {
  const client = useQueryClient();
  return async () => {
    await client.invalidateQueries({ queryKey: cleAffectationsCollaborateurs(projetId) });
    await client.invalidateQueries({ queryKey: cleProjet(projetId) });
  };
}

function messageErreur(erreur: unknown, repli: string): string {
  if (erreur instanceof ErreurApi) {
    const champs = Object.values(erreur.erreursParChamp).filter((v) => typeof v === "string");
    return erreur.code === "validation" && champs.length > 0 ? champs.join(" ") : erreur.message || repli;
  }
  return repli;
}

/** Les rôles de l'entreprise affectables sur un chantier (tous hors Directeur Général). */
function useRolesProjet() {
  return useQuery({
    queryKey: CLE_ROLES,
    queryFn: listerRoles,
    select: (roles) =>
      roles.filter(
        (role) => role.est_actif && role.code.toUpperCase() !== ROLE_DIRECTEUR_GENERAL,
      ),
  });
}

/* ------------------------------------------------------------------ *
 * Affecter, ou modifier le rôle et le périmètre.
 * ------------------------------------------------------------------ */

/**
 * **La seule porte pour affecter un collaborateur à un projet**, depuis le tableau ci-dessous comme
 * depuis l'encadrement de la fiche (qui l'ouvre avec le rôle de la place choisie, `roleInitial`).
 *
 * Elle propose les collaborateurs **pas encore affectés** — jamais le Directeur Général, qui ne
 * tient aucune fonction de chantier — et les rôles que ce compte peut donner : le chef de projet
 * n'est désignable que par la direction. Le serveur refuse de toute façon ; cacher l'impossible
 * épargne l'erreur.
 */
export function TiroirAffectationCollaborateur({
  projet,
  affectation,
  roleInitial = "",
  onFermer,
}: {
  projet: Projet;
  affectation: AffectationCollaborateur | null;
  /** Le rôle présélectionné à l'ouverture : celui de la place qu'on vient pourvoir. */
  roleInitial?: string;
  onFermer: () => void;
}) {
  const t = useTranslations("ficheProjet.affectations");
  const actualiser = useActualiser(projet.id);
  const { droits } = useDroits();
  const [utilisateurId, setUtilisateurId] = useState(affectation?.utilisateur.id ?? "");
  const [role, setRole] = useState(affectation?.roleProjet ?? roleInitial);
  const [perimetres, setPerimetres] = useState<string[]>(affectation?.perimetres.map((c) => c.id) ?? []);
  const [erreur, setErreur] = useState<string | null>(null);

  const candidats = useQuery({
    queryKey: cleAffectables(projet.id),
    queryFn: ({ signal }) => listerAffectables(projet.id, signal),
    enabled: affectation === null,
  });
  const dejaAffectes = useQuery({
    queryKey: cleAffectationsCollaborateurs(projet.id),
    queryFn: ({ signal }) => listerAffectationsCollaborateurs(projet.id, signal),
  });
  const roles = useRolesProjet();

  // Ceux qui tiennent déjà une affectation en cours n'ont pas à être proposés : « Modifier » change
  // leur rôle, « Remplacer » leur titulaire.
  const enPlace = new Set(
    (dejaAffectes.data ?? []).filter((a) => !a.dateFin).map((a) => a.utilisateur.id),
  );
  const proposes = (candidats.data ?? []).filter(
    (candidat) => candidat.roleCode !== ROLE_DIRECTEUR_GENERAL && !enPlace.has(candidat.id),
  );
  const rolesProposes = (roles.data ?? []).filter(
    (r) => r.code.toUpperCase() !== ROLE_CHEF_PROJET || peutDesignerChefProjet(projet, droits),
  );

  // Point 20 : plusieurs chefs de chantier possibles, mais périmètres strictement exclusifs.
  const estCc = role.toUpperCase() === ROLE_CHEF_CHANTIER;
  const autresCc = useMemo(
    () =>
      (dejaAffectes.data ?? []).filter(
        (a) =>
          !a.dateFin &&
          a.estActif &&
          a.roleProjet.toUpperCase() === ROLE_CHEF_CHANTIER &&
          a.id !== affectation?.id,
      ),
    [dejaAffectes.data, affectation?.id],
  );
  const autreCcToutProjet = useMemo(
    () => autresCc.find((a) => a.perimetres.length === 0) ?? null,
    [autresCc],
  );
  const occupationsCc = useMemo<Record<string, string> | undefined>(() => {
    if (!estCc || autresCc.length === 0) return undefined;
    const map: Record<string, string> = {};
    for (const cc of autresCc) {
      for (const p of cc.perimetres) {
        map[p.id] = cc.utilisateur.nomComplet;
      }
    }
    return map;
  }, [estCc, autresCc]);
  const perimetreObligatoireCc = estCc && autresCc.length > 0;

  const ecriture = useMutation({
    mutationFn: () =>
      affectation
        ? modifierAffectationCollaborateur(projet.id, affectation.id, {
            roleProjet: role !== affectation.roleProjet ? role : undefined,
            perimetresIds: perimetres,
          })
        : affecterCollaborateur(projet.id, { utilisateurId, roleProjet: role, perimetresIds: perimetres }),
    onSuccess: async () => {
      toast.success(affectation ? t("modifiee") : t("affectee"));
      onFermer();
      await actualiser();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });

  const candidatChoisi = candidats.data?.find((c) => c.id === utilisateurId);
  const perimetresInitiaux = affectation?.perimetres.map((c) => c.id) ?? [];
  const modifie = affectation
    ? role !== affectation.roleProjet ||
      perimetres.length !== perimetresInitiaux.length ||
      perimetres.some((id, i) => id !== perimetresInitiaux[i])
    : Boolean(utilisateurId || role !== roleInitial || perimetres.length > 0);

  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      modifie={modifie}
      taille="lg"
      titre={
        affectation
          ? t("titreModification", { nom: affectation.utilisateur.nomComplet })
          : t("titreAffectation")
      }
      description={t("sousTitre")}
      onValider={() => ecriture.mutate()}
      enCours={ecriture.isPending}
      desactiverValidation={
        (!affectation && !utilisateurId) ||
        !role ||
        (perimetreObligatoireCc && perimetres.length === 0) ||
        (estCc && Boolean(autreCcToutProjet))
      }
      libelleAnnuler={t("annuler")}
      libelleValider={affectation ? t("enregistrer") : t("affecter")}
    >
          {!affectation && (
            <div className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
              <span>{t("champCollaborateur")}</span>
              <Combobox
                options={proposes.map((candidat) => ({
                  valeur: candidat.id,
                  libelle: t("candidat", { nom: candidat.nom, role: candidat.role }),
                }))}
                valeur={utilisateurId}
                onChange={(valeur) => {
                  setUtilisateurId(valeur);
                  // Par défaut, le rôle sur le projet est celui de la plateforme.
                  const candidat = candidats.data?.find((c) => c.id === valeur);
                  if (candidat && !role) setRole(candidat.roleCode);
                }}
                placeholder={candidats.isPending ? t("chargement") : t("choisirCollaborateur")}
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
            <span>{t("champRole")}</span>
            <Combobox
              options={rolesProposes.map((r) => ({
                valeur: r.code.toUpperCase(),
                libelle: `${r.libelle}${r.unique_par_projet ? ` — ${t("unique")}` : ""}`,
              }))}
              valeur={role}
              onChange={setRole}
              placeholder={t("choisirRole")}
            />
            <span className="text-xs font-normal text-neutral-500">
              {candidatChoisi
                ? t("aideRoleAvecPlateforme", { role: candidatChoisi.role })
                : t("aideRole")}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-neutral-700">{t("champPerimetre")}</span>
            {estCc && (
              <Alert variant="information">
                <AlertDescription>{t("aideMultiCc")}</AlertDescription>
              </Alert>
            )}
            {estCc && autreCcToutProjet && (
              <Alert variant="avertissement">
                <AlertDescription>
                  {t("alerteCcToutLeProjet", { nom: autreCcToutProjet.utilisateur.nomComplet })}
                </AlertDescription>
              </Alert>
            )}
            {projet.decoupageCree ? (
              <SelecteurPerimetre
                projetId={projet.id}
                valeur={perimetres}
                onChange={setPerimetres}
                occupationsParElementId={occupationsCc}
              />
            ) : (
              <span className="text-sm text-neutral-500">{t("sansArbre")}</span>
            )}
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
 * Remplacer un titulaire, ou changer de chef de chantier.
 * ------------------------------------------------------------------ */

export function FenetreRemplacement({
  projet,
  affectation,
  onFermer,
}: {
  projet: Projet;
  /** `null` : changer de chef de chantier. */
  affectation: AffectationCollaborateur | null;
  onFermer: () => void;
}) {
  const t = useTranslations("ficheProjet.affectations");
  const tCreation = useTranslations("projets.tiroirCreation");
  const actualiser = useActualiser(projet.id);
  const [utilisateurId, setUtilisateurId] = useState("");
  const [date, setDate] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const candidats = useQuery({
    queryKey: cleAffectables(projet.id),
    queryFn: ({ signal }) => listerAffectables(projet.id, signal),
  });

  const ecriture = useMutation({
    mutationFn: () =>
      affectation
        ? remplacerTitulaire(projet.id, {
            roleProjet: affectation.roleProjet,
            utilisateurId,
            affectationRemplaceeId: affectation.id,
            // Le nouveau titulaire reprend le périmètre de l'ancien.
            perimetresIds: affectation.perimetres.map((c) => c.id),
            dateChangement: date || null,
          })
        : changerChefChantier(projet.id, { utilisateurId, perimetresIds: [], dateChangement: date || null }),
    onSuccess: async () => {
      toast.success(t("remplace"));
      onFermer();
      await actualiser();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });

  const proposes = (candidats.data ?? []).filter(
    (c) => c.id !== affectation?.utilisateur.id && (affectation !== null || c.roleCode === ROLE_CHEF_CHANTIER),
  );

  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && !ecriture.isPending && onFermer()}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>
            {affectation
              ? t("titreRemplacement", { nom: affectation.utilisateur.nomComplet, role: affectation.roleProjetLibelle })
              : t("titreChefChantier")}
          </DialogTitle>
          <DialogDescription>{t("descriptionRemplacement")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
          <span>{t("champNouveauTitulaire")}</span>
          <Combobox
            options={proposes.map((candidat) => ({
              valeur: candidat.id,
              libelle: t("candidat", { nom: candidat.nom, role: candidat.role }),
            }))}
            valeur={utilisateurId}
            onChange={setUtilisateurId}
            placeholder={candidats.isPending ? t("chargement") : t("choisirCollaborateur")}
          />
        </div>
        <div className="flex flex-col gap-1.5 text-sm font-medium text-neutral-700">
          <span>{t("champDateChangement")}</span>
          <SelecteurDate
            valeur={date}
            onChange={setDate}
            placeholder={tCreation("champDateChoisir")}
            disabled={ecriture.isPending}
          />
          <span className="text-xs font-normal text-neutral-500">{t("aideDateChangement")}</span>
        </div>
        {erreur && (
          <Alert variant="erreur">
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        )}
        <DialogFooter className="gap-3">
          <Button variant="outline" onClick={onFermer} disabled={ecriture.isPending}>
            {t("annuler")}
          </Button>
          <Button onClick={() => ecriture.mutate()} disabled={ecriture.isPending || !utilisateurId}>
            {ecriture.isPending && <LoaderCircle className="animate-spin" />}
            {t("confirmerRemplacement")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FenetreRetrait({
  projet,
  affectation,
  onFermer,
}: {
  projet: Projet;
  affectation: AffectationCollaborateur;
  onFermer: () => void;
}) {
  const t = useTranslations("ficheProjet.affectations");
  const actualiser = useActualiser(projet.id);
  const [erreur, setErreur] = useState<string | null>(null);
  const ecriture = useMutation({
    mutationFn: () => retirerAffectationCollaborateur(projet.id, affectation.id),
    onSuccess: async () => {
      toast.success(t("retire", { nom: affectation.utilisateur.nomComplet }));
      onFermer();
      await actualiser();
    },
    onError: (e) => setErreur(messageErreur(e, t("erreur"))),
  });
  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && !ecriture.isPending && onFermer()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{t("titreRetrait", { nom: affectation.utilisateur.nomComplet })}</DialogTitle>
          <DialogDescription>{t("descriptionRetrait", { role: affectation.roleProjetLibelle || ABSENT })}</DialogDescription>
        </DialogHeader>
        {erreur && (
          <Alert variant="erreur">
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        )}
        <DialogFooter className="gap-3">
          <Button variant="outline" onClick={onFermer} disabled={ecriture.isPending}>
            {t("annuler")}
          </Button>
          <Button variant="destructive" onClick={() => ecriture.mutate()} disabled={ecriture.isPending}>
            {ecriture.isPending && <LoaderCircle className="animate-spin" />}
            {t("retirer")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
