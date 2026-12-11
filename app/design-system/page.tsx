"use client";

import { AlertTriangle, CheckCircle2, CircleX, Info, Plus, Search } from "lucide-react";
import { useState } from "react";

import { Badge, EtatChargement, EtatErreur, EtatVide, TexteTronque } from "@/components/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChampFormulaire } from "@/components/ui/champ-formulaire";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  couleurIndiceSante,
  formaterDate,
  formaterMontant,
  formaterMontantCourt,
  formaterPourcentage,
} from "@/lib/format";

/**
 * Guide vivant du design system unifié (primitives shadcn/Radix + Lucide).
 * Accessible sur /design-system, hors des groupes de routes du produit.
 */

interface LigneDemo {
  id: string;
  reference: string;
  nom: string;
  statut: string;
  budget: number;
  avancement: string;
  fin: string;
}

const LIGNES: LigneDemo[] = [
  {
    id: "1",
    reference: "PRJ-2026-014",
    nom: "Résidence Les Palmiers",
    statut: "EN_COURS",
    budget: 87_500_000_000,
    avancement: "42.50",
    fin: "2027-02-28",
  },
  {
    id: "2",
    reference: "PRJ-2026-021",
    nom: "Réhabilitation complète et extension du complexe logistique industriel et entrepôt frigorifique Zone 4C",
    statut: "EN_RETARD",
    budget: 12_000_000_000,
    avancement: "18.00",
    fin: "2026-11-30",
  },
  {
    id: "3",
    reference: "PRJ-2025-098",
    nom: "École primaire Yopougon",
    statut: "TERMINE",
    budget: 45_300_000_000,
    avancement: "100.00",
    fin: "2026-06-15",
  },
];

const VARIANTE_STATUT = {
  EN_COURS: "information",
  EN_RETARD: "avertissement",
  TERMINE: "succes",
} as const;

const LIBELLE_STATUT: Record<string, string> = {
  EN_COURS: "En cours",
  EN_RETARD: "En retard",
  TERMINE: "Terminé",
};

export default function Page() {
  const [enCours, setEnCours] = useState(false);
  const [statut, setStatut] = useState("tous");

  return (
    <main className="mx-auto flex max-w-[960px] flex-col gap-6 px-4 py-8">
      <header className="[&_h1]:mb-2 [&_h1]:text-[2rem] [&_p]:max-w-[70ch] [&_p]:text-neutral-600">
        <h1>Design system</h1>
        <p>
          Référence visuelle de l’équipe. Toutes les valeurs viennent des jetons de la charte —
          aucune couleur, aucun espacement n’est écrit en dur.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Boutons</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button">Enregistrer</Button>
            <Button type="button" variant="outline">Annuler</Button>
            <Button type="button" variant="ghost">Retour</Button>
            <Button type="button" variant="destructive">Archiver</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" size="sm">Petit</Button>
            <Button type="button">Moyen</Button>
            <Button type="button" size="lg">Grand</Button>
            <Button type="button" disabled>Désactivé</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button">
              <Plus className="size-4" aria-hidden="true" />
              Nouveau projet
            </Button>
            <Button
              type="button"
              variant="outline"
              enCours={enCours}
              onClick={() => {
                setEnCours(true);
                setTimeout(() => setEnCours(false), 1800);
              }}
            >
              {enCours ? "Envoi en cours" : "Cliquer pour tester l’attente"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Champs de saisie</CardTitle>
        </CardHeader>
        <CardContent>
          <ChampFormulaire libelle="Nom du projet" placeholder="Résidence Les Palmiers" required />
          <ChampFormulaire
            libelle="Rechercher"
            placeholder="Référence, nom, ville…"
            iconeDroite={<Search className="size-4" aria-hidden="true" />}
          />
          <ChampFormulaire
            libelle="Budget initial"
            defaultValue="875 000 000"
            aide="En FCFA, sans décimale."
          />
          <ChampFormulaire
            libelle="Justification du report"
            defaultValue="Trop court"
            erreur="La justification doit faire au moins 30 caractères."
          />
          <ChampFormulaire libelle="Référence" defaultValue="PRJ-2026-014" disabled />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Listes déroulantes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-3">
            <Select value={statut} onValueChange={setStatut}>
              <SelectTrigger size="sm" aria-label="Filtrer par statut" className="min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tous">Tous les statuts</SelectItem>
                <SelectItem value="EN_COURS">En cours</SelectItem>
                <SelectItem value="EN_RETARD">En retard</SelectItem>
                <SelectItem value="TERMINE">Terminé</SelectItem>
              </SelectContent>
            </Select>

            <Select value={statut} onValueChange={setStatut}>
              <SelectTrigger aria-label="Filtrer par statut (taille moyenne)" className="min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tous">Tous les statuts</SelectItem>
                <SelectItem value="EN_COURS">En cours</SelectItem>
                <SelectItem value="EN_RETARD">En retard</SelectItem>
                <SelectItem value="TERMINE">Terminé</SelectItem>
              </SelectContent>
            </Select>

            <Select disabled value="tous">
              <SelectTrigger size="sm" aria-label="Filtre désactivé" className="min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tous">Tous les statuts</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="mt-3 text-sm text-neutral-600">
            Jamais de <code>&lt;select&gt;</code> natif dans une barre de filtres : la primitive{" "}
            <code>Select</code> suit les jetons de la charte et l’accessibilité clavier.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Messages — les quatre tons sémantiques</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Alert variant="succes">
            <CheckCircle2 aria-hidden="true" />
            <AlertTitle>Rapport enregistré</AlertTitle>
            <AlertDescription>
              Le rapport du 24 août a été transmis au Conducteur de Travaux.
            </AlertDescription>
          </Alert>
          <Alert variant="erreur">
            <CircleX aria-hidden="true" />
            <AlertTitle>Rapport impossible à créer</AlertTitle>
            <AlertDescription>
              Un rapport existe déjà pour ce lot à cette date. Ouvrez-le pour le compléter.
            </AlertDescription>
          </Alert>
          <Alert variant="avertissement">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>Budget bientôt atteint</AlertTitle>
            <AlertDescription>
              Le lot « Gros œuvre » a consommé 92 % de son budget. Vérifiez les engagements en cours.
            </AlertDescription>
          </Alert>
          <Alert variant="information">
            <Info aria-hidden="true" />
            <AlertDescription>
              Le mode d’exécution du lot sera figé dès le premier rapport soumis.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Badges</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variante="primaire">Marque</Badge>
            <Badge variante="information">En cours</Badge>
            <Badge variante="succes">Approuvé</Badge>
            <Badge variante="avertissement">En retard</Badge>
            <Badge variante="erreur">Bloquant</Badge>
            <Badge variante="secondaire">Régie</Badge>
            <Badge variante="neutre">Brouillon</Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tableau</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Référence</TableHead>
                <TableHead>Projet</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">Budget</TableHead>
                <TableHead className="hidden text-right md:table-cell">Avancement</TableHead>
                <TableHead className="hidden md:table-cell">Fin prévue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {LIGNES.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>{l.reference}</TableCell>
                  <TableCell className="font-medium">
                    <TexteTronque texte={l.nom} />
                  </TableCell>
                  <TableCell>
                    <Badge variante={VARIANTE_STATUT[l.statut as keyof typeof VARIANTE_STATUT]}>
                      {LIBELLE_STATUT[l.statut]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formaterMontantCourt(l.budget)}
                  </TableCell>
                  <TableCell className="hidden text-right font-semibold tabular-nums md:table-cell">
                    {formaterPourcentage(l.avancement)}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{formaterDate(l.fin)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>États d’écran</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-md border border-dashed border-neutral-300">
              <EtatChargement />
            </div>
            <div className="rounded-md border border-dashed border-neutral-300">
              <EtatVide
                titre="Aucun projet"
                description="Créez votre premier projet pour commencer le suivi."
                action={
                  <Button type="button">
                    <Plus className="size-4" aria-hidden="true" />
                    Nouveau projet
                  </Button>
                }
              />
            </div>
            <div className="rounded-md border border-dashed border-neutral-300">
              <EtatErreur onReessayer={() => {}} reference="01J8XQ2M4K7N9P0R" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Formats</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cas</TableHead>
                <TableHead className="text-right">Rendu</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                { cas: "Montant complet", rendu: formaterMontant(87_500_000_000) },
                { cas: "Montant abrégé", rendu: formaterMontantCourt(120_000_000_000) },
                { cas: "Montant nul", rendu: formaterMontant(null) },
                { cas: "Date", rendu: formaterDate("2026-03-01") },
                { cas: "Pourcentage", rendu: formaterPourcentage("42.50") },
                { cas: "Indice de santé 63", rendu: couleurIndiceSante(63) },
              ].map((l) => (
                <TableRow key={l.cas}>
                  <TableCell>{l.cas}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{l.rendu}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </main>
  );
}
