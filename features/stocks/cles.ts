export const CLE_STOCK = ["stocks", "etat"] as const;

export const CLES_STOCKS = {
  etat: (projetId: string, lectureDetaillee: boolean) =>
    [...CLE_STOCK, projetId, lectureDetaillee] as const,
  journal: (projetId?: string) => [...CLE_STOCK, "journal", projetId] as const,
};
