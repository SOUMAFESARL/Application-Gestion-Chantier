/**
 * Client d'API — une fine couche autour de `fetch`.
 *
 * Ce que ce module prend en charge, pour que 19 écrans n'aient pas à le
 * refaire chacun de leur côté :
 *   · l'adresse de base, un seul hôte pour toutes les entreprises ;
 *   · l'en-tête `Authorization` ;
 *   · le **renouvellement du jeton sur 401**, avec une seule tentative en
 *     vol — sinon dix requêtes simultanées déclenchent dix renouvellements
 *     concurrents et se déconnectent mutuellement ;
 *   · la lecture du format d'erreur unique (conventions §5) ;
 *   · la panne réseau, distinguée d'une erreur applicative.
 *
 * Axios n'est pas utilisé : Next.js instrumente `fetch` pour son cache, et
 * en sortir coûterait plus que ça ne rapporte.
 */

import { depuisReponse, ErreurApi } from "./erreurs";
import { texte } from "@/i18n/horsReact";
import {
  ecrireJetonAcces,
  ecrireJetonRenouvellement,
  effacerJetons,
  expirationJetonAcces,
  lireJetonAcces,
  lireJetonRenouvellement,
  surChangementJetons,
} from "./jetons";
import type { EspaceSession } from "./jetons";

const PREFIXE = "/api/v1";

/**
 * Délai maximal accordé côté client au traitement d'un fichier lourd (upload GED jusqu'à
 * 200 Mo, contrats F1 ou import Excel) : 10 minutes par défaut.
 */
export const DELAI_TRAITEMENT_FICHIER_MS = 10 * 60 * 1000;

/** La connexion du back-office : un 401 y est un refus d'identifiants, pas un jeton périmé. */
const CHEMIN_CONNEXION_ADMIN = "/admins/connexion/";

/**
 * L'adresse de l'API — **un seul hôte pour toutes les entreprises**.
 *
 * L'entreprise ne se lit pas dans l'adresse : elle voyage dans le jeton de
 * connexion, et le serveur la retrouve depuis l'e-mail au moment de la
 * connexion. Aucune entreprise n'a de sous-domaine.
 *
 * `deploy-cpanel.yml` la fixe en production (`https://api-chantier.soumafe.com`) ;
 * à défaut, le backend local. `127.0.0.1` et non `localhost` : Windows résout
 * `localhost` en `::1` d'abord, alors que le serveur de développement de Django
 * n'écoute qu'en IPv4 — chaque nouvelle connexion attendait le refus de `::1`.
 *
 * Seule l'origine compte : `new URL("/api/v1…", base)` remplace tout chemin.
 */
const ADRESSE_API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

function baseApi(): string {
  return ADRESSE_API;
}

type Methode = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

/**
 * Émis quand le renouvellement du jeton échoue — la session est finie.
 *
 * Le client ne redirige pas lui-même : router depuis une couche HTTP la
 * rendrait inutilisable hors navigateur (rendu serveur, tests, mobile).
 * Il signale, et l'application décide — voir `SurveillantSession`.
 */
export const EVENEMENT_SESSION_EXPIREE = "ccd:session-expiree";

/**
 * Le meme signal, pour la session de l'administrateur de plateforme.
 *
 * **Deux noms d'evenement plutot qu'un seul porteur d'un `detail`** : un
 * auditeur qui oublie de lire le `detail` reagit aux deux espaces, et le
 * defaut est silencieux — l'administrateur se ferait renvoyer vers
 * `/connexion`, l'ecran de connexion des entreprises, parce qu'une requete
 * d'un autre onglet a echoue. Un nom distinct rend l'oubli impossible.
 */
export const EVENEMENT_SESSION_ADMIN_EXPIREE = "ccd:session-admin-expiree";

const EVENEMENTS_EXPIRATION: Record<EspaceSession, string> = {
  entreprise: EVENEMENT_SESSION_EXPIREE,
  administration: EVENEMENT_SESSION_ADMIN_EXPIREE,
};

function signalerSessionExpiree(espace: EspaceSession): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(EVENEMENTS_EXPIRATION[espace]));
  }
}

interface Options {
  /**
   * Adresse de base explicite. Sert aux endpoints **de la plateforme** —
   * l'inscription, la facturation — appelés sans jeton d'entreprise : au
   * moment de s'inscrire, on n'en a pas encore.
   */
  base?: string;
  methode?: Methode;
  corps?: unknown;
  /** Paramètres de requête. Les valeurs nulles sont ignorées. */
  parametres?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  /** Délai maximal (ms) avant annulation automatique de la requête. */
  delaiMs?: number;
  /** Interdit le renouvellement — utilisé par le renouvellement lui-même. */
  sansRenouvellement?: boolean;
  /**
   * L'espace dont on présente les jetons. `entreprise` par défaut : c'est le
   * cas de tous les appels métier, et le seul défaut qui ne surprend personne.
   */
  espace?: EspaceSession;
  /**
   * Si vrai, n'envoie aucun en-tête Authorization (pour endpoints publics/anonymes comme l'inscription).
   */
  sansJeton?: boolean;
}

// --------------------------------------------------------------------------
// Renouvellement : une seule tentative en vol, les autres l'attendent.
// --------------------------------------------------------------------------
const renouvellementsEnCours = new Map<EspaceSession, Promise<boolean>>();

/**
 * Ou renouveler, selon l'espace.
 *
 * Le compte d'administration n'appartient a aucune entreprise : il a son
 * propre point de renouvellement, `/admins/token/refresh/`. Presenter son jeton
 * au `/auth/token/refresh/` des entreprises produirait un `401` — donc une
 * deconnexion — pour une raison qui n'a rien a voir avec la validite du jeton.
 */
function urlRenouvellement(espace: EspaceSession): string {
  return espace === "administration"
    ? `${basePlateforme()}${PREFIXE}/admins/token/refresh/`
    : `${baseApi()}${PREFIXE}/auth/token/refresh/`;
}

async function renouvelerJeton(espace: EspaceSession): Promise<boolean> {
  const jetonRenouvellement = lireJetonRenouvellement(espace);
  if (!jetonRenouvellement) {
    signalerSessionExpiree(espace);
    return false;
  }

  let reponse: Response;
  try {
    reponse = await fetch(urlRenouvellement(espace), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: jetonRenouvellement }),
    });
  } catch {
    // **Une panne reseau n'est pas une fin de session.** Sur un chantier, la
    // connexion tombe regulierement ; effacer les jetons parce qu'un appel
    // n'est pas parti deconnecterait l'utilisateur pour une coupure de trente
    // secondes. On echoue sans rien detruire, et la tentative suivante — le
    // minuteur, le retour de l'onglet ou le retour du reseau — reussira.
    return false;
  }

  // Seul un refus explicite du serveur met fin a la session. Un `500` ou un
  // `502` accuse la passerelle, pas le jeton : le conserver laisse sa chance
  // au renouvellement suivant.
  if (reponse.status === 401 || reponse.status === 403 || reponse.status === 400) {
    effacerJetons(espace);
    signalerSessionExpiree(espace);
    return false;
  }

  if (!reponse.ok) {
    return false;
  }

  // Le serveur **pivote** le jeton de renouvellement à chaque appel : celui
  // qui vient de servir est révoqué (T-008 §4). Ne conserver que `access`
  // rejouerait indéfiniment un jeton mort — la session tomberait au premier
  // renouvellement suivant, soit trente minutes après la connexion.
  const donnees = (await reponse.json()) as { access: string; refresh?: string };
  ecrireJetonAcces(donnees.access, espace);
  if (donnees.refresh) {
    ecrireJetonRenouvellement(donnees.refresh, espace);
  }
  return true;
}

/**
 * Un renouvellement en vol **par espace**, et non un pour les deux.
 *
 * La mutualisation protege de dix renouvellements concurrents sur une meme
 * session ; elle n'a aucun sens entre deux sessions distinctes, ou elle
 * ferait attendre l'une le resultat de l'autre — et lui rendrait un `true`
 * qui ne parle pas de son jeton.
 */
export function renouvellementPartage(
  espace: EspaceSession = "entreprise",
): Promise<boolean> {
  let enCours = renouvellementsEnCours.get(espace);
  if (!enCours) {
    enCours = renouvelerJeton(espace).finally(() => {
      renouvellementsEnCours.delete(espace);
    });
    renouvellementsEnCours.set(espace, enCours);
  }
  return enCours;
}

// --------------------------------------------------------------------------
// Renouvellement proactif : la session dure tant que le serveur l'accepte.
// --------------------------------------------------------------------------

/**
 * Marge prise sur l'echeance du jeton d'acces.
 *
 * Renouveler une minute avant l'expiration plutot qu'apres supprime la seule
 * fenetre ou une requete part avec un jeton mort — celle qui produisait le
 * `401`, le renouvellement en catastrophe, et l'ecran de connexion quand ce
 * renouvellement-la tombait en meme temps que trois autres.
 */
const MARGE_RENOUVELLEMENT_MS = 60 * 1000;

/** Repli quand l'echeance du jeton est illisible : on repasse dans 5 minutes. */
const PERIODE_PAR_DEFAUT_MS = 5 * 60 * 1000;

/** Une minuterie par espace : leurs jetons n'expirent pas ensemble. */
const minuteries = new Map<EspaceSession, number>();

function annulerMinuterie(espace: EspaceSession): void {
  const minuterie = minuteries.get(espace);
  if (minuterie !== undefined) {
    window.clearTimeout(minuterie);
    minuteries.delete(espace);
  }
}

function armerMinuterie(espace: EspaceSession): void {
  if (typeof window === "undefined") return;
  annulerMinuterie(espace);
  if (!lireJetonRenouvellement(espace)) return;

  const echeance = expirationJetonAcces(espace);
  const delai =
    echeance === null
      ? PERIODE_PAR_DEFAUT_MS
      : Math.max(0, echeance - Date.now() - MARGE_RENOUVELLEMENT_MS);

  minuteries.set(
    espace,
    window.setTimeout(() => {
      minuteries.delete(espace);
      void renouvellementPartage(espace).then((succes) => {
        // Un echec non fatal — reseau coupe, passerelle en vrac — laisse les
        // jetons en place : on retente, sans rien casser.
        if (!succes && lireJetonRenouvellement(espace)) {
          minuteries.set(
            espace,
            window.setTimeout(() => armerMinuterie(espace), PERIODE_PAR_DEFAUT_MS),
          );
        }
      });
    }, delai),
  );
}

/**
 * Maintient la session ouverte aussi longtemps que le serveur l'accepte.
 *
 * Renouvelle le jeton d'acces avant son echeance, et rattrape le retard au
 * retour de l'onglet ou du reseau : une machine mise en veille voit ses
 * minuteurs suspendus, et c'est exactement le cas ou l'utilisateur revient
 * devant un jeton perime.
 */
export function demarrerRenouvellementAuto(
  espace: EspaceSession = "entreprise",
): () => void {
  if (typeof window === "undefined") return () => {};

  const rattraper = () => {
    if (!lireJetonRenouvellement(espace)) return;
    const echeance = expirationJetonAcces(espace);
    if (echeance === null || echeance - Date.now() <= MARGE_RENOUVELLEMENT_MS) {
      void renouvellementPartage(espace);
      return;
    }
    armerMinuterie(espace);
  };

  const surReveil = () => {
    if (document.visibilityState === "visible") rattraper();
  };

  // Le planificateur d'un espace ignore les mouvements de l'autre : sans ce
  // filtre, une connexion a l'administration rearmerait la minuterie de
  // l'entreprise sur l'echeance d'un jeton qui n'est pas le sien.
  const desabonner = surChangementJetons((espaceModifie) => {
    if (espaceModifie === espace) armerMinuterie(espace);
  });
  window.addEventListener("visibilitychange", surReveil);
  window.addEventListener("focus", rattraper);
  window.addEventListener("online", rattraper);

  rattraper();

  return () => {
    desabonner();
    annulerMinuterie(espace);
    window.removeEventListener("visibilitychange", surReveil);
    window.removeEventListener("focus", rattraper);
    window.removeEventListener("online", rattraper);
  };
}

// --------------------------------------------------------------------------

function construireUrl(chemin: string, parametres?: Options["parametres"], base?: string): string {
  const url = new URL(`${PREFIXE}${chemin}`, base ?? baseApi());
  if (parametres) {
    for (const [cle, valeur] of Object.entries(parametres)) {
      if (valeur !== null && valeur !== undefined && valeur !== "") {
        url.searchParams.set(cle, String(valeur));
      }
    }
  }
  return url.toString();
}

/**
 * Journal des appels, en développement seulement.
 *
 * Les requêtes partent du navigateur : elles n'apparaissent dans le terminal
 * de `next dev` que parce que `logging.browserToTerminal` y renvoie la console
 * (`next.config.ts`). En production, rien n'est écrit.
 */
const JOURNALISER = process.env.NODE_ENV === "development";

function journaliser(methode: Methode, url: string, statut: number | string, debut: number): void {
  if (!JOURNALISER) return;
  const duree = Math.round(performance.now() - debut);
  console.info(`[api] ${methode} ${url} -> ${statut} (${duree} ms)`);
}

async function executer(chemin: string, options: Options): Promise<Response> {
  const { methode = "GET", corps, parametres, signal, delaiMs, base, espace = "entreprise" } = options;

  const estFormData = typeof FormData !== "undefined" && corps instanceof FormData;
  const entetes: Record<string, string> = { Accept: "application/json" };
  if (corps !== undefined && !estFormData) entetes["Content-Type"] = "application/json";

  const jeton = options.sansJeton ? null : lireJetonAcces(espace);
  if (jeton) entetes.Authorization = `Bearer ${jeton}`;

  const delaiEffectif = delaiMs ?? (estFormData ? DELAI_TRAITEMENT_FICHIER_MS : undefined);
  const signalEffectif =
    signal ??
    (delaiEffectif !== undefined && typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
      ? AbortSignal.timeout(delaiEffectif)
      : undefined);

  const url = construireUrl(chemin, parametres, base);
  const debut = performance.now();
  try {
    const reponse = await fetch(url, {
      method: methode,
      headers: entetes,
      body: corps === undefined ? undefined : estFormData ? corps : JSON.stringify(corps),
      signal: signalEffectif,
    });
    journaliser(methode, url, reponse.status, debut);
    return reponse;
  } catch (cause) {
    journaliser(methode, url, "echec reseau", debut);
    throw cause;
  }
}

/**
 * Appelle l'API et renvoie le corps désérialisé.
 * Lève une `ErreurApi` sur tout statut d'échec.
 */
export async function appeler<T>(chemin: string, options: Options = {}): Promise<T> {
  let reponse: Response;

  try {
    reponse = await executer(chemin, options);
  } catch (cause) {
    // `fetch` ne rejette que sur une panne réseau ou une annulation.
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ErreurApi("reseau_indisponible", texte("erreurs.reseauIndisponible"), 0);
  }

  // 401 : le jeton d'accès a expiré. On renouvelle une fois, puis on rejoue.
  // Sauf sur la connexion du back-office, où un 401 veut dire « identifiants
  // invalides » : renouveler y rejouerait un mot de passe refusé avec le
  // jeton d'une session précédente.
  if (
    reponse.status === 401 &&
    !options.sansRenouvellement &&
    chemin !== CHEMIN_CONNEXION_ADMIN
  ) {
    const renouvele = await renouvellementPartage(options.espace ?? "entreprise");
    if (renouvele) {
      reponse = await executer(chemin, { ...options, sansRenouvellement: true });
    }
  }

  if (!reponse.ok) {
    const erreur = await depuisReponse(reponse);
    // Le détail par champ d'un refus : sans lui, « certains champs sont
    // invalides » ne dit pas lesquels.
    if (JOURNALISER && Object.keys(erreur.details).length > 0) {
      console.info(`[api] ${erreur.code} ${JSON.stringify(erreur.details)}`);
    }
    // Un 401 qui survit au renouvellement **n'emporte plus la session a lui
    // seul**. C'est `renouvelerJeton` qui tranche, et lui seul : il est le
    // seul a savoir si le serveur a refuse le jeton de renouvellement ou si
    // l'appel n'est simplement pas parti. Un endpoint qui repond `401` pour
    // une raison qui lui est propre ne deconnecte donc plus personne tant
    // qu'il reste un jeton de renouvellement valide.
    const espace = options.espace ?? "entreprise";
    if (
      erreur.statut === 401 &&
      !chemin.startsWith("/auth/") &&
      chemin !== CHEMIN_CONNEXION_ADMIN &&
      !lireJetonRenouvellement(espace)
    ) {
      effacerJetons(espace);
      signalerSessionExpiree(espace);
    }
    throw erreur;
  }

  if (reponse.status === 204) return undefined as T;
  return (await reponse.json()) as T;
}

/**
 * Exécute une requête et renvoie le corps binaire (Blob).
 * Gère les 401 et renouvellement de jeton comme `appeler`.
 */
export async function appelerBlob(chemin: string, options: Options = {}): Promise<Blob> {
  let reponse: Response;

  try {
    reponse = await executer(chemin, options);
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ErreurApi("reseau_indisponible", texte("erreurs.reseauIndisponible"), 0);
  }

  if (
    reponse.status === 401 &&
    !options.sansRenouvellement &&
    chemin !== CHEMIN_CONNEXION_ADMIN
  ) {
    const renouvele = await renouvellementPartage(options.espace ?? "entreprise");
    if (renouvele) {
      reponse = await executer(chemin, { ...options, sansRenouvellement: true });
    }
  }

  if (!reponse.ok) {
    const erreur = await depuisReponse(reponse);
    throw erreur;
  }

  return await reponse.blob();
}

export interface ProgressionTeleversement {
  octetsEnvoyes: number;
  octetsTotaux: number;
  pourcentage: number;
}

interface OptionsTeleversement {
  signal?: AbortSignal;
  onProgression?: (progression: ProgressionTeleversement) => void;
  espace?: EspaceSession;
  base?: string;
}

function executerXhr<T>(
  url: string,
  corps: FormData,
  espace: EspaceSession,
  signal?: AbortSignal,
  onProgression?: (progression: ProgressionTeleversement) => void,
): Promise<{ status: number; bodyText: string; data: T | null }> {
  return new Promise((resoudre, rejeter) => {
    if (signal?.aborted) {
      rejeter(new DOMException("Aborted", "AbortError"));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Accept", "application/json");
    const jeton = lireJetonAcces(espace);
    if (jeton) xhr.setRequestHeader("Authorization", `Bearer ${jeton}`);

    const surAbort = () => xhr.abort();
    signal?.addEventListener("abort", surAbort, { once: true });

    xhr.upload.onprogress = (evenement) => {
      if (!onProgression) return;
      const total = evenement.lengthComputable && evenement.total > 0 ? evenement.total : 0;
      const pourcentage = total > 0 ? Math.min(100, Math.round((evenement.loaded / total) * 100)) : 0;
      onProgression({
        octetsEnvoyes: evenement.loaded,
        octetsTotaux: total,
        pourcentage,
      });
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", surAbort);
      rejeter(new ErreurApi("reseau_indisponible", texte("erreurs.reseauIndisponible"), 0));
    };

    xhr.onabort = () => {
      signal?.removeEventListener("abort", surAbort);
      rejeter(new DOMException("Aborted", "AbortError"));
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", surAbort);
      let data: T | null = null;
      if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
        try {
          data = JSON.parse(xhr.responseText) as T;
        } catch {
          data = null;
        }
      }
      resoudre({
        status: xhr.status,
        bodyText: xhr.responseText || "",
        data,
      });
    };

    xhr.send(corps);
  });
}

/**
 * Envoie un `FormData` via `XMLHttpRequest` pour exposer la progression réelle d'upload
 * (`onProgression`) et permettre l'annulation propre (`AbortSignal`), avec renouvellement JWT sur 401.
 */
export async function televerserFormData<T>(
  chemin: string,
  corps: FormData,
  options: OptionsTeleversement = {},
): Promise<T> {
  const { signal, onProgression, espace = "entreprise", base } = options;
  const url = construireUrl(chemin, undefined, base);
  const debut = performance.now();

  let resultat = await executerXhr<T>(url, corps, espace, signal, onProgression);
  journaliser("POST", url, resultat.status, debut);

  if (resultat.status === 401 && chemin !== CHEMIN_CONNEXION_ADMIN) {
    const renouvele = await renouvellementPartage(espace);
    if (renouvele) {
      resultat = await executerXhr<T>(url, corps, espace, signal, onProgression);
      journaliser("POST", url, resultat.status, debut);
    }
  }

  if (resultat.status < 200 || resultat.status >= 300) {
    if (resultat.status === 0) {
      throw new ErreurApi("reseau_indisponible", texte("erreurs.reseauIndisponible"), 0);
    }
    const erreur = await depuisReponse(new Response(resultat.bodyText, { status: resultat.status }));
    if (
      erreur.statut === 401 &&
      !chemin.startsWith("/auth/") &&
      chemin !== CHEMIN_CONNEXION_ADMIN &&
      !lireJetonRenouvellement(espace)
    ) {
      effacerJetons(espace);
      signalerSessionExpiree(espace);
    }
    throw erreur;
  }

  return resultat.data as T;
}

/**
 * L'adresse des appels **de la plateforme** : l'inscription, la facturation et
 * l'administration de l'éditeur.
 *
 * C'est le même hôte que `baseApi()` ; `NEXT_PUBLIC_API_PLATEFORME` ne sert
 * qu'à le séparer si un jour la plateforme a son propre hôte. Ce qui distingue
 * ces appels n'est pas l'adresse mais le jeton : `apiPlateforme` n'en présente
 * aucun (inscription), `apiAdministration` présente celui de l'administration.
 */
export function basePlateforme(): string {
  return process.env.NEXT_PUBLIC_API_PLATEFORME || ADRESSE_API;
}

export const api = {
  lire: <T>(chemin: string, parametres?: Options["parametres"], signal?: AbortSignal) =>
    appeler<T>(chemin, { methode: "GET", parametres, signal }),

  creer: <T>(chemin: string, corps: unknown) =>
    appeler<T>(chemin, { methode: "POST", corps }),

  creerPublic: <T>(chemin: string, corps: unknown) =>
    appeler<T>(chemin, {
      methode: "POST",
      corps,
      sansJeton: true,
      sansRenouvellement: true,
    }),

  lirePublic: <T>(chemin: string, parametres?: Options["parametres"], signal?: AbortSignal) =>
    appeler<T>(chemin, {
      methode: "GET",
      parametres,
      signal,
      sansJeton: true,
      sansRenouvellement: true,
    }),

  modifier: <T>(chemin: string, corps: unknown) =>
    appeler<T>(chemin, { methode: "PATCH", corps }),

  supprimer: (chemin: string) => appeler<void>(chemin, { methode: "DELETE" }),

  telecharger: (chemin: string, parametres?: Options["parametres"], signal?: AbortSignal) =>
    appelerBlob(chemin, { methode: "GET", parametres, signal }),

  creerBlob: (chemin: string, corps: unknown, signal?: AbortSignal) =>
    appelerBlob(chemin, { methode: "POST", corps, signal }),

  televerser: <T>(chemin: string, corps: FormData, options?: OptionsTeleversement) =>
    televerserFormData<T>(chemin, corps, options),
};

/**
 * Le même client, pour les appels de la plateforme, sans jeton d'entreprise.
 *
 * Un second objet plutôt qu'un paramètre à chaque appel : l'oubli du paramètre
 * enverrait le jeton d'un collaborateur à l'inscription, qui ne doit en porter
 * aucun.
 */
export const apiPlateforme = {
  lire: <T>(chemin: string, parametres?: Options["parametres"], signal?: AbortSignal) =>
    appeler<T>(chemin, {
      methode: "GET",
      parametres,
      signal,
      base: basePlateforme(),
      sansJeton: true,
      sansRenouvellement: true,
    }),

  creer: <T>(chemin: string, corps: unknown) =>
    appeler<T>(chemin, {
      methode: "POST",
      corps,
      base: basePlateforme(),
      sansJeton: true,
      sansRenouvellement: true,
    }),

  telecharger: (chemin: string, parametres?: Options["parametres"], signal?: AbortSignal) =>
    appelerBlob(chemin, {
      methode: "GET",
      parametres,
      signal,
      base: basePlateforme(),
      sansJeton: true,
      sansRenouvellement: true,
    }),
};

/**
 * Le client du **back-office de la plateforme** — troisieme objet, et non un
 * parametre de plus sur `apiPlateforme`.
 *
 * Il se distingue de `apiPlateforme` sur deux points, et les deux comptent :
 *
 * · **Il presente les jetons de l'espace `administration`.** `apiPlateforme`
 *   sert l'inscription, qui est **anonyme** : lui faire porter un jeton
 *   d'administrateur enverrait une identite privilegiee a un endpoint public,
 *   sans raison et sans que personne ne s'en apercoive.
 * · **Il ne prefixe rien de plus que `/api/v1`** : les routes du back-office
 *   vivent sous `/admins/`, et l'adaptateur l'ecrit (`"/admins/clients/"`).
 *
 * Il expose les quatre verbes, la ou `apiPlateforme` n'en a que deux : un
 * back-office suspend un client, corrige un abonnement, revoque un acces.
 */
export const apiAdministration = {
  lire: <T>(chemin: string, parametres?: Options["parametres"], signal?: AbortSignal) =>
    appeler<T>(chemin, {
      methode: "GET",
      parametres,
      signal,
      base: basePlateforme(),
      espace: "administration",
    }),

  creer: <T>(chemin: string, corps: unknown) =>
    appeler<T>(chemin, {
      methode: "POST",
      corps,
      base: basePlateforme(),
      espace: "administration",
    }),

  modifier: <T>(chemin: string, corps: unknown) =>
    appeler<T>(chemin, {
      methode: "PATCH",
      corps,
      base: basePlateforme(),
      espace: "administration",
    }),

  supprimer: (chemin: string) =>
    appeler<void>(chemin, {
      methode: "DELETE",
      base: basePlateforme(),
      espace: "administration",
    }),

  telecharger: (chemin: string, parametres?: Options["parametres"], signal?: AbortSignal) =>
    appelerBlob(chemin, {
      methode: "GET",
      parametres,
      signal,
      base: basePlateforme(),
      espace: "administration",
    }),
};
