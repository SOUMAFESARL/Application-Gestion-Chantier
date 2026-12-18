/**
 * Configuration de l'entreprise.
 *
 * **Le wizard d'onboarding a été retiré.** Ce module ne portait pas que
 * l'entreprise : il enchaînait aussi un « premier projet » et une invitation
 * d'équipe, franchis pas à pas et suivis par une ressource `/configuration/`
 * dédiée (progression, étapes, récapitulatif). Le produit n'impose plus ce
 * parcours forcé à la première connexion — la configuration de l'entreprise
 * est un écran de paramètres ordinaire, accessible à tout moment, qui relit
 * et réécrit directement `/parametres/configuration/`. Le premier projet et l'invitation
 * de l'équipe se font depuis leurs propres écrans (Projets, Paramètres →
 * Collaborateurs).
 */

import { api } from "@/lib/api";
import {
  ecrireProfilLocal,
  lireProfilLocal,
} from "@/features/auth/api";
import { memoriserCouleurPrimaire } from "@/styles/couleurs";

/**
 * Émis quand le profil de l'entreprise change — logo, nom.
 *
 * **La barre d'application chargeait l'entreprise une seule fois, au montage.**
 * Elle reste montée pendant toute la navigation dans `(app)` : un logo téléversé
 * depuis l'écran de configuration n'y apparaissait donc **qu'après un
 * rechargement complet de la page**. La personne voyait son logo accepté d'un
 * côté de l'écran et l'icône générique de l'autre, sans comprendre lequel des
 * deux disait vrai.
 *
 * Même mécanisme que `EVENEMENT_SESSION_EXPIREE` : la couche qui écrit
 * **signale**, et l'écran décide. Pas de magasin d'état global à introduire
 * pour un seul rafraîchissement.
 */
export const EVENEMENT_ENTREPRISE_MODIFIEE = "ccd:entreprise-modifiee";

function signalerEntrepriseModifiee(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(EVENEMENT_ENTREPRISE_MODIFIEE));
  }
}

/** Les canaux d'un numéro — `TelephoneEntreprise.Libelle` côté Django. */
export type LibelleTelephone =
  | "MOBILE"
  | "FIXE"
  | "WHATSAPP"
  | "STANDARD"
  | "COMPTABILITE"
  | "AUTRE";

export interface TelephoneEntreprise {
  /** `null` pour un numéro pas encore enregistré. */
  id: string | null;
  libelle: LibelleTelephone;
  /** Facultatif, libre : à qui ou à quel service mène le numéro (MLD v1.8). */
  nom: string;
  numero: string;
  principal: boolean;
}

export interface DonneesEntreprise {
  raison_sociale: string;
  nom_commercial?: string;
  /**
   * Le pays, **en lecture seule** : choisi à l'inscription, il gouverne la
   * liste des villes de cet écran et l'indicatif proposé par les champs
   * téléphone. Le serveur le renvoie et refuse de le modifier — changer de
   * pays après avoir saisi des chantiers laisserait leurs villes derrière.
   */
  pays?: string;
  adresse: string;
  ville: string;
  rccm: string;
  nif: string;
  /**
   * Le numéro principal, **en lecture seule** : recopie du principal, renvoyée
   * par le serveur ; ne plus l'envoyer.
   */
  telephone_contact?: string;
  /** Liste complète des numéros de contact de l'entreprise (1 à 5). */
  telephones?: TelephoneEntreprise[];
  email_contact: string;
  site_web?: string;
  /**
   * Les trois variantes du logo, en **URL absolues**, en lecture seule.
   *
   * `logo_1x` et `logo` sont la même marque taillée pour les deux densités
   * d'écran de la barre — **32 px de haut, largeur libre**. La forme du logo
   * est conservée : pressé dans un carré, un logo qui porte un nom devient
   * illisible. `logo_original` est le master recadré, pour les documents.
   */
  logo?: string;
  logo_1x?: string;
  logo_original?: string;
  /**
   * Couleur primaire extraite du logo par le serveur (code hexadécimal),
   * appliquée sur `:root` via `appliquerCouleurPrimaire`.
   */
  couleur_primaire?: string;
  extraire_couleur_logo?: boolean;
  statut?: string;
  seuil_achat_direct_centimes?: number;
  mode_equipe_reduite?: boolean;
  /**
   * Efface le logo. `logo: ""` ne le fait plus : le champ est calculé côté
   * serveur depuis une clé de stockage, il n'est plus inscriptible.
   */
  retirer_logo?: boolean;
}

/** La réponse du `PATCH`. `fond_retire` n'accompagne qu'un envoi de fichier. */
export interface ReponseEntreprise extends DonneesEntreprise {
  /**
   * Le détourage a-t-il eu lieu. Il ne s'applique qu'à un fond **uniforme** :
   * un dégradé, une photo ou un cadre le font échouer, légitimement. Ce qui ne
   * l'était pas, c'est que l'échec soit muet — le logo partait alors en barre
   * avec son rectangle, et l'écran qui l'avait envoyé n'en savait rien.
   */
  fond_retire?: boolean;
}

function synchroniserCouleurLocale(couleur?: string | null): void {
  const propre = couleur?.trim() || null;
  memoriserCouleurPrimaire(propre);
  const profil = lireProfilLocal();
  if (profil?.entreprise && profil.entreprise.couleur_primaire !== propre) {
    ecrireProfilLocal({
      ...profil,
      entreprise: { ...profil.entreprise, couleur_primaire: propre },
    });
  }
}

export function lireEntreprise(): Promise<DonneesEntreprise> {
  return api.lire<DonneesEntreprise>("/parametres/configuration/").then((r) => {
    synchroniserCouleurLocale(r.couleur_primaire);
    return r;
  });
}

/**
 * Le pays de l'entreprise, mémorisé pour la durée de l'onglet.
 *
 * Il est demandé par tous les écrans qui proposent une ville ou un indicatif —
 * la configuration de l'entreprise, la création de chantier depuis le tableau
 * de bord. Sans mémoire, chacun rappellerait `/parametres/configuration/` pour un code de
 * deux lettres qui ne change jamais : le pays est **en lecture seule** côté
 * serveur, il n'y a donc rien à invalider.
 */
let paysMemorise: Promise<string> | null = null;

export function paysEntreprise(): Promise<string> {
  if (!paysMemorise) {
    paysMemorise = lireEntreprise()
      .then((entreprise) => entreprise.pays || "")
      .catch(() => {
        // Un échec ne se garde pas en mémoire : l'écran affichera sa saisie
        // libre cette fois-ci, et le prochain qui demande retentera.
        paysMemorise = null;
        return "";
      });
  }
  return paysMemorise;
}

export function enregistrerEntreprise(
  donnees: DonneesEntreprise,
  fichierLogo?: File | null,
): Promise<ReponseEntreprise> {
  const charge: Record<string, unknown> = { ...donnees };
  // Ne plus envoyer telephone_contact, le serveur le dérive du numéro principal
  delete charge.telephone_contact;

  if (donnees.telephones) {
    charge.telephones = donnees.telephones.map((t) => ({
      id: t.id,
      libelle: t.libelle,
      nom: t.nom.trim(),
      numero: t.numero,
      principal: t.principal,
    }));
  }

  if (fichierLogo) {
    const formData = new FormData();
    formData.append("fichier_logo", fichierLogo);
    for (const [cle, valeur] of Object.entries(charge)) {
      if (cle === "telephones" && Array.isArray(valeur)) {
        formData.append("telephones", JSON.stringify(valeur));
      } else if (Array.isArray(valeur)) {
        for (const element of valeur) formData.append(cle, String(element));
      } else if (
        valeur !== undefined &&
        valeur !== null &&
        (valeur !== "" ||
          cle === "nom_commercial" ||
          cle === "couleur_primaire" ||
          cle === "site_web")
      ) {
        formData.append(cle, String(valeur));
      }
    }
    return api.modifier<ReponseEntreprise>("/parametres/configuration/", formData).then((r) => {
      synchroniserCouleurLocale(r.couleur_primaire);
      signalerEntrepriseModifiee();
      return r;
    });
  }

  return api.modifier<ReponseEntreprise>("/parametres/configuration/", charge).then((r) => {
    synchroniserCouleurLocale(r.couleur_primaire);
    signalerEntrepriseModifiee();
    return r;
  });
}
