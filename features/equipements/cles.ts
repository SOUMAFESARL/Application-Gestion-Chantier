export const CLE_EQUIPEMENTS = ["equipements", "liste"] as const;

export const CLES_EQUIPEMENTS = {
  tous: ["equipements"] as const,
  liste: CLE_EQUIPEMENTS,
  detail: (id: string) => ["equipements", "detail", id] as const,
};
