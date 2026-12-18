/**
 * L'export Excel (`.xlsx`) soigné, côté navigateur — avec chargement à la
 * demande d'`exceljs` pour ne pas alourdir le chargement initial des pages.
 */

import { neutraliserFormuleTableur } from "./securite";

interface OptionsXlsx {
  nomFeuille: string;
  entetes: string[];
  lignes: (string | number)[][];
  /** Nom de l'entreprise cliente affiché dans les métadonnées du classeur (omis si vide). */
  createur?: string;
}

const REGEX_DATE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const REGEX_HORODATAGE_ISO =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/;

function nettoyerNomFeuille(nom: string): string {
  const propre = nom
    .replace(/[*?:\\/\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (propre || "Export").slice(0, 31);
}

function parserDatePourExcel(
  texte: string,
): { date: Date; avecHeure: boolean } | null {
  const matchDate = REGEX_DATE_ISO.exec(texte);
  if (matchDate) {
    const [, y, m, d] = matchDate;
    const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    return Number.isNaN(dt.getTime()) ? null : { date: dt, avecHeure: false };
  }
  const matchDt = REGEX_HORODATAGE_ISO.exec(texte);
  if (matchDt) {
    const dt = new Date(texte);
    return Number.isNaN(dt.getTime()) ? null : { date: dt, avecHeure: true };
  }
  return null;
}

function preparerValeurCellule(valeur: string | number): {
  valeur: string | number | Date;
  format?: string;
} {
  if (typeof valeur === "number") {
    return {
      valeur,
      format: Number.isInteger(valeur) ? "#,##0" : "#,##0.##",
    };
  }
  const dateDetectee = parserDatePourExcel(valeur.trim());
  if (dateDetectee) {
    return {
      valeur: dateDetectee.date,
      format: dateDetectee.avecHeure ? "dd/mm/yyyy hh:mm" : "dd/mm/yyyy",
    };
  }
  return { valeur: neutraliserFormuleTableur(valeur) };
}

function largeurColonne(entete: string, valeurs: (string | number)[][], idx: number): number {
  let maxLen = entete.length;
  const limite = Math.min(valeurs.length, 400);
  for (let i = 0; i < limite; i++) {
    const brut = valeurs[i]?.[idx];
    if (brut !== undefined && brut !== null) {
      const len = String(brut).length;
      if (len > maxLen) maxLen = len;
    }
  }
  return Math.min(46, Math.max(12, maxLen + 4));
}

/** Génère un classeur `.xlsx` avec en-têtes figés, filtres auto, types et largeurs ajustées. */
export async function genererXlsxTableau({
  nomFeuille,
  entetes,
  lignes,
  createur,
}: OptionsXlsx): Promise<Blob> {
  const ExcelJS = await import("exceljs");
  const classeur = new ExcelJS.Workbook();
  const createurPropre = createur?.trim();
  if (createurPropre) {
    classeur.creator = createurPropre;
  }
  classeur.created = new Date();

  const feuille = classeur.addWorksheet(nettoyerNomFeuille(nomFeuille), {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const ligneEntete = feuille.addRow(entetes.map((e) => neutraliserFormuleTableur(e)));
  ligneEntete.height = 26;
  ligneEntete.eachCell((cellule) => {
    cellule.font = { bold: true, size: 11, color: { argb: "FF0F172A" } };
    cellule.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEDF2EE" },
    };
    cellule.alignment = { vertical: "middle", horizontal: "left" };
    cellule.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "medium", color: { argb: "FF64748B" } },
    };
  });

  lignes.forEach((ligne, indexLigne) => {
    const cellules = ligne.map(preparerValeurCellule);
    const ligneExcel = feuille.addRow(cellules.map((c) => c.valeur));
    ligneExcel.height = 20;
    const estPair = indexLigne % 2 === 1;

    ligneExcel.eachCell({ includeEmpty: true }, (cellule, colNumero) => {
      const conf = cellules[colNumero - 1];
      if (conf?.format) {
        cellule.numFmt = conf.format;
      }
      cellule.font = { size: 10, color: { argb: "FF1E293B" } };
      cellule.alignment = {
        vertical: "middle",
        horizontal: typeof conf?.valeur === "number" ? "right" : "left",
      };
      if (estPair) {
        cellule.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }
      cellule.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });
  });

  if (entetes.length > 0) {
    feuille.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: entetes.length },
    };
    feuille.columns.forEach((colonne, index) => {
      colonne.width = largeurColonne(entetes[index] ?? "", lignes, index);
    });
  }

  const buffer = await classeur.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function telechargerXlsx(blob: Blob, nomFichier: string): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nomFichier.endsWith(".xlsx") ? nomFichier : `${nomFichier}.xlsx`;
  lien.click();
  URL.revokeObjectURL(url);
}
