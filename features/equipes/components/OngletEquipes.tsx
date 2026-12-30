"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Clock, Copy, HardHat, Plus, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Badge, EtatChargement, EtatErreur, EtatVide, TiroirFormulaire } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { MenuExport, type ExportTableau } from "@/components/ui/export-tableau";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BoutonPermis,
  PERMISSIONS,
  peutSurProjet,
  routeAutorisee,
  useDroits,
} from "@/features/habilitations";
import { listerProjets } from "@/features/projets/adaptateur";
import { CLE_LISTE_PROJETS } from "@/features/projets/cles";
import type { Projet } from "@/features/projets/types";
import { ErreurApi } from "@/lib/api";

import { copierEquipeChantier, listerEquipesProjet } from "../adaptateur";
import { cleEquipesProjet } from "../cles";
import type { EquipeProjet } from "../types";
import { TiroirEquipeProjet } from "./TiroirEquipeProjet";

const FORM_COPIER_EQUIPE_ID = "form-copier-equipe";

/**
 * L'onglet Équipes de la fiche projet (décision P12) : les équipes du projet, de notre entreprise
 * ou d'un partenaire, avec leur chef, leur effectif et les cases où elles travaillent. Une équipe
 * s'ouvre dans son tiroir : identité, membres datés pris dans le registre, cases.
 */
export function OngletEquipes({ projet, equipeOuverte = null }: { projet: Projet; equipeOuverte?: string | null }) {
  const t = useTranslations("equipes");
  const { droits } = useDroits();
  const [ouverte, setOuverte] = useState<string | "nouvelle" | null>(equipeOuverte);
  const [copieOuverte, setCopieOuverte] = useState(false);
  const permis = peutSurProjet(droits, PERMISSIONS.GERER_EQUIPES, projet);
  const peutOuvrirRegistre = routeAutorisee(droits, "/projets/main-oeuvre");

  const requete = useQuery({
    queryKey: cleEquipesProjet(projet.id),
    queryFn: ({ signal }) => listerEquipesProjet(projet.id, signal),
  });

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) return <EtatErreur onReessayer={() => void requete.refetch()} />;

  const equipes = requete.data;
  const equipe = ouverte && ouverte !== "nouvelle" ? (equipes.find((e) => e.id === ouverte) ?? null) : null;

  const exporter: ExportTableau<EquipeProjet> = {
    titre: t("export.titre", { projet: projet.nom }),
    nomFichier: t("export.nomFichier"),
    colonnes: [
      { entete: t("export.nom"), valeur: (e) => e.nom },
      { entete: t("export.corpsEtat"), valeur: (e) => e.corpsEtat },
      {
        entete: t("export.entreprise"),
        valeur: (e) => (e.entreprise.interne ? t("notreEntreprise") : e.entreprise.nom),
      },
      {
        entete: t("export.chef"),
        valeur: (e) => (e.chef ? e.chef.personne.nomComplet : t("sansChef")),
      },
      { entete: t("export.effectif"), valeur: (e) => e.effectif },
      {
        entete: t("export.poste"),
        valeur: (e) => e.posteTravailLibelle || t("tiroir.tousPostes"),
      },
      {
        entete: t("export.taches"),
        valeur: (e) => e.cases.map((c) => c.libelle).join(", "),
      },
      {
        entete: t("export.statut"),
        valeur: (e) => (e.estActive ? t("export.active") : t("inactive")),
      },
    ],
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm text-neutral-600">{t("description")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <MenuExport exporter={exporter} lignes={equipes} compact />
          {peutOuvrirRegistre && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/projets/main-oeuvre">
                <UserRound />
                {t("registreMainOeuvre")}
              </Link>
            </Button>
          )}
          <BoutonPermis
            size="sm"
            variant="outline"
            permis={permis}
            permission={PERMISSIONS.GERER_EQUIPES}
            onClick={() => setCopieOuverte(true)}
          >
            <Copy />
            {t("copier.bouton")}
          </BoutonPermis>
          <BoutonPermis size="sm" permis={permis} permission={PERMISSIONS.GERER_EQUIPES} onClick={() => setOuverte("nouvelle")}>
            <Plus />
            {t("nouvelle")}
          </BoutonPermis>
        </div>
      </div>

      {equipes.length === 0 ? (
        <EtatVide icone={<Users size={40} strokeWidth={1.5} />} titre={t("vide")} description={t("videDescription")} />
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4 p-0">
          {equipes.map((une) => (
            <li key={une.id}>
              <CarteEquipe equipe={une} onOuvrir={() => setOuverte(une.id)} />
            </li>
          ))}
        </ul>
      )}

      {ouverte !== null && (ouverte === "nouvelle" || equipe) && (
        <TiroirEquipeProjet
          key={ouverte}
          projet={projet}
          equipe={equipe}
          onCreee={() => setOuverte(null)}
          onFermer={() => setOuverte(null)}
        />
      )}

      {copieOuverte && (
        <TiroirCopierEquipe
          projetCible={projet}
          onFermer={() => setCopieOuverte(false)}
          onCopiee={(creee) => {
            setCopieOuverte(false);
            setOuverte(creee.id);
          }}
        />
      )}
    </div>
  );
}

function TiroirCopierEquipe({
  projetCible,
  onFermer,
  onCopiee,
}: {
  projetCible: Projet;
  onFermer: () => void;
  onCopiee: (equipe: EquipeProjet) => void;
}) {
  const t = useTranslations("equipes.copier");
  const cache = useQueryClient();
  const [projetSourceId, setProjetSourceId] = useState("");
  const [equipeSourceId, setEquipeSourceId] = useState("");
  const [nouveauNom, setNouveauNom] = useState("");
  const [copierMembres, setCopierMembres] = useState(true);

  const projets = useQuery({
    queryKey: CLE_LISTE_PROJETS,
    queryFn: ({ signal }) => listerProjets(signal),
  });
  const sources = (projets.data ?? []).filter((p) => p.id !== projetCible.id);

  const equipesSources = useQuery({
    queryKey: cleEquipesProjet(projetSourceId || "vide"),
    queryFn: ({ signal }) => listerEquipesProjet(projetSourceId, signal),
    enabled: Boolean(projetSourceId),
  });

  const copie = useMutation({
    mutationFn: () =>
      copierEquipeChantier(projetCible.id, {
        projetSourceId: projetSourceId || undefined,
        equipeSourceId,
        nouveauNom,
        copierMembres,
      }),
    onSuccess: async ({ resultat, avertissements }) => {
      toast.success(t("succes", { nom: resultat.nom }));
      for (const av of avertissements) {
        toast.warning(av.message);
      }
      await cache.invalidateQueries({ queryKey: cleEquipesProjet(projetCible.id) });
      onCopiee(resultat);
    },
    onError: (e) => toast.error(e instanceof ErreurApi ? e.message : t("erreur")),
  });

  return (
    <TiroirFormulaire
      ouverte
      onFermer={onFermer}
      titre={t("titre")}
      description={t("description")}
      taille="md"
      formId={FORM_COPIER_EQUIPE_ID}
      onSubmit={(e) => {
        e.preventDefault();
        if (!equipeSourceId) return;
        copie.mutate();
      }}
      enCours={copie.isPending}
      desactiverValidation={!equipeSourceId || copie.isPending}
      libelleAnnuler={t("annuler")}
      libelleValider={t("valider")}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label>{t("projetSource")}</Label>
          <Combobox
            options={sources.map((p) => ({ valeur: p.id, libelle: p.nom }))}
            valeur={projetSourceId}
            onChange={(val) => {
              setProjetSourceId(val);
              setEquipeSourceId("");
            }}
            placeholder={t("choisirProjet")}
            largeur="pleine"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("equipeSource")}</Label>
          <Combobox
            options={(equipesSources.data ?? [])
              .filter((e) => e.estActive)
              .map((e) => ({ valeur: e.id, libelle: e.nom }))}
            valeur={equipeSourceId}
            onChange={setEquipeSourceId}
            placeholder={t("choisirEquipe")}
            disabled={!projetSourceId || equipesSources.isPending}
            largeur="pleine"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("nouveauNom")}</Label>
          <Input
            value={nouveauNom}
            onChange={(e) => setNouveauNom(e.target.value)}
            placeholder={t("nouveauNomPlaceholder")}
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
          <Checkbox
            checked={copierMembres}
            onCheckedChange={(c) => setCopierMembres(c === true)}
          />
          <span>{t("copierMembres")}</span>
        </label>
      </div>
    </TiroirFormulaire>
  );
}

function CarteEquipe({ equipe, onOuvrir }: { equipe: EquipeProjet; onOuvrir: () => void }) {
  const t = useTranslations("equipes");
  return (
    <button
      type="button"
      onClick={onOuvrir}
      className="flex w-full cursor-pointer flex-col gap-3 rounded-cadre border border-solid border-neutral-200 bg-neutral-0 p-4 text-left shadow-sm transition-shadow hover:shadow-md"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="flex flex-col">
          <span className="text-base font-semibold text-neutral-900">{equipe.nom}</span>
          {equipe.corpsEtat && <span className="text-sm text-neutral-600">{equipe.corpsEtat}</span>}
        </span>
        {!equipe.estActive && <Badge variante="neutre">{t("inactive")}</Badge>}
      </span>
      <span className="flex items-center gap-2 text-sm text-neutral-700">
        <Building2 size={16} aria-hidden="true" />
        {equipe.entreprise.interne ? t("notreEntreprise") : equipe.entreprise.nom}
      </span>
      <span className="flex items-center gap-2 text-sm text-neutral-700">
        <HardHat size={16} aria-hidden="true" />
        {equipe.chef ? equipe.chef.personne.nomComplet : t("sansChef")}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <Badge variante="primaire">{t("effectif", { nombre: equipe.effectif })}</Badge>
        <Badge variante={equipe.cases.length > 0 ? "information" : "neutre"}>
          {t("cases", { nombre: equipe.cases.length })}
        </Badge>
        {equipe.posteTravailLibelle && (
          <Badge variante="neutre" icone={<Clock className="size-3.5" aria-hidden="true" />}>
            {equipe.posteTravailLibelle}
          </Badge>
        )}
      </span>
    </button>
  );
}
