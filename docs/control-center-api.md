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
