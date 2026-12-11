"use client";

import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Check,
  Info,
  MapPin,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent, ReactNode } from "react";
import { toast } from "sonner";

import { BandeauMarqueEntreprise } from "@/components/layout/BandeauMarqueEntreprise";
import { EnTetePage } from "@/components/layout/EnTetePage";
import { ChampTelephone } from "@/components/metier/ChampTelephone";
import { ComboboxVille } from "@/components/metier/ComboboxVille";
import { Drapeau } from "@/components/metier/Drapeau";
import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChampFormulaire } from "@/components/ui/champ-formulaire";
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
  enregistrerEntreprise,
  lireEntreprise,
  paysEntreprise,
} from "@/features/configuration/api";
import type {
  DonneesEntreprise,
  LibelleTelephone,
  TelephoneEntreprise,
} from "@/features/configuration/api";
import {
  definirPrincipal,
  erreursTelephones,
  erreursTelephonesServeur,
  LIBELLES_TELEPHONE,
  peutAjouterTelephone,
  retirerTelephone,
  TELEPHONES_MAX,
  telephonesInitiaux,
} from "@/features/configuration/regles";
import { CLE_DOCUMENTS, CLE_ENTREPRISE_APERCU } from "@/features/documents/cles";
import { peutCode, useDroits } from "@/features/habilitations";
import { ErreurApi } from "@/lib/api";
import { nomDePays } from "@/lib/format";
import { cn } from "@/lib/utils";
import { appliquerCouleurPrimaire, extraireCouleurDominante } from "@/styles/couleurs";

const TAILLE_MAX_LOGO = 2 * 1024 * 1024;
const FORMATS_LOGO = ["image/png", "image/jpeg", "image/webp"];
const PRESETS_COULEURS_BTP = [
  "#EA580C",
  "#0F766E",
  "#1D4ED8",
  "#B45309",
  "#15803D",
  "#334155",
] as const;
const COULEUR_DEFAUT_BTP = PRESETS_COULEURS_BTP[0];
const REGEX_HEX = /^#[0-9A-Fa-f]{6}$/;

const VIDE: DonneesEntreprise = {
  raison_sociale: "",
  nom_commercial: "",
  couleur_primaire: "",
  adresse: "",
  ville: "",
  rccm: "",
  nif: "",
  telephones: [],
  email_contact: "",
  site_web: "",
};

const FOND_ENREGISTRE =
  "bg-[var(--input-fond-pre-rempli)] hover:bg-[var(--input-fond-pre-rempli)]";

function normaliser(donnees: DonneesEntreprise) {
  return {
    ...donnees,
    nom_commercial: donnees.nom_commercial ?? "",
    site_web: donnees.site_web ?? "",
    couleur_primaire: (donnees.couleur_primaire ?? "").toUpperCase(),
    telephones: undefined,
    retirer_logo: undefined,
    extraire_couleur_logo: undefined,
  };
}

function normaliserTelephones(telephones?: TelephoneEntreprise[]) {
  return (telephones ?? []).map((t) => ({
    libelle: t.libelle,
    nom: t.nom.trim(),
    numero: t.numero,
    principal: t.principal,
  }));
}

function SectionCarte({
  icone: Icone,
  titre,
  aide,
  className,
  children,
}: {
  icone: LucideIcon;
  titre: string;
  aide: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn("gap-5", className)}>
      <CardHeader className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-cadre bg-primary-50 text-primary-600">
          <Icone className="size-5" aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1">
          <CardTitle className="text-base text-neutral-900">{titre}</CardTitle>
          <CardDescription>{aide}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

/**
 * Configuration d'identité, marque blanche, coordonnées et réglages stock de l'entreprise.
 */
export function ConfigurationEntreprise({ integre = false }: { integre?: boolean } = {}) {
  const t = useTranslations("configuration.entreprise");
  const tTel = useTranslations("configuration.telephones");
  const cache = useQueryClient();
  const idVille = useId();
  const idCouleur = useId();
  const { droits } = useDroits();
  const peutModifier = peutCode(droits, "administration.entreprise_modifier");

  const [chargement, setChargement] = useState(true);
  const [erreurChargement, setErreurChargement] = useState<{
    message: string;
    traceId?: string | null;
  } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);

  const [donnees, setDonnees] = useState<DonneesEntreprise>(VIDE);
  const [reference, setReference] = useState<DonneesEntreprise>(VIDE);
  const [pays, setPays] = useState<string>("");

  const [fichierLogo, setFichierLogo] = useState<File | null>(null);
  const [apercuLogo, setApercuLogo] = useState<string | null>(null);
  const [logo, setLogo] = useState<{ nom: string; taille: number } | null>(null);
  const [couleurApercue, setCouleurApercue] = useState<string | null>(null);
  const couleurActiveRef = useRef<string | null>(null);
  const [erreurLogo, setErreurLogo] = useState<string | null>(null);
  const [fondNonDetoure, setFondNonDetoure] = useState(false);
  const [depotSurvol, setDepotSurvol] = useState(false);

  const [erreurs, setErreurs] = useState<Record<string, string>>({});

  const compteurCles = useRef(0);
  const [clesTelephones, setClesTelephones] = useState<number[]>([]);
  const indexAFocaliser = useRef<number | null>(null);
  const chargeEnCoursRef = useRef(true);

  const genererCles = useCallback(
    (nombre: number): number[] => Array.from({ length: nombre }, () => compteurCles.current++),
    [],
  );

  const appliquerReponseEntreprise = useCallback(
    (entreprise: DonneesEntreprise) => {
      const initialises: DonneesEntreprise = {
        ...entreprise,
        nom_commercial: entreprise.nom_commercial ?? "",
        site_web: entreprise.site_web ?? "",
        couleur_primaire: entreprise.couleur_primaire ?? "",
        telephones: telephonesInitiaux(entreprise),
      };
      setDonnees(initialises);
      setReference(initialises);
      setClesTelephones(genererCles(initialises.telephones?.length ?? 0));
      if (entreprise.logo) {
        setApercuLogo(entreprise.logo);
        setLogo({ nom: t("logoActuel"), taille: 0 });
        setCouleurApercue(entreprise.couleur_primaire || null);
      } else {
        setApercuLogo(null);
        setLogo(null);
        setCouleurApercue(null);
      }
    },
    [genererCles, t],
  );

  const chargerEntreprise = useCallback(() => {
    chargeEnCoursRef.current = true;
    setChargement(true);
    setErreurChargement(null);

    paysEntreprise().then((p) => {
      if (chargeEnCoursRef.current) setPays(p);
    });

    lireEntreprise()
      .then((entreprise) => {
        if (chargeEnCoursRef.current) appliquerReponseEntreprise(entreprise);
      })
      .catch((cause) => {
        if (!chargeEnCoursRef.current) return;
        setErreurChargement({
          message: cause instanceof ErreurApi ? cause.message : t("echecTitre"),
          traceId: cause instanceof ErreurApi ? cause.traceId : null,
        });
      })
      .finally(() => {
        if (chargeEnCoursRef.current) setChargement(false);
      });
  }, [appliquerReponseEntreprise, t]);

  useEffect(() => {
    let vivant = true;
    paysEntreprise().then((p) => {
      if (vivant) setPays(p);
    });
    lireEntreprise()
      .then((entreprise) => {
        if (vivant) appliquerReponseEntreprise(entreprise);
      })
      .catch((cause) => {
        if (!vivant) return;
        setErreurChargement({
          message: cause instanceof ErreurApi ? cause.message : t("echecTitre"),
          traceId: cause instanceof ErreurApi ? cause.traceId : null,
        });
      })
      .finally(() => {
        if (vivant) setChargement(false);
      });
    return () => {
      vivant = false;
      chargeEnCoursRef.current = false;
    };
  }, [appliquerReponseEntreprise, t]);

  useEffect(() => {
    couleurActiveRef.current = reference.couleur_primaire || null;
  }, [reference]);

  useEffect(() => {
    return () => {
      appliquerCouleurPrimaire(couleurActiveRef.current);
    };
  }, []);

  function modifier(
    champ: keyof DonneesEntreprise,
    valeur: string | string[] | boolean | number,
  ) {
    setDonnees((precedent) => ({ ...precedent, [champ]: valeur }));
    effacerErreur(champ);
  }

  function effacerErreur(cle: string) {
    setErreurs((prec) => {
      if (!(cle in prec)) return prec;
      const reste = { ...prec };
      delete reste[cle];
      return reste;
    });
  }

  function modifierTelephone(index: number, modifs: Partial<TelephoneEntreprise>) {
    setDonnees((prec) => {
      const copie = [...(prec.telephones ?? [])];
      if (copie[index]) {
        copie[index] = { ...copie[index], ...modifs };
      }
      return { ...prec, telephones: copie };
    });
    if ("numero" in modifs) {
      effacerErreur(`telephones.${index}.numero`);
    }
    effacerErreur("telephones");
  }

  function ajouterTelephone() {
    const actuels = donnees.telephones ?? [];
    if (!peutAjouterTelephone(actuels)) return;
    indexAFocaliser.current = actuels.length;
    const nouvelleCle = genererCles(1);
    setClesTelephones((prec) => [...prec, ...nouvelleCle]);
    setDonnees((prec) => ({
      ...prec,
      telephones: [
        ...(prec.telephones ?? []),
        {
          id: null,
          libelle: "MOBILE",
          nom: "",
          numero: "",
          principal: (prec.telephones ?? []).length === 0,
        },
      ],
    }));
  }

  function estEnregistre(valeur: string | undefined, enregistree: string | undefined) {
    return Boolean(valeur) && valeur === enregistree;
  }

  function classeEnregistre(valeur: string | undefined, enregistree: string | undefined) {
    return estEnregistre(valeur, enregistree) ? FOND_ENREGISTRE : undefined;
  }

  const modifie =
    peutModifier &&
    (fichierLogo !== null ||
      donnees.retirer_logo === true ||
      JSON.stringify(normaliser(donnees)) !== JSON.stringify(normaliser(reference)) ||
      JSON.stringify(normaliserTelephones(donnees.telephones)) !==
        JSON.stringify(normaliserTelephones(reference.telephones)));

  useEffect(() => {
    if (!modifie || envoi) return;
    const surFermeture = (evenement: BeforeUnloadEvent) => {
      evenement.preventDefault();
    };
    window.addEventListener("beforeunload", surFermeture);
    return () => window.removeEventListener("beforeunload", surFermeture);
  }, [modifie, envoi]);

  function appliquerCouleurManuelle(hex: string) {
    const normalisee = hex.trim();
    modifier("couleur_primaire", normalisee);
    if (!normalisee) {
      appliquerCouleurPrimaire(null);
      return;
    }
    if (REGEX_HEX.test(normalisee)) {
      appliquerCouleurPrimaire(normalisee);
    }
  }

  function traiterFichierLogo(fichier: File | undefined) {
    if (!fichier) return;

    if (!FORMATS_LOGO.includes(fichier.type)) {
      setErreurLogo(t("logoFormatInvalide"));
      return;
    }
    if (fichier.size > TAILLE_MAX_LOGO) {
      setErreurLogo(t("logoTropLourd"));
      return;
    }

    setErreurLogo(null);
    setFichierLogo(fichier);
    setLogo({ nom: fichier.name, taille: fichier.size });
    modifier("retirer_logo", false);

    if (apercuLogo && apercuLogo.startsWith("blob:")) {
      URL.revokeObjectURL(apercuLogo);
    }
    setApercuLogo(URL.createObjectURL(fichier));
    void extraireCouleurDominante(fichier).then((couleur) => {
      setCouleurApercue(couleur);
      modifier("couleur_primaire", couleur);
      appliquerCouleurPrimaire(couleur);
    });
  }

  function choisirLogo(evenement: ChangeEvent<HTMLInputElement>) {
    const fichier = evenement.target.files?.[0];
    evenement.target.value = "";
    traiterFichierLogo(fichier);
  }

  function surDepotLogo(evenement: DragEvent<HTMLLabelElement>) {
    evenement.preventDefault();
    setDepotSurvol(false);
    if (bloque) return;
    traiterFichierLogo(evenement.dataTransfer.files?.[0]);
  }

  function retirerLogo() {
    if (apercuLogo && apercuLogo.startsWith("blob:")) {
      URL.revokeObjectURL(apercuLogo);
    }
    setFondNonDetoure(false);
    setFichierLogo(null);
    setApercuLogo(null);
    setLogo(null);
    setCouleurApercue(null);
    modifier("retirer_logo", true);
    modifier("couleur_primaire", "");
  }

  async function extraireDepuisLogoActuel() {
    if (bloque) return;
    if (fichierLogo) {
      const couleur = await extraireCouleurDominante(fichierLogo);
      setCouleurApercue(couleur);
      appliquerCouleurManuelle(couleur);
      return;
    }
    if (!apercuLogo || !reference.logo) return;
    setEnvoi(true);
    setEchec(null);
    try {
      const reponse = await enregistrerEntreprise({
        ...donnees,
        couleur_primaire: "",
        extraire_couleur_logo: true,
      });
      appliquerReponseEntreprise(reponse);
      const couleurFinale = reponse.couleur_primaire || null;
      appliquerCouleurPrimaire(couleurFinale);
      void cache.invalidateQueries({ queryKey: CLE_ENTREPRISE_APERCU });
      void cache.invalidateQueries({ queryKey: CLE_DOCUMENTS });
      toast.success(t("couleurExtraite"));
    } catch (cause) {
      setEchec(cause instanceof ErreurApi ? cause.message : t("echecTitre"));
    } finally {
      setEnvoi(false);
    }
  }

  function annulerModifications() {
    if (apercuLogo && apercuLogo.startsWith("blob:")) {
      URL.revokeObjectURL(apercuLogo);
    }
    setDonnees(reference);
    setClesTelephones(genererCles(reference.telephones?.length ?? 0));
    setFichierLogo(null);
    setErreurLogo(null);
    setErreurs({});
    setEchec(null);
    if (reference.logo) {
      setApercuLogo(reference.logo);
      setLogo({ nom: t("logoActuel"), taille: 0 });
      setCouleurApercue(reference.couleur_primaire || null);
    } else {
      setApercuLogo(null);
      setLogo(null);
      setCouleurApercue(null);
    }
    appliquerCouleurPrimaire(reference.couleur_primaire || null);
  }

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    if (!peutModifier) return;

    const trouvees: Record<string, string> = {};
    if (donnees.raison_sociale.trim().length < 2) trouvees.raison_sociale = t("erreurNom");
    if (!donnees.adresse.trim()) trouvees.adresse = t("erreurAdresse");
    if (!donnees.ville.trim()) trouvees.ville = t("erreurVille");

    const couleurSaisie = (donnees.couleur_primaire ?? "").trim();
    if (couleurSaisie && !REGEX_HEX.test(couleurSaisie)) {
      trouvees.couleur_primaire = t("erreurCouleur");
    }

    const email = donnees.email_contact.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      trouvees.email_contact = t("erreurEmail");
    }

    const siteWeb = (donnees.site_web ?? "").trim();
    if (siteWeb && (/\s/.test(siteWeb) || !/^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}/i.test(siteWeb))) {
      trouvees.site_web = t("erreurSiteWeb");
    }

    const erreursTel = erreursTelephones(donnees.telephones ?? [], pays);
    Object.assign(trouvees, erreursTel);

    setErreurs(trouvees);
    if (Object.keys(trouvees).length > 0) return;

    setEnvoi(true);
    setEchec(null);
    try {
      const reponse = await enregistrerEntreprise(donnees, fichierLogo);
      setFondNonDetoure(reponse.fond_retire === false);
      const enregistrees: DonneesEntreprise = {
        ...donnees,
        ...reponse,
        nom_commercial: reponse.nom_commercial ?? donnees.nom_commercial ?? "",
        site_web: reponse.site_web ?? donnees.site_web ?? "",
        couleur_primaire: reponse.couleur_primaire ?? donnees.couleur_primaire ?? "",
        telephones: reponse.telephones ?? donnees.telephones,
        retirer_logo: undefined,
        extraire_couleur_logo: undefined,
      };
      setDonnees(enregistrees);
      setReference(enregistrees);
      setClesTelephones(genererCles((enregistrees.telephones ?? []).length));
      if (reponse.logo) {
        setApercuLogo(reponse.logo);
        setLogo({ nom: t("logoActuel"), taille: 0 });
      } else {
        setApercuLogo(null);
        setLogo(null);
      }
      const couleurFinale = enregistrees.couleur_primaire || null;
      setCouleurApercue(couleurFinale);
      appliquerCouleurPrimaire(couleurFinale);
      setFichierLogo(null);
      void cache.invalidateQueries({ queryKey: CLE_ENTREPRISE_APERCU });
      void cache.invalidateQueries({ queryKey: CLE_DOCUMENTS });
      void cache.invalidateQueries({ queryKey: ["entreprise-configuration"] });
      void cache.invalidateQueries({ queryKey: ["entreprise-documents-pdf"] });
      toast.success(t("succesTitre"), { description: t("succes") });
    } catch (cause) {
      if (cause instanceof ErreurApi && cause.details) {
        const erreursServ = erreursTelephonesServeur(cause.details);
        if (Object.keys(erreursServ).length > 0) {
          setErreurs((prec) => ({ ...prec, ...erreursServ }));
        }
      }
      setEchec(cause instanceof ErreurApi ? cause.message : t("echecTitre"));
    } finally {
      setEnvoi(false);
    }
  }

  const enTete = !integre ? (
    <EnTetePage titre={t("titre")} description={t("accroche")} />
  ) : null;

  if (chargement) {
    return (
      <div className="flex flex-col gap-6">
        {enTete}
        <Card>
          <CardContent>
            <EtatChargement message={t("chargement")} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (erreurChargement) {
    return (
      <div className="flex flex-col gap-6">
        {enTete}
        <Card>
          <CardContent>
            <EtatErreur
              message={erreurChargement.message}
              reference={erreurChargement.traceId ?? null}
              onReessayer={chargerEntreprise}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  const bloque = envoi || !peutModifier;
  const listeTelephones = donnees.telephones ?? [];
  const nomMarqueApercu = donnees.nom_commercial?.trim() || donnees.raison_sociale.trim();
  const couleurHexValide = REGEX_HEX.test((donnees.couleur_primaire ?? "").trim())
    ? (donnees.couleur_primaire ?? "").trim().toUpperCase()
    : "";

  return (
    <div className="flex flex-col gap-6">
      {enTete}

      {!peutModifier && (
        <Alert variant="information">
          <Info aria-hidden="true" />
          <AlertDescription>{t("lectureSeule")}</AlertDescription>
        </Alert>
      )}

      <form className="flex flex-col gap-6" onSubmit={soumettre} noValidate>
        {echec && (
          <Alert variant="erreur">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>{t("echecTitre")}</AlertTitle>
            <AlertDescription>{echec}</AlertDescription>
          </Alert>
        )}

        {/* --- Identité & Marque blanche --- */}
        <SectionCarte
          icone={Building2}
          titre={t("sectionIdentite")}
          aide={t("sectionIdentiteAide")}
        >
          <div className="grid gap-6 md:grid-cols-[220px_1fr]">
            <div className="flex flex-col gap-2.5">
              <Label>{t("logo")}</Label>
              {apercuLogo ? (
                <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-cadre border border-neutral-200 bg-neutral-0 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={apercuLogo}
                    alt={logo?.nom ?? t("logo")}
                    className="size-full object-contain"
                  />
                  {peutModifier && (
                    <button
                      type="button"
                      onClick={retirerLogo}
                      disabled={bloque}
                      className="absolute right-2 top-2 flex size-7 cursor-pointer items-center justify-center rounded-full bg-neutral-0/90 text-neutral-600 shadow-sm transition-colors hover:bg-neutral-0 hover:text-erreur"
                      aria-label={t("logoRetirer")}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : (
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!bloque) setDepotSurvol(true);
                  }}
                  onDragLeave={() => setDepotSurvol(false)}
                  onDrop={surDepotLogo}
                  className={cn(
                    "group flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-cadre border-2 border-dashed p-4 text-center transition-colors",
                    bloque
                      ? "cursor-not-allowed border-neutral-200 bg-neutral-50 opacity-60"
                      : depotSurvol
                        ? "cursor-pointer border-primary-500 bg-primary-50"
                        : "cursor-pointer border-neutral-200 bg-neutral-50 hover:border-primary-400 hover:bg-primary-50/50",
                  )}
                >
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={choisirLogo}
                    disabled={bloque}
                  />
                  <span className="flex size-11 items-center justify-center rounded-full bg-neutral-0 text-primary-600 shadow-sm">
                    <Upload className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-medium text-foreground">{t("logoChoisir")}</span>
                  <span className="text-xs text-muted-foreground">{t("logoContrainte")}</span>
                </label>
              )}
              {erreurLogo && <p className="text-xs font-medium text-erreur">{erreurLogo}</p>}
              {fondNonDetoure && (
                <Alert variant="avertissement">
                  <AlertTriangle aria-hidden="true" />
                  <AlertDescription>{t("logoFondNonDetoure")}</AlertDescription>
                </Alert>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <ChampFormulaire
                  libelle={t("champRaisonSociale")}
                  required
                  value={donnees.raison_sociale}
                  data-pre-rempli={estEnregistre(
                    donnees.raison_sociale,
                    reference.raison_sociale,
                  )}
                  erreur={erreurs.raison_sociale}
                  disabled={bloque}
                  className="mb-0"
                  onChange={(e) => modifier("raison_sociale", e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <ChampFormulaire
                  libelle={t("champNomCommercial")}
                  aide={t("champNomCommercialAide")}
                  value={donnees.nom_commercial ?? ""}
                  data-pre-rempli={estEnregistre(
                    donnees.nom_commercial,
                    reference.nom_commercial,
                  )}
                  disabled={bloque}
                  className="mb-0"
                  onChange={(e) => modifier("nom_commercial", e.target.value)}
                />
              </div>
              <ChampFormulaire
                libelle={t("champRccm")}
                aide={t("champRccmAide")}
                value={donnees.rccm}
                data-pre-rempli={estEnregistre(donnees.rccm, reference.rccm)}
                disabled={bloque}
                className="mb-0"
                onChange={(e) => modifier("rccm", e.target.value)}
              />
              <ChampFormulaire
                libelle={t("champNif")}
                value={donnees.nif}
                data-pre-rempli={estEnregistre(donnees.nif, reference.nif)}
                disabled={bloque}
                className="mb-0"
                onChange={(e) => modifier("nif", e.target.value)}
              />
            </div>
          </div>

          {/* Couleur principale & aperçu marque blanche */}
          <div className="mt-2 flex flex-col gap-4 rounded-cadre border border-neutral-200 bg-neutral-50/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="size-4 text-primary-600" aria-hidden="true" />
                <div>
                  <Label htmlFor={idCouleur} className="text-sm font-semibold text-neutral-900">
                    {t("sectionCouleur")}
                  </Label>
                  <p className="text-xs text-muted-foreground">{t("sectionCouleurAide")}</p>
                </div>
              </div>
              {peutModifier && couleurHexValide && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={bloque}
                  onClick={() => appliquerCouleurManuelle("")}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  {t("couleurReinitialiser")}
                </Button>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-[1fr_auto]">
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {PRESETS_COULEURS_BTP.map((teinte) => {
                    const active = couleurHexValide === teinte;
                    return (
                      <button
                        key={teinte}
                        type="button"
                        disabled={bloque}
                        aria-label={t("couleurNuance", { code: teinte })}
                        aria-pressed={active}
                        onClick={() => appliquerCouleurManuelle(teinte)}
                        className={cn(
                          "flex size-8 cursor-pointer items-center justify-center rounded-full border-2 transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50",
                          active ? "border-neutral-900 ring-2 ring-primary/30" : "border-white shadow-xs",
                        )}
                        style={{ backgroundColor: teinte }}
                      >
                        {active && <Check className="size-4 text-white" aria-hidden="true" />}
                      </button>
                    );
                  })}

                  <div className="ml-1 flex items-center gap-2">
                    <input
                      id={idCouleur}
                      type="color"
                      disabled={bloque}
                      aria-label={t("couleurSelecteur")}
                      value={couleurHexValide || COULEUR_DEFAUT_BTP}
                      onChange={(e) => appliquerCouleurManuelle(e.target.value.toUpperCase())}
                      className="h-9 w-11 cursor-pointer rounded-md border border-neutral-200 bg-neutral-0 p-1 disabled:cursor-not-allowed"
                    />
                    <Input
                      value={donnees.couleur_primaire ?? ""}
                      maxLength={7}
                      disabled={bloque}
                      placeholder={COULEUR_DEFAUT_BTP}
                      aria-label={t("couleurCodeHex")}
                      className={cn(
                        "w-28 font-mono text-sm uppercase",
                        classeEnregistre(
                          (donnees.couleur_primaire ?? "").toUpperCase(),
                          (reference.couleur_primaire ?? "").toUpperCase(),
                        ),
                      )}
                      onChange={(e) => appliquerCouleurManuelle(e.target.value)}
                    />
                  </div>

                  {peutModifier && (fichierLogo || apercuLogo) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={bloque}
                      onClick={() => void extraireDepuisLogoActuel()}
                    >
                      <Sparkles className="size-3.5" aria-hidden="true" />
                      {t("couleurExtraireLogo")}
                    </Button>
                  )}
                </div>

                {erreurs.couleur_primaire && (
                  <p className="text-xs font-medium text-erreur">{erreurs.couleur_primaire}</p>
                )}
              </div>

              {/* Aperçu en direct de la barre et du bouton */}
              <div className="flex flex-col gap-1.5 rounded-cadre border border-neutral-200 bg-neutral-0 px-3.5 py-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {t("couleurApercu")}
                </span>
                <div className="flex items-center gap-3">
                  <BandeauMarqueEntreprise nom={nomMarqueApercu} logoUrl={apercuLogo} />
                  <span className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
                    {couleurApercue && !couleurHexValide ? couleurApercue : t("couleurBoutonExemple")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </SectionCarte>

        {/* --- Coordonnées --- */}
        <SectionCarte
          icone={MapPin}
          titre={t("sectionCoordonnees")}
          aide={t("sectionCoordonneesAide")}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {pays && (
              <div className="flex flex-col gap-1.5">
                <Label>{t("champPays")}</Label>
                <div className="flex h-[var(--input-height)] items-center gap-2 rounded-md border border-input bg-[var(--input-fond-pre-rempli)] px-[var(--input-padding-x)] text-base text-foreground">
                  <Drapeau code={pays} largeur={20} />
                  {nomDePays(pays)}
                </div>
                <p className="text-xs text-muted-foreground">{t("champPaysAide")}</p>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={idVille}>
                {t("champVille")}
                <span className="text-erreur" aria-hidden="true">
                  *
                </span>
              </Label>
              <ComboboxVille
                id={idVille}
                pays={pays}
                valeur={donnees.ville}
                className={classeEnregistre(donnees.ville, reference.ville)}
                disabled={bloque}
                aria-invalid={Boolean(erreurs.ville) || undefined}
                aria-describedby={erreurs.ville ? `${idVille}-erreur` : undefined}
                onChange={(ville) => modifier("ville", ville)}
              />
              {erreurs.ville && (
                <p id={`${idVille}-erreur`} className="text-xs font-medium text-erreur">
                  {erreurs.ville}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <ChampFormulaire
                libelle={t("champAdresse")}
                required
                placeholder={t("champAdresseExemple")}
                value={donnees.adresse}
                data-pre-rempli={estEnregistre(donnees.adresse, reference.adresse)}
                erreur={erreurs.adresse}
                disabled={bloque}
                className="mb-0"
                onChange={(e) => modifier("adresse", e.target.value)}
              />
            </div>
            <div>
              <ChampFormulaire
                libelle={t("champEmail")}
                type="email"
                value={donnees.email_contact}
                data-pre-rempli={estEnregistre(donnees.email_contact, reference.email_contact)}
                erreur={erreurs.email_contact}
                disabled={bloque}
                className="mb-0"
                onChange={(e) => modifier("email_contact", e.target.value)}
              />
            </div>
            <div>
              <ChampFormulaire
                libelle={t("champSiteWeb")}
                type="url"
                placeholder={t("champSiteWebExemple")}
                value={donnees.site_web ?? ""}
                data-pre-rempli={estEnregistre(donnees.site_web, reference.site_web)}
                erreur={erreurs.site_web}
                disabled={bloque}
                className="mb-0"
                onChange={(e) => modifier("site_web", e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-3 sm:col-span-2">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <Label className="text-sm font-semibold text-foreground">{tTel("titre")}</Label>
                  <span className="text-erreur" aria-hidden="true">
                    *
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{tTel("aide")}</p>
              </div>

              <div className="flex flex-col gap-3">
                {listeTelephones.map((tel, index) => (
                  <div
                    key={clesTelephones[index] ?? `ligne-${index}`}
                    className="flex flex-col gap-2 rounded-cadre border border-border/40 p-3 sm:grid sm:grid-cols-[10rem_1fr] sm:items-start lg:grid-cols-[10rem_12rem_1fr_13rem] lg:border-0 lg:p-0"
                  >
                    <div className="w-full">
                      <Select
                        value={tel.libelle}
                        onValueChange={(val) =>
                          modifierTelephone(index, { libelle: val as LibelleTelephone })
                        }
                        disabled={bloque}
                      >
                        <SelectTrigger size="champ" className="w-full">
                          <SelectValue placeholder={tTel("libelle")} />
                        </SelectTrigger>
                        <SelectContent>
                          {LIBELLES_TELEPHONE.map((code) => (
                            <SelectItem key={code} value={code}>
                              {tTel(`libelles.${code}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {erreurs[`telephones.${index}.libelle`] && (
                        <p className="mt-1 text-xs font-medium text-erreur">
                          {erreurs[`telephones.${index}.libelle`]}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <Input
                        value={tel.nom}
                        maxLength={60}
                        placeholder={tTel("nomPlaceholder")}
                        aria-label={tTel("nom")}
                        aria-invalid={Boolean(erreurs[`telephones.${index}.nom`])}
                        className={classeEnregistre(tel.nom, reference.telephones?.[index]?.nom)}
                        disabled={bloque}
                        onChange={(e) => modifierTelephone(index, { nom: e.target.value })}
                      />
                      {erreurs[`telephones.${index}.nom`] && (
                        <p className="mt-1 text-xs font-medium text-erreur">
                          {erreurs[`telephones.${index}.nom`]}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 sm:col-span-2 lg:col-span-1">
                      <ChampTelephone
                        paysDefaut={pays}
                        international
                        valeur={tel.numero}
                        className={classeEnregistre(
                          tel.numero,
                          reference.telephones?.[index]?.numero,
                        )}
                        erreur={erreurs[`telephones.${index}.numero`]}
                        disabled={bloque}
                        refChamp={(champ) => {
                          if (champ && indexAFocaliser.current === index) {
                            indexAFocaliser.current = null;
                            champ.focus();
                          }
                        }}
                        onChange={(valeur) => modifierTelephone(index, { numero: valeur })}
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 sm:col-span-2 lg:col-span-1 lg:pt-0">
                      {tel.principal ? (
                        <Badge variante="primaire">{tTel("principal")}</Badge>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={bloque}
                          onClick={() => {
                            setDonnees((prec) => ({
                              ...prec,
                              telephones: definirPrincipal(prec.telephones ?? [], index),
                            }));
                            effacerErreur("telephones");
                          }}
                        >
                          {tTel("definirPrincipal")}
                        </Button>
                      )}
                      {peutModifier && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-erreur hover:bg-erreur-fond hover:text-erreur"
                          aria-label={tTel("retirer")}
                          disabled={bloque || listeTelephones.length <= 1}
                          onClick={() => {
                            setClesTelephones((prec) => prec.filter((_, i) => i !== index));
                            setDonnees((prec) => ({
                              ...prec,
                              telephones: retirerTelephone(prec.telephones ?? [], index),
                            }));
                            setErreurs((precedentes) =>
                              Object.fromEntries(
                                Object.entries(precedentes).filter(
                                  ([cle]) => !cle.startsWith("telephones."),
                                ),
                              ),
                            );
                          }}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {peutModifier && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={bloque || !peutAjouterTelephone(listeTelephones)}
                      onClick={ajouterTelephone}
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      {tTel("ajouter")}
                    </Button>
                    {listeTelephones.length >= TELEPHONES_MAX && (
                      <span className="text-xs text-muted-foreground">{tTel("maximum")}</span>
                    )}
                  </div>
                  {erreurs.telephones && (
                    <p className="text-xs font-medium text-erreur">{erreurs.telephones}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </SectionCarte>

        {peutModifier && (
          <footer className="flex flex-col-reverse items-stretch gap-3 rounded-cadre border border-primary-100 bg-primary-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">{t("champsObligatoires")}</p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {modifie && (
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  disabled={envoi}
                  onClick={annulerModifications}
                >
                  {t("annuler")}
                </Button>
              )}
              <Button type="submit" size="lg" enCours={envoi} disabled={!modifie}>
                <Check aria-hidden="true" />
                {t("enregistrer")}
              </Button>
            </div>
          </footer>
        )}
      </form>
    </div>
  );
}
