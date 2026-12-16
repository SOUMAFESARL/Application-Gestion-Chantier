/** Types du domaine Études & Circuit de Visas techniques (`BET → Normalisation → MOE`). */

export const ETAPES_VISA = ["BET", "NORMALISATION", "MOE"] as const;
export type EtapeVisa = (typeof ETAPES_VISA)[number];

export const VERDICTS_VISA = ["EN_ATTENTE", "VSO", "VAO", "REFUSE"] as const;
export type VerdictVisa = (typeof VERDICTS_VISA)[number];

export type PorteeLivrable = "GLOBAL" | "CIBLE";

export interface RevisionLivrable {
  id: string;
  indice: string;
  nomFichier: string;
  dateDepot: string;
  commentaire: string;
}

export interface DecisionEtapeVisa {
  etape: EtapeVisa;
  verdict: VerdictVisa;
  date: string | null;
  observation: string;
}

export interface LivrableEtude {
  id: string;
  code: string;
  titre: string;
  portee: PorteeLivrable;
  elementId: string | null;
  elementLibelle: string | null;
  revisionCourante: string;
  revisions: RevisionLivrable[];
  circuit: Record<EtapeVisa, DecisionEtapeVisa>;
  creeLe: string;
  modifieLe: string;
}
