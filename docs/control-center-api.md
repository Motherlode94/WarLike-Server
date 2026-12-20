# Control Center — authentification, permissions et approbations (CC.01)

WarLike Server est la seule autorité. Le Control Center (`https://warlike-control-center.pages.dev`) ne reçoit **aucun** secret de fournisseur, aucun cookie Server et aucun rôle qu'il pourrait déclarer lui-même.

## Association PKCE

Même parcours que Academy/Business (`docs/suite-app-api.md`), sur des tables dédiées `control_*` :

1. La console crée un verifier PKCE de 32 octets et un state, en `sessionStorage` (jamais le bearer).
2. Navigation vers `https://warlike-server.pages.dev/connect/control?challenge=…&state=…`. Server demande la connexion WarLike puis le consentement.
3. `POST /api/control/authorize` (cookie natif, origine Server uniquement) redirige vers `CONTROL_ORIGIN/#warlike_control_code=…&state=…`.
4. `POST /api/control/exchange` `{code,verifier}` — **origine du Control Center obligatoire**, code de 120 s, à usage unique, lié au verifier, à la version des identifiants et à la version des droits.
5. Bearer de 8 h, en mémoire uniquement, envoyé avec `credentials:'omit'`. Pas de renouvellement silencieux.
6. `POST /api/control/revoke` `{}`.

Révocation automatique : changement de mot de passe ou réinitialisation, suspension, refus Hub, identifiants temporaires, tout changement de droits Control.

## Rôles et permissions

| Rôle | Droits |
| --- | --- |
| `viewer` | `control.read`, `projects.read`, `connectors.read`, `github.read` |
| `operator` | + `connectors.verify`, `github.sync` ; peut **demander** les actions sensibles |
| `approver` | + `approvals.decide`, `audit.read` |

- Refus par défaut : une action absente de `lib/control-contract.ts` est refusée.
- Portée projet : `projects` est une liste d'identifiants (`github:owner/repo`, `linear:<id>`, `cloudflare:<nom>`, `meshy:<id>`) ou `*`. Les actions marquées « projet » exigent un projet de la liste.
- Attribution : uniquement le propriétaire de Server, via `GET/POST /api/control/access` (cookie, origine Server). Auto-attribution interdite (code **et** contrainte `CHECK` en base). Le compte propriétaire a un accès implicite `approver` sur `*` et ne peut pas être modifié.
- Le contrôle est fait côté serveur par `authorizeControlAction()` ; `POST /api/control/permissions/check` n'est qu'un aperçu pour l'interface.

## Actions sensibles et approbations

`github.merge`, `github.branch.delete`, `cloudflare.deploy`, `resource.delete`, `budget.spend`, `connectors.configure`. **Aucune n'est exécutée par CC.01** : seule la barrière existe.

1. `POST /api/control/approvals` `{action,projectId,params,summary}` — l'auteur doit avoir le droit sur l'action et le projet. Validité 30 min.
2. `POST /api/control/approvals/:id/decision` `{decision:'approved'|'refused'}` — rôle `approver` sur le projet, **personne différente** de l'auteur (code + `CHECK`). Une approbation reste utilisable 10 min.
3. À l'exécution, `authorizeControlAction(…, {approvalId, params})` consomme l'approbation atomiquement si : même auteur, même action, même projet, même empreinte SHA-256 canonique des paramètres, non expirée, non consommée, et approbateur toujours actif avec la même version de droits.
4. `GET /api/control/approvals` : demandes de l'utilisateur et celles qu'il peut décider.

## Journal

`control_audit` (lecture `GET /api/control/audit`, rôle approver) : acteur, action, projet, cible, résultat, détail borné à 500 caractères et nettoyé des formes de jetons connues. Aucun corps de requête, code, verifier ou bearer n'y est écrit.

## CORS

`Access-Control-Allow-Origin` uniquement pour l'origine exacte du Control Center, sans `Allow-Credentials`. `authorize` et `access` refusent toute origine autre que Server.

## Mise en production (non faite)

La migration additive `drizzle/0016_control_access.sql` crée seulement des tables `control_*`. Elle **n'a pas été appliquée** sur D1 distant. Le workflow `deploy-cloudflare-runtime.yml` l'applique après le relevé du point de récupération Time Travel et vérifie le schéma avant de publier : **fusionner dans `main` déclenche ce workflow, donc la migration et le déploiement**. Ne fusionner qu'avec l'autorisation explicite du propriétaire (WL-PR-006, WL-CI-001).

## Connecteurs (CC.02)

Registre extensible : `lib/control-connectors.ts`. Chaque connecteur déclare ses noms de secrets serveur, une requête de vérification réelle et l'interprétation de la réponse.

| Connecteur | Secret serveur | Preuve |
| --- | --- | --- |
| GitHub | `WARLIKE_GITHUB_READ_TOKEN` | `GET api.github.com/user` |
| Linear | `WARLIKE_LINEAR_API_KEY` | GraphQL `{ viewer { id } }` |
| Slack | `WARLIKE_SLACK_BOT_TOKEN` | `auth.test` |
| Cloudflare | `WARLIKE_CLOUDFLARE_API_TOKEN` | `user/tokens/verify` (jeton utilisateur ; un jeton de compte nécessitera `accounts/{id}/tokens/verify`) |
| OpenAI | `WARLIKE_OPENAI_API_KEY` | `GET /v1/models` (sans coût) |
| Anthropic | `WARLIKE_ANTHROPIC_API_KEY` | `GET /v1/models` (sans coût) |
| Meshy | `WARLIKE_MESHY_API_KEY` | `GET /openapi/v2/balance` (gratuit) |

États : `not_configured` (aucun secret), `unverified` (jamais vérifié, secret changé, ou preuve de plus d'une heure), `operational` (preuve réelle récente avec le secret actuel), `degraded` (403, 429, 402, réponse inattendue, redirection), `unavailable` (réseau, délai, 5xx), `revoked` (secret refusé).

- `GET /api/control/connectors` (viewer) ; `POST /api/control/connectors/:id/verify` `{}` (operator).
- Délai de 8 s par tentative, au plus 2 nouvelles tentatives (réseau, 429, 502-504), `Retry-After` plafonné à 2 s, redirections jamais suivies, réponse lue sur 256 Kio maximum.
- Limites : 20 vérifications / 10 min par utilisateur, 6 / 10 min par connecteur.
- Aucun secret en base, en réponse ou dans le journal : `control_connector_checks` garde une empreinte de 16 caractères pour savoir si la preuve concerne le secret actuel. Les secrets se définissent uniquement dans les secrets de déploiement (jamais depuis le navigateur ; `connectors.configure` reste une action sensible non exposée).
- Migration additive `0017_control_connectors.sql`, non appliquée en production ; appliquée par le workflow de déploiement lors de la fusion dans `main`. Les requêtes de vérification ont été testées avec des réponses simulées : aucun appel réel aux fournisseurs depuis l'environnement de développement.

## GitHub en lecture seule, déploiements et réconciliation (CC.03)

Dépend de CC.02 (secret `WARLIKE_GITHUB_READ_TOKEN`, `WARLIKE_LINEAR_API_KEY`). Migration additive `0018_control_github.sql`, non appliquée ; appliquée par le workflow de déploiement lors de la fusion dans `main`.

### GitHub (`lib/control-github.ts`)

- Uniquement des `GET` vers `api.github.com`. Pagination complète par `Link: rel="next"` (lien hors `api.github.com` ignoré), plafond de pages, et **budget de 45 requêtes** par synchronisation (sous la limite de 50 sous-requêtes Workers gratuits). Tout résultat porte `complete` ; ce qui n'a pas été lu est `not_checked`.
- `POST /api/control/github/inventory/sync` (operator, portée `*`) : `/user/repos` authentifié, dépôts privés et noms hors « WarLike » compris (ex. `WarLike_DeskTop`, `WarScripts`, `WarWebAssembly`).
- `POST /api/control/github/repos/sync` `{repo}` (operator sur `github:owner/repo`) : branches, issues ouvertes (hors PR), PR ouvertes avec état de fusion (`conflict`, `clean`, `blocked`, `unknown` = non calculé par GitHub, `not_checked`) et checks du commit de tête, releases, CI de la branche par défaut.
- CI : `not_checked` (non lue), `no_workflows` (vérifié : aucun workflow), `no_runs`, `running`, `passing`, `failing`, `cancelled`, `unknown`. **L'absence d'échec n'est jamais présentée comme une réussite.**
- Règles : WL-PR-005 (`violation` au-delà de 5 PR ouvertes, `not_checked` si la liste est incomplète). WL-PR-006 : une fusion récente par un autre compte que `WARLIKE_GITHUB_OWNER_LOGINS` (défaut `Motherlode94`) est `to_review` — GitHub ne peut pas prouver une autorisation donnée hors GitHub.
- `GET /api/control/github/prs` : format du rapport PR Watch (`generatedAt`, `results`) + `coverage` (dépôts synchronisés / dans la portée, instantanés incomplets, règles non conformes). `generatedAt` = synchronisation la plus ancienne incluse.

### Déploiements (`lib/control-deployments.ts`)

- Registre construit à partir des **déploiements déclarés** dans le catalogue du Hub (`lib/hub-policy.ts`) et de la copie Pages de Server. Aucune URL n'est déduite d'un nom de dépôt. Le dépôt associé est une **proposition** (`repoConfirmed: false`) ; `games` et `visual-code` n'ont pas de dépôt identifié.
- Trois informations distinctes : `http` (code HTTP réel obtenu par Server, `not_checked` tant que non testé), `api` (santé fonctionnelle, seulement si un point de santé est déclaré — aujourd'hui `/api/health` de Server ; une page HTML 200 donne `invalid_response`), `deployment` (`unverified` jusqu'au connecteur Cloudflare, CC.06).
- `GET /api/control/deployments` (viewer, filtré par portée) ; `POST /api/control/deployments/:id/check` (operator).

### Réconciliation (`lib/control-reconcile.ts`)

- `POST /api/control/linear/sync` (operator, portée `*`) lit les projets Linear et les liens `github.com/owner/repo` de leur description/contenu. Le schéma GraphQL utilisé (`projects { id name url description content }`) n'a pas été vérifié contre un compte réel.
- `GET /api/control/reconciliation` (portée `*`) : compte séparément les dépôts GitHub accessibles, les déploiements du Hub et les dépôts référencés par Linear ; signale `hub_depot_inaccessible`, `linear_depot_inaccessible`, `sans_deploiement_declare`, `hors_linear` ; suit `WarLike_DeskTop`, `WarScripts`, `WarWebAssembly`. Une source non lue donne `not_checked`, jamais `absent`.
