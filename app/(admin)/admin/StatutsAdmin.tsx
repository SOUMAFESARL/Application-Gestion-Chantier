"use client";

import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  FlaskConical,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { IconeStatutTableau, type VarianteBadge } from "@/components/ui";
import type {
  StatutAbonnement,
  StatutClient,
  StatutCompteAdministrateur,
  StatutModule,
} from "@/features/administration";

interface ConfigStatut {
  icone: LucideIcon;
  ton: VarianteBadge;
}

const CONFIG_STATUT_CLIENT: Record<StatutClient, ConfigStatut> = {
  EN_ATTENTE: { icone: Clock, ton: "neutre" },
  ESSAI: { icone: FlaskConical, ton: "information" },
  ACTIF: { icone: CircleCheck, ton: "succes" },
  SUSPENDU: { icone: Ban, ton: "erreur" },
  RESILIE: { icone: CircleX, ton: "neutre" },
};

const CONFIG_STATUT_ABONNEMENT: Record<StatutAbonnement, ConfigStatut> = {
  ESSAI: { icone: FlaskConical, ton: "information" },
  ACTIF: { icone: CircleCheck, ton: "succes" },
  IMPAYE: { icone: CircleAlert, ton: "erreur" },
  SUSPENDU: { icone: Ban, ton: "erreur" },
  RESILIE: { icone: CircleX, ton: "neutre" },
};

const CONFIG_STATUT_COMPTE: Record<StatutCompteAdministrateur, ConfigStatut> = {
  ACTIF: { icone: CircleCheck, ton: "succes" },
  SUSPENDU: { icone: Ban, ton: "erreur" },
};

const CONFIG_STATUT_MODULE: Record<StatutModule, ConfigStatut> = {
  ACTIF: { icone: CircleCheck, ton: "succes" },
  INACTIF: { icone: CircleDashed, ton: "neutre" },
};

export function IconeStatutClient({ statut }: { statut: StatutClient }) {
  const t = useTranslations("administration");
  const cfg = CONFIG_STATUT_CLIENT[statut];
  return <IconeStatutTableau icone={cfg.icone} ton={cfg.ton} libelle={t(`statutClient.${statut}`)} />;
}

export function IconeStatutAbonnement({ statut }: { statut: StatutAbonnement }) {
  const t = useTranslations("administration");
  const cfg = CONFIG_STATUT_ABONNEMENT[statut];
  return (
    <IconeStatutTableau icone={cfg.icone} ton={cfg.ton} libelle={t(`statutAbonnement.${statut}`)} />
  );
}

export function IconeStatutCompteAdmin({ statut }: { statut: StatutCompteAdministrateur }) {
  const t = useTranslations("administration");
  const cfg = CONFIG_STATUT_COMPTE[statut];
  return (
    <IconeStatutTableau
      icone={cfg.icone}
      ton={cfg.ton}
      libelle={t(`parametres.comptes.statut.${statut}`)}
    />
  );
}

export function IconeStatutModuleAdmin({ statut }: { statut: StatutModule }) {
  const t = useTranslations("administration");
  const cfg = CONFIG_STATUT_MODULE[statut];
  return (
    <IconeStatutTableau
      icone={cfg.icone}
      ton={cfg.ton}
      libelle={t(`parametres.modules.statut.${statut}`)}
    />
  );
}
