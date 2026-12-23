/** Clés React Query du domaine Études & Visas techniques. */

export function cleDossiersEtudes(projetId: string) {
  return ["etudes", projetId, "dossiers"] as const;
}

export function cleVerrouEtudes(projetId: string) {
  return ["etudes", projetId, "verrou"] as const;
}
