/**
 * Règles pures de comparaison et de réconciliation entre un planning
 * Microsoft Project (`.xml`) analysé et le planning/découpage actuel du projet.
 */

import { normaliserPourComparaison } from "@/components/ui/liste-filtrage";

import {
  aplatirTachesMsProject,
  datesEffectivesCase,
  diffJoursUtc,
  parserDateIsoUtc,
  type LigneApercuMsProject,
} from "./regles";
import type {
  AnalyseMsProject,
  CasePlanning,
  DependanceMsProject,
  DependancePlanning,
  TacheMsProject,
} from "./types";

export type StatutDiffTache = "AJOUTEE" | "MODIFIEE" | "INCHANGEE" | "ABSENTE_XML";

export type SortTacheAbsente = "CONSERVER" | "DESACTIVER" | "ASSOCIER";

export type ModeCalendrierImport = "APPLIQUER" | "FUSIONNER" | "CONSERVER";

export interface LignePlanActuel {
  caseItem: CasePlanning;
  profondeur: number;
  debut: string | null;
  fin: string | null;
}

export interface LigneDiffTache {
  cle: string;
  statut: StatutDiffTache;
  xml: LigneApercuMsProject | null;
  actuelle: LignePlanActuel | null;
  deltaDebutJours: number | null;
  deltaFinJours: number | null;
  aAvancementReel: boolean;
  estAssocieeManuellement: boolean;
}

export interface StatsComparaisonPlanning {
  ajoutees: number;
  modifiees: number;
  inchangees: number;
  absentesXml: number;
  avecAvancementReel: number;
  maxAvancementReel: number;
  horizonActuelDebut: string | null;
  horizonActuelFin: string | null;
  horizonXmlDebut: string | null;
  horizonXmlFin: string | null;
}

export interface DiffDependancesComparaison {
  ajoutees: number;
  supprimees: number;
  inchangees: number;
}

export interface ResultatComparaisonMsProject {
  lignes: LigneDiffTache[];
  nonAssocieesXml: LigneApercuMsProject[];
  dependances: DiffDependancesComparaison;
  stats: StatsComparaisonPlanning;
}

function aplatirCasesActuelles(
  cases: readonly CasePlanning[],
  profondeur = 0,
): LignePlanActuel[] {
  const resultat: LignePlanActuel[] = [];
  for (const c of cases) {
    const { debut, fin } = datesEffectivesCase(c);
    resultat.push({ caseItem: c, profondeur, debut, fin });
    if (c.enfants.length > 0) {
      resultat.push(...aplatirCasesActuelles(c.enfants, profondeur + 1));
    }
  }
  return resultat;
}

function ecartJoursIso(avantIso: string | null, apresIso: string | null): number | null {
  const dAvant = parserDateIsoUtc(avantIso);
  const dApres = parserDateIsoUtc(apresIso);
  if (!dAvant || !dApres) return null;
  return diffJoursUtc(dAvant, dApres);
}

function horizonCases(lignes: readonly LignePlanActuel[]): {
  debut: string | null;
  fin: string | null;
} {
  let debut: string | null = null;
  let fin: string | null = null;
  for (const item of lignes) {
    if (item.debut && (!debut || item.debut < debut)) debut = item.debut;
    if (item.fin && (!fin || item.fin > fin)) fin = item.fin;
  }
  return { debut, fin };
}

function tacheEstModifiee(
  xml: TacheMsProject,
  actuelle: LignePlanActuel,
  deltaDebut: number | null,
  deltaFin: number | null,
): boolean {
  if (deltaDebut !== null && deltaDebut !== 0) return true;
  if (deltaFin !== null && deltaFin !== 0) return true;
  if (Boolean(xml.debut) !== Boolean(actuelle.debut)) return true;
  if (Boolean(xml.fin) !== Boolean(actuelle.fin)) return true;
  if (
    normaliserPourComparaison(xml.libelle) !==
    normaliserPourComparaison(actuelle.caseItem.libelle)
  ) {
    return true;
  }
  return false;
}

/**
 * Compare le fichier XML MS Project analysé avec le planning actuel du projet
 * en tenant compte des associations manuelles choisies pour les tâches absentes.
 */
export function comparerPlanningXmlAvecActuel(
  analyse: AnalyseMsProject,
  casesActuelles: readonly CasePlanning[],
  dependancesActuelles: readonly DependancePlanning[],
  associationsManuelles: Record<string, string> = {},
): ResultatComparaisonMsProject {
  const xmlAplat = aplatirTachesMsProject(analyse.taches);
  const actuellesAplat = aplatirCasesActuelles(casesActuelles);

  const appariementsActuelVersXml = new Map<string, LigneApercuMsProject>();
  const xmlUtilises = new Set<string>();

  // Passe 0 : associations manuelles explicites de l'utilisateur
  const xmlParUid = new Map(xmlAplat.map((x) => [x.tache.uid, x]));
  for (const act of actuellesAplat) {
    const cibleUid = associationsManuelles[act.caseItem.id];
    if (!cibleUid || xmlUtilises.has(cibleUid)) continue;
    const trouve = xmlParUid.get(cibleUid);
    if (trouve) {
      appariementsActuelVersXml.set(act.caseItem.id, trouve);
      xmlUtilises.add(trouve.tache.uid);
    }
  }

  // Passes automatiques 1 → 3 : code exact, numéro+libellé normalisé, libellé normalisé
  const passes: ((act: CasePlanning, xml: TacheMsProject) => boolean)[] = [
    (act, xml) =>
      Boolean(act.code && xml.code) &&
      normaliserPourComparaison(act.code) === normaliserPourComparaison(xml.code),
    (act, xml) =>
      Boolean(act.numero && xml.numero) &&
      normaliserPourComparaison(act.numero ?? "") ===
        normaliserPourComparaison(xml.numero ?? "") &&
      normaliserPourComparaison(act.libelle) === normaliserPourComparaison(xml.libelle),
    (act, xml) =>
      normaliserPourComparaison(act.libelle) === normaliserPourComparaison(xml.libelle),
  ];

  for (const correspond of passes) {
    for (const act of actuellesAplat) {
      if (appariementsActuelVersXml.has(act.caseItem.id)) continue;
      const candidat = xmlAplat.find(
        (x) => !xmlUtilises.has(x.tache.uid) && correspond(act.caseItem, x.tache),
      );
      if (candidat) {
        appariementsActuelVersXml.set(act.caseItem.id, candidat);
        xmlUtilises.add(candidat.tache.uid);
      }
    }
  }

  const lignes: LigneDiffTache[] = [];
  let ajoutees = 0;
  let modifiees = 0;
  let inchangees = 0;
  let absentesXml = 0;
  let avecAvancementReel = 0;
  let maxAvancementReel = 0;

  for (const act of actuellesAplat) {
    const associeXml = appariementsActuelVersXml.get(act.caseItem.id) ?? null;
    const av = act.caseItem.avancement ?? 0;
    const aAvancementReel = av > 0;
    if (aAvancementReel) {
      avecAvancementReel += 1;
      if (av > maxAvancementReel) maxAvancementReel = av;
    }

    if (!associeXml) {
      absentesXml += 1;
      lignes.push({
        cle: `abs-${act.caseItem.id}`,
        statut: "ABSENTE_XML",
        xml: null,
        actuelle: act,
        deltaDebutJours: null,
        deltaFinJours: null,
        aAvancementReel,
        estAssocieeManuellement: false,
      });
      continue;
    }

    const deltaDebut = ecartJoursIso(act.debut, associeXml.tache.debut);
    const deltaFin = ecartJoursIso(act.fin, associeXml.tache.fin);
    const modifiee = tacheEstModifiee(associeXml.tache, act, deltaDebut, deltaFin);
    if (modifiee) modifiees += 1;
    else inchangees += 1;

    lignes.push({
      cle: `match-${act.caseItem.id}-${associeXml.tache.uid}`,
      statut: modifiee ? "MODIFIEE" : "INCHANGEE",
      xml: associeXml,
      actuelle: act,
      deltaDebutJours: deltaDebut,
      deltaFinJours: deltaFin,
      aAvancementReel,
      estAssocieeManuellement:
        associationsManuelles[act.caseItem.id] === associeXml.tache.uid,
    });
  }

  const nonAssocieesXml = xmlAplat.filter((x) => !xmlUtilises.has(x.tache.uid));
  for (const xmlItem of nonAssocieesXml) {
    ajoutees += 1;
    lignes.push({
      cle: `add-${xmlItem.tache.uid}`,
      statut: "AJOUTEE",
      xml: xmlItem,
      actuelle: null,
      deltaDebutJours: null,
      deltaFinJours: null,
      aAvancementReel: false,
      estAssocieeManuellement: false,
    });
  }

  const diffDeps = comparerDependances(
    analyse.dependances,
    dependancesActuelles,
    appariementsActuelVersXml,
  );
  const horizonAct = horizonCases(actuellesAplat);

  return {
    lignes,
    nonAssocieesXml,
    dependances: diffDeps,
    stats: {
      ajoutees,
      modifiees,
      inchangees,
      absentesXml,
      avecAvancementReel,
      maxAvancementReel,
      horizonActuelDebut: horizonAct.debut,
      horizonActuelFin: horizonAct.fin,
      horizonXmlDebut: analyse.projetXml.dateDebut,
      horizonXmlFin: analyse.projetXml.dateFin,
    },
  };
}

function comparerDependances(
  depsXml: readonly DependanceMsProject[],
  depsActuelles: readonly DependancePlanning[],
  appariements: Map<string, LigneApercuMsProject>,
): DiffDependancesComparaison {
  const actToXmlUid = new Map<string, string>();
  for (const [actId, xml] of appariements.entries()) {
    actToXmlUid.set(actId, xml.tache.uid);
  }
  const clesActuelles = new Set(
    depsActuelles.map((d) => {
      const pUid = actToXmlUid.get(d.predecesseurId) ?? d.predecesseurId;
      const sUid = actToXmlUid.get(d.successeurId) ?? d.successeurId;
      return `${pUid}->${sUid}:${d.typeLien}`;
    }),
  );
  const clesXml = new Set(
    depsXml.map((d) => `${d.predecesseurUid}->${d.successeurUid}:${d.type}`),
  );

  let inchangees = 0;
  let ajoutees = 0;
  for (const cle of clesXml) {
    if (clesActuelles.has(cle)) inchangees += 1;
    else ajoutees += 1;
  }
  let supprimees = 0;
  for (const cle of clesActuelles) {
    if (!clesXml.has(cle)) supprimees += 1;
  }
  return { ajoutees, supprimees, inchangees };
}

export function formaterDeltaJours(delta: number | null): string {
  if (delta === null || delta === 0) return "0 j";
  return `${delta > 0 ? `+${delta}` : delta} j`;
}
