# Règles du dépôt — WarLike Server

## Ce dépôt

Le serveur privé de l'univers WarLike : l'identité commune, les comptes et rôles, l'administration, la communauté, les sauvegardes (Studio Cloud, coffres Crypte), l'appairage de Heart, le relais MCP et la messagerie, sur Cloudflare Workers, D1 et R2. Les autres applications s'y adressent ; il est la seule autorité pour l'authentification et les permissions. Le dépôt est public : secrets et données privées en sont exclus.

## Avant de proposer un changement

```sh
node "$SITES_PNPM_BIN" install --frozen-lockfile
node --experimental-strip-types --test --test-concurrency=1 tests/*.test.ts
node node_modules/typescript/bin/tsc --noEmit
python3 security/audit.py --root .
```

Lire `SECURITY.md` avant de toucher à `lib/security.ts`, à l'authentification, aux rôles ou au pont Mail.

## Interdit ici

- Mettre dans le dépôt un secret, un jeton, une valeur de variable de déploiement ou une donnée de membre ; écrire un secret ou un mot de passe dans un journal ou une réponse d'API.
- Accepter une identité ou un rôle transmis par le client, ou un en-tête d'identité fourni par Internet : les rôles se relisent en base à chaque requête. Une route nouvelle refuse les visiteurs anonymes et les comptes non validés, refusés ou suspendus, sauf décision explicite du propriétaire (`/api/health` est la seule route volontairement publique).
- Rendre une conversation privée ou un coffre lisible par un autre que ses participants ou son propriétaire, quel que soit le rôle.
- Affaiblir les signatures, l'anti-rejeu, les limites de débit, la taille bornée des requêtes, ou les en-têtes de `lib/security.ts` (politique de sécurité, anti-iframe, `no-store` sur `/api` et `/admin`).
- Modifier une migration déjà appliquée, ou écrire une migration qui détruit des données sans sauvegarde et sans demande du propriétaire (WL-DATA-001). Le schéma change par une nouvelle migration, testée sur SQLite.
- Lancer un workflow de déploiement, une commande `wrangler deploy`, ou une commande `d1 execute --remote` : la production ne se touche que sur demande explicite (WL-CI-001).
- Présenter comme en place un contrôle qui ne l'est pas : les autorisations du registre ne bloquent pas encore les versions publiques `.pages.dev` des autres applications, et les contrôles automatisés ne sont pas un audit indépendant (WL-HONEST-001).
- Changer le `project_id` ou l'audience privée de l'hébergement ; détacher les actions GitHub de leurs versions épinglées.

## Autorisations

- Travail sur branche dédiée ; cinq pull requests ouvertes au plus (WL-PR-005).
- Ouvrir une PR, fusionner, modifier `main`, déployer, définir un secret, appliquer une migration, modifier un rôle ou toucher à Cloudflare (Workers, D1, R2) : autorisation explicite du propriétaire (WL-PR-006).

## Règles communes

Ce dépôt suit la bible de production WarLike (dépôt `WarLike-Bible-`). Quand les capacités changent, le README, `SECURITY.md` et la version changent dans la même PR (WL-WORK-004).
