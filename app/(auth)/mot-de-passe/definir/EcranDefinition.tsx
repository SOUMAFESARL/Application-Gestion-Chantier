"use client";

import { CheckCircle2, CircleX, LoaderCircle, RefreshCw, Timer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";

import {
  BlocEtatAuth,
  CadreAuthDouble,
  PanneauMarqueDegrade,
  type MarqueEntrepriseAuth,
} from "@/components/layout/CadreAuthDouble";
import { ChampsMotDePasse } from "@/components/metier/ChampsMotDePasse";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  reinitialiserMotDePasse,
  verifierJetonReinitialisation,
  type ContenuJetonMdp,
  type EspaceCompte,
} from "@/features/auth/api";
import { useReglesMotDePasse } from "@/features/auth/reglesMotDePasse";
import { ErreurApi } from "@/lib/api";
import { validerRedirectionInterne } from "@/lib/auth/redirection";
import { appliquerCouleurPrimaire } from "@/styles/couleurs";

type Etat =
  | { nom: "verification" }
  | { nom: "erreur_reseau"; message: string; reference: string | null }
  | {
      nom: "saisie";
      contenu: ContenuJetonMdp;
      erreurSaisie?: string | null;
      reference?: string | null;
    }
  | { nom: "expire" }
  | { nom: "succes"; email: string; urlConnexion?: string | null; marque?: MarqueEntrepriseAuth | null }
  | {
      nom: "echec";
      message: string;
      reference: string | null;
      contenu?: ContenuJetonMdp;
    };

function extraireMarque(contenu?: ContenuJetonMdp | null): MarqueEntrepriseAuth | null {
  if (!contenu) return null;
  const nom = contenu.entreprise_nom_commercial || contenu.entreprise_nom || null;
  if (!nom && !contenu.entreprise_logo && !contenu.couleur_primaire) return null;
  return {
    nom: contenu.entreprise_nom,
    nomCommercial: contenu.entreprise_nom_commercial,
    logo: contenu.entreprise_logo || contenu.entreprise_logo_1x || null,
    couleurPrimaire: contenu.couleur_primaire,
  };
}

export function EcranDefinition({ espace = "entreprise" }: { espace?: EspaceCompte }) {
  const t = useTranslations("motDePasseDefinir");
  const racine = espace === "administration" ? "/admin" : "";
  const router = useRouter();

  const [etat, setEtat] = useState<Etat>({ nom: "verification" });
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [redirection, setRedirection] = useState<string>("");
  const [enCours, setEnCours] = useState(false);
  const [tentativeVerification, setTentativeVerification] = useState(0);

  const jeton = useRef<string>("");

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const valeur = jeton.current || fragment.get("jeton") || query.get("jeton") || "";
    const cible = fragment.get("redirection") || query.get("redirection") || fragment.get("next") || query.get("next") || "";
    jeton.current = valeur;

    if (window.location.hash || window.location.search.includes("jeton=")) {
      window.history.replaceState(null, "", window.location.pathname);
    }

    let vivant = true;
    const lecture = valeur
      ? verifierJetonReinitialisation(valeur, espace)
      : Promise.reject(new ErreurApi("jeton_absent", "", 400));

    lecture
      .then((contenu) => {
        if (!vivant) return;
        if (espace === "entreprise" && contenu.couleur_primaire) {
          appliquerCouleurPrimaire(contenu.couleur_primaire);
        }
        setEtat({ nom: "saisie", contenu });
        if (cible) setRedirection(cible);
      })
      .catch((cause) => {
        if (!vivant) return;
        const erreur = cause instanceof ErreurApi ? cause : null;
        if (erreur && (erreur.statut === 0 || erreur.statut >= 500)) {
          setEtat({
            nom: "erreur_reseau",
            message: erreur.message ?? t("erreurTitre"),
            reference: erreur.traceId ?? null,
          });
          return;
        }
        setEtat({ nom: "expire" });
      });

    return () => {
      vivant = false;
    };
  }, [espace, t, tentativeVerification]);

  useEffect(() => {
    return () => {
      if (espace === "entreprise") {
        appliquerCouleurPrimaire(null);
      }
    };
  }, [espace]);

  const { regles, complet } = useReglesMotDePasse(motDePasse, confirmation);

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    if (!complet || enCours) return;

    setEnCours(true);
    try {
      await reinitialiserMotDePasse(jeton.current, motDePasse, espace);
      const email = etat.nom === "saisie" ? etat.contenu.email : "";
      const urlConnexion = etat.nom === "saisie" ? etat.contenu.url_connexion : null;
      const marque = etat.nom === "saisie" ? extraireMarque(etat.contenu) : null;
      setEtat({ nom: "succes", email, urlConnexion, marque });
    } catch (cause) {
      const erreur = cause as ErreurApi;
      if (erreur.code === "jeton_expire") {
        setEtat({ nom: "expire" });
      } else if (etat.nom === "saisie") {
        setEtat({
          nom: "saisie",
          contenu: etat.contenu,
          erreurSaisie: erreur.message ?? t("erreurTitre"),
          reference: erreur.traceId ?? null,
        });
      } else {
        setEtat({
          nom: "echec",
          message: erreur.message ?? t("erreurTitre"),
          reference: erreur.traceId ?? null,
        });
      }
    } finally {
      setEnCours(false);
    }
  }

  const marqueCourante: MarqueEntrepriseAuth | null =
    etat.nom === "saisie" || etat.nom === "echec"
      ? extraireMarque(etat.contenu)
      : etat.nom === "succes"
        ? (etat.marque ?? null)
        : null;

  const panneau = (
    <PanneauMarqueDegrade marqueEntreprise={espace === "entreprise" ? marqueCourante : null}>
      <p>
        {marqueCourante?.nomCommercial || marqueCourante?.nom
          ? t("panneauEntreprise", {
              entreprise: marqueCourante.nomCommercial || marqueCourante.nom || "",
            })
          : t("panneauPlateforme")}
      </p>
    </PanneauMarqueDegrade>
  );

  let contenuCarte: React.ReactNode;

  if (etat.nom === "verification") {
    contenuCarte = (
      <CardContent
        className="flex flex-col items-center gap-3 px-6 py-16 text-center sm:px-8"
        role="status"
        aria-live="polite"
      >
        <LoaderCircle className="size-8 animate-spin text-primary-500" aria-hidden="true" />
        <p className="text-base text-neutral-600">{t("verification")}</p>
      </CardContent>
    );
  } else if (etat.nom === "erreur_reseau") {
    contenuCarte = (
      <BlocEtatAuth ton="avertissement" icone={<RefreshCw className="size-7" />} titre={t("erreurTitre")}>
        <Alert variant="erreur" className="text-left">
          <CircleX aria-hidden="true" />
          <AlertDescription>
            {etat.message}
            {etat.reference && (
              <span className="mt-2 block text-sm text-neutral-600">
                {t("reference", { reference: etat.reference })}
              </span>
            )}
          </AlertDescription>
        </Alert>
        <div className="flex w-full flex-col items-center gap-3">
          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={() => {
              setEtat({ nom: "verification" });
              setTentativeVerification((n) => n + 1);
            }}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {t("reessayer")}
          </Button>
          <Link
            className="text-sm text-neutral-600 hover:text-primary-600 hover:underline"
            href={`${racine}/connexion`}
          >
            {t("retourConnexion")}
          </Link>
        </div>
      </BlocEtatAuth>
    );
  } else if (etat.nom === "expire") {
    contenuCarte = (
      <BlocEtatAuth ton="avertissement" icone={<Timer className="size-7" />} titre={t("expireTitre")}>
        <p>{t.rich("expireAccroche", { fort: (m) => <strong>{m}</strong> })}</p>
        <div className="flex w-full flex-col items-center gap-3">
          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={() => router.push(`${racine}/mot-de-passe/oublie`)}
          >
            {t("expireAction")}
          </Button>
          <Link
            className="text-sm text-neutral-600 hover:text-primary-600 hover:underline"
            href={`${racine}/connexion`}
          >
            {t("retourConnexion")}
          </Link>
        </div>
      </BlocEtatAuth>
    );
  } else if (etat.nom === "succes") {
    const cibleConnexion = redirection
      ? `${racine}/connexion?redirection=${encodeURIComponent(validerRedirectionInterne(redirection))}`
      : `${racine}/connexion`;

    contenuCarte = (
      <BlocCentreSucces
        titre={t("succesTitre")}
        corps={t("succesCorps")}
        email={etat.email}
        emailRich={
          etat.email
            ? t.rich("succesEmail", {
                email: etat.email,
                fort: (m) => <strong>{m}</strong>,
              })
            : null
        }
        libelleBouton={t("seConnecter")}
        onContinuer={() => {
          if (etat.urlConnexion) {
            window.location.href = etat.urlConnexion;
          } else {
            router.push(cibleConnexion);
          }
        }}
      />
    );
  } else if (etat.nom === "echec") {
    contenuCarte = (
      <BlocEtatAuth ton="avertissement" icone={<Timer className="size-7" />} titre={t("erreurTitre")}>
        <Alert variant="erreur" className="text-left">
          <CircleX aria-hidden="true" />
          <AlertDescription>
            {etat.message}
            {etat.reference && (
              <span className="mt-2 block text-sm text-neutral-600">
                {t("reference", { reference: etat.reference })}
              </span>
            )}
          </AlertDescription>
        </Alert>
        <div className="flex w-full flex-col items-center gap-3">
          {etat.contenu && (
            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={() => setEtat({ nom: "saisie", contenu: etat.contenu! })}
            >
              {t("reessayer")}
            </Button>
          )}
          <Link
            className="text-sm text-neutral-600 hover:text-primary-600 hover:underline"
            href={`${racine}/connexion`}
          >
            {t("retourConnexion")}
          </Link>
        </div>
      </BlocEtatAuth>
    );
  } else {
    const invitation = etat.contenu.motif === "INVITATION";
    contenuCarte = (
      <>
        <CardHeader className="gap-1.5 border-b border-border bg-neutral-100 px-6 pt-8 pb-6 text-center sm:px-8">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-neutral-900">
            {invitation ? t("invitationTitre") : t("reinitTitre")}
          </h1>
          <p className="text-base leading-relaxed text-neutral-600">
            {invitation
              ? t("invitationAccroche")
              : t.rich("reinitAccroche", {
                  email: etat.contenu.email,
                  fort: (m) => <strong>{m}</strong>,
                })}
          </p>
        </CardHeader>

        <CardContent className="px-6 py-8 sm:px-8">
          <form onSubmit={soumettre} noValidate className="flex flex-col gap-4">
            {etat.erreurSaisie && (
              <Alert variant="erreur" className="text-left">
                <CircleX aria-hidden="true" />
                <AlertDescription>
                  {etat.erreurSaisie}
                  {etat.reference && (
                    <span className="mt-2 block text-sm text-neutral-600">
                      {t("reference", { reference: etat.reference })}
                    </span>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <ChampsMotDePasse
              motDePasse={motDePasse}
              confirmation={confirmation}
              onMotDePasse={setMotDePasse}
              onConfirmation={setConfirmation}
              disabled={enCours}
              regles={regles}
            />

            <div className="flex flex-col items-center gap-3">
              <Button type="submit" size="lg" className="w-full" enCours={enCours} disabled={!complet}>
                {invitation ? t("activer") : t("enregistrer")}
              </Button>

              <Link
                className="text-sm text-neutral-600 hover:text-primary-600 hover:underline"
                href={`${racine}/connexion`}
              >
                {t("retourConnexion")}
              </Link>

              <p className="text-xs text-neutral-500">{t("validite")}</p>
            </div>
          </form>
        </CardContent>
      </>
    );
  }

  if (espace === "administration") {
    return contenuCarte;
  }

  return (
    <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueCourante}>
      <Card className="gap-0 overflow-hidden py-0 shadow-md">{contenuCarte}</Card>
    </CadreAuthDouble>
  );
}

function BlocCentreSucces({
  titre,
  corps,
  email,
  emailRich,
  libelleBouton,
  onContinuer,
}: {
  titre: string;
  corps: string;
  email: string;
  emailRich: React.ReactNode;
  libelleBouton: string;
  onContinuer: () => void;
}) {
  return (
    <BlocEtatAuth ton="succes" icone={<CheckCircle2 className="size-7" />} titre={titre}>
      <p>{corps}</p>
      {email && emailRich && (
        <Alert variant="succes" className="w-full text-left">
          <CheckCircle2 aria-hidden="true" />
          <AlertDescription>{emailRich}</AlertDescription>
        </Alert>
      )}
      <Button type="button" size="lg" className="w-full" onClick={onContinuer}>
        {libelleBouton}
      </Button>
    </BlocEtatAuth>
  );
}
