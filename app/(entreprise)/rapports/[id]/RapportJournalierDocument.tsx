"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Eye, FileDown, MapPin, Maximize2, MessageSquareText, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  VisionneuseDocumentModal,
  type CibleApercuDocument,
} from "@/components/metier/ApercuDocument";
import { Badge, EtatChargement, EtatErreur } from "@/components/ui";
import {
  activitesActives,
  activitesDuRapport,
  avancementActivite,
  cumulActivite,
  enAlerteStock,
  estPosteNuit,
  formatDocument,
  libelleModeLot,
  libellePosteJournal,
  presenceSuffisante,
  retardPoints,
  stockFin,
  tailleKo,
  tauxPresence,
  totauxEffectifs,
  totauxEquipes,
} from "@/features/chantier";
import type { RapportJournalier } from "@/features/chantier";
import { lireRapport } from "@/features/chantier/adaptateur";
import { cleRapport } from "@/features/chantier/cles";
import { ErreurApi } from "@/lib/api/erreurs";
import { ABSENT, formaterDate, formaterDateHeure, formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

import { FOND_INDICATEUR } from "../../projets/classes";
import type { FondIndicateur } from "../../projets/classes";
import {
  TEINTE_CONDITIONS,
  TEINTE_METEO,
  TON_BLOCAGE,
  TON_CONFORMITE,
  TON_EQUIPEMENT,
  TON_GRAVITE,
} from "../classes";
import { BadgeSituation } from "../composants";
import {
  BandeauChiffresDocument,
  BandeauDocument,
  BarreDocument,
  CircuitSignatures,
  CORPS_PAPIER,
  EnTeteDocument,
  GrilleInfos,
  PAPIER,
  PiedDocument,
  SectionDocument,
  TableauDocument,
} from "../document";
import type { ElementChiffreDocument } from "../document";
import { usePdfRapportServeur } from "../GenerationDocumentPdf";
import { SignatureRapport } from "./SignatureRapport";
import { VisionneusePhotos } from "../VisionneusePhotos";

/**
 * Le rapport journalier officiel du chantier : pointage nominatif par équipe,
 * avancement des feuilles selon leurs trois modes de mesure (`QUANTITE`,
 * `POURCENTAGE`, `JALON`), stocks et livraisons consolidés, besoins urgents,
 * matériels, événements, blocages persistants, preuves photos et circuit de
 * signatures (`REDACTION` → `VALIDATION` → `APPROBATION`).
 */
export function RapportJournalierDocument({ id }: { id: string }) {
  const t = useTranslations("journal.rapport");
  const requete = useQuery({
    queryKey: cleRapport(id),
    queryFn: ({ signal }) => lireRapport(id, signal),
  });

  if (requete.isPending) return <EtatChargement />;
  if (requete.isError) {
    const introuvable = requete.error instanceof ErreurApi && requete.error.statut === 404;
    return (
      <EtatErreur
        message={introuvable ? t("introuvable") : t("erreurChargement")}
        onReessayer={introuvable ? undefined : () => void requete.refetch()}
      />
    );
  }

  return <Document rapport={requete.data} />;
}

function Document({ rapport }: { rapport: RapportJournalier }) {
  const t = useTranslations("journal.rapport");
  const tCircuit = useTranslations("journal.circuit");
  const tMode = useTranslations("projets.tiroirCreation.modeExecution");
  const tEnum = useTranslations("journal.enumerations");
  const tApercu = useTranslations("uiGenerique.apercuDocument");
  const format = useFormatter();
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const [apercuPiece, setApercuPiece] = useState<CibleApercuDocument | null>(null);

  const jour = format.dateTime(new Date(`${rapport.date}T00:00:00Z`), {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
  const reference = rapport.reference ?? "";
  const retard = retardPoints(rapport);
  const totaux =
    rapport.equipes.length > 0
      ? totauxEquipes(rapport.equipes)
      : rapport.effectifs
        ? totauxEffectifs(rapport.effectifs)
        : null;
  const presence = totaux?.taux ?? tauxPresence(rapport.effectifPresent, rapport.effectifPrevu);
  const livraisonsPartielles = rapport.livraisons.filter(
    (livraison) => livraison.conformite !== "CONFORME",
  ).length;
  const incidentsMajeurs = rapport.listeIncidents.filter(
    (incident) => incident.gravite !== "" && incident.gravite !== "MINEUR",
  ).length;
  const incidentsGraves = rapport.listeIncidents.filter(
    (incident) => incident.gravite === "GRAVE",
  ).length;
  const blocagesBloquants = rapport.listeBlocages.filter(
    (blocage) => blocage.niveau === "BLOQUANT",
  ).length;

  const activites = activitesDuRapport(rapport);
  const separateurNoms = t("separateurNoms");
  const sections = [
    "identification",
    "meteo",
    rapport.equipes.length > 0 || rapport.journaliers.actifs
      ? "equipes"
      : rapport.effectifs
        ? "effectifs"
        : null,
    "avancement",
    "materiaux",
    "livraisons",
    rapport.besoins.length > 0 ? "besoins" : null,
    "equipements",
    "incidents",
    "blocages",
    "photos",
    "documents",
    "previsions",
    "note",
    "circuit",
  ].filter((cle): cle is string => cle !== null);
  const numero = (cle: string) => sections.indexOf(cle) + 1;
  const roles = {
    REDACTION: tCircuit("role.REDACTION"),
    VALIDATION: tCircuit("role.VALIDATION"),
    APPROBATION: tCircuit("role.APPROBATION"),
  };
  const { pdf, indicateur } = usePdfRapportServeur(rapport.id, t("titre"), rapport.reference);

  const elementsChiffres: ElementChiffreDocument[] = [
    {
      libelle: t("chiffres.avancement"),
      valeur:
        rapport.avancement !== null
          ? t("pourcent", { valeur: formaterQuantite(rapport.avancement) })
          : ABSENT,
      detail:
        retard !== null
          ? retard > 0
            ? t("chiffres.retard", {
                points: formaterQuantite(retard),
                theorique: formaterQuantite(rapport.avancementTheorique),
              })
            : t("chiffres.alHeure", {
                theorique: formaterQuantite(rapport.avancementTheorique),
              })
          : t("chiffres.nonMesure"),
      ton:
        retard !== null
          ? retard >= 10
            ? "erreur"
            : retard > 0
              ? "avertissement"
              : "neutre"
          : "neutre",
    },
    {
      libelle: t("chiffres.effectifs"),
      valeur:
        rapport.effectifPresent !== null && rapport.effectifPrevu
          ? t("fraction", { a: rapport.effectifPresent, b: rapport.effectifPrevu })
          : rapport.effectifPresent !== null
            ? String(rapport.effectifPresent)
            : ABSENT,
      detail:
        presence !== null
          ? t("chiffres.presence", { taux: presence })
          : rapport.effectifPresent !== null
            ? t("chiffres.presentsSurSite")
            : t("chiffres.aucunPointage"),
      ton:
        presence !== null && presence < 65
          ? "erreur"
          : presence !== null && presence < 85
            ? "avertissement"
            : "neutre",
    },
    {
      libelle: t("chiffres.heures"),
      valeur:
        totaux && totaux.heures > 0
          ? t("heures", { valeur: formaterQuantite(totaux.heures) })
          : t("heures", { valeur: 0 }),
      detail:
        totaux && totaux.heures > 0
          ? t("chiffres.heuresDetail")
          : t("chiffres.heuresSousTraitant"),
      ton: "neutre",
    },
    {
      libelle: t("chiffres.activites"),
      valeur: t("fraction", { a: activitesActives(activites), b: activites.length }),
      detail: t("chiffres.activitesDetail"),
      ton: "neutre",
    },
    {
      libelle: t("chiffres.livraisons"),
      valeur: rapport.livraisons.length,
      detail:
        rapport.livraisons.length > 0
          ? t("chiffres.livraisonsDetail", { n: livraisonsPartielles })
          : t("chiffres.aucuneLivraison"),
      ton: livraisonsPartielles > 0 ? "avertissement" : "neutre",
    },
    {
      libelle: t("chiffres.incidents"),
      valeur: rapport.listeIncidents.length,
      detail:
        rapport.listeIncidents.length > 0
          ? t("chiffres.incidentsDetail", { n: incidentsMajeurs })
          : t("chiffres.aucunIncident"),
      ton:
        incidentsGraves > 0
          ? "erreur"
          : rapport.listeIncidents.length > 0
            ? "avertissement"
            : "neutre",
    },
    {
      libelle: t("chiffres.blocages"),
      valeur: rapport.listeBlocages.length,
      detail:
        rapport.listeBlocages.length > 0
          ? t("chiffres.blocagesDetail")
          : t("chiffres.aucunBlocage"),
      ton:
        blocagesBloquants > 0
          ? "erreur"
          : rapport.listeBlocages.length > 0
            ? "avertissement"
            : "neutre",
    },
    {
      libelle: t("chiffres.photos"),
      valeur: rapport.listePhotos.length,
      detail: t("chiffres.photosDetail"),
      ton: "neutre",
    },
  ];

  const posteAffiche = libellePosteJournal(
    rapport.poste,
    rapport.posteLibelle,
    (famille) => t(`postes.${famille}`),
  );
  const estNuit = rapport.posteFamille === "NUIT" || estPosteNuit(rapport.poste);

  return (
    <div className="flex flex-col gap-4">
      <BarreDocument
        titre={t("titrePage", { chantier: rapport.chantier.projetNom, jour })}
        pdf={pdf}
        badges={
          <>
            {rapport.poste !== "JOURNEE" && (
              <Badge variante="information">{posteAffiche}</Badge>
            )}
            {rapport.demarreSousDerogation && (
              <Badge variante="avertissement">{t("badgeDerogationEtudes")}</Badge>
            )}
            <Badge variante="neutre">{t("lotsValeur", { n: rapport.lots.length })}</Badge>
            <BadgeSituation situation={rapport.situation} />
          </>
        }
      />

      <article className={PAPIER}>
        <EnTeteDocument
          etiquetteDocument={t("etiquetteDocument")}
          titre={t("titreCartouche", {
            chantier: rapport.chantier.projetNom,
            jour: formaterDate(rapport.date),
          })}
          sousTitre={t("sousTitre")}
          badges={
            <>
              {rapport.poste !== "JOURNEE" && (
                <Badge variante="information">{posteAffiche}</Badge>
              )}
              {rapport.demarreSousDerogation && (
                <Badge variante="avertissement">{t("badgeDerogationEtudes")}</Badge>
              )}
              <BadgeSituation situation={rapport.situation} />
              {reference && <Badge variante="neutre">{reference}</Badge>}
            </>
          }
          bandeau={
            rapport.arret ? (
              <BandeauDocument ton="avertissement">
                <span className="font-semibold">
                  {rapport.arret.precision
                    ? t("arretBandeauPrecision", {
                        motif: t(`motifsArret.${rapport.arret.motif}`),
                        precision: rapport.arret.precision,
                      })
                    : t("arretBandeau", { motif: t(`motifsArret.${rapport.arret.motif}`) })}
                </span>
              </BandeauDocument>
            ) : null
          }
        />

        <div className={CORPS_PAPIER}>
          <SectionDocument numero={numero("identification")} titre={t("sections.identification")}>
            <div className="grid gap-4 lg:grid-cols-2">
              <GrilleInfos
                titre={t("identification")}
                lignes={[
                  [t("projet"), rapport.chantier.projetNom],
                  [t("referenceProjet"), rapport.chantier.projetReference],
                  [t("numero"), reference],
                  [
                    t("localisation"),
                    <span key="loc" className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5 text-neutral-400" aria-hidden="true" />
                      {rapport.localisation}
                    </span>,
                  ],
                ]}
              />
              <GrilleInfos
                titre={t("intervenants")}
                lignes={[
                  [roles.REDACTION, rapport.intervenants.redacteur],
                  [roles.VALIDATION, rapport.intervenants.validateurs],
                  [roles.APPROBATION, rapport.intervenants.approbateurs],
                  [
                    t("date"),
                    <span key="date" className="capitalize">
                      {jour}
                    </span>,
                  ],
                  [
                    t("horaires"),
                    rapport.heureDebut && rapport.heureFin
                      ? t("horairesValeur", { debut: rapport.heureDebut, fin: rapport.heureFin })
                      : t("sansObjet"),
                  ],
                  [t("statutLigne"), <BadgeSituation key="statut" situation={rapport.situation} />],
                ]}
              />
            </div>

            <BandeauChiffresDocument colonnes={4} elements={elementsChiffres} />
          </SectionDocument>

          <SectionDocument numero={numero("meteo")} titre={t("sections.meteo")}>
            <div
              className={cn(
                "grid gap-3",
                estNuit ? "sm:grid-cols-2" : "sm:grid-cols-3",
              )}
            >
              {(
                [
                  ...(estNuit
                    ? [
                        [
                          t("meteo.nuit"),
                          rapport.meteo.nuit ? tEnum(`meteo.${rapport.meteo.nuit}`) : t("neant"),
                          TEINTE_METEO.ciel,
                        ] satisfies [string, string, FondIndicateur],
                      ]
                    : [
                        [
                          t("meteo.matin"),
                          rapport.meteo.matin ? tEnum(`meteo.${rapport.meteo.matin}`) : t("neant"),
                          TEINTE_METEO.ciel,
                        ] satisfies [string, string, FondIndicateur],
                        [
                          t("meteo.apresMidi"),
                          rapport.meteo.apresMidi
                            ? tEnum(`meteo.${rapport.meteo.apresMidi}`)
                            : t("neant"),
                          TEINTE_METEO.ciel,
                        ] satisfies [string, string, FondIndicateur],
                      ]),
                  [
                    t("meteo.conditions"),
                    rapport.meteo.conditions
                      ? tEnum(`conditions.${rapport.meteo.conditions}`)
                      : t("neant"),
                    rapport.meteo.conditions
                      ? TEINTE_CONDITIONS[rapport.meteo.conditions]
                      : "neutre",
                  ] satisfies [string, string, FondIndicateur],
                ]
              ).map(([libelle, valeur, teinte]) => (
                <div
                  key={libelle}
                  className={cn(
                    "rounded-cadre border px-3 py-2 break-inside-avoid",
                    FOND_INDICATEUR[teinte],
                  )}
                >
                  <span className="block text-xs text-neutral-500">{libelle}</span>
                  <span className="text-sm font-semibold text-neutral-900">{valeur}</span>
                </div>
              ))}
            </div>
          </SectionDocument>

          {(rapport.equipes.length > 0 || rapport.journaliers.actifs) && (
            <SectionDocument numero={numero("equipes")} titre={t("sections.equipes")}>
              {rapport.equipes.length > 0 && totaux && (
                <TableauDocument
                  colonnes={[
                    { entete: t("equipes.nom") },
                    { entete: t("equipes.entreprise") },
                    { entete: t("equipes.presents"), nombre: true },
                    { entete: t("equipes.absents") },
                    { entete: t("equipes.retards") },
                    { entete: t("equipes.heures"), nombre: true },
                    { entete: t("equipes.qualite") },
                    { entete: t("equipes.observation") },
                  ]}
                  lignes={rapport.equipes.map((equipe) => ({
                    cle: equipe.equipeId || equipe.nom,
                    cellules: [
                      <span key="n" className="font-medium">
                        {equipe.nom}
                      </span>,
                      equipe.entreprise || t("neant"),
                      <div key="p" className="flex flex-col items-end gap-0.5">
                        <span className="font-semibold tabular-nums">
                          {t("fraction", { a: equipe.presents.length, b: equipe.membres })}
                        </span>
                        {equipe.presents.length > 0 && (
                          <span className="text-right text-xs text-neutral-500">
                            {equipe.presents.join(separateurNoms)}
                          </span>
                        )}
                        {equipe.manawasPresents && (
                          <Badge variante="information">
                            {equipe.nombreManawas !== null
                              ? t("equipes.manawasNombre", { n: equipe.nombreManawas })
                              : t("equipes.manawas")}
                          </Badge>
                        )}
                      </div>,
                      equipe.absents.length > 0 ? (
                        <span key="ab" className="text-erreur">
                          {equipe.absents.join(separateurNoms)}
                        </span>
                      ) : (
                        t("neant")
                      ),
                      equipe.retards.length > 0 ? (
                        <span key="rt" className="text-avertissement">
                          {equipe.retards.join(separateurNoms)}
                        </span>
                      ) : (
                        t("neant")
                      ),
                      equipe.heures !== null
                        ? t("heures", { valeur: formaterQuantite(equipe.heures) })
                        : t("neant"),
                      equipe.qualite ? tEnum(`qualiteExecution.${equipe.qualite}`) : t("neant"),
                      equipe.observation || t("neant"),
                    ],
                  }))}
                  pied={[
                    t("total"),
                    "",
                    t("fraction", { a: totaux.presents, b: totaux.prevus }),
                    totaux.absents,
                    "",
                    t("heures", { valeur: formaterQuantite(totaux.heures) }),
                    t("pourcent", { valeur: totaux.taux ?? 0 }),
                    t(`effectifs.appreciation.${presenceSuffisante(totaux.taux) ?? "BONNE"}`),
                  ]}
                />
              )}

              {rapport.journaliers.actifs && (
                <div className="mt-3 flex flex-col gap-1.5 rounded-cadre border border-neutral-200 bg-neutral-50 p-3 text-sm break-inside-avoid">
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-neutral-900">
                    <Users className="size-4 text-primary-600" aria-hidden="true" />
                    <span>{t("journaliers.titre")}</span>
                    {rapport.journaliers.nombre !== null && (
                      <Badge variante="neutre">
                        {t("journaliers.nombre", { n: rapport.journaliers.nombre })}
                      </Badge>
                    )}
                    {rapport.journaliers.heures !== null && (
                      <Badge variante="neutre">
                        {t("heures", { valeur: formaterQuantite(rapport.journaliers.heures) })}
                      </Badge>
                    )}
                    {rapport.journaliers.corpsEtat && (
                      <Badge variante="information">{rapport.journaliers.corpsEtat}</Badge>
                    )}
                  </div>
                  {rapport.journaliers.observation && (
                    <p className="m-0 text-xs text-neutral-700">{rapport.journaliers.observation}</p>
                  )}
                </div>
              )}

              {(rapport.arbitrageConflit?.requis || rapport.motifConflitEquipes) && (
                <div className="mt-3 flex flex-col gap-1.5 rounded-cadre border border-avertissement/40 bg-avertissement-fond p-3 text-sm break-inside-avoid">
                  <div className="flex items-center gap-2 font-semibold text-avertissement">
                    <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                    <span>{t("arbitrage.titre")}</span>
                  </div>
                  {(rapport.arbitrageConflit?.motifRedacteur || rapport.motifConflitEquipes) && (
                    <p className="m-0 text-xs text-neutral-800">
                      {t("arbitrage.motifRedacteur", {
                        motif:
                          rapport.arbitrageConflit?.motifRedacteur || rapport.motifConflitEquipes,
                      })}
                    </p>
                  )}
                  {rapport.arbitrageConflit?.acquitte ? (
                    <p className="m-0 text-xs font-medium text-succes">
                      {t("arbitrage.acquitte", {
                        nom: rapport.arbitrageConflit.parNom ?? "",
                        motif: rapport.arbitrageConflit.motif ?? "",
                      })}
                    </p>
                  ) : (
                    <p className="m-0 text-xs font-medium text-avertissement">
                      {t("arbitrage.enAttente")}
                    </p>
                  )}
                </div>
              )}
            </SectionDocument>
          )}

          {rapport.equipes.length === 0 && rapport.effectifs && totaux && (
            <SectionDocument
              numero={numero("effectifs")}
              titre={t("sections.effectifs")}
              complement={tMode("REGIE_DIRECTE")}
            >
              <TableauDocument
                colonnes={[
                  { entete: t("effectifs.categorie") },
                  { entete: t("effectifs.prevus"), nombre: true },
                  { entete: t("effectifs.presents"), nombre: true },
                  { entete: t("effectifs.absents"), nombre: true },
                  { entete: t("effectifs.presence"), nombre: true },
                  { entete: t("effectifs.heures"), nombre: true },
                  { entete: t("effectifs.observation") },
                ]}
                lignes={rapport.effectifs.map((ligne) => {
                  const taux = tauxPresence(ligne.presents, ligne.prevus) ?? 0;
                  return {
                    cle: ligne.categorie,
                    cellules: [
                      <span key="c" className="font-medium">
                        {ligne.categorie}
                      </span>,
                      ligne.prevus,
                      ligne.presents,
                      <span
                        key="a"
                        className={
                          ligne.prevus - ligne.presents > 0
                            ? "font-semibold text-erreur"
                            : undefined
                        }
                      >
                        {ligne.prevus - ligne.presents}
                      </span>,
                      <span key="j" className="font-semibold tabular-nums">
                        {t("pourcent", { valeur: taux })}
                      </span>,
                      t("heures", { valeur: formaterQuantite(ligne.heures) }),
                      ligne.observation ?? t("neant"),
                    ],
                  };
                })}
                pied={[
                  t("total"),
                  totaux.prevus,
                  totaux.presents,
                  totaux.absents,
                  t("pourcent", { valeur: totaux.taux ?? 0 }),
                  t("heures", { valeur: formaterQuantite(totaux.heures) }),
                  t(`effectifs.appreciation.${presenceSuffisante(totaux.taux) ?? "BONNE"}`),
                ]}
              />
            </SectionDocument>
          )}

          <SectionDocument
            numero={numero("avancement")}
            titre={t("sections.avancement")}
            complement={t("avancement.global", {
              reel: rapport.avancement ?? 0,
              theorique: rapport.avancementTheorique ?? 0,
            })}
          >
            {rapport.travaux.length === 0 ? (
              <p className="m-0 rounded-cadre bg-neutral-50 px-3 py-2 text-sm text-neutral-600">
                {t("avancement.aucunLot")}
              </p>
            ) : (
              rapport.travaux.map((travaux) => (
                <div key={travaux.lot.id} className="flex flex-col gap-2 break-inside-avoid">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="m-0 text-sm font-semibold text-neutral-900">
                      {t("avancement.lot", { code: travaux.lot.code, nom: travaux.lot.nom })}
                    </h3>
                    <span className="text-xs text-neutral-500">
                      {t("avancement.lotDetail", {
                        mode: libelleModeLot(travaux.lot, tMode),
                        reel: travaux.avancement,
                        theorique: travaux.avancementTheorique,
                      })}
                    </span>
                  </div>
                  {travaux.observation && (
                    <p className="m-0 border-l-2 border-neutral-200 pl-2 text-sm text-neutral-600 italic">
                      {t("avancement.point", { texte: travaux.observation })}
                    </p>
                  )}
                  <TableauDocument
                    colonnes={[
                      { entete: t("avancement.activite") },
                      { entete: t("avancement.unite") },
                      { entete: t("avancement.prevue"), nombre: true },
                      { entete: t("avancement.veille"), nombre: true },
                      { entete: t("avancement.jour"), nombre: true },
                      { entete: t("avancement.cumul"), nombre: true },
                      { entete: t("avancement.avancement"), nombre: true },
                      { entete: t("avancement.observation") },
                    ]}
                    lignes={travaux.activites.map((ligne) => {
                      const avancement = avancementActivite(ligne);
                      const uniteAffichee =
                        ligne.unite ??
                        (ligne.modeMesure === "JALON"
                          ? t("avancement.uniteJalon")
                          : t("avancement.unitePourcent"));
                      const veilleAffichee =
                        ligne.modeMesure === "QUANTITE"
                          ? formaterQuantite(ligne.cumulVeille)
                          : ligne.modeMesure === "POURCENTAGE"
                            ? t("pourcent", { valeur: formaterQuantite(ligne.pourcentageVeille) })
                            : t("sansObjet");
                      const jourAffiche =
                        ligne.modeMesure === "QUANTITE"
                          ? formaterQuantite(ligne.quantiteJour)
                          : ligne.modeMesure === "POURCENTAGE"
                            ? ligne.pourcentageJour !== null
                              ? t("pourcent", { valeur: formaterQuantite(ligne.pourcentageJour) })
                              : t("neant")
                            : ligne.jalonAtteint
                              ? t("avancement.jalonAtteint")
                              : t("avancement.jalonEnCours");
                      return {
                        cle: ligne.activiteId || ligne.libelle,
                        cellules: [
                          <div key="l" className="flex flex-col gap-0.5">
                            <span className="font-medium">{ligne.libelle}</span>
                            {ligne.localisation && (
                              <span className="text-xs text-neutral-500">{ligne.localisation}</span>
                            )}
                            {ligne.equipesNoms.length > 0 && (
                              <span className="text-xs text-primary-700">
                                {ligne.equipesNoms.join(separateurNoms)}
                              </span>
                            )}
                          </div>,
                          uniteAffichee,
                          ligne.modeMesure === "QUANTITE"
                            ? formaterQuantite(ligne.quantitePrevue)
                            : t("sansObjet"),
                          veilleAffichee,
                          <span key="j" className="font-semibold text-primary-700">
                            {jourAffiche}
                          </span>,
                          ligne.modeMesure === "QUANTITE"
                            ? formaterQuantite(cumulActivite(ligne))
                            : t("sansObjet"),
                          <span key="g" className="font-semibold tabular-nums">
                            {t("pourcent", { valeur: avancement })}
                          </span>,
                          ligne.observation ?? t("neant"),
                        ],
                      };
                    })}
                  />
                </div>
              ))
            )}
          </SectionDocument>

          <SectionDocument numero={numero("materiaux")} titre={t("sections.materiaux")}>
            <TableauDocument
              colonnes={[
                { entete: t("materiaux.designation") },
                { entete: t("materiaux.unite") },
                { entete: t("materiaux.debut"), nombre: true },
                { entete: t("materiaux.livre"), nombre: true },
                { entete: t("materiaux.utilise"), nombre: true },
                { entete: t("materiaux.fin"), nombre: true },
                { entete: t("materiaux.seuil"), nombre: true },
                { entete: t("materiaux.statut") },
              ]}
              vide={t("materiaux.vide")}
              lignes={rapport.materiaux.map((ligne) => {
                const fin = stockFin(ligne);
                const alerte = enAlerteStock(fin, ligne.seuilAlerte);
                const quantite = (valeur: number | null) =>
                  valeur === null ? t("neant") : formaterQuantite(valeur);
                return {
                  cle: `${ligne.designation}-${ligne.unite}`,
                  cellules: [
                    <span key="d" className="font-medium">
                      {ligne.designation}
                    </span>,
                    ligne.unite,
                    quantite(ligne.stockDebut),
                    ligne.livre ? formaterQuantite(ligne.livre) : t("neant"),
                    formaterQuantite(ligne.utilise),
                    <span
                      key="f"
                      className={alerte ? "font-semibold text-erreur" : "font-semibold"}
                    >
                      {quantite(fin)}
                    </span>,
                    quantite(ligne.seuilAlerte),
                    fin === null ? (
                      <Badge key="s" variante="neutre">
                        {t("materiaux.horsStock")}
                      </Badge>
                    ) : (
                      <Badge key="s" variante={alerte ? "erreur" : "succes"}>
                        {alerte ? t("materiaux.alerte") : t("materiaux.ok")}
                      </Badge>
                    ),
                  ],
                };
              })}
            />
          </SectionDocument>

          <SectionDocument numero={numero("livraisons")} titre={t("sections.livraisons")}>
            <TableauDocument
              colonnes={[
                { entete: t("livraisons.fournisseur") },
                { entete: t("livraisons.designation") },
                { entete: t("livraisons.quantite"), nombre: true },
                { entete: t("livraisons.bon") },
                { entete: t("livraisons.heure") },
                { entete: t("livraisons.conformite") },
                { entete: t("livraisons.observation") },
              ]}
              vide={t("livraisons.vide")}
              lignes={rapport.livraisons.map((livraison, rang) => ({
                cle: `${livraison.bonLivraison}-${rang}`,
                cellules: [
                  <span key="f" className="font-medium">
                    {livraison.fournisseur}
                  </span>,
                  livraison.designation,
                  livraison.quantite !== null
                    ? livraison.unite
                      ? t("quantiteUnite", {
                          quantite: formaterQuantite(livraison.quantite),
                          unite: livraison.unite,
                        })
                      : formaterQuantite(livraison.quantite)
                    : t("neant"),
                  <span key="b" className="font-mono text-xs">
                    {livraison.bonLivraison || t("neant")}
                  </span>,
                  livraison.heure || t("neant"),
                  <Badge key="c" variante={TON_CONFORMITE[livraison.conformite]}>
                    {tEnum(`conformite.${livraison.conformite}`)}
                  </Badge>,
                  livraison.observation ?? t("neant"),
                ],
              }))}
            />
          </SectionDocument>

          {rapport.besoins.length > 0 && (
            <SectionDocument numero={numero("besoins")} titre={t("sections.besoins")}>
              <TableauDocument
                colonnes={[
                  { entete: t("besoins.nature") },
                  { entete: t("besoins.designation") },
                  { entete: t("besoins.quantite"), nombre: true },
                  { entete: t("besoins.observation") },
                ]}
                lignes={rapport.besoins.map((besoin, rang) => ({
                  cle: `${besoin.designation}-${rang}`,
                  cellules: [
                    <Badge
                      key="n"
                      variante={besoin.nature === "RUPTURE" ? "erreur" : "avertissement"}
                    >
                      {t(`besoins.natures.${besoin.nature}`)}
                    </Badge>,
                    <span key="d" className="font-medium">
                      {besoin.designation}
                    </span>,
                    besoin.quantite !== null
                      ? besoin.unite
                        ? t("quantiteUnite", {
                            quantite: formaterQuantite(besoin.quantite),
                            unite: besoin.unite,
                          })
                        : formaterQuantite(besoin.quantite)
                      : t("neant"),
                    besoin.observation ?? t("neant"),
                  ],
                }))}
              />
            </SectionDocument>
          )}

          <SectionDocument numero={numero("equipements")} titre={t("sections.equipements")}>
            <TableauDocument
              colonnes={[
                { entete: t("equipements.designation") },
                { entete: t("equipements.reference") },
                { entete: t("equipements.propriete") },
                { entete: t("equipements.utilisation"), nombre: true },
                { entete: t("equipements.operateur") },
                { entete: t("equipements.etat") },
                { entete: t("equipements.observation") },
              ]}
              vide={t("equipements.vide")}
              lignes={rapport.equipements.map((equipement, rang) => ({
                cle: equipement.cle || `${equipement.designation}-${rang}`,
                cellules: [
                  <div key="d" className="flex flex-col gap-0.5">
                    <span className="font-medium">{equipement.designation}</span>
                    {equipement.usage && (
                      <span className="text-xs text-neutral-500">{equipement.usage}</span>
                    )}
                  </div>,
                  <span key="r" className="font-mono text-xs">
                    {equipement.reference || t("neant")}
                  </span>,
                  equipement.propriete ? tEnum(`propriete.${equipement.propriete}`) : t("neant"),
                  equipement.heuresUtilisation !== null
                    ? t("heures", { valeur: formaterQuantite(equipement.heuresUtilisation) })
                    : equipement.dureeArret !== null
                      ? t("equipements.arretValeur", {
                          valeur: formaterQuantite(equipement.dureeArret),
                        })
                      : t("neant"),
                  equipement.operateur || t("neant"),
                  equipement.etat ? (
                    <Badge key="e" variante={TON_EQUIPEMENT[equipement.etat]}>
                      {tEnum(`etatEquipement.${equipement.etat}`)}
                    </Badge>
                  ) : (
                    t("neant")
                  ),
                  equipement.observation ?? t("neant"),
                ],
              }))}
            />
          </SectionDocument>

          <SectionDocument numero={numero("incidents")} titre={t("sections.incidents")}>
            <TableauDocument
              colonnes={[
                { entete: t("incidents.numero") },
                { entete: t("incidents.nature") },
                { entete: t("incidents.description") },
                { entete: t("incidents.gravite") },
                { entete: t("incidents.decidePar") },
                { entete: t("incidents.action") },
              ]}
              vide={t("incidents.vide")}
              lignes={rapport.listeIncidents.map((incident) => ({
                cle: incident.numero,
                cellules: [
                  <span key="n" className="font-mono text-xs font-semibold">
                    {incident.numero}
                  </span>,
                  tEnum(`natureEvenement.${incident.nature}`),
                  incident.description,
                  incident.gravite ? (
                    <Badge key="g" variante={TON_GRAVITE[incident.gravite]}>
                      {tEnum(`gravite.${incident.gravite}`)}
                    </Badge>
                  ) : (
                    t("neant")
                  ),
                  incident.decidePar ? tEnum(`decideur.${incident.decidePar}`) : t("neant"),
                  incident.action || t("neant"),
                ],
              }))}
            />
          </SectionDocument>

          <SectionDocument numero={numero("blocages")} titre={t("sections.blocages")}>
            {rapport.listeBlocages.length === 0 ? (
              <p className="m-0 flex items-center gap-2 rounded-cadre border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-600">
                <CheckCircle2 className="size-4 text-succes" aria-hidden="true" />
                {t("blocages.aucun")}
              </p>
            ) : (
              <TableauDocument
                colonnes={[
                  { entete: t("blocages.numero") },
                  { entete: t("blocages.nature") },
                  { entete: t("blocages.description") },
                  { entete: t("blocages.niveau") },
                  { entete: t("blocages.impact") },
                  { entete: t("blocages.escalade") },
                ]}
                lignes={rapport.listeBlocages.map((blocage) => ({
                  cle: blocage.cle || blocage.numero,
                  cellules: [
                    <span key="n" className="font-mono text-xs font-semibold">
                      {blocage.numero}
                    </span>,
                    blocage.nature ? tEnum(`natureBlocage.${blocage.nature}`) : t("neant"),
                    <div key="d" className="flex flex-col gap-0.5">
                      {blocage.titre && (
                        <span className="font-medium text-neutral-900">{blocage.titre}</span>
                      )}
                      {blocage.elementLibelle && (
                        <span className="text-xs text-primary-700">{blocage.elementLibelle}</span>
                      )}
                      <span>{blocage.description}</span>
                    </div>,
                    <Badge key="v" variante={TON_BLOCAGE[blocage.niveau]}>
                      {tEnum(`niveauBlocage.${blocage.niveau}`)}
                    </Badge>,
                    blocage.impact || t("neant"),
                    blocage.escalade ? tCircuit(`role.${blocage.escalade}`) : t("neant"),
                  ],
                }))}
              />
            )}
          </SectionDocument>

          <SectionDocument
            numero={numero("photos")}
            titre={t("sections.photos")}
            complement={t("photos.nombre", { n: rapport.listePhotos.length })}
          >
            <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
              {rapport.listePhotos.map((photo, rang) => (
                <li
                  key={`${photo.heure}-${rang}`}
                  className="overflow-hidden rounded-cadre border border-neutral-200 break-inside-avoid"
                >
                  {photo.url ? (
                    <button
                      type="button"
                      onClick={() => setZoomIndex(rang)}
                      aria-label={t("photos.agrandir", { rang: rang + 1 })}
                      className="group relative block w-full cursor-pointer border-0 bg-transparent p-0 text-left print:pointer-events-none"
                    >
                      {/* L'image servie par le stockage du rapport : `next/image` ne connaît pas son domaine. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={photo.legende}
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <span className="absolute right-2 bottom-2 inline-flex size-8 items-center justify-center rounded-full bg-neutral-950/70 text-white opacity-90 transition-opacity group-hover:opacity-100 print:hidden">
                        <Maximize2 className="size-4" aria-hidden="true" />
                      </span>
                    </button>
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center bg-neutral-100 text-neutral-400">
                      <MapPin className="size-6" aria-hidden="true" />
                    </div>
                  )}
                  <div className="flex flex-col gap-0.5 px-3 py-2 text-xs">
                    <span className="font-semibold text-neutral-900">
                      {t("photos.titre", { rang: rang + 1, total: rapport.listePhotos.length })}
                    </span>
                    {photo.elementLibelle && (
                      <span className="font-medium text-primary-700">{photo.elementLibelle}</span>
                    )}
                    <span className="text-neutral-700">{photo.legende}</span>
                    <span className="text-neutral-500 tabular-nums">
                      {photo.latitude === null || photo.longitude === null
                        ? t("photos.metaSansPosition", { heure: photo.heure })
                        : t("photos.meta", {
                            heure: photo.heure,
                            latitude: Math.abs(photo.latitude).toFixed(4),
                            longitude: Math.abs(photo.longitude).toFixed(4),
                          })}
                    </span>
                    {photo.gpsConfirme && (
                      <span className="font-medium text-succes">{t("photos.gps")}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </SectionDocument>

          <SectionDocument numero={numero("documents")} titre={t("sections.documents")}>
            <TableauDocument
              colonnes={[
                { entete: t("documents.nom") },
                { entete: t("documents.type") },
                { entete: t("documents.taille"), nombre: true },
              ]}
              vide={t("documents.vide")}
              lignes={rapport.documents.map((piece, rang) => ({
                cle: `${piece.nom}-${rang}`,
                cellules: [
                  piece.url ? (
                    <span key="n" className="inline-flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setApercuPiece({
                            id: `rapport-doc:${rapport.id}:${rang}`,
                            nom: piece.nom,
                            nomFichier: piece.nom,
                            urlDirecte: piece.url,
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left font-medium text-primary hover:underline"
                      >
                        <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>{piece.nom}</span>
                      </button>
                      <a
                        href={piece.url}
                        download={piece.nom}
                        aria-label={tApercu("telecharger")}
                        title={tApercu("telecharger")}
                        className="inline-flex items-center text-neutral-500 hover:text-primary print:hidden"
                      >
                        <FileDown className="size-3.5" aria-hidden="true" />
                      </a>
                    </span>
                  ) : (
                    <span key="n" className="font-medium">
                      {piece.nom}
                    </span>
                  ),
                  tEnum(`formatDocument.${formatDocument(piece.nom)}`),
                  t("documents.tailleValeur", { valeur: formaterQuantite(tailleKo(piece.taille)) }),
                ],
              }))}
            />
          </SectionDocument>

          <SectionDocument numero={numero("previsions")} titre={t("sections.previsions")}>
            <TableauDocument
              colonnes={[
                { entete: t("previsions.activite") },
                { entete: t("previsions.equipe") },
                { entete: t("previsions.objectif") },
                { entete: t("previsions.prerequis") },
              ]}
              vide={t("previsions.vide")}
              lignes={rapport.previsions.map((prevision, rang) => ({
                cle: `${prevision.activite}-${rang}`,
                cellules: [
                  <span key="a" className="font-medium">
                    {prevision.activite}
                  </span>,
                  prevision.equipe || t("neant"),
                  prevision.objectif,
                  prevision.prerequis || t("neant"),
                ],
              }))}
            />
          </SectionDocument>

          <SectionDocument numero={numero("note")} titre={t("sections.note")}>
            <blockquote className="m-0 rounded-cadre border border-primary-200 bg-primary-50 px-4 py-3">
              <p className="m-0 text-xs font-medium text-neutral-600">
                {t("note.auteur", {
                  nom: rapport.intervenants.redacteur,
                  quand: rapport.soumisLe
                    ? formaterDateHeure(rapport.soumisLe)
                    : formaterDate(rapport.date),
                })}
              </p>
              <p className="m-0 mt-1.5 text-sm text-neutral-800">
                {rapport.noteRedacteur ?? t("note.vide")}
              </p>
            </blockquote>
            {rapport.passationSortante && (
              <div className="mt-3 flex flex-col gap-1 rounded-cadre border border-information/30 bg-information-fond px-4 py-3 break-inside-avoid">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-information">
                  <MessageSquareText className="size-3.5 shrink-0" aria-hidden="true" />
                  {t("note.passationSortante")}
                </span>
                <p className="m-0 whitespace-pre-line text-sm text-neutral-800">
                  {rapport.passationSortante}
                </p>
              </div>
            )}
          </SectionDocument>

          <SectionDocument numero={numero("circuit")} titre={t("sections.circuit")}>
            <CircuitSignatures circuit={rapport.circuit} />
          </SectionDocument>
        </div>

        <PiedDocument />
      </article>

      <SignatureRapport rapport={rapport} />

      <VisionneusePhotos
        photos={rapport.listePhotos
          .filter((p): p is typeof p & { url: string } => Boolean(p.url))
          .map((p) => ({
            url: p.url,
            legende: p.legende,
            elementLibelle: p.elementLibelle,
            heure: p.heure,
            latitude: p.latitude,
            longitude: p.longitude,
          }))}
        indexInitial={zoomIndex ?? 0}
        ouverte={zoomIndex !== null}
        onFermer={() => setZoomIndex(null)}
      />
      <VisionneuseDocumentModal
        cible={apercuPiece}
        onFermer={() => setApercuPiece(null)}
      />
      {indicateur}
    </div>
  );
}
