import type {
  DecisionEtapeVisa,
  EtapeVisa,
  LivrableEtude,
  PorteeLivrable,
  VerdictVisa,
} from "./types";
import { ETAPES_VISA } from "./types";

function cleStockageVisas(projetId: string): string {
  return `ccd-etudes-visas-${projetId}`;
}

function nouvelIdentifiant(prefixe: string): string {
  return `${prefixe}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function circuitInitial(): Record<EtapeVisa, DecisionEtapeVisa> {
  return {
    BET: { etape: "BET", verdict: "EN_ATTENTE", date: null, observation: "" },
    NORMALISATION: { etape: "NORMALISATION", verdict: "EN_ATTENTE", date: null, observation: "" },
    MOE: { etape: "MOE", verdict: "EN_ATTENTE", date: null, observation: "" },
  };
}

/** Indice suivant lors d'une reprise de document (`A → B → C…`). */
export function indiceRevisionSuivant(indiceActuel: string): string {
  const lettre = indiceActuel.trim().toUpperCase();
  if (lettre.length === 1 && lettre >= "A" && lettre < "Z") {
    return String.fromCharCode(lettre.charCodeAt(0) + 1);
  }
  return `${lettre || "A"}1`;
}

/** Statut global synthétique du circuit `BET → Normalisation → MOE`. */
export function verdictGlobalLivrable(livrable: LivrableEtude): VerdictVisa {
  for (const etape of ETAPES_VISA) {
    if (livrable.circuit[etape].verdict === "REFUSE") return "REFUSE";
  }
  const moe = livrable.circuit.MOE.verdict;
  if (moe === "VSO" || moe === "VAO") return moe;
  return "EN_ATTENTE";
}

/** Étape courante active dans le circuit (`BET`, sinon `NORMALISATION`, sinon `MOE`). */
export function etapeActiveCircuit(livrable: LivrableEtude): EtapeVisa {
  for (const etape of ETAPES_VISA) {
    const verdict = livrable.circuit[etape].verdict;
    if (verdict === "EN_ATTENTE" || verdict === "REFUSE") return etape;
  }
  return "MOE";
}

export function lireLivrablesEtudesSimules(projetId: string): LivrableEtude[] {
  if (typeof window === "undefined") return [];
  try {
    const brut = window.localStorage.getItem(cleStockageVisas(projetId));
    if (!brut) return [];
    const liste = JSON.parse(brut);
    return Array.isArray(liste) ? (liste as LivrableEtude[]) : [];
  } catch {
    return [];
  }
}

export function enregistrerLivrablesEtudesSimules(
  projetId: string,
  livrables: readonly LivrableEtude[],
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(cleStockageVisas(projetId), JSON.stringify(livrables));
  } catch {
    // Quota local dépassé ou stockage privé indisponible
  }
}

export function creerLivrableEtude(saisie: {
  code: string;
  titre: string;
  portee: PorteeLivrable;
  elementId: string | null;
  elementLibelle: string | null;
  nomFichier: string;
  commentaire: string;
}): LivrableEtude {
  const maintenant = new Date().toISOString();
  const indice = "A";
  const nomFichier = saisie.nomFichier.trim() || `${saisie.code.trim()}_IndA.pdf`;
  return {
    id: nouvelIdentifiant("livrable"),
    code: saisie.code.trim(),
    titre: saisie.titre.trim(),
    portee: saisie.portee,
    elementId: saisie.portee === "CIBLE" ? saisie.elementId : null,
    elementLibelle: saisie.portee === "CIBLE" ? saisie.elementLibelle : null,
    revisionCourante: indice,
    revisions: [
      {
        id: nouvelIdentifiant("rev"),
        indice,
        nomFichier,
        dateDepot: maintenant,
        commentaire: saisie.commentaire.trim(),
      },
    ],
    circuit: circuitInitial(),
    creeLe: maintenant,
    modifieLe: maintenant,
  };
}

export function deposerNouvelleRevision(
  livrable: LivrableEtude,
  saisie: { nomFichier: string; commentaire: string },
): LivrableEtude {
  const maintenant = new Date().toISOString();
  const nouvelIndice = indiceRevisionSuivant(livrable.revisionCourante);
  return {
    ...livrable,
    revisionCourante: nouvelIndice,
    revisions: [
      {
        id: nouvelIdentifiant("rev"),
        indice: nouvelIndice,
        nomFichier: saisie.nomFichier.trim() || `${livrable.code}_Ind${nouvelIndice}.pdf`,
        dateDepot: maintenant,
        commentaire: saisie.commentaire.trim(),
      },
      ...livrable.revisions,
    ],
    circuit: circuitInitial(),
    modifieLe: maintenant,
  };
}

export function enregistrerDecisionVisa(
  livrable: LivrableEtude,
  etape: EtapeVisa,
  verdict: Exclude<VerdictVisa, "EN_ATTENTE">,
  observation: string,
): LivrableEtude {
  const maintenant = new Date().toISOString();
  return {
    ...livrable,
    circuit: {
      ...livrable.circuit,
      [etape]: {
        etape,
        verdict,
        date: maintenant,
        observation: observation.trim(),
      },
    },
    modifieLe: maintenant,
  };
}
