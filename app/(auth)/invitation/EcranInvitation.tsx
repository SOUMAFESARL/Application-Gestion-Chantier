"use client";

import { CircleCheck, LoaderCircle, RefreshCw, Timer, TriangleAlert } from "lucide-react";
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
import { ecrireProfilLocal, obtenirProfilMoi } from "@/features/auth/api";
import { useReglesMotDePasse } from "@/features/auth/reglesMotDePasse";
import {
  accepterInvitation,
  verifierInvitation,
  type ContenuInvitation,
} from "@/features/invitations/api";
import {
  ecrireJetonAcces,
  ecrireJetonRenouvellement,
  ErreurApi,
} from "@/lib/api";
import { validerRedirectionInterne } from "@/lib/auth/redirection";
import { appliquerCouleurPrimaire } from "@/styles/couleurs";

type Etat =
  | { nom: "verification" }
  | { nom: "erreur_reseau"; message: string; reference: string | null }
  | { nom: "saisie"; contenu: ContenuInvitation }
  | { nom: "expire" }
  | { nom: "succes"; destination: string; marque: MarqueEntrepriseAuth | null };

function marqueDepuisInvitation(contenu?: ContenuInvitation | null): MarqueEntrepriseAuth | null {
  if (!contenu) return null;
  const nom = contenu.entreprise_nom_commercial || contenu.entreprise_nom || contenu.entreprise;
  if (!nom && !contenu.entreprise_logo && !contenu.couleur_primaire) return null;
  return {
    nom: contenu.entreprise_nom || contenu.entreprise,
    nomCommercial: contenu.entreprise_nom_commercial,
    logo: contenu.entreprise_logo || contenu.entreprise_logo_1x || null,
    couleurPrimaire: contenu.couleur_primaire,
  };
}

export function EcranInvitation() {
  const t = useTranslations("invitation");
  const router = useRouter();

  const [etat, setEtat] = useState<Etat>({ nom: "verification" });
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreurSaisie, setErreurSaisie] = useState<string | null>(null);
  const [tentativeVerification, setTentativeVerification] = useState(0);

  const jeton = useRef<string>("");
  const redirection = useRef<string>("/tableau-de-bord");

  const { regles, complet } = useReglesMotDePasse(motDePasse, confirmation);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const valeur = jeton.current || fragment.get("jeton") || query.get("jeton") || "";
    const cible = fragment.get("next") || query.get("next") || fragment.get("redirection") || query.get("redirection") || "";
    jeton.current = valeur;
    redirection.current = validerRedirectionInterne(cible, "/tableau-de-bord");

    if (window.location.hash || window.location.search.includes("jeton=")) {
      window.history.replaceState(null, "", window.location.pathname);
    }

    let vivant = true;

    const verification = valeur
      ? verifierInvitation(valeur)
      : Promise.reject(new ErreurApi("jeton_absent", "", 400));

    verification
      .then((contenu) => {
        if (!vivant) return;
        if (contenu.couleur_primaire) {
          appliquerCouleurPrimaire(contenu.couleur_primaire);
        }
        setEtat({ nom: "saisie", contenu });
      })
      .catch((cause) => {
        if (!vivant) return;
        const erreur = cause instanceof ErreurApi ? cause : null;
        if (erreur && (erreur.statut === 0 || erreur.statut >= 500)) {
          setEtat({
            nom: "erreur_reseau",
            message: erreur.message || t("erreurTitre"),
            reference: erreur.traceId ?? null,
          });
          return;
        }
        setEtat({ nom: "expire" });
      });

    return () => {
      vivant = false;
    };
  }, [t, tentativeVerification]);

  useEffect(() => {
    return () => {
      appliquerCouleurPrimaire(null);
    };
  }, []);

  const marqueCourante: MarqueEntrepriseAuth | null =
    etat.nom === "saisie"
      ? marqueDepuisInvitation(etat.contenu)
      : etat.nom === "succes"
        ? etat.marque
        : null;

  const panneau = (
    <PanneauMarqueDegrade marqueEntreprise={marqueCourante}>
      {etat.nom === "saisie"
        ? t.rich("panneauBienvenue", {
            entreprise:
              etat.contenu.entreprise_nom_commercial ||
              etat.contenu.entreprise_nom ||
              etat.contenu.entreprise,
            fort: (morceaux) => <strong>{morceaux}</strong>,
          })
        : t("panneauBienvenueDefaut")}
    </PanneauMarqueDegrade>
  );

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!complet || enCours) return;

    setEnCours(true);
    setErreurSaisie(null);

    const marqueActuelle = etat.nom === "saisie" ? marqueDepuisInvitation(etat.contenu) : null;

    try {
      const reponse = await accepterInvitation({
        jeton: jeton.current,
        mot_de_passe: motDePasse,
      });
      if (reponse.access && reponse.refresh) {
        ecrireJetonAcces(reponse.access);
        ecrireJetonRenouvellement(reponse.refresh);
        if (reponse.utilisateur) {
          ecrireProfilLocal({
            id: reponse.utilisateur.id,
            email: reponse.utilisateur.email,
            nom: reponse.utilisateur.nom,
            prenom: reponse.utilisateur.prenom,
            role_global: reponse.utilisateur.role_global,
            is_dg: reponse.utilisateur.is_dg,
            is_owner: reponse.utilisateur.is_owner,
            langue: reponse.utilisateur.langue || "fr",
          });
        } else {
          try {
            await obtenirProfilMoi();
          } catch {
            // Tolérance : l'espace entreprise rechargera le profil si besoin.
          }
        }
        router.replace(redirection.current);
        return;
      }
      setEtat({ nom: "succes", destination: redirection.current, marque: marqueActuelle });
    } catch (cause) {
      const erreur = cause as ErreurApi;
      if (erreur.code === "jeton_expire") {
        setEtat({ nom: "expire" });
      } else {
        setErreurSaisie(erreur.message || t("erreurTitre"));
      }
    } finally {
      setEnCours(false);
    }
  }

  if (etat.nom === "verification") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueCourante}>
        <Card className="overflow-hidden shadow-md">
          <CardContent
            className="flex flex-col items-center gap-3 px-6 py-16 text-center sm:px-8"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle className="size-8 animate-spin text-primary-500" aria-hidden="true" />
            <p className="text-base text-neutral-600">{t("chargement")}</p>
          </CardContent>
        </Card>
      </CadreAuthDouble>
    );
  }

  if (etat.nom === "erreur_reseau") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueCourante}>
        <Card className="overflow-hidden shadow-md">
          <BlocEtatAuth ton="avertissement" icone={<RefreshCw className="size-7" />} titre={t("erreurTitre")}>
            <Alert variant="erreur" className="text-left">
              <TriangleAlert aria-hidden="true" />
              <AlertDescription>{etat.message}</AlertDescription>
            </Alert>
            <div className="flex w-full flex-col items-center gap-3">
              <Button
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
              <Link href="/connexion" className="text-sm text-neutral-600 hover:text-neutral-800 hover:underline">
                {t("retourConnexion")}
              </Link>
            </div>
          </BlocEtatAuth>
        </Card>
      </CadreAuthDouble>
    );
  }

  if (etat.nom === "expire") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueCourante}>
        <Card className="overflow-hidden shadow-md">
          <BlocEtatAuth ton="avertissement" icone={<Timer className="size-7" />} titre={t("expireTitre")}>
            <p>{t("expireAccroche")}</p>
            <Button size="lg" className="w-full" onClick={() => router.push("/connexion")}>
              {t("expireAction")}
            </Button>
          </BlocEtatAuth>
        </Card>
      </CadreAuthDouble>
    );
  }

  if (etat.nom === "succes") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueCourante}>
        <Card className="overflow-hidden shadow-md">
          <BlocEtatAuth ton="succes" icone={<CircleCheck className="size-7" />} titre={t("succesTitre")}>
            <p>{t("succesAccroche")}</p>
            <Button size="lg" className="w-full" onClick={() => router.push("/connexion")}>
              {t("seConnecter")}
            </Button>
          </BlocEtatAuth>
        </Card>
      </CadreAuthDouble>
    );
  }

  const contenu = etat.contenu;
  const nomEntreprise =
    contenu.entreprise_nom_commercial || contenu.entreprise_nom || contenu.entreprise;

  return (
    <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueCourante}>
      <Card className="gap-0 overflow-hidden py-0 shadow-md">
        <CardHeader className="gap-1.5 border-b border-border bg-neutral-100 px-6 pt-8 pb-6 text-center sm:px-8">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-neutral-900 sm:text-3xl">
            {contenu.nom
              ? t("titrePersonnalise", { nom: contenu.nom, entreprise: nomEntreprise })
              : t("titre", { entreprise: nomEntreprise })}
          </h1>
          <p className="text-base leading-relaxed text-neutral-600">
            {t.rich("accroche", {
              role: contenu.role_libelle,
              fort: (morceaux) => <strong className="font-semibold text-neutral-800">{morceaux}</strong>,
            })}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 px-6 pt-8 pb-8 sm:px-8">
          <div className="flex flex-col gap-0.5 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3">
            <span className="text-xs font-medium text-primary-700">{t("champEmail")}</span>
            <span className="text-sm font-semibold break-all text-neutral-900">{contenu.email}</span>
          </div>

          {erreurSaisie && (
            <Alert variant="erreur">
              <TriangleAlert />
              <AlertDescription>{erreurSaisie}</AlertDescription>
            </Alert>
          )}

          <form
            className="flex flex-col gap-5"
            style={{ "--input-height": "44px" } as React.CSSProperties}
            onSubmit={soumettre}
            noValidate
          >
            <ChampsMotDePasse
              motDePasse={motDePasse}
              confirmation={confirmation}
              regles={regles}
              onMotDePasse={setMotDePasse}
              onConfirmation={setConfirmation}
              disabled={enCours}
            />

            <div className="flex flex-col items-center gap-3">
              <Button
                type="submit"
                size="lg"
                className="w-full text-base font-semibold"
                aria-busy={enCours}
                disabled={!complet || enCours}
              >
                {enCours && <LoaderCircle className="animate-spin" />}
                {t("boutonActiver")}
              </Button>
              <Link href="/connexion" className="text-sm text-neutral-600 hover:text-neutral-800 hover:underline">
                {t("retourConnexion")}
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </CadreAuthDouble>
  );
}
