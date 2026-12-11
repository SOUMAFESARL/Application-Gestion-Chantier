import { appliquerDocumentsAuPdf } from "@/features/documents";
import type { ReceptionChantier } from "@/features/stocks";
import type { CasePdf, CellulePdf, DocumentPdf } from "@/lib/export/documentPdf";
import {
  formaterDateHeure,
  formaterMontant,
  formaterQuantite,
} from "@/lib/format";

import { emetteurDocument } from "../projets/[id]/contenuFichePdf";
import type { SourcePdf } from "../rapports/GenerationDocumentPdf";

type Traduire = (cle: string, valeurs?: Record<string, string | number>) => string;

const TON_PDF_RECEPTION: Record<
  ReceptionChantier["statut"],
  "primaire" | "succes" | "avertissement" | "erreur" | "neutre"
> = {
  EN_ATTENTE_VALIDATION_CT: "avertissement",
  EN_ATTENTE_VALIDATION_CP: "primaire",
  VALIDE_WORKFLOW: "neutre",
  VALIDE_AVEC_JUSTIFICATIF: "succes",
  REJETE: "erreur",
};

export interface DonneesBrv extends SourcePdf {
  livraison: ReceptionChantier;
  projet: string;
  nature: string;
  voirMontants?: boolean;
  prixParArticle?: Map<string, number>;
  libelleMateriau: (id: string) => string;
  unite: (id: string) => string;
}

/**
 * Le bon de reception valide (BRV) imprimable — sans mention plateforme,
 * avec nom du fournisseur et montants conditionnes au droit `voir_montants`.
 */
export function contenuBrv(t: Traduire, donnees: DonneesBrv): DocumentPdf {
  const { livraison, entreprise, logo, documents, maintenant, voirMontants, prixParArticle } = donnees;
  const { emetteur, pied } = emetteurDocument(entreprise, "");
  const afficherPrix = Boolean(voirMontants && prixParArticle && prixParArticle.size > 0);

  let totalCentimes = 0;
  const lignes: CellulePdf[][] = livraison.lignes.map((ligne) => {
    const base: CellulePdf[] = [
      { texte: donnees.libelleMateriau(ligne.articleId), gras: true },
      { texte: donnees.unite(ligne.articleId) },
      { texte: formaterQuantite(ligne.quantiteAttendue) },
      { texte: formaterQuantite(ligne.quantiteRecue) },
      { texte: formaterQuantite(ligne.quantiteValidee), gras: true, ton: "succes" },
      ligne.conforme
        ? { texte: t("conforme"), ton: "succes" }
        : { texte: t("nonConforme", { motif: ligne.motif }), ton: "erreur" },
    ];
    if (afficherPrix) {
      const pu = prixParArticle?.get(ligne.articleId);
      const qte = ligne.quantiteValidee > 0 ? ligne.quantiteValidee : ligne.quantiteRecue;
      const sousTotal = pu !== undefined ? Math.round(pu * qte) : undefined;
      if (sousTotal !== undefined) totalCentimes += sousTotal;
      base.push(
        { texte: pu !== undefined ? formaterMontant(pu) : "-" },
        { texte: sousTotal !== undefined ? formaterMontant(sousTotal) : "-", gras: true },
      );
    }
    return base;
  });

  const signatures: CasePdf[] = [];
  if (livraison.magasinier) {
    signatures.push({
      role: t("roleMagasinier"),
      mention: t("mentionReception"),
      nom: livraison.magasinier.nom,
      detail: formaterDateHeure(livraison.recueLe),
    });
  }
  if (livraison.validationCT?.par) {
    signatures.push({
      role: t("roleCT"),
      mention: t("mentionValidation"),
      nom: livraison.validationCT.par.nom,
      detail: formaterDateHeure(livraison.validationCT.le),
    });
  }
  if (livraison.validationCP?.par) {
    signatures.push({
      role: t("roleCP"),
      mention: t("mentionValidation"),
      nom: livraison.validationCP.par.nom,
      detail: formaterDateHeure(livraison.validationCP.le),
    });
  }
  signatures.push({
    role: t("roleSysteme"),
    mention: t("mentionSysteme"),
    nom: livraison.numeroBrv ?? "",
    detail: formaterDateHeure(maintenant),
    accent: true,
  });

  const document: DocumentPdf = {
    nomFichier: `${livraison.numeroBrv ?? livraison.reference}.pdf`,
    entete: {
      emetteur,
      logo,
      titre: t("titre"),
      sousTitre: t("genereLe", { date: formaterDateHeure(maintenant) }),
      reference: livraison.numeroBrv ?? livraison.reference,
    },
    objet: {
      titre: t("objet", { projet: donnees.projet }),
      pastilles: [
        { texte: t(`statut.${livraison.statut}`), ton: TON_PDF_RECEPTION[livraison.statut] },
        {
          texte: donnees.nature,
          ton: livraison.estEquipement ? "secondaire" : "neutre",
        },
      ],
    },
    sections: [
      {
        titre: t("sectionReception"),
        blocs: [
          {
            type: "cles",
            elements: [
              { libelle: t("bonCommande"), valeur: livraison.bonCommandeReference },
              { libelle: t("fournisseur"), valeur: livraison.fournisseurNom || "-" },
              { libelle: t("livraison"), valeur: livraison.reference },
              { libelle: t("chantier"), valeur: donnees.projet },
              { libelle: t("recueLe"), valeur: formaterDateHeure(livraison.recueLe) },
              { libelle: t("photos"), valeur: String(livraison.photos.length) },
              ...(afficherPrix
                ? [{ libelle: t("montantTotal"), valeur: formaterMontant(totalCentimes) }]
                : []),
              ...(livraison.observation
                ? [{ libelle: t("observation"), valeur: livraison.observation, large: true }]
                : []),
            ],
          },
        ],
      },
      {
        titre: t("sectionLignes"),
        blocs: [
          {
            type: "tableau",
            tableau: {
              entetes: afficherPrix
                ? [
                    t("article"),
                    t("unite"),
                    t("attendu"),
                    t("recu"),
                    t("valide"),
                    t("conformite"),
                    t("prixUnitaire"),
                    t("sousTotal"),
                  ]
                : [
                    t("article"),
                    t("unite"),
                    t("attendu"),
                    t("recu"),
                    t("valide"),
                    t("conformite"),
                  ],
              lignes,
              largeurs: afficherPrix
                ? [0.24, 0.07, 0.09, 0.09, 0.09, 0.16, 0.13, 0.13]
                : [0.32, 0.08, 0.12, 0.12, 0.12, 0.24],
            },
            vide: t("aucuneLigne"),
          },
        ],
      },
      {
        titre: t("sectionJustificatif"),
        blocs: [
          livraison.justificatif
            ? {
                type: "cles",
                elements: [
                  { libelle: t("fichier"), valeur: livraison.justificatif.nom },
                  { libelle: t("empreinte"), valeur: livraison.justificatif.hash, large: true },
                ],
              }
            : { type: "paragraphe", texte: t("sansJustificatif") },
        ],
      },
      {
        titre: t("sectionSignatures"),
        accent: true,
        blocs: [
          { type: "signatures", cases: signatures },
          { type: "paragraphe", texte: t("mentionPied") },
        ],
      },
    ],
    pied: {
      gauche: pied,
      droite: (page, total) => t("page", { page, total }),
    },
  };

  return appliquerDocumentsAuPdf(document, documents);
}
