---
name: environnement-local
description: >-
  Démarrage de la plateforme CCD Digital en environnement local (Docker Compose, serveurs backend
  et frontend) et identifiants de connexion locaux (vrai compte entreprise hors démo avec
  abonnement Promoteur actif 1 an, compte démo peuplé et super-admin). À charger dès qu'une
  session doit lancer l'application ou se connecter en local pour vérifier un écran ou une API.
---

# Environnement local, Docker et comptes de test

Ce guide s'applique **uniquement au poste local (`DEBUG=True`)**. Les comptes décrits ici
n'existent jamais en production.

## 1. Démarrer l'infrastructure avec Docker

Les services locaux (`db` PostgreSQL 16 sur `5432`, `redis` sur `6379`, `mailpit` sur `1025` /
`8025`) sont définis dans `../API-Gestion-Chantier/docker-compose.yml`.

```powershell
cd c:\Users\Administrator\Desktop\SOUMAFE\Gestion_Chantier\05_Developpement\API-Gestion-Chantier
docker compose up -d
```

- **Règle impérative si Docker ne répond pas :** Si `docker compose up -d` échoue parce que
  Docker Desktop / le démon Docker n'est pas démarré (`error during connect`, pipe absent,
  daemon not running), **arrêter immédiatement et demander à l'utilisateur d'ouvrir Docker
  Desktop** avant de relancer la commande. Ne pas contourner ni boucler en diagnostic réseau.

## 2. Identifiants de connexion locaux (hors production)

### Compte entreprise réel local (hors démo) — Plan maximal `PROMOTEUR` actif 1 an (365 jours)

Utiliser ce compte pour vérifier la plateforme dans des conditions réelles d'entreprise abonnée au
plan maximal (`PROMOTEUR` : projets illimités, 100 utilisateurs, 20 Go de stockage, IA activée,
tous les modules actifs, sans passer par l'entreprise `demo`) :

| Champ | Valeur locale |
|---|---|
| Page de connexion | `/connexion` |
| Entreprise | `SOUMAFE BTP` (`slug: soumafe-btp`, statut `ACTIF`) |
| Email | `dg@soumafe-btp.local` |
| Mot de passe | `SoumafeLocal2026!` |
| Rôle | Directeur Général propriétaire (`DG`, `is_owner=True`) |
| Abonnement | `PROMOTEUR` (`ACTIF`, 365 jours / 1 an) |

Si la base locale a été recréée ou réinitialisée, recréer/activer ce compte en une commande depuis
`API-Gestion-Chantier` :

```powershell
.\.venv\Scripts\python.exe manage.py creer_compte_local_dev
```

*(Commande refusée automatiquement lorsque `DEBUG=False`.)*

### Autres comptes locaux utiles

| Usage | Email | Mot de passe | Remarque |
|---|---|---|---|
| Entreprise démo déjà peuplée (15 chantiers, stocks, rapports) | `admin@demo.ci` | `Demo1234!` | Graphiques et listes riches |
| Back-office Super Admin (`/admin/connexion`) | `test.superviseur@ccd-digital.ci` | `Demo1234!` | Après `completer_donnees_locales` |

## 3. Lancer le backend et le frontend

```powershell
# Terminal 1 — Backend Django (API-Gestion-Chantier)
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000

# Terminal 2 — Frontend Next.js (Application-Gestion-Chantier)
npm run dev
```

- **Vigilance port `8000` :** Un autre projet local (`LOGISTIC--V`) occupe parfois le port `8000`.
  Si `/api/v1/auth/token/` répond en HTML 404 sans en-têtes CORS lors d'un test navigateur,
  libérer le port `8000` ou démarrer temporairement les serveurs de test sur un port isolé (ex.
  `runserver 127.0.0.1:8010` avec `$env:NEXT_PUBLIC_API_URL="http://127.0.0.1:8010"` en variable
  de session, sans modifier `.env.local`).
- En local, utiliser `http://127.0.0.1:8000` plutôt que `localhost:8000` côté API (évite la
  résolution IPv6 `::1` sous Windows).
- Interface emails locale (si Mailpit est actif via Docker) : `http://localhost:8025`.
