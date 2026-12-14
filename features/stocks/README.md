# features/stocks

Module F9 — gestion de stock de chantier (`F9_Gestion_Stock_Chantier_v1.2.pdf`).
Miroir de `backend/apps/stock/`. Plan et matrice des droits :
`docs/PLAN_F9_STOCK.md`.

| Couche | Fichier | Rôle |
|---|---|---|
| Types | `types.ts` | DA, BC, livraison / BRV, mouvement, transfert, inventaire, seuil, référentiel |
| Règles | `regles.ts` | Stock = cumul des mouvements ; statuts ; double condition RG-STK-01 ; alertes RG-STK-11 ; gestes (matrice §3.2) ; tâches « À faire » |
| Validations | `validations.ts` | Schémas zod des écritures, justificatifs |
| Adaptateur | `adaptateur.ts` | Appels aux routes de stock et conversion des réponses |
| Clés | `cles.ts` | `CLES_STOCKS` pour les lectures, `CLE_STOCK` pour invalider toutes les lectures après écriture |

La lecture de `/stocks/etat/` fournit les données communes. Avec le droit
`stock.lire`, les soldes et les alertes proviennent de `/stocks/soldes/` et
`/stocks/ruptures/`. L’ouverture de la vue Mouvements charge `/stocks/journal/`.
Ces trois lectures utilisent le filtre `projet_id` pour un chantier et parcourent
les pages de 100 lignes afin de couvrir la totalité des données pour les indicateurs,
la recherche et les exports. Les profils limités aux demandes ou aux commandes
conservent la lecture globale.

Écran : `app/(entreprise)/stocks/` (onglets À faire · Stock · Demandes ·
Commandes · Réceptions · Mouvements · Inventaires · Référentiel matériaux). Le tableau
de bord y puise la file des DA (direction) et l'état du stock (encadrement) ;
la saisie du journal (F2) y lit les matériaux consommables (RG-STK-02).

**Les rôles du cahier ne sont pas codés.** La matrice §3.2 se traduit en
accès de module (`achats`, `stocks`) et en fonction tenue sur le chantier
(conducteur de travaux, chef de projet) — voir `gestesStock`.
