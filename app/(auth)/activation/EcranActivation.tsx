"use client";

import {
  CircleCheck,
  Info,
  LoaderCircle,
  RefreshCw,
  Timer,
  TriangleAlert,
} from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ecrireProfilLocal, obtenirProfilMoi } from "@/features/auth/api";
import { useReglesMotDePasse } from "@/features/auth/reglesMotDePasse";
import {
  activer,
  verifierJeton,
  type ContenuJeton,
} from "@/features/inscription/api";
import {
  ecrireJetonAcces,
  ecrireJetonRenouvellement,
  ErreurApi,
} from "@/lib/api";

type Etat =
  | { nom: "verification" }
  | { nom: "erreur_reseau"; message: string; reference: string | null }
  | { nom: "saisie"; contenu: ContenuJeton }
  | { nom: "incomplet" }
  | { nom: "expire" }
  | { nom: "deja_actif" }
  | { nom: "pret" };

export function EcranActivation() {
  const t = useTranslations("activation");
  const router = useRouter();

  const [etat, setEtat] = useState<Etat>({ nom: "verification" });
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreurSaisie, setErreurSaisie] = useState<{
    message: string;
    reference: string | null;
  } | null>(null);
  const [tentativeVerification, setTentativeVerification] = useState(0);

  const { regles, complet: motDePasseValide } = useReglesMotDePasse(
    motDePasse,
    confirmation,
  );
  const complet = motDePasseValide && nom.trim().length > 0;

  const jeton = useRef<string>("");

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const valeur = jeton.current || fragment.get("jeton") || query.get("jeton") || "";
    jeton.current = valeur;

    if (window.location.hash || window.location.search.includes("jeton=")) {
      window.history.replaceState(null, "", window.location.pathname);
    }

    let vivant = true;

    const verification = valeur
      ? verifierJeton(valeur)
      : Promise.reject(new ErreurApi("fragment_absent", "", 400));

    verification
      .then((contenu) => {
        if (vivant) setEtat({ nom: "saisie", contenu });
      })
      .catch((cause) => {
        if (!vivant) return;
        const erreur = cause instanceof ErreurApi ? cause : null;
        if (erreur?.code === "fragment_absent") {
          setEtat({ nom: "incomplet" });
          return;
        }
        if (erreur?.code === "inscription_deja_activee") {
          setEtat({ nom: "deja_actif" });
          return;
        }
        if (erreur && (erreur.statut === 0 || erreur.statut >= 500)) {
          setEtat({
            nom: "erreur_reseau",
            message: erreur.message,
            reference: erreur.traceId ?? null,
          });
          return;
        }
        setEtat({ nom: "expire" });
      });

    return () => {
      vivant = false;
    };
  }, [tentativeVerification]);

  const marqueEntreprise: MarqueEntrepriseAuth | null =
    etat.nom === "saisie" ? { nom: etat.contenu.raison_sociale } : null;

  const panneau = (
    <PanneauMarqueDegrade marqueEntreprise={marqueEntreprise}>
      {etat.nom === "saisie"
        ? t.rich("panneauBienvenue", {
            entreprise: etat.contenu.raison_sociale,
            fort: (morceaux) => <strong>{morceaux}</strong>,
          })
        : t("panneauBienvenueDefaut")}
    </PanneauMarqueDegrade>
  );

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    if (!complet || enCours) return;

    setEnCours(true);
    setErreurSaisie(null);
    try {
      const accuse = await activer({
        jeton: jeton.current,
        nom: nom.trim(),
        prenom: prenom.trim(),
        mot_de_passe: motDePasse,
      });

      if (accuse.access && accuse.refresh) {
        ecrireJetonAcces(accuse.access);
        ecrireJetonRenouvellement(accuse.refresh);
        if (accuse.utilisateur) {
          ecrireProfilLocal({
            id: accuse.utilisateur.id,
            email: accuse.utilisateur.email,
            nom: accuse.utilisateur.nom,
            prenom: accuse.utilisateur.prenom,
            role_global: accuse.utilisateur.role_global,
            is_dg: accuse.utilisateur.is_dg,
            is_owner: accuse.utilisateur.is_owner,
            langue: accuse.utilisateur.langue || "fr",
          });
        } else {
          try {
            await obtenirProfilMoi();
          } catch {
            // Tolérance : le layout entreprise rechargera le profil complet.
          }
        }
        router.replace("/tableau-de-bord");
        return;
      }

      setEtat({ nom: "pret" });
    } catch (cause) {
      const erreur = cause as ErreurApi;
      if (erreur.code === "jeton_expire") {
        setEtat({ nom: "expire" });
      } else if (erreur.code === "inscription_deja_activee") {
        setEtat({ nom: "deja_actif" });
      } else {
        setErreurSaisie({
          message: erreur.message || t("echecAlerte"),
          reference: erreur.traceId ?? null,
        });
      }
    } finally {
      setEnCours(false);
    }
  }

  if (etat.nom === "verification") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueEntreprise}>
        <Card className="overflow-hidden shadow-md">
          <CardContent
            className="flex flex-col items-center gap-3 px-6 py-16 text-center sm:px-8"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle className="size-8 animate-spin text-primary-500" aria-hidden="true" />
            <p className="text-base text-neutral-600">{t("verification")}</p>
          </CardContent>
        </Card>
      </CadreAuthDouble>
    );
  }

  if (etat.nom === "erreur_reseau") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueEntreprise}>
        <Card className="overflow-hidden shadow-md">
          <BlocEtatAuth ton="avertissement" icone={<RefreshCw className="size-7" />} titre={t("echecTitre")}>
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

  if (etat.nom === "incomplet") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueEntreprise}>
        <Card className="overflow-hidden shadow-md">
          <BlocEtatAuth ton="avertissement" icone={<TriangleAlert className="size-7" />} titre={t("incompletTitre")}>
            <p>{t("incompletAccroche")}</p>
            <Alert variant="avertissement" className="text-left">
              <TriangleAlert />
              <AlertDescription>
                {t.rich("incompletAide", { fort: (morceaux) => <strong>{morceaux}</strong> })}
              </AlertDescription>
            </Alert>
            <div className="flex w-full flex-col items-center gap-3">
              <Button size="lg" className="w-full" onClick={() => router.push("/inscription")}>
                {t("recommencer")}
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
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueEntreprise}>
        <Card className="overflow-hidden shadow-md">
          <BlocEtatAuth ton="avertissement" icone={<Timer className="size-7" />} titre={t("expireTitre")}>
            <p>
              {t.rich("expireAccroche", { fort: (morceaux) => <strong>{morceaux}</strong> })}
            </p>
            <Alert variant="avertissement" className="text-left">
              <TriangleAlert />
              <AlertDescription>
                {t.rich("expireRien", { fort: (morceaux) => <strong>{morceaux}</strong> })}
              </AlertDescription>
            </Alert>
            <div className="flex w-full flex-col items-center gap-3">
              <Button size="lg" className="w-full" onClick={() => router.push("/inscription")}>
                {t("recommencer")}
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

  if (etat.nom === "deja_actif") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueEntreprise}>
        <Card className="overflow-hidden shadow-md">
          <BlocEtatAuth ton="primaire" icone={<Info className="size-7" />} titre={t("dejaActifTitre")}>
            <p>{t("dejaActifMessage")}</p>
            <Button size="lg" className="w-full" onClick={() => router.push("/connexion")}>
              {t("pretAction")}
            </Button>
          </BlocEtatAuth>
        </Card>
      </CadreAuthDouble>
    );
  }

  if (etat.nom === "pret") {
    return (
      <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueEntreprise}>
        <Card className="overflow-hidden shadow-md">
          <BlocEtatAuth ton="succes" icone={<CircleCheck className="size-7" />} titre={t("pretTitre")}>
            <p>{t("pretAccroche")}</p>
            <Button size="lg" className="w-full" onClick={() => router.push("/connexion")}>
              {t("pretAction")}
            </Button>
          </BlocEtatAuth>
        </Card>
      </CadreAuthDouble>
    );
  }

  return (
    <CadreAuthDouble panneau={panneau} marqueEntreprise={marqueEntreprise}>
      <Card className="gap-0 overflow-hidden py-0 shadow-md">
        <CardHeader className="gap-1.5 border-b border-border bg-neutral-100 px-6 pt-8 pb-6 text-center sm:px-8">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-neutral-900 sm:text-3xl">
            {t("activerTitre")}
          </h1>
          <p className="text-base leading-relaxed text-neutral-600">
            {t.rich("activerAccroche", {
              entreprise: etat.contenu.raison_sociale,
              fort: (morceaux) => <strong className="font-semibold text-neutral-800">{morceaux}</strong>,
            })}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 px-6 pt-8 pb-8 sm:px-8">
          <div className="flex flex-col gap-0.5 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3">
            <span className="text-xs font-medium text-primary-700">{t("compteAdministrateur")}</span>
            <span className="text-sm font-semibold break-all text-neutral-900">{etat.contenu.email}</span>
          </div>

          {erreurSaisie && (
            <Alert variant="erreur" className="text-left">
              <TriangleAlert aria-hidden="true" />
              <AlertDescription>
                {erreurSaisie.message}
                {erreurSaisie.reference && (
                  <span className="mt-1.5 block font-mono text-xs text-neutral-600">
                    {t("reference", { reference: erreurSaisie.reference })}
                  </span>
                )}
              </AlertDescription>
            </Alert>
          )}

          <form
            className="flex flex-col gap-5"
            style={{ "--input-height": "44px" } as React.CSSProperties}
            onSubmit={soumettre}
            noValidate
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="nom">{t("champNom")}</Label>
                <Input
                  id="nom"
                  required
                  autoComplete="family-name"
                  value={nom}
                  disabled={enCours}
                  onChange={(e) => setNom(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prenom">{t("champPrenom")}</Label>
                <Input
                  id="prenom"
                  autoComplete="given-name"
                  value={prenom}
                  disabled={enCours}
                  onChange={(e) => setPrenom(e.target.value)}
                />
              </div>
            </div>

            <ChampsMotDePasse
              motDePasse={motDePasse}
              confirmation={confirmation}
              onMotDePasse={setMotDePasse}
              onConfirmation={setConfirmation}
              disabled={enCours}
              regles={regles}
            />

            <Button
              type="submit"
              size="lg"
              className="w-full text-base font-semibold"
              aria-busy={enCours}
              disabled={!complet || enCours}
            >
              {enCours && <LoaderCircle className="animate-spin" />}
              {t("activerAction")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </CadreAuthDouble>
  );
}
