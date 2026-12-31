/**
 * La saisie du rapport journalier — schéma Zod et traductions formulaire ↔ domaine.
 *
 * Ni React, ni réseau. Le formulaire manipule des chaînes pour la saisie clavier
 * (`12,5` avec virgule, champ vide distinct de zéro) ; `versSaisie` convertit vers
 * les nombres et identifiants attendus par le domaine, `valeursDepuis` fait l'inverse.
 *
 * - **Brouillon** : aucune contrainte bloquante, sauvegarde automatique toutes les 30 s.
 * - **Soumission** : `schemaRapport` valide les horaires, la météo, le pointage par
 *   équipe, le garde-fou travaux ↔ équipes (A3), les trois modes de mesure des feuilles
 *   (`QUANTITE`, `POURCENTAGE`, `JALON`) et les rubriques renseignées.
 */

import { z } from "zod";

import { texte } from "@/i18n/horsReact";
import type messages from "@/messages/fr.json";

import {
  categorieEvenement,
  conflitsIntraJournal,
  estPosteNuit,
  famillePosteJournal,
  HEURES_MAX_JOUR,
  horairesValides,
  jourSaisissable,
  LONGUEUR_MIN_DESCRIPTION_INCIDENT,
  LONGUEUR_MIN_MOTIF_CONFLIT,
  LONGUEUR_MIN_NOTE,
  lotsTravaillesDe,
  normaliserCodePoste,
  PHOTOS_MAX,
  PIECES_JOINTES_MAX,
  POSTES_JOURNAL,
  sectionsActives,
  tronquerNomFichier,
} from "./regles";
import type {
  ConditionsTravail,
  Conformite,
  DecideurIncident,
  EtatEquipement,
  GraviteIncident,
  Meteo,
  MotifArret,
  NatureBlocage,
  NatureEvenement,
  NiveauBlocage,
  PosteJournal,
  PreparationSaisie,
  ProprieteEquipement,
  QualiteExecution,
  SaisieRapport,
  TypeIncident,
} from "./types";

/* ------------------------------------------------------------------ *
 * Les listes fermées, dans l'ordre présenté au terrain.
 * ------------------------------------------------------------------ */

export const METEOS: readonly Meteo[] = ["ENSOLEILLE", "NUAGEUX", "PLUVIEUX", "ORAGEUX", "BRUMEUX"];
export const METEOS_NUIT: readonly Meteo[] = ["DEGAGE", "NUAGEUX", "PLUVIEUX", "ORAGEUX", "BRUMEUX"];
export const CONDITIONS_TRAVAIL: readonly ConditionsTravail[] = ["FAVORABLES", "DIFFICILES", "ARRET"];
export const MOTIFS_ARRET: readonly MotifArret[] = [
  "INTEMPERIES",
  "INCIDENT_SECURITE",
  "RUPTURE_APPROVISIONNEMENT",
  "INJONCTION_ADMINISTRATIVE",
  "GREVE_SOCIAL",
  "AUTRE",
];
export const QUALITES_EXECUTION: readonly QualiteExecution[] = ["CONFORME", "NON_CONFORME"];
export const CONFORMITES: readonly Conformite[] = ["CONFORME", "PARTIELLE", "NON_CONFORME"];
export const PROPRIETES_EQUIPEMENT: readonly ProprieteEquipement[] = ["ENTREPRISE", "LOCATION"];
export const ETATS_EQUIPEMENT: readonly EtatEquipement[] = ["BON", "ENTRETIEN", "PANNE"];
export const TYPES_INCIDENT: readonly TypeIncident[] = [
  "QUALITE",
  "SECURITE",
  "MATERIEL",
  "APPROVISIONNEMENT",
  "ADMINISTRATIF",
];
export const NATURES_EVENEMENT: readonly NatureEvenement[] = [
  "INCIDENT_SECURITE",
  "NON_CONFORMITE",
  "INCIDENT_MATERIEL",
  "DIFFICULTE_TECHNIQUE",
  "VISITE_INSTRUCTION",
  "EVENEMENT_PARTICULIER",
];
export const NATURES_BESOIN = ["RUPTURE", "URGENT"] as const;
export const GRAVITES: readonly GraviteIncident[] = ["MINEUR", "SIGNIFICATIF", "GRAVE"];
export const DECIDEURS: readonly DecideurIncident[] = [
  "REDACTION",
  "VALIDATION",
  "APPROBATION",
  "MAITRE_OEUVRE",
  "BUREAU_CONTROLE",
  "CLIENT",
  "AUTORITE",
];
export const NIVEAUX_BLOCAGE: readonly NiveauBlocage[] = ["MINEUR", "SIGNIFICATIF", "BLOQUANT"];
export const NATURES_BLOCAGE: readonly NatureBlocage[] = [
  "APPROVISIONNEMENT",
  "METEO",
  "MAIN_OEUVRE",
  "TECHNIQUE",
  "ADMINISTRATIF",
  "SECURITE",
];

export const HEURE_DEBUT_DEFAUT = "07:30";
export const HEURE_FIN_DEFAUT = "17:00";
export const HEURE_DEBUT_NUIT = "20:00";
export const HEURE_FIN_NUIT = "05:00";
export const HEURES_PAR_DEFAUT = "8";
export { POSTES_JOURNAL };

/* ------------------------------------------------------------------ *
 * La forme du formulaire.
 * ------------------------------------------------------------------ */

const photo = z.object({
  cle: z.string(),
  elementId: z.string().nullable(),
  url: z.string(),
  legende: z.string(),
  priseLe: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
});

const forme = z.object({
  date: z.string(),
  poste: z.string(),
  heureDebut: z.string(),
  heureFin: z.string(),
  arret: z.boolean(),
  motifArret: z.string(),
  precisionArret: z.string(),
  meteo: z.object({
    matin: z.string(),
    apresMidi: z.string(),
    nuit: z.string(),
    conditions: z.string(),
  }),
  equipes: z.array(
    z.object({
      equipeId: z.string(),
      presents: z.array(z.string()),
      retards: z.array(z.string()),
      heures: z.string(),
      qualite: z.string(),
      observation: z.string(),
      manawasPresents: z.boolean(),
      nombreManawas: z.string(),
    }),
  ),
  journaliers: z.object({
    actifs: z.boolean(),
    nombre: z.string(),
    heures: z.string(),
    corpsEtat: z.string(),
    observation: z.string(),
  }),
  motifConflitEquipes: z.string(),
  lotsTravailles: z.array(z.object({ lotId: z.string(), observation: z.string() })),
  activites: z.array(
    z.object({
      activiteId: z.string(),
      equipeIds: z.array(z.string()),
      journaliersAffectes: z.boolean(),
      quantiteJour: z.string(),
      pourcentageJour: z.string(),
      jalonAtteint: z.boolean(),
      localisation: z.string(),
      observation: z.string(),
    }),
  ),
  materiaux: z.array(
    z.object({
      articleId: z.string(),
      designation: z.string(),
      quantite: z.string(),
      unite: z.string(),
    }),
  ),
  livraisons: z.array(
    z.object({
      fournisseur: z.string(),
      designation: z.string(),
      quantite: z.string(),
      unite: z.string(),
      bonLivraison: z.string(),
      heure: z.string(),
      conformite: z.string(),
      observation: z.string(),
    }),
  ),
  besoins: z.array(
    z.object({
      nature: z.string(),
      articleId: z.string(),
      designation: z.string(),
      quantite: z.string(),
      unite: z.string(),
      observation: z.string(),
    }),
  ),
  equipements: z.array(
    z.object({
      cle: z.string(),
      equipementId: z.string(),
      horsParc: z.boolean(),
      designation: z.string(),
      reference: z.string(),
      propriete: z.string(),
      heuresUtilisation: z.string(),
      usage: z.string(),
      operateur: z.string(),
      etat: z.string(),
      dureeArret: z.string(),
      observation: z.string(),
    }),
  ),
  incidents: z.array(
    z.object({
      cle: z.string(),
      nature: z.string(),
      type: z.string(),
      heureDebut: z.string(),
      heureFin: z.string(),
      gravite: z.string(),
      decidePar: z.string(),
      description: z.string(),
      action: z.string(),
    }),
  ),
  blocages: z.array(
    z.object({
      cle: z.string(),
      blocageId: z.string(),
      elementId: z.string(),
      titre: z.string(),
      niveau: z.string(),
      nature: z.string(),
      description: z.string(),
      impact: z.string(),
    }),
  ),
  photos: z.array(photo),
  piecesJointes: z.array(
    z.object({
      cle: z.string(),
      nom: z.string(),
      type: z.string(),
      taille: z.number(),
      url: z.string(),
    }),
  ),
  previsions: z.array(
    z.object({
      activiteId: z.string(),
      equipeId: z.string(),
      activite: z.string(),
      equipe: z.string(),
      objectif: z.string(),
      prerequis: z.string(),
    }),
  ),
  passationSortante: z.string(),
  noteRedacteur: z.string(),
});

export type ValeursRapport = z.infer<typeof forme>;

/* ------------------------------------------------------------------ *
 * Les nombres tapés au clavier.
 * ------------------------------------------------------------------ */

export function versNombre(saisie: string): number | null {
  const propre = saisie.replace(/\s/g, "").replace(",", ".");
  if (propre === "") return null;
  const nombre = Number(propre);
  return Number.isFinite(nombre) ? nombre : null;
}

function enChaine(nombre: number | null | undefined): string {
  return nombre === null || nombre === undefined ? "" : String(nombre).replace(".", ",");
}

export function estRenseigne(saisie: string): boolean {
  return saisie.trim() !== "";
}

/* ------------------------------------------------------------------ *
 * Le schéma de soumission.
 * ------------------------------------------------------------------ */

type CleErreur = keyof (typeof messages)["journal"]["saisie"]["erreurs"];

const erreur = (cle: CleErreur, valeurs?: Record<string, string | number>) =>
  texte(`journal.saisie.erreurs.${cle}`, valeurs);

/**
 * Le schéma qu'un rapport doit satisfaire pour être **soumis**.
 * Un rapport rejeté (`REJETE`) conserve le droit d'être corrigé et resoumis même
 * au-delà de la fenêtre des 3 derniers jours ouvrés.
 */
export function schemaRapport(
  preparation: Pick<PreparationSaisie, "sections" | "aujourdhui" | "activites"> &
    Partial<
      Pick<
        PreparationSaisie,
        "equipes" | "joursSaisissables" | "estJourOuvre" | "rapport" | "materiaux" | "postesTravail"
      >
    >,
  options?: { conflitsInterJournaux?: number },
) {
  const feuilles = preparation.activites;
  const equipes = preparation.equipes ?? [];
  const postesTravail = preparation.postesTravail;
  const estCorrectionRejet = preparation.rapport?.statut === "REJETE";

  return forme.superRefine((valeurs, ctx) => {
    const signaler = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    const sections = sectionsActives(preparation.sections, valeurs.arret);
    const requis = erreur("requis");
    const poste = normaliserCodePoste(valeurs.poste);
    const famille = famillePosteJournal(poste, postesTravail);
    const nuit = estPosteNuit(poste, postesTravail);

    // 1. Fenêtre de saisie sur jours ouvrés.
    if (!estCorrectionRejet) {
      if (preparation.estJourOuvre === false) {
        signaler(["date"], erreur("jourNonOuvre"));
      } else if (
        !jourSaisissable(valeurs.date, preparation.aujourdhui, preparation.joursSaisissables)
      ) {
        signaler(["date"], erreur("dateHorsDelai"));
      }
    }

    // 2. Météo obligatoire adaptée au poste.
    if (!valeurs.meteo.conditions) signaler(["meteo", "conditions"], requis);
    if (nuit) {
      if (!valeurs.meteo.nuit) signaler(["meteo", "nuit"], requis);
    } else if (famille === "MATIN") {
      if (!valeurs.meteo.matin && !valeurs.meteo.apresMidi) {
        signaler(["meteo", "matin"], requis);
      }
    } else if (famille === "SOIR") {
      if (!valeurs.meteo.apresMidi && !valeurs.meteo.nuit && !valeurs.meteo.matin) {
        signaler(["meteo", "apresMidi"], requis);
      }
    } else {
      if (!valeurs.meteo.matin) signaler(["meteo", "matin"], requis);
      if (!valeurs.meteo.apresMidi) signaler(["meteo", "apresMidi"], requis);
    }

    // 3. Journée d'arrêt ou poste travaillé.
    if (valeurs.arret) {
      if (!valeurs.motifArret) signaler(["motifArret"], requis);
      if (valeurs.motifArret === "AUTRE" && !valeurs.precisionArret.trim()) {
        signaler(["precisionArret"], requis);
      }
      if (valeurs.heureDebut || valeurs.heureFin) {
        if (!valeurs.heureDebut) signaler(["heureDebut"], requis);
        if (!valeurs.heureFin) signaler(["heureFin"], requis);
        if (
          valeurs.heureDebut &&
          valeurs.heureFin &&
          !horairesValides(valeurs.heureDebut, valeurs.heureFin, poste, postesTravail)
        ) {
          signaler(["heureFin"], erreur("heuresIncoherentes"));
        }
      }
    } else {
      if (!valeurs.heureDebut) signaler(["heureDebut"], requis);
      if (!valeurs.heureFin) signaler(["heureFin"], requis);
      if (
        valeurs.heureDebut &&
        valeurs.heureFin &&
        !horairesValides(valeurs.heureDebut, valeurs.heureFin, poste, postesTravail)
      ) {
        signaler(
          ["heureFin"],
          nuit ? erreur("heuresNuitIdentiques") : erreur("heuresIncoherentes"),
        );
      }

      // Pointage par équipe + renfort manawas + bloc Journaliers (section `EQUIPES`).
      const pointagesActifs = new Set<string>();
      let journaliersActifsValides = false;
      if (sections.includes("EQUIPES")) {
        const doublons = conflitsIntraJournal(valeurs.equipes);
        valeurs.equipes.forEach((ligne, rang) => {
          const equipe = equipes.find((item) => item.equipeId === ligne.equipeId);
          if (!equipe) return;
          if (ligne.presents.some((pid) => doublons.has(pid))) {
            signaler(["equipes", rang, "presents"], erreur("doublonPersonneEquipe"));
          }
          const nbManawas =
            ligne.manawasPresents && estRenseigne(ligne.nombreManawas)
              ? versNombre(ligne.nombreManawas)
              : null;
          if (
            ligne.manawasPresents &&
            estRenseigne(ligne.nombreManawas) &&
            (nbManawas === null || nbManawas < 1 || !Number.isInteger(nbManawas))
          ) {
            signaler(["equipes", rang, "nombreManawas"], erreur("effectifJournaliers"));
          }
          const active = ligne.presents.length > 0 || ligne.manawasPresents;
          if (active) {
            const heures = versNombre(ligne.heures);
            if (heures === null || heures <= 0 || heures > HEURES_MAX_JOUR) {
              signaler(["equipes", rang, "heures"], erreur("heuresTravaillees", { max: HEURES_MAX_JOUR }));
            } else {
              pointagesActifs.add(ligne.equipeId);
            }
            if (equipe.qualite && ligne.presents.length > 0 && !ligne.qualite) {
              signaler(["equipes", rang, "qualite"], requis);
            }
            const manquants = equipe.membres.length - ligne.presents.length;
            if (
              equipe.membres.length > 0 &&
              ligne.presents.length > 0 &&
              (manquants > 0 || ligne.retards.length > 0) &&
              !ligne.observation.trim()
            ) {
              signaler(["equipes", rang, "observation"], erreur("motifAbsenceEquipe"));
            }
          }
        });

        const blocJActif = valeurs.journaliers.actifs;
        const nbJournaliers =
          blocJActif && estRenseigne(valeurs.journaliers.nombre)
            ? versNombre(valeurs.journaliers.nombre)
            : null;
        if (
          blocJActif &&
          estRenseigne(valeurs.journaliers.nombre) &&
          (nbJournaliers === null || nbJournaliers < 1 || !Number.isInteger(nbJournaliers))
        ) {
          signaler(["journaliers", "nombre"], erreur("effectifJournaliers"));
        }
        if (blocJActif) {
          const hJ = versNombre(valeurs.journaliers.heures);
          if (hJ === null || hJ <= 0 || hJ > HEURES_MAX_JOUR) {
            signaler(["journaliers", "heures"], erreur("heuresTravaillees", { max: HEURES_MAX_JOUR }));
          } else {
            journaliersActifsValides = true;
          }
        }

        if (
          (options?.conflitsInterJournaux ?? 0) > 0 &&
          valeurs.motifConflitEquipes.trim().length < LONGUEUR_MIN_MOTIF_CONFLIT
        ) {
          signaler(
            ["motifConflitEquipes"],
            erreur("motifConflitCourt", { min: LONGUEUR_MIN_MOTIF_CONFLIT }),
          );
        }
      }

      // Travaux réalisés par tâche feuille (3 modes de mesure) et garde-fou A3.
      // 0 tâche renseignée est autorisé en journée travaillée : la synthèse finale suffit.
      if (sections.includes("AVANCEMENT")) {
        valeurs.activites.forEach((ligne, rang) => {
          const feuille = feuilles[rang];
          if (!feuille) return;

          let aAvance = false;
          let mesureSaisieSansAvance = false;
          if (feuille.modeMesure === "POURCENTAGE") {
            if (estRenseigne(ligne.pourcentageJour)) {
              const pct = versNombre(ligne.pourcentageJour);
              if (pct === null || pct < 0 || pct > 100) {
                signaler(["activites", rang, "pourcentageJour"], erreur("pourcentage"));
              } else if (pct < feuille.pourcentageVeille) {
                signaler(
                  ["activites", rang, "pourcentageJour"],
                  erreur("pourcentageRecul", { acquis: feuille.pourcentageVeille }),
                );
              } else if (pct > feuille.pourcentageVeille) {
                aAvance = true;
              } else {
                mesureSaisieSansAvance = true;
              }
            }
          } else if (feuille.modeMesure === "JALON") {
            if (ligne.jalonAtteint) {
              aAvance = true;
            }
          } else if (estRenseigne(ligne.quantiteJour)) {
            const quantite = versNombre(ligne.quantiteJour);
            if (quantite === null || quantite < 0) {
              signaler(["activites", rang, "quantiteJour"], erreur("quantite"));
            } else if (quantite > 0) {
              aAvance = true;
            } else {
              mesureSaisieSansAvance = true;
            }
          }

          if (aAvance) {
            const aEquipe = ligne.equipeIds.some((eid) => pointagesActifs.has(eid));
            const aJournaliers = ligne.journaliersAffectes && journaliersActifsValides;
            if (ligne.equipeIds.length === 0 && !ligne.journaliersAffectes) {
              signaler(["activites", rang, "equipeIds"], erreur("equipeTravauxRequise"));
            } else if (!aEquipe && !aJournaliers) {
              signaler(["activites", rang, "equipeIds"], erreur("equipeTravauxSansPresent"));
            }
          } else if (
            (mesureSaisieSansAvance || estRenseigne(ligne.localisation)) &&
            !ligne.observation.trim()
          ) {
            signaler(
              ["activites", rang, "observation"],
              erreur("observationTacheSansAvancement"),
            );
          }
        });
      }

      if (valeurs.noteRedacteur.trim().length < LONGUEUR_MIN_NOTE) {
        signaler(["noteRedacteur"], erreur("noteCourte", { min: LONGUEUR_MIN_NOTE }));
      }
    }

    // 4. Rubriques communes (saisissables aussi lors d'une journée d'arrêt).
    if (sections.includes("MATERIAUX")) {
      const stocksMap = new Map(
        (preparation.materiaux ?? []).map((m) => [m.materiauId, m]),
      );
      const cumulParArticle = new Map<string, number>();
      valeurs.materiaux.forEach((ligne) => {
        const q = versNombre(ligne.quantite);
        if (ligne.articleId && q !== null && q > 0) {
          cumulParArticle.set(ligne.articleId, (cumulParArticle.get(ligne.articleId) ?? 0) + q);
        }
      });

      valeurs.materiaux.forEach((ligne, rang) => {
        const artId = ligne.articleId.trim();
        if (!artId) {
          signaler(["materiaux", rang, "articleId"], erreur("materiauRequis"));
        } else {
          const articleStock = stocksMap.get(artId);
          const disponible = articleStock
            ? Math.round(
                (articleStock.stockDebut + (articleStock.stockEnAttenteReception ?? 0)) * 1000,
              ) / 1000
            : 0;
          if (!articleStock || disponible <= 0) {
            signaler(["materiaux", rang, "articleId"], erreur("materiauHorsStock"));
          } else {
            const cumul = cumulParArticle.get(artId) ?? 0;
            if (cumul > disponible) {
              signaler(
                ["materiaux", rang, "quantite"],
                erreur("stockDepasse", {
                  disponible,
                  unite: articleStock.unite,
                }),
              );
            }
          }
        }
        const quantite = versNombre(ligne.quantite);
        if (quantite === null || quantite <= 0) {
          signaler(["materiaux", rang, "quantite"], erreur("quantiteConsommee"));
        }
      });
    }

    if (sections.includes("LIVRAISONS")) {
      valeurs.livraisons.forEach((ligne, rang) => {
        if (!ligne.fournisseur.trim()) signaler(["livraisons", rang, "fournisseur"], requis);
        if (!ligne.designation.trim()) signaler(["livraisons", rang, "designation"], requis);
        if (!ligne.unite.trim()) signaler(["livraisons", rang, "unite"], requis);
        if (!ligne.conformite) signaler(["livraisons", rang, "conformite"], requis);
        const quantite = versNombre(ligne.quantite);
        if (quantite === null || quantite <= 0) {
          signaler(["livraisons", rang, "quantite"], erreur("quantiteConsommee"));
        }
        if (ligne.conformite && ligne.conformite !== "CONFORME" && !ligne.observation.trim()) {
          signaler(["livraisons", rang, "observation"], erreur("livraisonNonConforme"));
        }
      });
    }

    if (sections.includes("EQUIPEMENTS")) {
      const parcVus = new Set<string>();
      valeurs.equipements.forEach((ligne, rang) => {
        if (!ligne.horsParc) {
          const eqId = ligne.equipementId.trim();
          if (!eqId) {
            signaler(["equipements", rang, "equipementId"], erreur("equipementParcRequis"));
          } else if (parcVus.has(eqId)) {
            signaler(["equipements", rang, "equipementId"], erreur("equipementParcDoublon"));
          } else {
            parcVus.add(eqId);
          }
        }
        if (!ligne.designation.trim()) signaler(["equipements", rang, "designation"], requis);
        if (!ligne.propriete) signaler(["equipements", rang, "propriete"], requis);
        if (!ligne.etat) signaler(["equipements", rang, "etat"], requis);
        if (ligne.etat === "BON") {
          const heures = versNombre(ligne.heuresUtilisation);
          if (heures === null || heures < 0 || heures > HEURES_MAX_JOUR) {
            signaler(
              ["equipements", rang, "heuresUtilisation"],
              erreur("heuresTravaillees", { max: HEURES_MAX_JOUR }),
            );
          }
        } else if (ligne.etat) {
          if (estRenseigne(ligne.heuresUtilisation)) {
            const heures = versNombre(ligne.heuresUtilisation);
            if (heures === null || heures < 0 || heures > HEURES_MAX_JOUR) {
              signaler(
                ["equipements", rang, "heuresUtilisation"],
                erreur("heuresTravaillees", { max: HEURES_MAX_JOUR }),
              );
            }
          }
          const arret = versNombre(ligne.dureeArret);
          if (arret === null || arret <= 0 || arret > HEURES_MAX_JOUR) {
            signaler(["equipements", rang, "dureeArret"], erreur("dureeArret", { max: HEURES_MAX_JOUR }));
          }
          if (!ligne.observation.trim()) {
            signaler(["equipements", rang, "observation"], erreur("panne"));
          }
        }
      });
    }

    const besoinsVus = new Set<string>();
    valeurs.besoins.forEach((besoin, rang) => {
      const artId = besoin.articleId.trim();
      const nature = besoin.nature === "URGENT" ? "URGENT" : "RUPTURE";
      if (!artId) {
        signaler(["besoins", rang, "articleId"], erreur("besoinArticleRequis"));
      } else {
        const cleDoublon = `${nature}:${artId}`;
        if (besoinsVus.has(cleDoublon)) {
          signaler(["besoins", rang, "articleId"], erreur("besoinDoublon"));
        } else {
          besoinsVus.add(cleDoublon);
        }
      }
      if (!besoin.designation.trim()) signaler(["besoins", rang, "designation"], requis);
      const quantite = versNombre(besoin.quantite);
      if (quantite === null || quantite <= 0) {
        signaler(["besoins", rang, "quantite"], erreur("quantiteConsommee"));
      }
    });

    valeurs.incidents.forEach((incident, rang) => {
      if (incident.heureDebut || incident.heureFin) {
        if (!incident.heureDebut) signaler(["incidents", rang, "heureDebut"], requis);
        if (!incident.heureFin) signaler(["incidents", rang, "heureFin"], requis);
        if (
          !nuit &&
          incident.heureDebut &&
          incident.heureFin &&
          incident.heureFin < incident.heureDebut
        ) {
          signaler(["incidents", rang, "heureFin"], erreur("heuresIncoherentes"));
        }
      }
      if (!incident.decidePar) signaler(["incidents", rang, "decidePar"], requis);
      if (incident.nature !== "VISITE_INSTRUCTION" && !incident.gravite) {
        signaler(["incidents", rang, "gravite"], requis);
      }
      if (incident.description.trim().length < LONGUEUR_MIN_DESCRIPTION_INCIDENT) {
        signaler(
          ["incidents", rang, "description"],
          erreur("descriptionCourte", { min: LONGUEUR_MIN_DESCRIPTION_INCIDENT }),
        );
      }
      if (
        incident.nature !== "VISITE_INSTRUCTION" &&
        incident.gravite &&
        incident.gravite !== "MINEUR" &&
        !incident.action.trim()
      ) {
        signaler(["incidents", rang, "action"], erreur("actionRequise"));
      }
    });

    valeurs.blocages.forEach((blocage, rang) => {
      if (!blocage.nature) signaler(["blocages", rang, "nature"], requis);
      if (blocage.description.trim().length < LONGUEUR_MIN_DESCRIPTION_INCIDENT) {
        signaler(
          ["blocages", rang, "description"],
          erreur("descriptionCourte", { min: LONGUEUR_MIN_DESCRIPTION_INCIDENT }),
        );
      }
      if (!blocage.impact.trim()) signaler(["blocages", rang, "impact"], requis);
    });

    if (valeurs.photos.length > PHOTOS_MAX) {
      signaler(["photos"], erreur("tropDePhotos", { max: PHOTOS_MAX }));
    }
    valeurs.photos.forEach((item, rang) => {
      if (!item.legende.trim()) {
        signaler(["photos", rang, "legende"], erreur("legendePhotoRequise"));
      }
    });

    if (valeurs.piecesJointes.length > PIECES_JOINTES_MAX) {
      signaler(["piecesJointes"], erreur("tropDePieces", { max: PIECES_JOINTES_MAX }));
    }

    valeurs.previsions.forEach((prevision, rang) => {
      if (!prevision.activite.trim()) signaler(["previsions", rang, "activite"], requis);
      if (!prevision.objectif.trim()) signaler(["previsions", rang, "objectif"], requis);
    });
  });
}

/* ------------------------------------------------------------------ *
 * Domaine ↔ formulaire.
 * ------------------------------------------------------------------ */

export function valeursDepuis(preparation: PreparationSaisie, date: string): ValeursRapport {
  const existant = preparation.rapport?.saisie;
  const poste = normaliserCodePoste(existant?.poste ?? preparation.poste);
  const famille = famillePosteJournal(poste, preparation.postesTravail);
  const nuit = estPosteNuit(poste, preparation.postesTravail);
  const parActivite = new Map(
    existant?.activites.map((ligne) => [ligne.activiteId, ligne]) ?? [],
  );
  const { reprises, meteoSuggeree } = preparation;
  const estArret = existant?.arret != null;
  const meteoNuitSuggeree =
    meteoSuggeree?.apresMidi === "ENSOLEILLE" ? "DEGAGE" : (meteoSuggeree?.apresMidi ?? "");
  const equipesInitiales = valeursEquipes(preparation);
  const equipesActivesInitiales = new Set(
    equipesInitiales
      .filter((eq) => eq.presents.length > 0 || eq.manawasPresents)
      .map((eq) => eq.equipeId),
  );

  return {
    date: existant?.date ?? date,
    poste,
    heureDebut: estArret
      ? ""
      : existant
        ? existant.heureDebut
        : preparation.horairesDefaut?.heureDebut ||
          (nuit ? HEURE_DEBUT_NUIT : HEURE_DEBUT_DEFAUT),
    heureFin: estArret
      ? ""
      : existant
        ? existant.heureFin
        : preparation.horairesDefaut?.heureFin || (nuit ? HEURE_FIN_NUIT : HEURE_FIN_DEFAUT),
    arret: estArret,
    motifArret: existant?.arret?.motif ?? "",
    precisionArret: existant?.arret?.precision ?? "",
    meteo: {
      matin: existant
        ? existant.meteo.matin
        : nuit || famille === "SOIR"
          ? ""
          : (meteoSuggeree?.matin ?? ""),
      apresMidi: existant
        ? existant.meteo.apresMidi
        : nuit || famille === "MATIN"
          ? ""
          : (meteoSuggeree?.apresMidi ?? ""),
      nuit: existant ? existant.meteo.nuit : nuit ? meteoNuitSuggeree : "",
      conditions: existant ? existant.meteo.conditions : (meteoSuggeree?.conditions ?? ""),
    },
    equipes: equipesInitiales,
    journaliers: {
      actifs: existant?.journaliers?.actifs ?? false,
      nombre: enChaine(existant?.journaliers?.nombre),
      heures: enChaine(existant?.journaliers?.heures) || HEURES_PAR_DEFAUT,
      corpsEtat: existant?.journaliers?.corpsEtat ?? "",
      observation: existant?.journaliers?.observation ?? "",
    },
    motifConflitEquipes: existant?.motifConflitEquipes ?? "",
    lotsTravailles: existant ? lotsTravaillesDe(existant, preparation.activites) : [],
    activites: preparation.activites.map((activite) => {
      const ligne = parActivite.get(activite.activiteId);
      const equipesDefaut =
        ligne?.equipeIds ??
        (activite.equipesAffectees.length === 1 &&
        equipesActivesInitiales.has(activite.equipesAffectees[0])
          ? [activite.equipesAffectees[0]]
          : []);
      return {
        activiteId: activite.activiteId,
        equipeIds: equipesDefaut.filter((id) => activite.equipesAffectees.includes(id)),
        journaliersAffectes: ligne?.journaliersAffectes ?? false,
        quantiteJour: enChaine(ligne?.quantiteJour),
        pourcentageJour: enChaine(ligne?.pourcentageJour),
        jalonAtteint: ligne?.jalonAtteint ?? false,
        localisation: ligne?.localisation ?? "",
        observation: ligne?.observation ?? "",
      };
    }),
    materiaux: (existant?.materiaux ?? []).map((ligne) => ({
      articleId: ligne.articleId ?? "",
      designation: ligne.designation,
      quantite: enChaine(ligne.quantite),
      unite: ligne.unite,
    })),
    livraisons: (existant?.livraisons ?? []).map((ligne) => ({
      fournisseur: ligne.fournisseur,
      designation: ligne.designation,
      quantite: enChaine(ligne.quantite),
      unite: ligne.unite,
      bonLivraison: ligne.bonLivraison,
      heure: ligne.heure,
      conformite: ligne.conformite,
      observation: ligne.observation,
    })),
    besoins: (existant?.besoins ?? []).map((besoin) => ({
      nature: besoin.nature,
      articleId: besoin.articleId ?? "",
      designation: besoin.designation,
      quantite: enChaine(besoin.quantite),
      unite: besoin.unite,
      observation: besoin.observation,
    })),
    equipements: existant
      ? existant.equipements.map((equipement) => ({
          cle: equipement.cle || nouvelleCle(),
          equipementId: equipement.equipementId ?? "",
          horsParc: Boolean(equipement.horsParc),
          designation: equipement.designation,
          reference: equipement.reference,
          propriete: equipement.propriete,
          heuresUtilisation: enChaine(equipement.heuresUtilisation),
          usage: equipement.usage,
          operateur: equipement.operateur,
          etat: equipement.etat || "BON",
          dureeArret: enChaine(equipement.dureeArret),
          observation: equipement.observation,
        }))
      : reprises.equipements.map((equipement) => {
          const eqParc = equipement.equipementId
            ? preparation.equipementsParc?.find((e) => e.equipementId === equipement.equipementId)
            : undefined;
          const etatInitial =
            eqParc?.statut === "EN_PANNE"
              ? "PANNE"
              : eqParc?.statut === "MAINTENANCE"
                ? "ENTRETIEN"
                : "BON";
          return {
            cle: nouvelleCle(),
            equipementId: equipement.equipementId ?? "",
            horsParc: Boolean(equipement.horsParc),
            designation: equipement.designation,
            reference: equipement.reference,
            propriete: equipement.propriete || "ENTREPRISE",
            heuresUtilisation: "",
            usage: equipement.usage ?? "",
            operateur: equipement.operateur,
            etat: etatInitial,
            dureeArret: "",
            observation: "",
          };
        }),
    incidents: (existant?.incidents ?? []).map((incident) => ({
      cle: incident.cle || nouvelleCle(),
      nature: incident.nature ?? "EVENEMENT_PARTICULIER",
      type: incident.type ?? "QUALITE",
      heureDebut: incident.heureDebut ?? "",
      heureFin: incident.heureFin ?? "",
      gravite: incident.gravite ?? "",
      decidePar: incident.decidePar ?? "REDACTION",
      description: incident.description ?? "",
      action: incident.action ?? "",
    })),
    blocages: (existant?.blocages ?? []).map((blocage) => ({
      cle: blocage.cle || nouvelleCle(),
      blocageId: blocage.blocageId ?? "",
      elementId: blocage.elementId ?? "",
      titre: blocage.titre ?? "",
      niveau: blocage.niveau,
      nature: blocage.nature ?? "",
      description: blocage.description ?? "",
      impact: blocage.impact ?? "",
    })),
    photos: (existant?.photos ?? []).map((item) => ({
      ...item,
      elementId: item.elementId ?? null,
    })),
    piecesJointes: existant?.piecesJointes ?? [],
    previsions: (existant?.previsions ?? []).map((prevision) => ({
      activiteId: prevision.activiteId ?? "",
      equipeId: prevision.equipeId ?? "",
      activite: prevision.activite,
      equipe: prevision.equipe,
      objectif: prevision.objectif,
      prerequis: prevision.prerequis,
    })),
    passationSortante: existant?.passationSortante ?? "",
    noteRedacteur: existant?.noteRedacteur ?? "",
  };
}

/**
 * Fusionne une copie locale restaurée avec la préparation fraîche du serveur
 * en raccordant `equipes` et `activites` par identifiant (jamais par position)
 * afin qu'un changement de l'arbre ou des équipes ne décale aucune saisie.
 */
export function fusionnerCopieLocale(
  serveur: ValeursRapport,
  copie: ValeursRapport,
  poste: PosteJournal,
): ValeursRapport {
  const equipesCopie = new Map(
    (copie.equipes ?? []).map((ligne) => [ligne.equipeId, ligne]),
  );
  const activitesCopie = new Map(
    (copie.activites ?? []).map((ligne) => [ligne.activiteId, ligne]),
  );

  return {
    ...serveur,
    ...copie,
    date: serveur.date,
    poste,
    meteo: {
      ...serveur.meteo,
      ...(copie.meteo ?? {}),
    },
    journaliers: {
      ...serveur.journaliers,
      ...(copie.journaliers ?? {}),
    },
    equipes: serveur.equipes.map((ligneServeur) => {
      const sauvegardee = equipesCopie.get(ligneServeur.equipeId);
      return sauvegardee ? { ...ligneServeur, ...sauvegardee, equipeId: ligneServeur.equipeId } : ligneServeur;
    }),
    activites: serveur.activites.map((ligneServeur) => {
      const sauvegardee = activitesCopie.get(ligneServeur.activiteId);
      return sauvegardee
        ? { ...ligneServeur, ...sauvegardee, activiteId: ligneServeur.activiteId }
        : ligneServeur;
    }),
  };
}

function nombrePourTransport(
  chaine: string,
  pourBrouillon: boolean,
  min = 0,
  max = 1e11,
): number | null {
  const valeur = versNombre(chaine);
  if (valeur === null) return null;
  if (!pourBrouillon) return valeur;
  if (valeur < min || valeur > max) return null;
  return valeur;
}

/**
 * Traduit l'état du formulaire en `SaisieRapport` du domaine.
 * En journée d'arrêt, seuls les travaux (`activites`, `lotsTravailles`), les équipes
 * et les journaliers ne partent pas.
 *
 * En mode `pourBrouillon: true`, les fautes de frappe numériques hors bornes ou un
 * doublon de personne en cours de correction sont assainis uniquement dans la charge
 * envoyée (sans modifier ce que le rédacteur voit à l'écran) pour garantir qu'un
 * brouillon s'enregistre toujours sans blocage.
 */
export function versSaisie(
  valeurs: ValeursRapport,
  preparation: Pick<PreparationSaisie, "projet" | "activites">,
  options?: { pourBrouillon?: boolean },
): SaisieRapport {
  const pourBrouillon = Boolean(options?.pourBrouillon);
  const saisie = versSaisieComplete(valeurs, preparation, pourBrouillon);
  if (!valeurs.arret) return saisie;
  return {
    ...saisie,
    heureDebut: "",
    heureFin: "",
    equipes: [],
    journaliers: { actifs: false, nombre: null, heures: null, corpsEtat: "", observation: "" },
    motifConflitEquipes: "",
    lotsTravailles: [],
    activites: [],
  };
}

function versSaisieComplete(
  valeurs: ValeursRapport,
  preparation: Pick<PreparationSaisie, "projet" | "activites">,
  pourBrouillon: boolean,
): SaisieRapport {
  const feuilles = preparation.activites;
  const feuillesParId = new Map(feuilles.map((f) => [f.activiteId, f]));
  const poste = (valeurs.poste || "JOURNEE") as PosteJournal;

  const activitesSoumises = valeurs.activites.flatMap((ligne, rang) => {
    const feuille = feuilles[rang];
    if (!feuille) return [];

    const loc = ligne.localisation.trim();
    const obs = ligne.observation.trim();
    const qSaisie = nombrePourTransport(ligne.quantiteJour, pourBrouillon, 0);
    const pctSaisi = nombrePourTransport(ligne.pourcentageJour, pourBrouillon, 0, 100);
    const aMesure =
      feuille.modeMesure === "POURCENTAGE"
        ? estRenseigne(ligne.pourcentageJour)
        : feuille.modeMesure === "JALON"
          ? ligne.jalonAtteint
          : estRenseigne(ligne.quantiteJour);
    const equipesValides = ligne.equipeIds.filter((id) => feuille.equipesAffectees.includes(id));
    const aEquipes = equipesValides.length > 0 || ligne.journaliersAffectes;

    if (!aMesure && !loc && !obs && !(pourBrouillon && aEquipes)) return [];

    return [
      {
        activiteId: ligne.activiteId,
        equipeIds: equipesValides,
        journaliersAffectes: ligne.journaliersAffectes,
        quantiteJour:
          feuille.modeMesure === "QUANTITE" ? (qSaisie ?? (loc || obs ? 0 : null)) : null,
        pourcentageJour:
          feuille.modeMesure === "POURCENTAGE"
            ? (pctSaisi ?? (loc || obs ? feuille.pourcentageVeille : null))
            : null,
        jalonAtteint: feuille.modeMesure === "JALON" ? ligne.jalonAtteint : false,
        localisation: loc,
        observation: obs,
      },
    ];
  });

  const lotsTravailles = [
    ...new Set(
      activitesSoumises
        .map((ligne) => feuillesParId.get(ligne.activiteId)?.lotId)
        .filter((id): id is string => Boolean(id)),
    ),
  ].map((lotId) => ({ lotId, observation: "" }));

  const personnesDejaPointees = new Set<string>();

  return {
    projetId: preparation.projet.id,
    date: valeurs.date,
    poste,
    heureDebut: valeurs.heureDebut,
    heureFin: valeurs.heureFin,
    arret: valeurs.arret
      ? {
          motif: (valeurs.motifArret || (pourBrouillon ? "" : "AUTRE")) as MotifArret,
          precision: valeurs.precisionArret.trim(),
        }
      : null,
    meteo: {
      matin: valeurs.meteo.matin as Meteo | "",
      apresMidi: valeurs.meteo.apresMidi as Meteo | "",
      nuit: (valeurs.meteo.nuit || "") as Meteo | "",
      conditions:
        valeurs.arret && valeurs.motifArret === "INTEMPERIES" && !valeurs.meteo.conditions
          ? "ARRET"
          : (valeurs.meteo.conditions as ConditionsTravail | ""),
    },
    equipes: valeurs.equipes.map((ligne) => {
      const nbManawas = ligne.manawasPresents
        ? nombrePourTransport(ligne.nombreManawas, pourBrouillon, 1, 10_000)
        : null;
      const presentsFiltres = pourBrouillon
        ? ligne.presents.filter((pid) => {
            if (personnesDejaPointees.has(pid)) return false;
            personnesDejaPointees.add(pid);
            return true;
          })
        : ligne.presents;
      const active = presentsFiltres.length > 0 || ligne.manawasPresents;
      return {
        equipeId: ligne.equipeId,
        presents: presentsFiltres,
        retards: ligne.retards.filter((id) => presentsFiltres.includes(id)),
        heures: active ? nombrePourTransport(ligne.heures, pourBrouillon, 0, HEURES_MAX_JOUR) : null,
        qualite: presentsFiltres.length > 0 ? (ligne.qualite as QualiteExecution | "") : "",
        observation: ligne.observation.trim(),
        manawasPresents: ligne.manawasPresents,
        nombreManawas:
          ligne.manawasPresents && nbManawas !== null && nbManawas >= 1
            ? Math.round(nbManawas)
            : null,
      };
    }),
    journaliers: valeurs.journaliers.actifs
      ? {
          actifs: true,
          nombre: (() => {
            const nb = nombrePourTransport(valeurs.journaliers.nombre, pourBrouillon, 1, 10_000);
            return nb !== null && nb >= 1 ? Math.round(nb) : null;
          })(),
          heures: nombrePourTransport(valeurs.journaliers.heures, pourBrouillon, 0, HEURES_MAX_JOUR),
          corpsEtat: valeurs.journaliers.corpsEtat.trim(),
          observation: valeurs.journaliers.observation.trim(),
        }
      : { actifs: false, nombre: null, heures: null, corpsEtat: "", observation: "" },
    motifConflitEquipes: valeurs.motifConflitEquipes.trim(),
    lotsTravailles,
    activites: activitesSoumises,
    materiaux: valeurs.materiaux.map((ligne) => ({
      articleId: ligne.articleId.trim() || null,
      designation: ligne.designation.trim(),
      quantite: nombrePourTransport(ligne.quantite, pourBrouillon, 0),
      unite: ligne.unite.trim(),
    })),
    livraisons: valeurs.livraisons.map((ligne) => ({
      fournisseur: ligne.fournisseur.trim(),
      designation: ligne.designation.trim(),
      quantite: nombrePourTransport(ligne.quantite, pourBrouillon, 0),
      unite: ligne.unite.trim(),
      bonLivraison: ligne.bonLivraison.trim(),
      heure: ligne.heure,
      conformite: (ligne.conformite || "CONFORME") as Conformite,
      observation: ligne.observation.trim(),
    })),
    besoins: valeurs.besoins.map((besoin) => ({
      nature: besoin.nature === "URGENT" ? "URGENT" : "RUPTURE",
      articleId: besoin.articleId.trim() || null,
      designation: besoin.designation.trim(),
      quantite: nombrePourTransport(besoin.quantite, pourBrouillon, 0),
      unite: besoin.unite.trim(),
      observation: besoin.observation.trim(),
    })),
    equipements: valeurs.equipements.map((ligne) => ({
      cle: ligne.cle || nouvelleCle(),
      equipementId: ligne.horsParc ? null : (ligne.equipementId.trim() || null),
      horsParc: ligne.horsParc,
      designation: ligne.designation.trim(),
      reference: ligne.reference.trim(),
      propriete: ligne.propriete as ProprieteEquipement | "",
      heuresUtilisation: nombrePourTransport(
        ligne.heuresUtilisation,
        pourBrouillon,
        0,
        HEURES_MAX_JOUR,
      ),
      usage: ligne.usage.trim(),
      operateur: ligne.operateur.trim(),
      etat: ligne.etat as EtatEquipement | "",
      dureeArret:
        ligne.etat === "BON"
          ? null
          : nombrePourTransport(ligne.dureeArret, pourBrouillon, 0, HEURES_MAX_JOUR),
      observation: ligne.observation.trim(),
    })),
    incidents: valeurs.incidents.map((incident) => ({
      cle: incident.cle,
      nature: incident.nature as NatureEvenement,
      type: categorieEvenement(
        incident.nature as NatureEvenement,
        incident.type as TypeIncident | "",
      ),
      heureDebut: incident.heureDebut,
      heureFin: incident.heureFin,
      gravite:
        incident.nature === "VISITE_INSTRUCTION"
          ? ""
          : (incident.gravite as GraviteIncident | ""),
      decidePar: incident.decidePar as DecideurIncident | "",
      description: incident.description.trim(),
      action: incident.action.trim(),
    })),
    blocages: valeurs.blocages.map((blocage) => ({
      cle: blocage.cle,
      blocageId: blocage.blocageId || null,
      elementId: blocage.elementId || null,
      titre: blocage.titre.trim(),
      niveau: (blocage.niveau || "SIGNIFICATIF") as NiveauBlocage,
      nature: blocage.nature as NatureBlocage | "",
      description: blocage.description.trim(),
      impact: blocage.impact.trim(),
    })),
    photos: valeurs.photos.map((item) => ({
      ...item,
      elementId: item.elementId || null,
    })),
    piecesJointes: valeurs.piecesJointes.map((piece) => ({
      ...piece,
      nom: tronquerNomFichier(piece.nom, 200),
    })),
    previsions: valeurs.previsions.map((prevision) => ({
      activiteId: prevision.activiteId || null,
      equipeId: prevision.equipeId || null,
      activite: prevision.activite.trim(),
      equipe: prevision.equipe.trim(),
      objectif: prevision.objectif.trim(),
      prerequis: prevision.prerequis.trim(),
    })),
    passationSortante: valeurs.passationSortante.trim(),
    noteRedacteur: valeurs.noteRedacteur.trim(),
  };
}

/* ------------------------------------------------------------------ *
 * Les lignes neuves des listes répétables.
 * ------------------------------------------------------------------ */

export function nouvelleCle(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const ligneMateriauVide = (): ValeursRapport["materiaux"][number] => ({
  articleId: "",
  designation: "",
  quantite: "",
  unite: "",
});

export const ligneLivraisonVide = (heure = ""): ValeursRapport["livraisons"][number] => ({
  fournisseur: "",
  designation: "",
  quantite: "",
  unite: "",
  bonLivraison: "",
  heure,
  conformite: "CONFORME",
  observation: "",
});

export const ligneEquipementVide = (): ValeursRapport["equipements"][number] => ({
  cle: nouvelleCle(),
  equipementId: "",
  horsParc: false,
  designation: "",
  reference: "",
  propriete: "ENTREPRISE",
  heuresUtilisation: "",
  usage: "",
  operateur: "",
  etat: "BON",
  dureeArret: "",
  observation: "",
});

export const besoinVide = (
  nature: (typeof NATURES_BESOIN)[number],
): ValeursRapport["besoins"][number] => ({
  nature,
  articleId: "",
  designation: "",
  quantite: "",
  unite: "",
  observation: "",
});

export const incidentVide = (
  nature: NatureEvenement = "INCIDENT_SECURITE",
): ValeursRapport["incidents"][number] => ({
  cle: nouvelleCle(),
  nature,
  type: categorieEvenement(nature, "QUALITE"),
  heureDebut: "",
  heureFin: "",
  gravite: nature === "VISITE_INSTRUCTION" ? "" : "MINEUR",
  decidePar: "REDACTION",
  description: "",
  action: "",
});

export const blocageVide = (): ValeursRapport["blocages"][number] => ({
  cle: nouvelleCle(),
  blocageId: "",
  elementId: "",
  titre: "",
  niveau: "SIGNIFICATIF",
  nature: "",
  description: "",
  impact: "",
});

export const previsionVide = (): ValeursRapport["previsions"][number] => ({
  activiteId: "",
  equipeId: "",
  activite: "",
  equipe: "",
  objectif: "",
  prerequis: "",
});

function valeursEquipes(preparation: PreparationSaisie): ValeursRapport["equipes"] {
  const existantes = new Map(
    (preparation.rapport?.saisie.equipes ?? []).map((ligne) => [ligne.equipeId, ligne]),
  );
  const veille = new Map(
    preparation.reprises.equipes.map((ligne) => [ligne.equipeId, ligne.presents]),
  );
  return preparation.equipes
    .filter((equipe) => equipe.presence)
    .map((equipe) => {
      const membres = new Set(equipe.membres.map((membre) => membre.personneId));
      const existante = existantes.get(equipe.equipeId);
      if (existante) {
        return {
          equipeId: equipe.equipeId,
          presents: existante.presents,
          retards: existante.retards,
          heures: enChaine(existante.heures),
          qualite: existante.qualite,
          observation: existante.observation,
          manawasPresents: existante.manawasPresents,
          nombreManawas: enChaine(existante.nombreManawas),
        };
      }
      // A1 & A2 : ne jamais pré-cocher une équipe en jour de repos ou affectée à un autre poste.
      const peutPreCocher = !equipe.enJourOff && equipe.correspondAuPoste !== false;
      return {
        equipeId: equipe.equipeId,
        presents: peutPreCocher
          ? (veille.get(equipe.equipeId) ?? []).filter((id) => membres.has(id))
          : [],
        retards: [],
        heures: HEURES_PAR_DEFAUT,
        qualite: "",
        observation: "",
        manawasPresents: false,
        nombreManawas: "",
      };
    });
}
