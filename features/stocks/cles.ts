export const CLE_STOCK = ["stocks", "etat"] as const;

export const CLES_STOCKS = {
  etat: (projetId: string, lectureDetaillee: boolean) =>
    [...CLE_STOCK, projetId, lectureDetaillee] as const,
  ruptures: (projetId: string) => [...CLE_STOCK, "ruptures", projetId] as const,
  articlesCatalogue: () => [...CLE_STOCK, "articles-catalogue"] as const,
  journal: (projetId?: string) => [...CLE_STOCK, "journal", projetId] as const,
};
