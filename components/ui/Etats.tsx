import { Inbox, RotateCw, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "./button";
import { Skeleton } from "./skeleton";
import { MarqueurChargementPage } from "./spinner-chargement-page";

/**
 * Les états d'écran — convention transverse.
 *
 * Tout écran qui charge des données a **quatre** états, pas un :
 * chargement, vide, erreur, données. Les trois premiers sont ici, pour
 * qu'ils se ressemblent partout et que personne n'ait à les réinventer.
 *
 * L'oubli classique est l'état vide : un tableau sans lignes affiche un
 * cadre blanc, et l'utilisateur ne sait pas s'il attend, s'il n'a rien,
 * ou si l'application est cassée.
 */

/** Le cadre commun aux trois etats : centre, aere, jamais aligne a gauche. */
const CADRE = "flex flex-col items-center justify-center gap-2 px-6 py-12 text-center";

/** 42ch : au-dela, l'oeil perd la ligne sur un texte centre. */
const MESSAGE = "max-w-[42ch] text-sm text-neutral-600";

const TITRE = "text-base font-semibold text-neutral-900";

// ---------------------------------------------------------------------------

interface PropsChargement {
  /** Charte §8.3 : au-delà de 2 s, un texte explicite accompagne l'attente. */
  message?: string;
}

export function EtatChargement({ message }: PropsChargement) {
  const t = useTranslations("etats");

  return (
    <div
      className="flex w-full flex-col gap-4 py-2"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <MarqueurChargementPage />
      <Skeleton className="h-9 w-64 max-w-full" />
      <Skeleton className="h-12 w-full rounded-cadre" />
      <Skeleton className="h-64 w-full rounded-cadre" />
      {message ? (
        <p className="text-center text-sm text-neutral-600">{message}</p>
      ) : (
        <span className="sr-only">{t("chargement")}</span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface PropsVide {
  titre: string;
  /** Ce que l'utilisateur peut faire. Un écran vide sans issue est un cul-de-sac. */
  description?: string;
  action?: ReactNode;
  icone?: ReactNode;
}

export function EtatVide({ titre, description, action, icone }: PropsVide) {
  return (
    <div className={CADRE}>
      <span className="text-neutral-400" aria-hidden="true">
        {icone ?? <Inbox size={40} strokeWidth={1.5} />}
      </span>
      <p className={TITRE}>{titre}</p>
      {description && <p className={MESSAGE}>{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface PropsErreur {
  /**
   * Message destiné à l'utilisateur — celui de l'API.
   * Socle §5.2 : jamais de code HTTP ni de trace technique à l'écran.
   */
  message?: string;
  onReessayer?: () => void;
  /** Repris du `trace_id` de l'API, à communiquer au support. */
  reference?: string | null;
}

export function EtatErreur({ message, onReessayer, reference }: PropsErreur) {
  const t = useTranslations("etats");

  return (
    <div className={CADRE} role="alert">
      <span className="text-erreur" aria-hidden="true">
        <WifiOff size={40} strokeWidth={1.5} />
      </span>
      <p className={TITRE}>{t("erreurTitre")}</p>
      <p className={MESSAGE}>{message ?? t("erreurMessage")}</p>
      {onReessayer && (
        <div className="mt-3">
          <Button type="button" size="lg" onClick={onReessayer}>
            <RotateCw aria-hidden="true" />
            {t("reessayer")}
          </Button>
        </div>
      )}
      {reference && (
        <p className="mt-3 text-xs text-neutral-500">
          {t("reference")} <code className="font-mono">{reference}</code>
        </p>
      )}
    </div>
  );
}
