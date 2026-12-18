function normaliserComparaisonListe(texte: string): string {
  return texte
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "OE")
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function sansPlurielFinalListe(texte: string): string {
  return texte
    .split(" ")
    .map((mot) =>
      mot.length > 3 && (mot.endsWith("s") || mot.endsWith("x")) ? mot.slice(0, -1) : mot,
    )
    .join(" ");
}

export function normaliserPourComparaison(texte: string): string {
  return normaliserComparaisonListe(texte);
}

/**
 * Filtre insensible aux accents, à la casse et au pluriel final simple.
 * Partagé entre `Combobox` et `ComboboxMultiple`.
 */
export function filtrerOptionListe(valeurBrute: string, recherche: string): number {
  const terme = normaliserComparaisonListe(recherche);
  if (!terme) return 1;
  const libelle = normaliserComparaisonListe(valeurBrute.split(" :: ")[0] ?? valeurBrute);
  if (libelle.includes(terme)) return 1;
  const termeSingulier = sansPlurielFinalListe(terme);
  if (termeSingulier !== terme && libelle.includes(termeSingulier)) return 0.5;
  return 0;
}
