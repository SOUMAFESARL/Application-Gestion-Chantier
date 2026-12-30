"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routeAccueil, routeAutorisee, useDroits } from "@/features/habilitations";
import { lireProjet } from "@/features/projets/adaptateur";
import { cleProjet } from "@/features/projets/cles";

/**
 * Fil d'Ariane de la topbar — modèle demandé : flèche de retour, puis
 * seulement les deux derniers niveaux (« page n-1 / page n »), pas la chaîne
 * complète depuis la racine. Sur `/tableau-de-bord` lui-même, il n'y a pas
 * de « n-1 » : la flèche disparaît et seul le libellé courant reste.
 *
 * Les libellés viennent de `tableauDeBord.navigation.*` — les mêmes clés
 * que la sidebar (`LayoutApp`), pour ne pas nommer deux fois le même écran.
 * Un projet (`/projets/[id]`) se nomme par son nom, lu dans le même cache
 * React Query que sa fiche — pas de seconde requête. Tout autre segment sans
 * clé connue se replie sur une version lisible du segment brut.
 */
const CARTE_SEGMENTS: Record<string, string> = {
  "/tableau-de-bord": "accueil",
  "/abonnement": "abonnement",
  "/abonnement/tarifs": "tarifs",
  "/abonnement/historique": "historique",
  "/projets": "projets",
  "/projets/main-oeuvre": "projetsMainOeuvre",
  "/projets/alertes": "projetsAlertes",
  "/rapports": "chantier",
  "/rapports/synthese": "chantierSynthese",
  "/rapports/saisie": "chantierSaisie",
  "/planning": "planning",
  "/finance": "finance",
  "/achats": "achats",
  "/stocks": "stocks",
  "/rh": "rh",
  "/equipements": "equipements",
  "/qhse": "qhse",
  "/contrats": "contrats",
  "/documents": "documents",
  "/tiers": "tiers",
  "/notifications": "notifications",
  "/profil": "monProfil",
  "/parametres": "parametres",
  "/parametres/collaborateurs": "collaborateurs",
  "/parametres/roles": "roles",
  "/parametres/listes": "listes",
  "/parametres/listes/modeles": "listesModeles",
  "/parametres/listes/modes-execution": "listesModesExecution",
  "/parametres/listes/types-projet": "listesTypesProjet",
  "/parametres/listes/fonctions-equipe": "listesFonctionsEquipe",
  "/parametres/listes/categories-engins": "listesCategoriesEngins",
  "/parametres/listes/familles-articles": "listesFamillesArticles",
  "/parametres/listes/corps-etat": "listesCorpsEtat",
  "/parametres/listes/categories-photos": "listesCategoriesPhotos",
  "/parametres/configuration": "configuration",
  "/parametres/calendrier": "calendrier",
  "/parametres/alertes": "alertes",
  "/parametres/documents": "configuration",
};

/** Les onglets de la fiche d'un projet, par suffixe de chemin. */
const ONGLETS_FIL: Record<string, string> = {
  "/decoupage": "projetDecoupage",
  "/avancement": "projetAvancement",
  "/equipes": "projetEquipes",
  "/calendrier": "projetCalendrier",
  "/avenants": "projetAvenants",
  "/configuration": "projetConfiguration",
  "/planning": "planning",
  "/fiche": "projetFiche",
  "/documents": "documents",
};

/**
 * Entrées principales des modules (dont celles portées sous `/projets/*`) :
 * elles s'affichent sans flèche retour ni lien parent vers « Tableau de bord » ou « Chantiers ».
 * Seules les sous-pages (fiche chantier, sous-écrans Paramètres, détail…) gardent un « n-1 ».
 */
const RACINES_MODULES_PRINCIPAUX = new Set<string>([
  "/tableau-de-bord",
  "/projets",
  "/projets/alertes",
  "/projets/main-oeuvre",
  "/rapports",
  "/planning",
  "/documents",
  "/stocks",
  "/equipements",
  "/tiers",
  "/parametres",
  "/abonnement",
  "/profil",
  "/notifications",
  "/finance",
  "/achats",
  "/contrats",
  "/qhse",
  "/rh",
]);

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * L'identifiant du projet de `/projets/[id]/…` ou de `/rapports/saisie/[projetId]`, s'il y en a un
 * — ce segment se nomme par le nom du projet, jamais par son UUID.
 */
function projetDuChemin(segments: string[]): string | undefined {
  if (segments[0] === "rapports" && segments[1] === "saisie") return segments[2];
  if (segments[0] !== "projets" || !segments[1]) return undefined;
  return CARTE_SEGMENTS[`/projets/${segments[1]}`] ? undefined : segments[1];
}

/** Le chemin du segment qui porte l'identifiant du projet (`/projets/[id]` ou `/rapports/saisie/[id]`). */
function cheminDuProjet(segments: string[], projetId: string): string {
  return segments[0] === "rapports" ? `/rapports/saisie/${projetId}` : `/projets/${projetId}`;
}

function humaniser(segment: string): string {
  const propre = decodeURIComponent(segment).replace(/[-_]+/g, " ").trim();
  return propre.charAt(0).toUpperCase() + propre.slice(1);
}

export function FilAriane() {
  const pathname = usePathname();
  const t = useTranslations("tableauDeBord.navigation");
  const { droits } = useDroits();

  const segments = pathname.split("/").filter(Boolean);
  const projetId = projetDuChemin(segments);
  const projet = useQuery({
    queryKey: cleProjet(projetId ?? ""),
    queryFn: () => lireProjet(projetId ?? ""),
    enabled: projetId !== undefined,
  });

  function formaterSegmentRepli(segmentBrut: string): string {
    if (REGEX_UUID.test(segmentBrut)) return t("detail");
    return humaniser(segmentBrut);
  }

  function libelle(chemin: string, segmentBrut: string): ReactNode {
    if (projetId !== undefined && chemin === cheminDuProjet(segments, projetId)) {
      if (projet.data) return projet.data.nom;
      return projet.isError ? formaterSegmentRepli(segmentBrut) : <Skeleton className="h-4 w-32" />;
    }
    // Les onglets de la fiche projet (`/projets/[id]/decoupage`…) se nomment comme leur onglet.
    const onglet =
      projetId !== undefined && segments[0] === "projets"
        ? ONGLETS_FIL[chemin.replace(`/projets/${projetId}`, "")]
        : undefined;
    if (onglet) return t(onglet);
    // Un rapport journalier (`/rapports/[id]`) se nomme par son type, pas par son identifiant.
    const cle = CARTE_SEGMENTS[chemin] ?? (/^\/rapports\/(rap|abs)-/.test(chemin) ? "chantierRapport" : undefined);
    return cle ? t(cle) : formaterSegmentRepli(segmentBrut);
  }

  const cheminCourant = "/" + segments.join("/");
  const courant = { chemin: cheminCourant, texte: libelle(cheminCourant, segments[segments.length - 1] ?? "") };

  // Entrées principales des modules : aucun « n-1 » ni flèche retour vers le tableau de bord.
  if (segments.length === 0 || RACINES_MODULES_PRINCIPAUX.has(cheminCourant)) {
    return (
      <Breadcrumb className="min-w-0">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage className="block max-w-xs truncate font-medium">
              {courant.texte}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  const cheminParent =
    segments.length > 1 ? "/" + segments.slice(0, -1).join("/") : routeAccueil(droits);
  // Avant le chargement des droits, ne pas rabattre une route imbriquee vers « Mon profil ».
  const parentAutorise = !droits ? segments.length > 1 : routeAutorisee(droits, cheminParent);

  // Une entrée Paramètres accessible depuis le menu (ex. Calendrier, Listes) sans accès
  // au hub `/parametres` reste une page racine : ne pas afficher « Chantiers > Calendrier ».
  if (segments.length === 2 && segments[0] === "parametres" && droits && !parentAutorise) {
    return (
      <Breadcrumb className="min-w-0">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage className="block max-w-xs truncate font-medium">
              {courant.texte}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }

  const cibleRetour = parentAutorise ? cheminParent : routeAccueil(droits);
  const parent = {
    chemin: cibleRetour,
    texte: libelle(
      parentAutorise ? cheminParent : cibleRetour,
      parentAutorise
        ? (segments[segments.length - 2] ?? "tableau-de-bord")
        : cibleRetour.split("/").filter(Boolean).pop() ?? "tableau-de-bord",
    ),
  };

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Button variant="ghost" size="icon-sm" className="shrink-0" asChild>
        <Link href={parent.chemin} aria-label={t("retour")}>
          <ArrowLeft />
        </Link>
      </Button>
      <Link
        href={parent.chemin}
        className="truncate text-sm font-medium text-muted-foreground hover:text-foreground min-[1020px]:hidden"
      >
        {parent.texte}
      </Link>
      <Breadcrumb className="hidden min-[1020px]:block">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={parent.chemin} className="block max-w-xs truncate">{parent.texte}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="block max-w-xs truncate">{courant.texte}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
