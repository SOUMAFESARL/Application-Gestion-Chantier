/**
 * L'export PDF d'un tableau, cote navigateur — avec en-tete et pied de page unifies.
 *
 * **jsPDF est charge a la demande** pour ne pas peser sur le chargement initial.
 */

import {
  filtrerMentionsEntetePdf,
  type ImagePdf,
  lirePaletteCharte,
  propreTextePdf,
} from "./documentPdf";

interface OptionsPdf {
  titre: string;
  /** Une ligne sous le titre : date d'edition, nombre de lignes... */
  sousTitre?: string;
  entetes: string[];
  lignes: (string | number)[][];
  entete?: {
    emetteur?: string;
    logo?: ImagePdf | null;
    lignes?: string[];
  };
  pied?: {
    lignes?: string[];
    pageLibelle?: (page: number, total: number) => string;
  };
}

/** Dimensions A4 paysage en millimetres. */
const PAGE_LARGEUR = 297;
const PAGE_HAUTEUR = 210;
const MARGE = 12;
const LARGEUR = PAGE_LARGEUR - 2 * MARGE;
const DROITE = PAGE_LARGEUR - MARGE;
const LIGNE_MENTION = 3.2;

/**
 * Le PDF est rendu en `Blob`, pas enregistre d'office : l'ecran le montre
 * d'abord en apercu, et c'est de la qu'on choisit de le telecharger ou de
 * l'imprimer.
 */
export async function genererPdfTableau({
  titre,
  sousTitre,
  entetes,
  lignes,
  entete,
  pied,
}: OptionsPdf): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const palette = lirePaletteCharte();
  const propre = propreTextePdf;

  const aLogo = Boolean(entete?.logo);
  const emetteur = (entete?.emetteur ?? "").trim();
  const mentionsEntete = filtrerMentionsEntetePdf(
    entete?.lignes ?? [],
    emetteur,
    aLogo,
  );
  const lignesEnteteCoupees = mentionsEntete.flatMap(
    (ligne) => doc.splitTextToSize(propre(ligne), LARGEUR) as string[],
  );

  const textePied = (pied?.lignes ?? []).map((l) => l.trim()).filter(Boolean).join(" \u00b7 ");
  const fnPage = pied?.pageLibelle ?? ((page: number, total: number) => `Page ${page} / ${total}`);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  const largeurPagination = doc.getTextWidth(propre(fnPage(999, 999))) + 6;
  const largeurPiedGauche = Math.max(LARGEUR - largeurPagination, 60);
  doc.setFontSize(6.5);
  const lignesPiedCoupees = textePied
    ? (doc.splitTextToSize(propre(textePied), largeurPiedGauche) as string[]).slice(0, 3)
    : [];
  const hauteurPied = Math.max(lignesPiedCoupees.length, 1) * LIGNE_MENTION;
  const margeBas = 14 + hauteurPied;

  let curseur = MARGE;
  const aIdentite = Boolean(entete?.logo || (!aLogo && emetteur) || lignesEnteteCoupees.length > 0);
  if (aIdentite) {
    if (entete?.logo) {
      const echelle = Math.min(34 / entete.logo.largeur, 14 / entete.logo.hauteur);
      const largeur = entete.logo.largeur * echelle;
      const hauteur = entete.logo.hauteur * echelle;
      doc.addImage(entete.logo.donnees, "PNG", MARGE, curseur, largeur, hauteur);
      curseur += hauteur + 2;
    } else if (emetteur) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(...palette.texte);
      doc.text(propre(emetteur), MARGE, curseur + 4.5);
      curseur += 7;
    }

    if (lignesEnteteCoupees.length > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(...palette.attenue);
      lignesEnteteCoupees.forEach((ligne, rang) => {
        doc.text(propre(ligne), MARGE, curseur + 2.5 + rang * LIGNE_MENTION);
      });
      curseur += lignesEnteteCoupees.length * LIGNE_MENTION + 2.5;
    }

    doc.setDrawColor(...palette.accent);
    doc.setLineWidth(0.7);
    doc.line(MARGE, curseur, DROITE, curseur);
    curseur += 6;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...palette.texte);
  doc.text(propre(titre), MARGE, curseur + 4);
  curseur += 6;
  if (sousTitre) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...palette.attenue);
    doc.text(propre(sousTitre), MARGE, curseur + 3);
    curseur += 5;
  }

  autoTable(doc, {
    head: [entetes.map(propre)],
    body: lignes.map((ligne) => ligne.map((v) => propre(String(v)))),
    startY: curseur + 3,
    margin: { left: MARGE, right: MARGE, top: MARGE, bottom: margeBas },
    theme: "plain",
    styles: { fontSize: 8, cellPadding: 1.8, textColor: palette.texte },
    headStyles: {
      fillColor: palette.sombre,
      textColor: palette.blanc,
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: palette.fondLigne },
  });

  const total = doc.getNumberOfPages();
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page);
    const hautPied = PAGE_HAUTEUR - 10 - hauteurPied;
    doc.setDrawColor(...palette.filet);
    doc.setLineWidth(0.25);
    doc.line(MARGE, hautPied, DROITE, hautPied);
    if (lignesPiedCoupees.length > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(...palette.attenue);
      lignesPiedCoupees.forEach((ligne, rang) => {
        doc.text(propre(ligne), MARGE, hautPied + 4 + rang * LIGNE_MENTION);
      });
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...palette.attenue);
    doc.text(propre(fnPage(page, total)), DROITE, hautPied + 4, { align: "right" });
  }

  return doc.output("blob");
}
