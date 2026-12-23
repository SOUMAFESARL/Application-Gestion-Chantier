"use client";

import { GestionCategoriesAlertes } from "@/features/alertes/components/GestionCategoriesAlertes";
import { peutParametrerPlateforme } from "@/features/administration";

import { useAdministrateur } from "../../ContexteAdministrateur";

export function EcranAlertesPlateforme() {
  const profil = useAdministrateur();
  const lectureSeule = Boolean(profil && !peutParametrerPlateforme(profil));
  return <GestionCategoriesAlertes portee="plateforme" lectureSeule={lectureSeule} />;
}
