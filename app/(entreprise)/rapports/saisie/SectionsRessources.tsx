"use client";

import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";

import { Badge } from "@/components/ui";
import { unitesProposees } from "@/features/chantier";
import type { AlerteImmediate, MateriauDisponible } from "@/features/chantier";
import {
  besoinVide,
  CONFORMITES,
  ETATS_EQUIPEMENT,
  ligneEquipementVide,
  ligneLivraisonVide,
  ligneMateriauVide,
  NATURES_BESOIN,
  PROPRIETES_EQUIPEMENT,
  type ValeursRapport,
} from "@/features/chantier/validations";

import { BoutonAlerteImmediate } from "./BoutonAlerteImmediate";
import {
  BoutonAjout,
  CarteLigne,
  ChampPuces,
  ChampTexte,
  PAIRE,
  RANGEE,
  Signal,
  SousRubrique,
  useErreurSection,
} from "./elementsSaisie";
import { BadgeAlerte, type EtatAlerte } from "./SectionsEvenements";

function heureCourante(): string {
  const maintenant = new Date();
  return `${String(maintenant.getHours()).padStart(2, "0")}:${String(maintenant.getMinutes()).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ *
 * Les matériaux consommés — saisis librement avec quantité numérique et unité.
 * ------------------------------------------------------------------ */

export function SectionMateriaux({ materiaux }: { materiaux: MateriauDisponible[] }) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "materiaux" });
  const valeurs = useWatch({ control, name: "materiaux" });
  const erreur = useErreurSection("materiaux");
  const idDesignations = useId();
  const idUnites = useId();

  return (
    <SousRubrique
      titre={t("sections.materiaux")}
      description={t("materiaux.description")}
      erreur={erreur}
    >
      <datalist id={idDesignations}>
        {materiaux.map((materiau) => (
          <option key={materiau.materiauId} value={materiau.designation} />
        ))}
      </datalist>
      <datalist id={idUnites}>
        {unitesProposees(materiaux).map((unite) => (
          <option key={unite} value={unite} />
        ))}
      </datalist>
      {lignes.fields.map((ligne, rang) => (
        <CarteLigne
          key={ligne.id}
          titre={valeurs[rang]?.designation || t("materiaux.titre", { rang: rang + 1 })}
          libelleSupprimer={t("materiaux.supprimer", { rang: rang + 1 })}
          onSupprimer={() => lignes.remove(rang)}
        >
          <ChampTexte
            name={`materiaux.${rang}.designation`}
            libelle={t("materiaux.designation")}
            placeholder={t("materiaux.designationExemple")}
            list={idDesignations}
            autoComplete="off"
            requis
          />
          <div className={PAIRE}>
            <ChampTexte
              name={`materiaux.${rang}.quantite`}
              libelle={t("materiaux.consomme")}
              inputMode="decimal"
              placeholder="0"
              requis
            />
            <ChampTexte
              name={`materiaux.${rang}.unite`}
              libelle={t("materiaux.unite")}
              placeholder={t("materiaux.uniteExemple")}
              list={idUnites}
              autoComplete="off"
              requis
            />
          </div>
        </CarteLigne>
      ))}
      <BoutonAjout onClick={() => lignes.append(ligneMateriauVide())}>{t("materiaux.ajouter")}</BoutonAjout>
    </SousRubrique>
  );
}

/* ------------------------------------------------------------------ *
 * Les livraisons reçues — structurées en quantité numérique + unité.
 * ------------------------------------------------------------------ */

export function SectionLivraisons({ materiaux }: { materiaux: MateriauDisponible[] }) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "livraisons" });
  const valeurs = useWatch({ control, name: "livraisons" });
  const erreur = useErreurSection("livraisons");
  const idDesignations = useId();
  const idUnites = useId();

  return (
    <SousRubrique
      titre={t("sections.livraisons")}
      description={t("livraisons.description")}
      erreur={erreur}
    >
      <datalist id={idDesignations}>
        {materiaux.map((materiau) => (
          <option key={materiau.materiauId} value={materiau.designation} />
        ))}
      </datalist>
      <datalist id={idUnites}>
        {unitesProposees(materiaux).map((unite) => (
          <option key={unite} value={unite} />
        ))}
      </datalist>
      {lignes.fields.map((ligne, rang) => {
        const conformite = valeurs[rang]?.conformite;
        return (
          <CarteLigne
            key={ligne.id}
            titre={valeurs[rang]?.designation || t("livraisons.titre", { rang: rang + 1 })}
            libelleSupprimer={t("livraisons.supprimer", { rang: rang + 1 })}
            onSupprimer={() => lignes.remove(rang)}
          >
            <div className={RANGEE}>
              <ChampTexte
                name={`livraisons.${rang}.designation`}
                libelle={t("livraisons.designation")}
                list={idDesignations}
                autoComplete="off"
                requis
              />
              <ChampTexte name={`livraisons.${rang}.fournisseur`} libelle={t("livraisons.fournisseur")} requis />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <ChampTexte
                name={`livraisons.${rang}.quantite`}
                libelle={t("livraisons.quantite")}
                inputMode="decimal"
                placeholder="0"
                requis
              />
              <ChampTexte
                name={`livraisons.${rang}.unite`}
                libelle={t("materiaux.unite")}
                placeholder={t("materiaux.uniteExemple")}
                list={idUnites}
                autoComplete="off"
                requis
              />
              <ChampTexte name={`livraisons.${rang}.heure`} libelle={t("livraisons.heure")} type="time" />
              <ChampTexte name={`livraisons.${rang}.bonLivraison`} libelle={t("livraisons.bon")} />
            </div>
            <ChampPuces
              name={`livraisons.${rang}.conformite`}
              libelle={t("livraisons.conformite")}
              requis
              colonnes={3}
              options={CONFORMITES.map((valeur) => ({
                valeur,
                libelle: tEnum(`conformite.${valeur}`),
                ton: valeur === "CONFORME" ? "succes" : valeur === "PARTIELLE" ? "avertissement" : "erreur",
              }))}
            />
            {conformite && conformite !== "CONFORME" && (
              <ChampTexte
                name={`livraisons.${rang}.observation`}
                libelle={t("livraisons.anomalie")}
                placeholder={t("livraisons.anomalieExemple")}
                requis
              />
            )}
          </CarteLigne>
        );
      })}
      <BoutonAjout onClick={() => lignes.append(ligneLivraisonVide(heureCourante()))}>
        {t("livraisons.ajouter")}
      </BoutonAjout>
    </SousRubrique>
  );
}

/* ------------------------------------------------------------------ *
 * Les engins et équipements — heures d'utilisation, usage et alerte panne.
 * ------------------------------------------------------------------ */

export function SectionEquipements({
  alertes,
  enLigne = true,
  onEnvoyerAlerte,
}: {
  alertes: Record<string, EtatAlerte>;
  enLigne?: boolean;
  onEnvoyerAlerte?: (alerte: AlerteImmediate) => void;
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "equipements" });
  const valeurs = useWatch({ control, name: "equipements" });
  const erreur = useErreurSection("equipements");

  return (
    <SousRubrique
      titre={t("sections.equipements")}
      description={t("equipements.description")}
      erreur={erreur}
    >
      {lignes.fields.map((ligne, rang) => {
        const courant = valeurs[rang];
        const etat = courant?.etat;
        const cleAlerte = courant?.cle ? `equipement:${courant.cle}` : "";
        return (
          <CarteLigne
            key={ligne.id}
            titre={courant?.designation || t("equipements.titre", { rang: rang + 1 })}
            complement={
              <span className="flex flex-wrap items-center gap-1.5">
                {cleAlerte && <BadgeAlerte etat={alertes[cleAlerte]} />}
                {etat && etat !== "BON" && (
                  <Badge variante={etat === "PANNE" ? "erreur" : "avertissement"}>
                    {t(`equipements.etats.${etat}`)}
                  </Badge>
                )}
              </span>
            }
            libelleSupprimer={t("equipements.supprimer", { rang: rang + 1 })}
            onSupprimer={() => lignes.remove(rang)}
          >
            <div className={RANGEE}>
              <ChampTexte
                name={`equipements.${rang}.designation`}
                libelle={t("equipements.designation")}
                placeholder={t("equipements.designationExemple")}
                requis
              />
              <ChampTexte name={`equipements.${rang}.reference`} libelle={t("equipements.reference")} />
            </div>
            <div className={RANGEE}>
              {(!etat || etat === "BON") && (
                <ChampTexte
                  name={`equipements.${rang}.heuresUtilisation`}
                  libelle={t("equipements.utilisation")}
                  placeholder={t("equipements.utilisationExemple")}
                  inputMode="decimal"
                  suffixe={t("unites.heures")}
                  requis={etat === "BON"}
                />
              )}
              <ChampTexte name={`equipements.${rang}.operateur`} libelle={t("equipements.operateur")} />
            </div>
            <ChampTexte
              name={`equipements.${rang}.usage`}
              libelle={t("equipements.usage")}
              placeholder={t("equipements.usageExemple")}
            />
            <ChampPuces
              name={`equipements.${rang}.propriete`}
              libelle={t("equipements.propriete")}
              requis
              colonnes={2}
              options={PROPRIETES_EQUIPEMENT.map((valeur) => ({ valeur, libelle: tEnum(`propriete.${valeur}`) }))}
            />
            <ChampPuces
              name={`equipements.${rang}.etat`}
              libelle={t("equipements.etat")}
              requis
              colonnes={3}
              options={ETATS_EQUIPEMENT.map((valeur) => ({
                valeur,
                libelle: t(`equipements.etats.${valeur}`),
                ton: valeur === "BON" ? "succes" : valeur === "ENTRETIEN" ? "avertissement" : "erreur",
              }))}
            />
            {etat && etat !== "BON" && (
              <ChampTexte
                name={`equipements.${rang}.dureeArret`}
                libelle={t("equipements.dureeArret")}
                placeholder={t("equipements.dureeArretExemple")}
                inputMode="decimal"
                suffixe={t("unites.heures")}
                requis
              />
            )}
            <ChampTexte
              name={`equipements.${rang}.observation`}
              libelle={etat === "PANNE" ? t("equipements.panne") : t("equipements.observation")}
              placeholder={etat === "BON" ? undefined : t("equipements.panneExemple")}
              requis={Boolean(etat && etat !== "BON")}
            />
            {etat === "PANNE" && (
              <>
                <Signal ton="erreur" icone={<TriangleAlert />}>
                  {t("equipements.panneNotification")}
                </Signal>
                {courant?.cle && (
                  <BoutonAlerteImmediate
                    alerte={{
                      type: "EQUIPEMENT_PANNE",
                      cle: `equipement:${courant.cle}`,
                      description: `${courant.designation || ""} ${courant.observation || ""}`.trim(),
                    }}
                    alertes={alertes}
                    enLigne={enLigne}
                    onEnvoyerAlerte={onEnvoyerAlerte}
                  />
                )}
              </>
            )}
          </CarteLigne>
        );
      })}
      <BoutonAjout onClick={() => lignes.append(ligneEquipementVide())}>{t("equipements.ajouter")}</BoutonAjout>
    </SousRubrique>
  );
}

/* ------------------------------------------------------------------ *
 * Les ruptures de stock et les besoins urgents — quantité numérique + unité.
 * ------------------------------------------------------------------ */

export function SectionBesoins({ materiaux }: { materiaux: MateriauDisponible[] }) {
  const t = useTranslations("journal.saisie");
  const { control } = useFormContext<ValeursRapport>();
  const lignes = useFieldArray({ control, name: "besoins" });
  const valeurs = useWatch({ control, name: "besoins" });
  const idDesignations = useId();
  const idUnites = useId();

  return (
    <SousRubrique titre={t("sections.besoins")} description={t("besoins.description")}>
      <datalist id={idDesignations}>
        {materiaux.map((materiau) => (
          <option key={materiau.materiauId} value={materiau.designation} />
        ))}
      </datalist>
      <datalist id={idUnites}>
        {unitesProposees(materiaux).map((unite) => (
          <option key={unite} value={unite} />
        ))}
      </datalist>
      {lignes.fields.map((ligne, rang) => {
        const nature = valeurs[rang]?.nature === "URGENT" ? "URGENT" : "RUPTURE";
        return (
          <CarteLigne
            key={ligne.id}
            titre={t("besoins.titre", { nature: t(`besoins.natures.${nature}`), rang: rang + 1 })}
            libelleSupprimer={t("besoins.supprimer", { rang: rang + 1 })}
            onSupprimer={() => lignes.remove(rang)}
          >
            <ChampPuces
              name={`besoins.${rang}.nature`}
              libelle={t("besoins.nature")}
              masquerLibelle
              colonnes={2}
              options={NATURES_BESOIN.map((valeur) => ({
                valeur,
                libelle: t(`besoins.natures.${valeur}`),
                ton: valeur === "RUPTURE" ? "erreur" : "avertissement",
              }))}
            />
            <ChampTexte
              name={`besoins.${rang}.designation`}
              libelle={t("besoins.designation")}
              list={idDesignations}
              autoComplete="off"
              requis
            />
            <div className={PAIRE}>
              <ChampTexte
                name={`besoins.${rang}.quantite`}
                libelle={t("besoins.quantite")}
                inputMode="decimal"
                placeholder="0"
                requis={nature === "URGENT"}
              />
              <ChampTexte
                name={`besoins.${rang}.unite`}
                libelle={t("materiaux.unite")}
                placeholder={t("materiaux.uniteExemple")}
                list={idUnites}
                autoComplete="off"
              />
            </div>
            <ChampTexte
              name={`besoins.${rang}.observation`}
              libelle={t("besoins.observation")}
              placeholder={t("besoins.observationExemple")}
            />
          </CarteLigne>
        );
      })}
      <div className={PAIRE}>
        {NATURES_BESOIN.map((nature) => (
          <BoutonAjout key={nature} onClick={() => lignes.append(besoinVide(nature))}>
            {t(`besoins.natures.${nature}`)}
          </BoutonAjout>
        ))}
      </div>
    </SousRubrique>
  );
}
