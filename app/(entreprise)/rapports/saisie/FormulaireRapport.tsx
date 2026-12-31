"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleAlert,
  CloudOff,
  CloudUpload,
  LoaderCircle,
  Lock,
  NotebookPen,
  Save,
  Send,
  ShieldAlert,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { FieldErrors } from "react-hook-form";
import { toast } from "sonner";

import { Badge, DialogueConfirmation } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { lireProfilLocal } from "@/features/auth/api";
import {
  alertesImmediates,
  cleAlerte,
  estPosteNuit,
  famillePosteJournal,
  feuilleAvanceeSaisie,
  INTERVALLE_SAUVEGARDE_MS,
  libellePosteJournal,
  LONGUEUR_MIN_NOTE,
  resumeSaisie,
  sectionsActives,
} from "@/features/chantier";
import type {
  AlerteImmediate,
  ConflitEquipeDetecte,
  PosteJournal,
  PreparationSaisie,
  RapportExistant,
  ResumeSaisie,
} from "@/features/chantier";
import {
  enregistrerBrouillon,
  envoyerAlerte,
  soumettreRapport,
  verifierConflitsEquipes,
} from "@/features/chantier/adaptateur";
import { ecrireCopieLocale, effacerCopieLocale, lireCopieLocale } from "@/features/chantier/brouillonLocal";
import { CLE_JOURNAL, clePreparation, cleRapport, cleRapportsProjet } from "@/features/chantier/cles";
import {
  cleStockageJournal,
  ecrireBrouillonHorsLigne,
  enfilerSyncJournal,
  lireBrouillonHorsLigne,
  retirerDeFileSyncJournal,
  supprimerBrouillonHorsLigne,
} from "@/features/chantier/stockageHorsLigne";
import {
  blocageVide,
  CONDITIONS_TRAVAIL,
  fusionnerCopieLocale,
  incidentVide,
  METEOS,
  METEOS_NUIT,
  MOTIFS_ARRET,
  schemaRapport,
  valeursDepuis,
  versNombre,
  versSaisie,
  type ValeursRapport,
} from "@/features/chantier/validations";
import { useDefile, useResteEnBas } from "@/hooks/use-defilement";
import { ErreurApi } from "@/lib/api";
import { formaterQuantite } from "@/lib/format";
import { cn } from "@/lib/utils";

import { CartePostePassation } from "./CartePostePassation";
import { Signal } from "./elementsSaisie";
import { EtapeGuidee } from "./EtapeGuidee";
import { ModaleSoumission } from "./ModaleSoumission";
import { SectionEquipes } from "./SectionEquipes";
import { SectionContexte, SectionNote, SectionPrevisions } from "./SectionsContexte";
import {
  SectionEvenementsEtBlocages,
  SectionPreuves,
  type EtatAlerte,
  type OngletEvenements,
} from "./SectionsEvenements";
import {
  SectionApprovisionnement,
  SectionEquipements,
  type CibleBlocageLien,
} from "./SectionsRessources";
import { SectionAvancement } from "./SectionsTerrain";

type CleSection =
  | "journee"
  | "rh"
  | "travaux"
  | "materiels"
  | "materiaux"
  | "evenements"
  | "photos"
  | "synthese";

const ORDRE_SECTIONS: CleSection[] = [
  "journee",
  "rh",
  "travaux",
  "materiels",
  "materiaux",
  "evenements",
  "photos",
  "synthese",
];

/**
 * En journée d'arrêt complet, seuls les travaux et le pointage des équipes sont écartés ;
 * les matériels, livraisons, événements, blocages, photos et prévisions restent ouverts.
 */
const ORDRE_JOURNEE_ARRET: CleSection[] = [
  "journee",
  "materiels",
  "materiaux",
  "evenements",
  "photos",
  "synthese",
];

const CHAMPS_DE_SECTION: Record<CleSection, (keyof ValeursRapport)[]> = {
  journee: ["date", "poste", "heureDebut", "heureFin", "arret", "motifArret", "precisionArret", "meteo"],
  rh: ["equipes", "journaliers", "motifConflitEquipes"],
  travaux: ["lotsTravailles", "activites"],
  materiels: ["equipements"],
  materiaux: ["livraisons", "materiaux", "besoins"],
  evenements: ["incidents", "blocages"],
  photos: ["photos", "piecesJointes"],
  synthese: ["noteRedacteur", "passationSortante", "previsions"],
};

function sectionsEnErreur(erreurs: FieldErrors<ValeursRapport>): Set<CleSection> {
  const enErreur = new Set<CleSection>();
  for (const [section, champs] of Object.entries(CHAMPS_DE_SECTION) as [
    CleSection,
    (keyof ValeursRapport)[],
  ][]) {
    if (champs.some((champ) => erreurs[champ])) enErreur.add(section);
  }
  return enErreur;
}

function abonnementReseau(rappel: () => void) {
  window.addEventListener("online", rappel);
  window.addEventListener("offline", rappel);
  return () => {
    window.removeEventListener("online", rappel);
    window.removeEventListener("offline", rappel);
  };
}

function useEnLigne(): boolean {
  return useSyncExternalStore(
    abonnementReseau,
    () => navigator.onLine,
    () => true,
  );
}

type EtatSauvegarde =
  | { type: "AJOUR"; le: string | null }
  | { type: "MODIFIE" }
  | { type: "EN_COURS" }
  | { type: "HORS_LIGNE_LOCAL" }
  | { type: "ECHEC" };

export function FormulaireRapport({
  preparation,
  date,
  poste,
  onChangerPoste,
  onBrouillonEnregistre,
  entete,
  titre,
}: {
  preparation: PreparationSaisie;
  date: string;
  poste: PosteJournal;
  onChangerPoste: (prochain: PosteJournal) => void;
  onBrouillonEnregistre?: (rapport: RapportExistant) => void;
  entete: React.ReactNode;
  titre: React.ReactNode;
}) {
  const t = useTranslations("journal.saisie");
  const tEnum = useTranslations("journal.enumerations");
  const format = useFormatter();
  const router = useRouter();
  const cache = useQueryClient();
  const enLigne = useEnLigne();
  const { projet } = preparation;
  const utilisateurId = lireProfilLocal()?.id ?? null;

  const [depart] = useState(() => {
    const serveur = { ...valeursDepuis(preparation, date), poste };
    const copie = lireCopieLocale(projet.id, date, utilisateurId, poste);
    const plusRecente =
      copie && (!preparation.rapport || copie.modifieLe > preparation.rapport.enregistreLe);
    return {
      valeurs: plusRecente ? fusionnerCopieLocale(serveur, copie.valeurs, poste) : serveur,
      restauree: !!plusRecente,
      modifieLe: plusRecente ? copie.modifieLe : null,
    };
  });

  const [conflitsEquipes, setConflitsEquipes] = useState<ConflitEquipeDetecte[]>(
    preparation.conflitsEquipes ?? [],
  );

  const schema = useMemo(
    () => schemaRapport(preparation, { conflitsInterJournaux: conflitsEquipes.length }),
    [preparation, conflitsEquipes.length],
  );
  const formulaire = useForm<ValeursRapport>({
    resolver: zodResolver(schema),
    defaultValues: depart.valeurs,
    mode: "onSubmit",
    reValidateMode: "onChange",
  });
  const { control, getValues, setValue, reset, formState, subscribe } = formulaire;

  const rapportId = useRef<string | null>(preparation.rapport?.id ?? null);
  const modifie = useRef(depart.restauree);
  const versionSaisieRef = useRef(0);
  const minuterieLocaleRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sauvegardeEnVolRef = useRef<Promise<RapportExistant> | null>(null);
  const etaitEnLigneRef = useRef(enLigne);
  const [sauvegarde, setSauvegarde] = useState<EtatSauvegarde>(
    depart.restauree
      ? { type: "MODIFIE" }
      : { type: "AJOUR", le: preparation.rapport?.enregistreLe ?? null },
  );

  // Restaure depuis IndexedDB si une saisie locale plus récente (photos comprises) existe.
  useEffect(() => {
    let annule = false;
    void lireBrouillonHorsLigne(utilisateurId, projet.id, date, poste).then((copie) => {
      if (annule || !copie) return;
      const repere = depart.modifieLe ?? preparation.rapport?.enregistreLe ?? "";
      const plusRecente = !repere || copie.modifieLe > repere;
      if (plusRecente && !modifie.current) {
        reset(fusionnerCopieLocale(valeursDepuis(preparation, date), copie.valeurs, poste));
        modifie.current = true;
        setSauvegarde({ type: "MODIFIE" });
      }
    });
    return () => {
      annule = true;
    };
  }, [utilisateurId, projet.id, date, poste, preparation, depart.modifieLe, reset]);

  useEffect(() => {
    const desabonner = subscribe({
      formState: { values: true },
      callback: () => {
        versionSaisieRef.current += 1;
        const versionCourante = versionSaisieRef.current;
        modifie.current = true;
        setSauvegarde((etat) => (etat.type === "EN_COURS" ? etat : { type: "MODIFIE" }));
        clearTimeout(minuterieLocaleRef.current);
        minuterieLocaleRef.current = setTimeout(() => {
          // Ne réécrit jamais une copie locale si une sauvegarde serveur vient d'aboutir.
          if (versionCourante !== versionSaisieRef.current || !modifie.current) return;
          const vals = getValues();
          void ecrireBrouillonHorsLigne(utilisateurId, projet.id, date, poste, vals);
          ecrireCopieLocale(projet.id, date, vals, utilisateurId, poste);
        }, 500);
      },
    });
    return () => {
      clearTimeout(minuterieLocaleRef.current);
      desabonner();
    };
  }, [subscribe, getValues, projet.id, date, poste, utilisateurId]);

  // Avertit avant fermeture d'onglet si des modifications locales ne sont pas encore envoyées.
  useEffect(() => {
    const surFermeture = (evenement: BeforeUnloadEvent) => {
      if (!modifie.current) return;
      evenement.preventDefault();
      evenement.returnValue = "";
    };
    window.addEventListener("beforeunload", surFermeture);
    return () => window.removeEventListener("beforeunload", surFermeture);
  }, []);

  const enregistrement = useMutation({
    mutationFn: () =>
      enregistrerBrouillon(
        rapportId.current,
        versSaisie(getValues(), preparation, { pourBrouillon: true }),
      ),
    onMutate: () => {
      const versionAuDepart = versionSaisieRef.current;
      modifie.current = false;
      setSauvegarde({ type: "EN_COURS" });
      return { versionAuDepart };
    },
    onSuccess: (rapport, _vars, contexte) => {
      rapportId.current = rapport.id;
      const aucuneFrappePendant = contexte?.versionAuDepart === versionSaisieRef.current;
      if (aucuneFrappePendant) {
        clearTimeout(minuterieLocaleRef.current);
        modifie.current = false;
        void supprimerBrouillonHorsLigne(utilisateurId, projet.id, date, poste);
        void retirerDeFileSyncJournal(cleStockageJournal(utilisateurId, projet.id, date, poste));
      }
      setSauvegarde(
        aucuneFrappePendant ? { type: "AJOUR", le: rapport.enregistreLe } : { type: "MODIFIE" },
      );
      onBrouillonEnregistre?.(rapport);
      void cache.invalidateQueries({ queryKey: cleRapportsProjet(projet.id) });
    },
    onError: (err) => {
      modifie.current = true;
      if (err instanceof ErreurApi && err.estTemporaire) {
        setSauvegarde({ type: "HORS_LIGNE_LOCAL" });
        return;
      }
      setSauvegarde({ type: "ECHEC" });
    },
  });
  const { mutateAsync: executerMutation, isPending: enregistrementEnCours } = enregistrement;

  /** Empêche deux créations concurrentes (`POST /rapports/`) entre autosave, clic manuel et alerte. */
  const enregistrerAsync = useCallback(async (): Promise<RapportExistant> => {
    if (sauvegardeEnVolRef.current) return sauvegardeEnVolRef.current;
    const promesse = executerMutation().finally(() => {
      sauvegardeEnVolRef.current = null;
    });
    sauvegardeEnVolRef.current = promesse;
    return promesse;
  }, [executerMutation]);

  const conserverBrouillonHorsLigne = async (vals: ValeursRapport) => {
    clearTimeout(minuterieLocaleRef.current);
    const saisie = versSaisie(vals, preparation, { pourBrouillon: true });
    ecrireCopieLocale(projet.id, date, vals, utilisateurId, poste);
    await enfilerSyncJournal({
      utilisateurId,
      projetId: projet.id,
      projetNom: projet.nom,
      date,
      poste,
      saisie,
      valeurs: vals,
      soumettre: false,
    });
    setSauvegarde({ type: "HORS_LIGNE_LOCAL" });
  };

  const enregistrerManuellement = async () => {
    const vals = getValues();
    clearTimeout(minuterieLocaleRef.current);
    await ecrireBrouillonHorsLigne(utilisateurId, projet.id, date, poste, vals);
    ecrireCopieLocale(projet.id, date, vals, utilisateurId, poste);
    if (!enLigne) {
      await conserverBrouillonHorsLigne(vals);
      toast.info(t("horsLigneConserve"));
      return;
    }
    try {
      await enregistrerAsync();
      toast.success(t("brouillonEnregistre"));
    } catch (err) {
      if (err instanceof ErreurApi && err.estTemporaire) {
        await conserverBrouillonHorsLigne(vals);
        toast.info(t("horsLigneConserve"));
        return;
      }
      toast.error(err instanceof ErreurApi && err.message ? err.message : t("erreurGenerique"));
    }
  };

  // Reprend automatiquement la sauvegarde serveur dès le retour d'Internet si la page est ouverte.
  useEffect(() => {
    const vientDeRevenir = !etaitEnLigneRef.current && enLigne;
    etaitEnLigneRef.current = enLigne;
    if (vientDeRevenir && modifie.current && !sauvegardeEnVolRef.current) {
      enregistrerAsync().catch(() => undefined);
    }
  }, [enLigne, enregistrerAsync]);

  useEffect(() => {
    const minuterie = setInterval(() => {
      if (!modifie.current || enregistrementEnCours || !navigator.onLine) return;
      enregistrerAsync().catch(() => undefined);
    }, INTERVALLE_SAUVEGARDE_MS);
    return () => clearInterval(minuterie);
  }, [enregistrerAsync, enregistrementEnCours]);

  // Détection à chaud des conflits inter-journaux, double poste, nuit→matin ou jour OFF rotation.
  const equipesWatch = useWatch({ control, name: "equipes" });
  const journaliersWatch = useWatch({ control, name: "journaliers" });
  const activitesWatch = useWatch({ control, name: "activites" });
  const equipementsWatch = useWatch({ control, name: "equipements" });
  const materiauxWatch = useWatch({ control, name: "materiaux" });
  const livraisonsWatch = useWatch({ control, name: "livraisons" });
  const besoinsWatch = useWatch({ control, name: "besoins" });
  const incidentsWatch = useWatch({ control, name: "incidents" });
  const blocagesWatch = useWatch({ control, name: "blocages" });
  const photosWatch = useWatch({ control, name: "photos" });
  const piecesJointesWatch = useWatch({ control, name: "piecesJointes" });
  const noteWatch = useWatch({ control, name: "noteRedacteur" });
  const previsionsWatch = useWatch({ control, name: "previsions" });
  const passationWatch = useWatch({ control, name: "passationSortante" });
  const clesReprisesEquipements = useMemo(
    () =>
      !preparation.rapport && !depart.restauree
        ? depart.valeurs.equipements.map((e) => e.cle)
        : [],
    [preparation.rapport, depart.restauree, depart.valeurs.equipements],
  );
  const clePresents = JSON.stringify(
    (equipesWatch ?? []).map((eq) => [
      eq.equipeId,
      eq.presents ?? [],
      Boolean(eq.manawasPresents),
      eq.manawasPresents ? (eq.nombreManawas ?? "") : "",
    ]),
  );
  const clePresentsInitiale = useRef(clePresents);
  useEffect(() => {
    if (!enLigne || clePresents === clePresentsInitiale.current) return;
    const minuterie = setTimeout(() => {
      const courant = (getValues("equipes") ?? []).map((eq) => {
        const nbM = eq.manawasPresents ? versNombre(eq.nombreManawas ?? "") : null;
        return {
          equipeId: eq.equipeId,
          nom: "",
          entreprise: "",
          presence: "PRESENT" as const,
          membres: 0,
          presents: eq.presents ?? [],
          absents: [],
          retards: [],
          manawasPresents: Boolean(eq.manawasPresents),
          nombreManawas:
            eq.manawasPresents && nbM !== null && nbM >= 1 ? Math.round(nbM) : null,
          heures: null,
          qualite: null,
          observation: "",
        };
      });
      void verifierConflitsEquipes({
        projetId: projet.id,
        date,
        poste,
        rapportId: rapportId.current,
        equipes: courant,
      })
        .then(setConflitsEquipes)
        .catch(() => undefined);
    }, 450);
    return () => clearTimeout(minuterie);
  }, [clePresents, enLigne, getValues, projet.id, date, poste]);

  const [alertes, setAlertes] = useState<Record<string, EtatAlerte>>(() =>
    Object.fromEntries(
      (preparation.rapport?.alertesEnvoyees ?? []).map((cle) => [cle, "ENVOYEE" as const]),
    ),
  );
  const etatsAlertes = useRef(alertes);
  const noterAlertes = useCallback((etats: Record<string, EtatAlerte>) => {
    etatsAlertes.current = { ...etatsAlertes.current, ...etats };
    setAlertes(etatsAlertes.current);
  }, []);

  const envoyerUneAlerte = useCallback(
    async (alerte: AlerteImmediate) => {
      if (!navigator.onLine) return;
      const cle = cleAlerte(alerte);
      const etatActuel = etatsAlertes.current[cle];
      if (etatActuel === "ENVOYEE" || etatActuel === "EN_COURS") return;
      noterAlertes({ [cle]: "EN_COURS" });
      try {
        if (!rapportId.current) await enregistrerAsync();
        const id = rapportId.current;
        if (!id) throw new Error("rapport_absent");
        await envoyerAlerte(id, alerte);
        noterAlertes({ [cle]: "ENVOYEE" });
        toast.warning(
          alerte.type === "BLOCAGE_BLOQUANT"
            ? t("alertes.blocageEnvoye")
            : alerte.type === "EQUIPEMENT_PANNE"
              ? t("alertes.panneEnvoyee")
              : t("alertes.incidentEnvoye"),
        );
      } catch {
        noterAlertes({ [cle]: "ECHEC" });
        toast.error(t("alertes.echecEnvoi"));
      }
    },
    [enregistrerAsync, noterAlertes, t],
  );

  const envoyerAlertesManquantes = useCallback(async () => {
    if (!navigator.onLine) return;
    const aEnvoyer = alertesImmediates(versSaisie(getValues(), preparation)).filter((alerte) => {
      const etat = etatsAlertes.current[cleAlerte(alerte)];
      return etat !== "ENVOYEE" && etat !== "EN_COURS";
    });
    for (const alerte of aEnvoyer) {
      await envoyerUneAlerte(alerte);
    }
  }, [envoyerUneAlerte, getValues, preparation]);

  const [resume, setResume] = useState<ResumeSaisie | null>(null);
  const soumission = useMutation({
    mutationFn: async () => {
      const vals = getValues();
      const saisie = versSaisie(vals, preparation);
      if (!navigator.onLine) {
        await enfilerSyncJournal({
          utilisateurId,
          projetId: projet.id,
          projetNom: projet.nom,
          date,
          poste,
          saisie,
          valeurs: vals,
          soumettre: true,
        });
        return { mode: "HORS_LIGNE" as const, id: "", reference: "" };
      }
      try {
        await envoyerAlertesManquantes();
        const res = await soumettreRapport(rapportId.current, saisie);
        return { mode: "EN_LIGNE" as const, ...res };
      } catch (err) {
        if (err instanceof ErreurApi && err.estTemporaire) {
          await enfilerSyncJournal({
            utilisateurId,
            projetId: projet.id,
            projetNom: projet.nom,
            date,
            poste,
            saisie,
            valeurs: vals,
            soumettre: true,
          });
          return { mode: "HORS_LIGNE" as const, id: "", reference: "" };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      modifie.current = false;
      if (res.mode === "HORS_LIGNE") {
        setResume(null);
        toast.info(t("soumission.miseEnFileHorsLigne"));
        router.push(`/rapports/saisie?date=${date}&projet=${projet.id}`);
        return;
      }
      effacerCopieLocale(projet.id, date, utilisateurId, poste);
      void supprimerBrouillonHorsLigne(utilisateurId, projet.id, date, poste);
      void retirerDeFileSyncJournal(cleStockageJournal(utilisateurId, projet.id, date, poste));
      void cache.invalidateQueries({ queryKey: CLE_JOURNAL });
      void cache.invalidateQueries({ queryKey: cleRapportsProjet(projet.id) });
      void cache.invalidateQueries({ queryKey: clePreparation(projet.id, date, poste) });
      void cache.invalidateQueries({ queryKey: cleRapport(res.id) });
      void cache.invalidateQueries({ queryKey: ["projets", projet.id] });
      toast.success(t("soumission.succes", { reference: res.reference }));
      router.push(`/rapports/${res.id}`);
    },
    onError: (err) => {
      setResume(null);
      toast.error(err instanceof ErreurApi && err.message ? err.message : t("erreurGenerique"));
    },
  });

  const arret = useWatch({ control, name: "arret" });
  const motifArret = useWatch({ control, name: "motifArret" });
  const heureDebut = useWatch({ control, name: "heureDebut" });
  const heureFin = useWatch({ control, name: "heureFin" });
  const meteo = useWatch({ control, name: "meteo" });
  const sections = sectionsActives(preparation.sections, arret);
  const ordre = arret ? ORDRE_JOURNEE_ARRET : ORDRE_SECTIONS;

  const [posteEnAttente, setPosteEnAttente] = useState<PosteJournal | null>(null);
  const demanderChangementPoste = (prochain: PosteJournal) => {
    if (prochain === poste) return;
    if (modifie.current) {
      setPosteEnAttente(prochain);
      return;
    }
    onChangerPoste(prochain);
  };

  const resumeJournee = useMemo(() => {
    if (arret) {
      const motifValide = MOTIFS_ARRET.find((item) => item === motifArret);
      return motifValide
        ? t("contexte.resumeArretMotif", { motif: t(`motifsArret.${motifValide}`) })
        : t("contexte.resumeArret");
    }
    const morceaux: string[] = [];
    if (heureDebut && heureFin) {
      morceaux.push(t("contexte.plagePoste", { debut: heureDebut, fin: heureFin }));
    }
    const nuit = estPosteNuit(poste, preparation.postesTravail);
    const famille = famillePosteJournal(poste, preparation.postesTravail);
    const cielBrut = nuit
      ? meteo?.nuit
      : famille === "SOIR"
        ? meteo?.apresMidi
        : meteo?.matin;
    const cielValide = [...METEOS, ...METEOS_NUIT].find((item) => item === cielBrut);
    if (cielValide) morceaux.push(tEnum(`meteo.${cielValide}`));
    const conditionValide = CONDITIONS_TRAVAIL.find((item) => item === meteo?.conditions);
    if (conditionValide) morceaux.push(tEnum(`conditions.${conditionValide}`));
    return morceaux.length > 0 ? morceaux.join(t("contexte.resumeSeparateur")) : undefined;
  }, [arret, motifArret, heureDebut, heureFin, meteo, poste, preparation.postesTravail, t, tEnum]);

  const resumeEquipes = useMemo(() => {
    const personnes = new Set<string>();
    let equipesActives = 0;
    let totalManawas = 0;
    for (const ligne of equipesWatch ?? []) {
      const presents = ligne.presents ?? [];
      for (const pid of presents) personnes.add(pid);
      if (presents.length > 0 || ligne.manawasPresents) equipesActives += 1;
      if (ligne.manawasPresents) {
        const nb = versNombre(ligne.nombreManawas ?? "");
        if (nb !== null && nb >= 1) totalManawas += Math.round(nb);
      }
    }
    const nbJournaliersBrut = journaliersWatch?.actifs
      ? versNombre(journaliersWatch.nombre ?? "")
      : null;
    const nbJournaliers =
      nbJournaliersBrut !== null && nbJournaliersBrut >= 1 ? Math.round(nbJournaliersBrut) : 0;
    const totalPresents = personnes.size + totalManawas;

    const morceaux: string[] = [];
    if (totalPresents > 0) {
      morceaux.push(t("equipes.resumePresents", { n: totalPresents }));
      if (equipesActives > 0) morceaux.push(t("equipes.resumeEquipes", { n: equipesActives }));
    } else if (equipesActives > 0) {
      morceaux.push(t("equipes.resumeEquipesSeules", { n: equipesActives }));
    }
    if (journaliersWatch?.actifs) {
      if (morceaux.length > 0) {
        morceaux.push(
          nbJournaliers > 0
            ? t("equipes.resumeJournaliersNombre", { n: nbJournaliers })
            : t("equipes.resumeJournaliersActifs"),
        );
      } else {
        morceaux.push(
          nbJournaliers > 0
            ? t("equipes.resumeJournaliersSeulsNombre", { n: nbJournaliers })
            : t("equipes.resumeJournaliersSeulsActifs"),
        );
      }
    }
    return morceaux.length > 0
      ? morceaux.join(t("equipes.resumeSeparateur"))
      : t("equipes.resumeAucun");
  }, [equipesWatch, journaliersWatch, t]);

  const resumeTravaux = useMemo(() => {
    let avancees = 0;
    let observees = 0;
    for (const [rang, activite] of preparation.activites.entries()) {
      const ligne = activitesWatch?.[rang];
      if (!ligne) continue;
      const avance = feuilleAvanceeSaisie(activite, {
        quantiteJour: versNombre(ligne.quantiteJour ?? ""),
        pourcentageJour: versNombre(ligne.pourcentageJour ?? ""),
        jalonAtteint: Boolean(ligne.jalonAtteint),
      });
      if (avance) {
        avancees += 1;
      } else if ((ligne.observation ?? "").trim().length > 0) {
        observees += 1;
      }
    }
    if (avancees > 0 && observees > 0) {
      return [
        t("avancement.resumeAvancees", { n: avancees }),
        t("avancement.resumeObserveesCourtes", { n: observees }),
      ].join(t("avancement.resumeSeparateur"));
    }
    if (avancees > 0) return t("avancement.resumeAvancees", { n: avancees });
    if (observees > 0) return t("avancement.resumeObservees", { n: observees });
    return t("avancement.resumeAucun");
  }, [activitesWatch, preparation.activites, t]);

  const resumeMateriels = useMemo(() => {
    const liste = equipementsWatch ?? [];
    if (liste.length === 0) return t("equipements.resumeAucun");
    let totalHeures = 0;
    let pannes = 0;
    let immobilises = 0;
    for (const eq of liste) {
      const h = versNombre(eq?.heuresUtilisation ?? "");
      if (h !== null && h > 0) totalHeures += h;
      if (eq?.etat === "PANNE") pannes += 1;
      else if (eq?.etat === "ENTRETIEN") immobilises += 1;
    }
    const morceaux = [t("equipements.resumeEngins", { n: liste.length })];
    if (totalHeures > 0) {
      morceaux.push(
        t("equipements.resumeHeures", {
          heures: formaterQuantite(Math.round(totalHeures * 10) / 10),
        }),
      );
    }
    if (pannes > 0) morceaux.push(t("equipements.resumePannes", { n: pannes }));
    if (immobilises > 0) morceaux.push(t("equipements.resumeImmobilises", { n: immobilises }));
    return morceaux.join(t("equipements.resumeSeparateur"));
  }, [equipementsWatch, t]);

  const resumeMateriaux = useMemo(() => {
    const nbConsommes = (materiauxWatch ?? []).length;
    const nbRecus = (livraisonsWatch ?? []).length;
    const nbBesoins = (besoinsWatch ?? []).length;
    const morceaux: string[] = [];
    if (nbConsommes > 0) morceaux.push(t("materiaux.resumeConsommes", { n: nbConsommes }));
    if (nbRecus > 0) morceaux.push(t("materiaux.resumeRecus", { n: nbRecus }));
    if (nbBesoins > 0) morceaux.push(t("materiaux.resumeBesoins", { n: nbBesoins }));
    return morceaux.length > 0
      ? morceaux.join(t("materiaux.resumeSeparateur"))
      : t("materiaux.resumeAucun");
  }, [materiauxWatch, livraisonsWatch, besoinsWatch, t]);

  const resumeEvenements = useMemo(() => {
    const listeInc = incidentsWatch ?? [];
    const listeBlc = blocagesWatch ?? [];
    const graves = listeInc.filter(
      (inc) => inc?.nature !== "VISITE_INSTRUCTION" && inc?.gravite === "GRAVE",
    ).length;
    const bloquants = listeBlc.filter((blc) => blc?.niveau === "BLOQUANT").length;
    const morceaux: string[] = [];
    if (listeInc.length > 0) {
      morceaux.push(t("incidents.resumeEvenements", { n: listeInc.length }));
      if (graves > 0) morceaux.push(t("incidents.resumeGraves", { n: graves }));
    }
    if (listeBlc.length > 0) {
      morceaux.push(t("incidents.resumeBlocages", { n: listeBlc.length }));
      if (bloquants > 0) morceaux.push(t("incidents.resumeBloquants", { n: bloquants }));
    }
    return morceaux.length > 0
      ? morceaux.join(t("incidents.resumeSeparateur"))
      : t("incidents.resumeAucun");
  }, [incidentsWatch, blocagesWatch, t]);

  const resumePhotos = useMemo(() => {
    const nbPhotos = (photosWatch ?? []).length;
    const nbDocuments = (piecesJointesWatch ?? []).length;
    const morceaux: string[] = [];
    if (nbPhotos > 0) morceaux.push(t("photos.resumePhotos", { n: nbPhotos }));
    if (nbDocuments > 0) morceaux.push(t("photos.resumeDocuments", { n: nbDocuments }));
    return morceaux.length > 0
      ? morceaux.join(t("photos.resumeSeparateur"))
      : t("photos.resumeAucun");
  }, [photosWatch, piecesJointesWatch, t]);

  const resumeSynthese = useMemo(() => {
    const longueurNote = (noteWatch ?? "").trim().length;
    const nbPrevisions = (previsionsWatch ?? []).length;
    const aPassation = (passationWatch ?? "").trim().length > 0;
    const morceaux: string[] = [];
    if (longueurNote >= LONGUEUR_MIN_NOTE) {
      morceaux.push(t("note.resumeRedigee"));
    } else if (!arret) {
      morceaux.push(t("note.resumeACompleter"));
    } else if (longueurNote > 0) {
      morceaux.push(t("note.resumeRedigee"));
    }
    if (nbPrevisions > 0) {
      morceaux.push(t("previsions.resumeActions", { n: nbPrevisions }));
    }
    if (aPassation) {
      morceaux.push(t("note.resumePassation"));
    }
    return morceaux.length > 0
      ? morceaux.join(t("note.resumeSeparateur"))
      : t("note.resumeFacultatifArret");
  }, [noteWatch, previsionsWatch, passationWatch, arret, t]);

  const [etapeActive, setEtapeActive] = useState<CleSection>("journee");
  const [sectionsOuvertes, setSectionsOuvertes] = useState<Set<CleSection>>(
    () => new Set<CleSection>(["journee"]),
  );
  const [modeLibre, setModeLibre] = useState(false);
  const [ongletEvenementsForce, setOngletEvenementsForce] = useState<{
    onglet: OngletEvenements;
    cle: number;
  } | null>(null);

  const etapeEffective = ordre.includes(etapeActive) ? etapeActive : (ordre[0] ?? "journee");
  const toutesOuvertes = ordre.length > 0 && ordre.every((cle) => sectionsOuvertes.has(cle));

  const demanderSoumission = formulaire.handleSubmit(
    (valeurs) => setResume(resumeSaisie(versSaisie(valeurs, preparation), preparation)),
    (erreurs) => {
      const enErr = sectionsEnErreur(erreurs);
      const premiere = ordre.find((section) => enErr.has(section));
      toast.error(t("aCorriger", { n: enErr.size }));
      if (premiere) {
        setEtapeActive(premiere);
        setSectionsOuvertes((precedentes) => {
          const suivantes = modeLibre ? new Set(precedentes) : new Set<CleSection>();
          for (const cle of enErr) suivantes.add(cle);
          return suivantes;
        });
        requestAnimationFrame(() => {
          document
            .getElementById(`section-${premiere}`)
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    },
  );

  const numero = (cle: CleSection) => {
    const idx = ordre.indexOf(cle);
    return idx >= 0 ? idx + 1 : undefined;
  };
  const rubrique = (cle: Exclude<CleSection, "journee">) => ({
    id: `section-${cle}`,
    numero: numero(cle),
    titre: t(`rubriques.${cle}`),
    description: t(`contenuRubriques.${cle}`),
  });
  const enErreur = sectionsEnErreur(formState.errors);

  const activeScroll = useSectionVisible(ordre);
  const nbOuvertesDansOrdre = ordre.filter((cle) => sectionsOuvertes.has(cle)).length;
  const etapeSurlignee = nbOuvertesDansOrdre > 1 ? activeScroll : etapeEffective;
  const defile = useDefile();
  const resteEnBas = useResteEnBas();

  const allerA = (cle: CleSection) => {
    setEtapeActive(cle);
    setSectionsOuvertes((precedentes) => {
      if (!modeLibre) return new Set<CleSection>([cle]);
      const suivantes = new Set(precedentes);
      suivantes.add(cle);
      return suivantes;
    });
    requestAnimationFrame(() => {
      document.getElementById(`section-${cle}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const naviguerRelative = (courante: CleSection, delta: -1 | 1) => {
    const idx = ordre.indexOf(courante);
    const cible = ordre[idx + delta];
    if (cible) allerA(cible);
  };

  const signalerBlocageDepuisLien = (cible: CibleBlocageLien) => {
    const actuels = getValues("blocages") ?? [];
    const existeDeja = actuels.some(
      (b) => b.titre.trim().toLowerCase() === cible.titre.trim().toLowerCase(),
    );
    if (!existeDeja) {
      setValue(
        "blocages",
        [
          ...actuels,
          {
            ...blocageVide(),
            nature: cible.nature,
            titre: cible.titre,
            description: cible.description,
          },
        ],
        { shouldDirty: true },
      );
    }
    setOngletEvenementsForce({ onglet: "blocages", cle: Date.now() });
    allerA("evenements");
    toast.info(t("blocages.preRempliDepuisLien"));
  };

  const declarerNonConformiteDepuisEquipe = (equipeNom: string, observation: string) => {
    const actuels = getValues("incidents") ?? [];
    const descBase = observation.trim()
      ? t("equipes.nonConformiteDescriptionAvecObs", { equipe: equipeNom, obs: observation.trim() })
      : t("equipes.nonConformiteDescription", { equipe: equipeNom });
    setValue(
      "incidents",
      [
        ...actuels,
        {
          ...incidentVide("NON_CONFORMITE"),
          gravite: "SIGNIFICATIF",
          description: descBase,
        },
      ],
      { shouldDirty: true },
    );
    setOngletEvenementsForce({ onglet: "evenements", cle: Date.now() });
    allerA("evenements");
    toast.info(t("equipes.nonConformiteCreee"));
  };

  const basculerToutesSections = () => {
    if (toutesOuvertes) {
      setSectionsOuvertes(new Set());
      setModeLibre(false);
      return;
    }
    setSectionsOuvertes(new Set(ordre));
    setModeLibre(true);
  };

  const rangActive = ordre.indexOf(etapeEffective);
  const aPrecedenteActive = rangActive > 0;
  const aSuivanteActive = !toutesOuvertes && rangActive >= 0 && rangActive < ordre.length - 1;
  const estDerniereEtape = toutesOuvertes || rangActive === ordre.length - 1;
  const estEtapeOuverte = (cle: CleSection) => sectionsOuvertes.has(cle);
  const estEtapeComplete = (cle: CleSection) => {
    const idx = ordre.indexOf(cle);
    return !enErreur.has(cle) && idx >= 0 && idx < rangActive;
  };
  const propsEtape = (cle: CleSection) => {
    const idx = ordre.indexOf(cle);
    return {
      id: `section-${cle}`,
      numero: idx + 1,
      ouverte: estEtapeOuverte(cle),
      complete: estEtapeComplete(cle),
      enErreur: enErreur.has(cle),
      aPrecedente: idx > 0,
      aSuivante: idx >= 0 && idx < ordre.length - 1,
      onBasculer: (prochaine: boolean) => {
        if (prochaine) {
          setEtapeActive(cle);
          setSectionsOuvertes((precedentes) => {
            if (!modeLibre) return new Set<CleSection>([cle]);
            const suivantes = new Set(precedentes);
            suivantes.add(cle);
            return suivantes;
          });
          return;
        }
        setSectionsOuvertes((precedentes) => {
          const suivantes = new Set(precedentes);
          suivantes.delete(cle);
          return suivantes;
        });
      },
      onPrecedente: () => naviguerRelative(cle, -1),
      onSuivante: () => naviguerRelative(cle, 1),
    };
  };

  const verrouEtudes = preparation.verrouEtudes;
  const bloqueGlobalEtudes = Boolean(verrouEtudes?.bloqueGlobal);
  const nbElementsBloquesEtudes = verrouEtudes?.elementsBloquesIds.length ?? 0;

  return (
    <Form {...formulaire} preRempli={!depart.restauree}>
      <form
        noValidate
        onSubmit={(evenement) => {
          evenement.preventDefault();
          if (bloqueGlobalEtudes) return;
          void demanderSoumission();
        }}
        className="flex flex-col gap-3 sm:gap-4"
      >
        {entete}

        {verrouEtudes?.demarreSousDerogation && (
          <Alert variant="avertissement">
            <ShieldAlert className="size-4" aria-hidden="true" />
            <AlertTitle className="flex flex-wrap items-center gap-2">
              <Badge variante="avertissement">{t("etudesVerrou.badgeDerogation")}</Badge>
            </AlertTitle>
            <AlertDescription>{t("etudesVerrou.derogationDescription")}</AlertDescription>
          </Alert>
        )}

        {bloqueGlobalEtudes && verrouEtudes && (
          <Alert variant="erreur">
            <Lock className="size-4" aria-hidden="true" />
            <AlertTitle>{t("etudesVerrou.titreGlobal")}</AlertTitle>
            <AlertDescription className="flex flex-col gap-2">
              <span>
                {t("etudesVerrou.descriptionGlobal", {
                  references: verrouEtudes.dossiersBloquants.map((d) => d.reference).join(", "),
                })}
              </span>
              <Link
                href={`/projets/${projet.id}/etudes-dqe`}
                className="font-medium underline underline-offset-2"
              >
                {t("etudesVerrou.ouvrirEtudes")}
              </Link>
            </AlertDescription>
          </Alert>
        )}

        {!bloqueGlobalEtudes && nbElementsBloquesEtudes > 0 && verrouEtudes && (
          <Alert variant="avertissement">
            <Lock className="size-4" aria-hidden="true" />
            <AlertTitle>{t("etudesVerrou.titreCible")}</AlertTitle>
            <AlertDescription className="flex flex-col gap-2">
              <span>
                {t("etudesVerrou.descriptionCible", {
                  nombre: nbElementsBloquesEtudes,
                  references: verrouEtudes.dossiersBloquants.map((d) => d.reference).join(", "),
                })}
              </span>
              <Link
                href={`/projets/${projet.id}/etudes-dqe`}
                className="font-medium underline underline-offset-2"
              >
                {t("etudesVerrou.ouvrirEtudes")}
              </Link>
            </AlertDescription>
          </Alert>
        )}

        <div
          data-barre-collante
          className={cn(
            "contents lg:sticky lg:top-16 lg:z-30 lg:-mx-6 lg:flex lg:flex-col lg:gap-3 lg:border-b lg:border-neutral-200 lg:bg-background/95 lg:px-6 lg:pt-3 lg:backdrop-blur lg:transition-shadow",
            defile && "lg:shadow-collant",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">{titre}</div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={basculerToutesSections}
              className="hidden shrink-0 sm:inline-flex"
            >
              <ChevronsUpDown aria-hidden="true" />
              {toutesOuvertes ? t("etapes.toutReplier") : t("etapes.toutDeplier")}
            </Button>
          </div>
          <nav
            aria-label={t("etapes.aria")}
            className={cn(
              "sticky top-16 z-30 -mx-2 overflow-x-auto border-b border-neutral-200 bg-background/95 px-2 py-1.5 backdrop-blur transition-shadow [scrollbar-color:var(--color-neutral-200)_transparent] [scrollbar-width:thin] sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-b-0 lg:bg-transparent lg:px-0 lg:shadow-none lg:backdrop-blur-none",
              defile && "shadow-collant",
            )}
          >
            <ol className="m-0 flex w-max list-none gap-1.5 p-0">
              {ordre.map((cle) => {
                const courante = cle === etapeSurlignee;
                const done = estEtapeComplete(cle);
                return (
                  <li key={cle} data-etape={cle}>
                    <button
                      type="button"
                      onClick={() => allerA(cle)}
                      aria-current={courante ? "step" : undefined}
                      className={cn(
                        "flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-1 text-xs font-normal whitespace-nowrap transition-colors",
                        enErreur.has(cle)
                          ? "border-erreur bg-erreur-fond text-erreur"
                          : courante
                            ? "border-primary-300 bg-primary-50 font-medium text-primary-800"
                            : done
                              ? "border-succes/30 bg-succes-fond text-succes"
                              : "border-neutral-200 bg-card text-neutral-600 hover:border-primary-300",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-5 items-center justify-center rounded-full text-xs tabular-nums transition-colors",
                          courante
                            ? "bg-primary-600 font-semibold text-white"
                            : done
                              ? "bg-succes text-white"
                              : "bg-neutral-100 text-neutral-500",
                        )}
                      >
                        {done && !courante ? (
                          <Check className="size-3" aria-hidden="true" />
                        ) : (
                          numero(cle) ?? (
                            cle === "journee" ? (
                              <CalendarDays className="size-3" aria-hidden="true" />
                            ) : (
                              <NotebookPen className="size-3" aria-hidden="true" />
                            )
                          )
                        )}
                      </span>
                      {t(`navigationRubriques.${cle}`)}
                      {enErreur.has(cle) && (
                        <CircleAlert className="size-3.5" aria-label={t("sectionEnErreur")} />
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>

        {preparation.rapport?.statut === "REJETE" && preparation.rapport.commentaireRejet && (
          <Alert variant="erreur">
            <Undo2 aria-hidden="true" />
            <AlertTitle>{t("rejet.titre")}</AlertTitle>
            <AlertDescription className="text-neutral-800">
              {preparation.rapport.commentaireRejet}
            </AlertDescription>
          </Alert>
        )}

        <EtapeGuidee
          {...propsEtape("journee")}
          titre={t("rubriques.journee")}
          description={t("contenuRubriques.journee")}
          resume={resumeJournee}
        >
          <CartePostePassation
            poste={poste}
            postesTravail={preparation.postesTravail}
            peutChangerPoste={!preparation.rapport}
            passationEntrante={preparation.passationEntrante}
            onChangerPoste={demanderChangementPoste}
          />
          <SectionContexte
            meteoSuggeree={preparation.meteoSuggeree}
            postesTravail={preparation.postesTravail}
            horairesDefaut={preparation.horairesDefaut}
            clesReprisesEquipements={clesReprisesEquipements}
          />
        </EtapeGuidee>

        {!arret && (
          <>
            <EtapeGuidee {...rubrique("rh")} {...propsEtape("rh")} resume={resumeEquipes}>
              {sections.includes("EQUIPES") ? (
                <SectionEquipes
                  equipes={preparation.equipes}
                  activites={preparation.activites}
                  conflits={conflitsEquipes}
                  enLigne={enLigne}
                  postesTravail={preparation.postesTravail}
                  onDeclarerNonConformite={declarerNonConformiteDepuisEquipe}
                />
              ) : (
                <Signal ton="information">{t("sansObjet.rh")}</Signal>
              )}
            </EtapeGuidee>

            <EtapeGuidee {...rubrique("travaux")} {...propsEtape("travaux")} resume={resumeTravaux}>
              {sections.includes("AVANCEMENT") ? (
                <SectionAvancement
                  activites={preparation.activites}
                  equipes={preparation.equipes}
                />
              ) : (
                <Signal ton="information">{t("avancement.aucuneActivite")}</Signal>
              )}
            </EtapeGuidee>
          </>
        )}

        <EtapeGuidee {...rubrique("materiels")} {...propsEtape("materiels")} resume={resumeMateriels}>
          {sections.includes("EQUIPEMENTS") ? (
            <SectionEquipements
              equipementsParc={preparation.equipementsParc}
              alertes={alertes}
              enLigne={enLigne}
              clesReprises={clesReprisesEquipements}
              postesTravail={preparation.postesTravail}
              onEnvoyerAlerte={(alerte) => void envoyerUneAlerte(alerte)}
              onSignalerBlocage={signalerBlocageDepuisLien}
            />
          ) : (
            <Signal ton="information">{t("sansObjet.materiels")}</Signal>
          )}
        </EtapeGuidee>

        <EtapeGuidee {...rubrique("materiaux")} {...propsEtape("materiaux")} resume={resumeMateriaux}>
          <SectionApprovisionnement
            afficherConsommes={sections.includes("MATERIAUX")}
            afficherRecus={sections.includes("LIVRAISONS")}
            arret={arret}
            materiauxStock={preparation.materiaux}
            catalogueArticles={preparation.catalogueArticles ?? []}
            onSignalerBlocage={signalerBlocageDepuisLien}
          />
        </EtapeGuidee>

        <EtapeGuidee {...rubrique("evenements")} {...propsEtape("evenements")} resume={resumeEvenements}>
          <SectionEvenementsEtBlocages
            blocagesOuverts={preparation.blocagesOuverts}
            activites={preparation.activites}
            lots={preparation.lots}
            alertes={alertes}
            enLigne={enLigne}
            ongletForce={ongletEvenementsForce}
            onEnvoyerAlerte={(alerte) => void envoyerUneAlerte(alerte)}
          />
        </EtapeGuidee>

        <EtapeGuidee {...rubrique("photos")} {...propsEtape("photos")} resume={resumePhotos}>
          <SectionPreuves activites={preparation.activites} lots={preparation.lots} />
        </EtapeGuidee>

        <EtapeGuidee {...rubrique("synthese")} {...propsEtape("synthese")} resume={resumeSynthese}>
          <SectionNote
            arret={arret}
            postesTravail={preparation.postesTravail}
            activites={preparation.activites}
          />
          <SectionPrevisions
            previsionsVeille={preparation.previsionsVeille}
            activites={preparation.activites}
            equipes={preparation.equipes}
          />
        </EtapeGuidee>

        <div
          className={cn(
            "sticky bottom-0 z-30 -mx-2 border-t border-neutral-200 bg-card/95 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur transition-shadow sm:-mx-6 sm:px-6 sm:pt-3",
            resteEnBas && "shadow-collant-haut",
          )}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <EtatEnregistrement etat={sauvegarde} enLigne={enLigne} format={format} />

            {/* Mobile : une seule barre d'actions avec un seul bouton principal (Suivante → puis Soumettre en fin de saisie). */}
            <div className="flex items-center gap-2 sm:hidden">
              {aPrecedenteActive && (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="shrink-0 px-3"
                  aria-label={t("etapes.precedente")}
                  onClick={() => naviguerRelative(etapeEffective, -1)}
                >
                  <ChevronLeft aria-hidden="true" />
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="flex-1"
                onClick={() => void enregistrerManuellement()}
                disabled={enregistrementEnCours || soumission.isPending || bloqueGlobalEtudes}
              >
                {enregistrementEnCours ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <Save aria-hidden="true" />
                )}
                {t("enregistrer")}
              </Button>
              {aSuivanteActive ? (
                <Button
                  type="button"
                  size="lg"
                  className="flex-1"
                  onClick={() => naviguerRelative(etapeEffective, 1)}
                >
                  {t("etapes.suivanteCourte")}
                  <ChevronRight aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="lg"
                  className="flex-1"
                  disabled={soumission.isPending || bloqueGlobalEtudes}
                >
                  <Send aria-hidden="true" />
                  {t("soumettre")}
                </Button>
              )}
            </div>

            {/* Bureau : Enregistrer toujours disponible, Soumettre devient le bouton principal sur la dernière étape ou en vue tout dépliée. */}
            <div className="hidden sm:flex sm:gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => void enregistrerManuellement()}
                disabled={enregistrementEnCours || soumission.isPending || bloqueGlobalEtudes}
              >
                {enregistrementEnCours ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <Save aria-hidden="true" />
                )}
                {t("enregistrer")}
              </Button>
              <Button
                type="submit"
                variant={estDerniereEtape ? "default" : "outline"}
                size="lg"
                disabled={soumission.isPending || bloqueGlobalEtudes}
              >
                <Send aria-hidden="true" />
                {t("soumettre")}
              </Button>
            </div>
          </div>
        </div>
      </form>

      <DialogueConfirmation
        ouvert={posteEnAttente !== null}
        onFermer={() => setPosteEnAttente(null)}
        titre={t("contexte.changerPosteTitre")}
        description={
          posteEnAttente
            ? t("contexte.changerPosteDescription", {
                poste: libellePosteJournal(
                  posteEnAttente,
                  null,
                  (famille) => t(`postes.${famille}`),
                  preparation.postesTravail,
                ),
              })
            : undefined
        }
        libelleAnnuler={t("contexte.changerPosteAnnuler")}
        libelleConfirmer={t("contexte.changerPosteConfirmer")}
        variante="destructive"
        onConfirmer={() => {
          const cible = posteEnAttente;
          setPosteEnAttente(null);
          if (cible) onChangerPoste(cible);
        }}
      />

      <ModaleSoumission
        resume={resume}
        chantier={projet.nom}
        poste={libellePosteJournal(
          poste,
          preparation.posteLibelle,
          (famille) => t(`postes.${famille}`),
          preparation.postesTravail,
        )}
        enLigne={enLigne}
        jour={format.dateTime(new Date(`${date}T00:00:00Z`), {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        })}
        ouverte={resume !== null}
        enCours={soumission.isPending}
        onFermer={() => setResume(null)}
        onConfirmer={() => soumission.mutate()}
      />
    </Form>
  );
}

function useSectionVisible(ordre: CleSection[]): CleSection | null {
  const [active, setActive] = useState<CleSection | null>(ordre[0] ?? null);
  const cleOrdre = ordre.join("|");

  useEffect(() => {
    const cles = cleOrdre.split("|") as CleSection[];
    let image = 0;
    const mesurer = () => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(() => {
        const repere = window.innerHeight * 0.3;
        let courante = cles[0] ?? null;
        for (const cle of cles) {
          const section = document.getElementById(`section-${cle}`);
          if (section && section.getBoundingClientRect().top <= repere) courante = cle;
        }
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
          courante = cles.at(-1) ?? courante;
        }
        setActive(courante);
      });
    };
    mesurer();
    window.addEventListener("scroll", mesurer, { passive: true });
    window.addEventListener("resize", mesurer);
    return () => {
      cancelAnimationFrame(image);
      window.removeEventListener("scroll", mesurer);
      window.removeEventListener("resize", mesurer);
    };
  }, [cleOrdre]);

  useEffect(() => {
    if (!active) return;
    // On ne fait défiler que la barre d'étapes (à l'horizontale) : un `scrollIntoView` aurait
    // aussi fait défiler la page entière et ramené l'utilisateur en haut.
    const etape = document.querySelector<HTMLElement>(`nav [data-etape="${active}"]`);
    const barre = etape?.closest<HTMLElement>("nav");
    if (!etape || !barre) return;
    const debut = etape.offsetLeft - barre.offsetLeft;
    const fin = debut + etape.offsetWidth;
    if (debut < barre.scrollLeft) {
      barre.scrollTo({ left: Math.max(0, debut - 8) });
    } else if (fin > barre.scrollLeft + barre.clientWidth) {
      barre.scrollTo({ left: fin - barre.clientWidth + 8 });
    }
  }, [active]);

  return active;
}

function EtatEnregistrement({
  etat,
  enLigne,
  format,
}: {
  etat: EtatSauvegarde;
  enLigne: boolean;
  format: ReturnType<typeof useFormatter>;
}) {
  const t = useTranslations("journal.saisie.etat");
  if (!enLigne) {
    return (
      <p className="m-0 flex items-center gap-2 text-xs font-medium text-avertissement sm:text-sm">
        <CloudOff className="size-4 shrink-0" aria-hidden="true" />
        {t("horsLigne")}
      </p>
    );
  }
  const contenu = {
    AJOUR: { icone: <CloudUpload className="size-4 shrink-0 text-succes" aria-hidden="true" />, texte: "" },
    MODIFIE: {
      icone: <CloudUpload className="size-4 shrink-0 text-neutral-400" aria-hidden="true" />,
      texte: t("modifie"),
    },
    EN_COURS: {
      icone: <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" />,
      texte: t("enCours"),
    },
    HORS_LIGNE_LOCAL: {
      icone: <CloudOff className="size-4 shrink-0 text-avertissement" aria-hidden="true" />,
      texte: t("conserveLocal"),
    },
    ECHEC: {
      icone: <CircleAlert className="size-4 shrink-0 text-erreur" aria-hidden="true" />,
      texte: t("echec"),
    },
  }[etat.type];
  const texte =
    etat.type === "AJOUR"
      ? etat.le
        ? t("ajour", { heure: format.dateTime(new Date(etat.le), { hour: "2-digit", minute: "2-digit" }) })
        : t("jamais")
      : contenu.texte;
  return (
    <p role="status" aria-live="polite" className="m-0 flex items-center gap-2 text-xs text-neutral-600 sm:text-sm">
      {contenu.icone}
      {texte}
    </p>
  );
}
