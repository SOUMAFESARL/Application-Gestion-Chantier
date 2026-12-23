"use client";

import {
  AlertTriangle,
  BellRing,
  Building2,
  CalendarDays,
  Contact,
  CreditCard,
  FileText,
  FolderKanban,
  HardHat,
  ImagePlus,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Package,
  ShieldCheck,
  Truck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { BandeauMarqueEntreprise } from "@/components/layout/BandeauMarqueEntreprise";
import { FilAriane } from "@/components/layout/FilAriane";
import { BadgeEssai } from "@/components/metier/BadgeEssai";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { IncarnationBarreHaut, quitterIncarnation, useDroitsEnVigueur } from "@/dev/Incarnation";
import { lireAbonnement } from "@/features/abonnement/api";
import type { Abonnement } from "@/features/abonnement/api";
import {
  EVENEMENT_PROFIL_MODIFIE,
  lireProfilLocal,
  obtenirProfilMoi,
  seDeconnecter,
} from "@/features/auth/api";
import type { ProfilUtilisateur } from "@/features/auth/api";
import { initialesProfil } from "@/features/auth/reglesProfil";
import { EVENEMENT_ENTREPRISE_MODIFIEE, lireEntreprise } from "@/features/configuration/api";
import type { DonneesEntreprise } from "@/features/configuration/api";
import {
  FournisseurDroits,
  GardeRoute,
  peutCode,
  routeAccueil,
  routeAutorisee,
} from "@/features/habilitations";
import { SynchronisationJournalHorsLigne } from "./rapports/SynchronisationJournalHorsLigne";
import { useDefile } from "@/hooks/use-defilement";
import { EVENEMENT_SESSION_EXPIREE, sessionOuverte } from "@/lib/api";
import { cn } from "@/lib/utils";
import { appliquerCouleurPrimaire, lireCouleurPrimaireCache } from "@/styles/couleurs";

interface LayoutAppProps {
  children: React.ReactNode;
}

interface EntreeNavigation {
  href: string;
  cle: string;
  icone: LucideIcon;
  estActif: (pathname: string) => boolean;
}

interface GroupeNavigation {
  cle: string;
  entrees: readonly EntreeNavigation[];
}

const GROUPES_NAVIGATION: readonly GroupeNavigation[] = [
  {
    cle: "groupePilotage",
    entrees: [
      {
        href: "/tableau-de-bord",
        cle: "accueil",
        icone: LayoutDashboard,
        estActif: (p) => p.startsWith("/tableau-de-bord"),
      },
      {
        href: "/projets/alertes",
        cle: "projetsAlertes",
        icone: AlertTriangle,
        estActif: (p) => p.startsWith("/projets/alertes"),
      },
      {
        href: "/rapports",
        cle: "chantier",
        icone: HardHat,
        estActif: (p) => p.startsWith("/rapports"),
      },
    ],
  },
  {
    cle: "groupeOperations",
    entrees: [
      {
        href: "/projets",
        cle: "projets",
        icone: FolderKanban,
        estActif: (p) =>
          p.startsWith("/projets") &&
          !p.startsWith("/projets/alertes") &&
          !p.startsWith("/projets/main-oeuvre"),
      },
      {
        href: "/planning",
        cle: "planning",
        icone: CalendarDays,
        estActif: (p) => p.startsWith("/planning"),
      },
      {
        href: "/documents",
        cle: "documents",
        icone: FileText,
        estActif: (p) => p.startsWith("/documents"),
      },
    ],
  },
  {
    cle: "groupeLogistique",
    entrees: [
      {
        href: "/stocks",
        cle: "stocks",
        icone: Package,
        estActif: (p) => p.startsWith("/stocks"),
      },
      {
        href: "/equipements",
        cle: "equipements",
        icone: Truck,
        estActif: (p) => p.startsWith("/equipements"),
      },
      {
        href: "/projets/main-oeuvre",
        cle: "projetsMainOeuvre",
        icone: UserRound,
        estActif: (p) => p.startsWith("/projets/main-oeuvre"),
      },
      {
        href: "/tiers",
        cle: "tiers",
        icone: Contact,
        estActif: (p) => p.startsWith("/tiers"),
      },
    ],
  },
  {
    cle: "groupeParametres",
    entrees: [
      {
        href: "/parametres/configuration",
        cle: "configuration",
        icone: Building2,
        estActif: (p) =>
          p.startsWith("/parametres/configuration") || p.startsWith("/parametres/documents"),
      },
      {
        href: "/parametres/collaborateurs",
        cle: "collaborateurs",
        icone: Users,
        estActif: (p) => p.startsWith("/parametres/collaborateurs"),
      },
      {
        href: "/parametres/roles",
        cle: "roles",
        icone: ShieldCheck,
        estActif: (p) => p.startsWith("/parametres/roles"),
      },
      {
        href: "/parametres/listes",
        cle: "listes",
        icone: ListChecks,
        estActif: (p) => p.startsWith("/parametres/listes"),
      },
      {
        href: "/parametres/calendrier",
        cle: "calendrier",
        icone: CalendarDays,
        estActif: (p) => p.startsWith("/parametres/calendrier"),
      },
      {
        href: "/parametres/alertes",
        cle: "alertes",
        icone: BellRing,
        estActif: (p) => p.startsWith("/parametres/alertes"),
      },
      {
        href: "/abonnement",
        cle: "abonnement",
        icone: CreditCard,
        estActif: (p) => p.startsWith("/abonnement"),
      },
    ],
  },
];

const abonnementVide = () => () => {};

const abonnementSession = (rappel: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENEMENT_SESSION_EXPIREE, rappel);
  window.addEventListener("storage", rappel);
  return () => {
    window.removeEventListener(EVENEMENT_SESSION_EXPIREE, rappel);
    window.removeEventListener("storage", rappel);
  };
};

function cleBanniereLogo(entrepriseId: string | undefined): string {
  return `ccd:banniere-logo-masquee:${entrepriseId || "courante"}`;
}

/**
 * Coquille applicative de l'espace entreprise (marque blanche, navigation 4 groupes BTP).
 */
export default function LayoutApp({ children }: LayoutAppProps) {
  const t = useTranslations("tableauDeBord.navigation");
  const router = useRouter();
  const pathname = usePathname();
  const estAuthentifie = useSyncExternalStore(
    abonnementSession,
    () => sessionOuverte(),
    () => null,
  );
  const [abonnement, setAbonnement] = useState<Abonnement | null>(null);
  const [profilServeur, setProfil] = useState<ProfilUtilisateur | null>(null);
  const hydrate = useSyncExternalStore(abonnementVide, () => true, () => false);
  const profilLocal = useMemo(() => (hydrate ? lireProfilLocal() : null), [hydrate]);
  const profil = profilServeur ?? profilLocal;
  const [entreprise, setEntreprise] = useState<DonneesEntreprise | null>(null);
  const [banniereMasqueeSession, setBanniereMasqueeSession] = useState(false);
  const defile = useDefile();

  useEffect(() => {
    if (estAuthentifie === false) {
      if (typeof window !== "undefined" && !window.location.search.includes("session=expiree")) {
        router.replace("/connexion");
      }
    }
  }, [estAuthentifie, router, pathname]);

  const chargerEntreprise = useCallback(() => {
    lireEntreprise()
      .then(setEntreprise)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!sessionOuverte()) return;
    let vivant = true;

    lireAbonnement()
      .then((data) => {
        if (vivant) setAbonnement(data);
      })
      .catch(() => {});

    obtenirProfilMoi()
      .then((data) => {
        if (vivant) setProfil(data);
      })
      .catch(() => {});

    chargerEntreprise();

    return () => {
      vivant = false;
    };
  }, [chargerEntreprise]);

  useEffect(() => {
    const surProfil = (evenement: Event) =>
      setProfil((evenement as CustomEvent<ProfilUtilisateur>).detail);
    window.addEventListener(EVENEMENT_PROFIL_MODIFIE, surProfil);
    return () => window.removeEventListener(EVENEMENT_PROFIL_MODIFIE, surProfil);
  }, []);

  useEffect(() => {
    window.addEventListener(EVENEMENT_ENTREPRISE_MODIFIEE, chargerEntreprise);
    return () => window.removeEventListener(EVENEMENT_ENTREPRISE_MODIFIEE, chargerEntreprise);
  }, [chargerEntreprise]);

  // Couleur primaire de marque blanche : appliquée dès qu'elle est définie, sans effacement transitoire.
  const couleurEnCache = hydrate ? lireCouleurPrimaireCache() : null;
  const couleurPrimaire =
    entreprise !== null
      ? entreprise.couleur_primaire || null
      : profil?.entreprise?.couleur_primaire || couleurEnCache || null;

  useEffect(() => {
    if (entreprise === null && !profil?.entreprise && !couleurEnCache) {
      return;
    }
    appliquerCouleurPrimaire(couleurPrimaire);
  }, [couleurPrimaire, couleurEnCache, entreprise, profil]);

  const nomEntreprise =
    entreprise?.nom_commercial ||
    entreprise?.raison_sociale ||
    profil?.entreprise?.raison_sociale ||
    "";
  const logoUrl =
    entreprise?.logo_1x || entreprise?.logo || profil?.entreprise?.logo_url || null;
  const logoUrlRetina =
    entreprise?.logo_1x && entreprise?.logo ? entreprise.logo : null;

  // Onglet navigateur aux couleurs de l'entreprise : titre dynamique + favicon logo.
  useEffect(() => {
    if (typeof document === "undefined" || !nomEntreprise) return;
    document.title = nomEntreprise;
  }, [nomEntreprise]);

  useEffect(() => {
    if (typeof document === "undefined" || !logoUrl) return;
    let lien = document.querySelector<HTMLLinkElement>('link[rel="icon"][data-entreprise="true"]');
    if (!lien) {
      lien = document.createElement("link");
      lien.rel = "icon";
      lien.dataset.entreprise = "true";
      document.head.appendChild(lien);
    }
    lien.href = logoUrl;
  }, [logoUrl]);

  const { droits, incarnation } = useDroitsEnVigueur(profil);
  const voit = (href: string) => routeAutorisee(droits, href);
  const accueil = routeAccueil(droits);

  const roleLibelle = profil
    ? profil.is_dg
      ? t("roleDirecteurGeneral")
      : profil.role_libelle || profil.role_global || ""
    : "";

  const peutVoirAbonnement = peutCode(droits, "administration.abonnement_voir");
  const estEnEssaiOuCritique = Boolean(
    abonnement &&
      (abonnement.statut === "ESSAI" ||
        (abonnement.jours_essai_restants !== null && abonnement.jours_essai_restants <= 7) ||
        abonnement.est_expire),
  );

  const peutConfigurerEntreprise = peutCode(droits, "administration.entreprise_modifier");
  const cleStockageBanniere = cleBanniereLogo(profil?.entreprise?.id);
  const banniereMasqueePersistee = useMemo(() => {
    if (!hydrate || typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem(cleStockageBanniere) === "1";
    } catch {
      return true;
    }
  }, [hydrate, cleStockageBanniere]);

  const afficherBanniereLogo =
    Boolean(entreprise) &&
    !logoUrl &&
    peutConfigurerEntreprise &&
    !pathname.startsWith("/parametres/configuration") &&
    !banniereMasqueeSession &&
    !banniereMasqueePersistee;

  function masquerBanniereLogo() {
    setBanniereMasqueeSession(true);
    try {
      window.localStorage.setItem(cleStockageBanniere, "1");
    } catch {
      // Navigation privée saturée : le masquage reste actif sur la session.
    }
  }

  async function deconnexion() {
    quitterIncarnation();
    appliquerCouleurPrimaire(null);
    await seDeconnecter();
    router.replace("/connexion");
  }

  if (estAuthentifie === false) {
    return null;
  }

  const initiales = initialesProfil(profil);
  const marqueEnChargement = !entreprise && !profil;

  return (
    <FournisseurDroits droits={droits}>
      <SidebarProvider>
        <Sidebar collapsible="icon">
          <SidebarContent>
            {GROUPES_NAVIGATION.map((groupe) => {
              const entreesVisibles = groupe.entrees.filter((entree) => voit(entree.href));
              if (entreesVisibles.length === 0) return null;

              return (
                <SidebarGroup key={groupe.cle}>
                  <SidebarGroupLabel>{t(groupe.cle)}</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {entreesVisibles.map((entree) => {
                        const Icone = entree.icone;
                        return (
                          <SidebarMenuItem key={entree.href}>
                            <SidebarMenuButton
                              asChild
                              isActive={entree.estActif(pathname)}
                              tooltip={t(entree.cle)}
                            >
                              <Link href={entree.href}>
                                <Icone />
                                <span>{t(entree.cle)}</span>
                              </Link>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              );
            })}
          </SidebarContent>

          <SidebarFooter className="border-t border-sidebar-border">
            <SidebarMenu>
              <SidebarMenuItem>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <SidebarMenuButton size="lg" className="bg-sidebar-accent shadow-sm">
                      <Avatar className="size-7 rounded-full">
                        {profil?.avatar_url && (
                          <AvatarImage
                            src={profil.avatar_url}
                            alt=""
                            className="rounded-full object-cover object-top"
                          />
                        )}
                        <AvatarFallback className="rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                          {initiales}
                        </AvatarFallback>
                      </Avatar>
                      <span className="flex min-w-0 flex-col text-left leading-tight">
                        {profil ? (
                          <span className="truncate text-sm font-semibold">
                            {`${profil.prenom} ${profil.nom}`.trim() || profil.email}
                          </span>
                        ) : (
                          <Skeleton className="h-4 w-24" />
                        )}
                        <span className="truncate text-xs text-muted-foreground">{roleLibelle}</span>
                      </span>
                    </SidebarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    side="top"
                    align="start"
                    className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
                  >
                    <DropdownMenuLabel className="font-normal">
                      <span className="flex flex-col">
                        <span className="truncate text-sm font-medium">
                          {profil ? `${profil.prenom} ${profil.nom}`.trim() || profil.email : ""}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">{profil?.email}</span>
                      </span>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/profil">
                        <UserRound />
                        {t("monProfil")}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={deconnexion}>
                      <LogOut />
                      {t("deconnexion")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset>
          <header
            className={cn(
              "sticky top-0 z-40 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-background px-4 transition-shadow",
              defile && "shadow-collant [body:has([data-barre-collante])_&]:shadow-none",
            )}
          >
            <SidebarTrigger />

            <div className="hidden min-w-0 items-center sm:flex">
              <FilAriane />
            </div>

            <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
              <IncarnationBarreHaut profil={profil} incarnation={incarnation} />

              {peutVoirAbonnement && estEnEssaiOuCritique && abonnement && (
                <span className="hidden sm:inline-flex">
                  <BadgeEssai
                    dateFin={
                      abonnement.statut === "ESSAI"
                        ? (abonnement.fin_essai ?? abonnement.date_fin)
                        : abonnement.date_fin
                    }
                    joursRestants={abonnement.jours_essai_restants}
                    estExpire={abonnement.est_expire}
                  />
                </span>
              )}

              {peutVoirAbonnement && estEnEssaiOuCritique && abonnement && (
                <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:block" />
              )}

              <span className={incarnation ? "hidden sm:inline-flex" : "inline-flex min-w-0"}>
                <BandeauMarqueEntreprise
                  nom={nomEntreprise}
                  logoUrl={logoUrl}
                  logoUrlRetina={logoUrlRetina}
                  href={accueil}
                  enChargement={marqueEnChargement}
                />
              </span>
            </div>
          </header>

          {afficherBanniereLogo && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/20 bg-primary-50 px-4 py-2.5 text-sm sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-cadre bg-primary text-primary-foreground">
                  <ImagePlus className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{t("banniereLogoTitre")}</p>
                  <p className="text-xs text-muted-foreground">{t("banniereLogoDescription")}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" asChild>
                  <Link href="/parametres/configuration">{t("banniereLogoAction")}</Link>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("banniereLogoFermer")}
                  onClick={masquerBanniereLogo}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}

          <main className="min-w-0 flex-1 overflow-x-clip px-4 py-4 sm:p-6">
            <SynchronisationJournalHorsLigne />
            <GardeRoute>{children}</GardeRoute>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </FournisseurDroits>
  );
}
