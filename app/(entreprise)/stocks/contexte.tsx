"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import type { Droits } from "@/features/habilitations/types";
import type { Projet } from "@/features/projets/types";
import {
  AUCUN_GESTE,
  gestesCumules,
  gestesStock,
  indexer,
  type ArticleCatalogue,
  type DonneesStock,
  type GestesStock,
  type OngletStock,
  type TypeTacheStock,
} from "@/features/stocks";
import { CLE_STOCK } from "@/features/stocks/cles";
import { ErreurApi } from "@/lib/api";
import { formaterQuantite } from "@/lib/format";

export interface Intention {
  onglet: OngletStock;
  type: TypeTacheStock;
  cibleId: string;
}

interface ValeurContexteStock {
  donnees: DonneesStock;
  projets: Projet[];
  tousProjets: Projet[];
  droits: Droits | null;
  gestes: GestesStock;
  gestesDe: (projetId: string) => GestesStock;
  voirMontants: boolean;
  article: (id: string) => ArticleCatalogue | undefined;
  libelleArticle: (id: string) => string;
  libelleProjet: (projetId: string) => string;
  quantite: (valeur: number, articleId: string) => string;
  actualiser: () => Promise<void>;
  signalerEchec: (erreur: unknown) => void;
  ouvrir: (intention: Intention) => void;
}

const Contexte = createContext<ValeurContexteStock | null>(null);

export function FournisseurStock({
  donnees,
  projets,
  tousProjets,
  droits,
  ouvrir,
  children,
}: {
  donnees: DonneesStock;
  projets: Projet[];
  tousProjets: Projet[];
  droits: Droits | null;
  ouvrir: (intention: Intention) => void;
  children: ReactNode;
}) {
  const t = useTranslations("stocks");
  const clientRequetes = useQueryClient();

  const valeur = useMemo<ValeurContexteStock>(() => {
    const articles = indexer(donnees.articles);
    const projetsParId = indexer(tousProjets);
    const gestesParProjet = new Map(tousProjets.map((p) => [p.id, gestesStock(droits, p)]));
    const gestes = gestesCumules(droits, projets);
    return {
      donnees,
      projets,
      tousProjets,
      droits,
      gestes,
      gestesDe: (projetId) => gestesParProjet.get(projetId) ?? AUCUN_GESTE,
      voirMontants: donnees.peutVoirMontants && gestes.voirMontants,
      article: (id) => articles.get(id),
      libelleArticle: (id) => articles.get(id)?.designation ?? t("articleInconnu"),
      libelleProjet: (projetId) =>
        projetsParId.get(projetId)?.nom ??
        donnees.soldes.find((s) => s.projetId === projetId)?.projetNom ??
        t("projetInconnu"),
      quantite: (val, articleId) =>
        t("quantiteUnite", {
          quantite: formaterQuantite(val),
          unite: articles.get(articleId)?.unite ?? "",
        }),
      actualiser: async () => {
        await clientRequetes.invalidateQueries({ queryKey: CLE_STOCK });
      },
      signalerEchec: (erreur) =>
        toast.error(
          erreur instanceof ErreurApi && erreur.message
            ? erreur.message
            : t("erreurGenerique"),
        ),
      ouvrir,
    };
  }, [donnees, projets, tousProjets, droits, ouvrir, t, clientRequetes]);

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useStock(): ValeurContexteStock {
  const valeur = useContext(Contexte);
  if (!valeur) throw new Error("useStock hors de FournisseurStock");
  return valeur;
}

export function useEcriture() {
  const { actualiser, signalerEchec } = useStock();
  return useCallback(
    async <T,>(appel: () => Promise<T>, succes: string): Promise<T | null> => {
      try {
        const resultat = await appel();
        toast.success(succes);
        await actualiser();
        return resultat;
      } catch (erreur) {
        signalerEchec(erreur);
        return null;
      }
    },
    [actualiser, signalerEchec],
  );
}
