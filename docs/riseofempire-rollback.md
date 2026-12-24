# Jeux WarLike (migration 0020) : mise en production et restauration

Rien de ce qui suit ne se lance sans demande explicite du propriétaire (WL-CI-001, WL-PR-006).

## Ce que change la mise en production

- Schéma : trois tables neuves (`game_memberships`, `game_pair_codes`, `game_access_sessions`) et quatre index. Aucune table existante n’est modifiée ; aucune ligne existante n’est lue ni écrite par la migration.
- Code : application `riseofempire`, routes `/connect/riseofempire` et `/api/riseofempire/*`. Academy, Business, Studio, Heart, Engine, Control et DeskTop gardent leurs tables et leurs routes.
- Ordre dans le workflow `deploy-cloudflare-runtime.yml` : tests, bookmark D1, migrations, vérification du schéma, puis déploiement du runtime. Le code n’est donc jamais en ligne avant ses tables.

## Avant

1. Vérifier que la PR est verte (tests, types, audit).
2. Noter le bookmark D1 affiché par l’étape « Record D1 recovery bookmark » du workflow : c’est le point de retour de la base.
3. Noter l’identifiant de la version du runtime en service (tableau Cloudflare, Workers, `warlike-server-runtime`, Deployments).

## Vérifier après

- `GET /api/health` répond 200.
- Une connexion Academy et une connexion Business existantes fonctionnent toujours ; `/applications` liste les droits.
- `/connect/riseofempire` affiche la page de consentement ; `GET /api/riseofempire/me` sans bearer répond 401.

## Revenir en arrière, du plus léger au plus lourd

1. **Fermer le jeu seulement (immédiat, sans toucher à Server)** : retirer la variable `COMPTES_URL` du Worker `warlike-riseofempire-runtime`. Le jeu ne propose plus la connexion par compte ; le code de testeur et le mode local continuent.
2. **Couper les accès au jeu côté Server** : dans `/applications`, retirer le droit `player` des comptes concernés. Leurs codes et sessions de jeu sont supprimés aussitôt.
3. **Revenir au code précédent** : dans Cloudflare, redéployer la version précédente du runtime (Deployments, Rollback), puis annuler la fusion dans `main` par un commit d’annulation. Les tables `game_*` peuvent rester : le code précédent ne les lit pas, et le code de cette PR fonctionne sans elles pour toutes les autres applications (essai « without the game tables »).
4. **Retirer les tables** (facultatif, seulement sur demande du propriétaire) : `DROP TABLE game_access_sessions; DROP TABLE game_pair_codes; DROP TABLE game_memberships;`. Seules des données de jeu (droits `player`, sessions) sont perdues ; aucun compte n’est touché.
5. **Restaurer la base entière** (dernier recours, efface aussi tout ce qui a été écrit depuis par les autres applications) : `wrangler d1 time-travel restore warlike-server --bookmark <bookmark noté>`.

Les étapes 1 et 2 suffisent pour fermer la fonction sans risque pour les autres applications. L’étape 5 n’est pas nécessaire pour annuler cette migration.
