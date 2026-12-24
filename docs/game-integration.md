# Contrat d’intégration des jeux WarLike

Ce document décrit ce qu’un jeu WarLike doit faire pour utiliser l’identité commune de WarLike Server. WarLike Rise of Empire l’applique déjà. WarLike Tactical et WarLike Rapid Rescue pourront le suivre plus tard ; rien n’est modifié dans ces deux jeux et aucune entrée ne les déclare encore.

## Ce que Server fournit, et ce qu’il ne fournit pas

- Fournit : la preuve qu’un navigateur agit pour un compte WarLike donné (`userId`, `displayName`), avec le rôle `player` attribué par le propriétaire.
- Ne fournit pas : stockage de parties, classement, monnaie, messagerie entre joueurs. Toute route de données d’un jeu répond 404. Chaque jeu garde ses données sur son propre runtime.
- Un jeu reste jouable sans compte. Server n’impose aucune connexion.

## Côté Server : déclarer un jeu (une entrée, aucune migration)

Dans `lib/app-contract.ts`, une entrée marquée `game:true` :

```ts
monjeu: {id:'monjeu',name:'WarLike Mon Jeu',origin:'https://monjeu.example',scope:'personal',game:true},
```

- `id` : lettres minuscules seulement ; il devient `/connect/<id>` et `/api/<id>/…`.
- `origin` : origine exacte du jeu en production. Une seule origine par jeu ; aucune origine fournie par l’appelant n’est acceptée.
- Les tables `game_*` portent l’identifiant du jeu : pas de migration. Ajouter les tests du jeu sur le modèle de `tests/riseofempire-access.test.ts`.

## Côté navigateur du jeu : parcours PKCE

1. Créer `verifier` (32 octets aléatoires, base64url) et `state`, les garder en `sessionStorage`, calculer `challenge = base64url(SHA-256(verifier))`.
2. Rediriger vers `https://warlike-server.pages.dev/connect/<id>?challenge=…&state=…`. Le mot de passe se saisit sur Server, jamais dans le jeu.
3. Au retour sur l’origine du jeu, lire le fragment `#warlike_app_code=…&state=…&app=<id>`, le retirer de l’historique aussitôt, vérifier `state` et `app`.
4. `POST /api/<id>/exchange` avec `{code, verifier}`, `credentials:'omit'`. Réponse : `{token, expiresAt}`. Le code sert une fois et expire en cinq minutes.
5. Remettre le bearer au runtime du jeu, puis `POST /api/<id>/revoke` : le jeu n’a plus besoin de la session Server une fois sa propre session ouverte.

Le bearer ne va ni dans `localStorage`, ni dans une URL, ni dans un journal.

## Côté runtime du jeu : vérifier, puis ouvrir sa propre session

1. Recevoir le bearer du navigateur et appeler `GET https://warlike-server.pages.dev/api/<id>/me` avec `Authorization: Bearer …`, **sans** entête `Origin`, sans suivre de redirection.
2. Exiger `app === '<id>'` et `role === 'player'` dans la réponse ; prendre `userId` comme identité. Ne rien accepter d’autre du navigateur (ni identifiant, ni nom, ni rôle).
3. Rattacher la partie à une empreinte de `userId`, émettre le jeton de session propre au jeu, puis oublier le bearer.
4. Adresse du serveur de comptes fixée dans la configuration du runtime, avec liste fermée d’adresses admises : un bearer ne doit jamais partir ailleurs.

## Règles communes

- Un bearer est propre à un jeu : celui d’un jeu n’ouvre ni un autre jeu, ni Academy, ni Business.
- Changement de mot de passe, suspension, retrait du Hub ou du droit `player` : les sessions Server du jeu tombent. Le jeu décide de la durée de ses propres sessions.
- Associer une partie existante à un compte : seulement depuis une session du jeu déjà ouverte sur cette partie, et jamais si le compte a déjà une partie.
- Aucune migration automatique des parties locales vers un serveur.
- Aucune donnée privée de joueur dans un dépôt public.

## Référence

Mise en œuvre complète : dépôt `Warlike-RiseOfEmpire`, `worker/src/index.mjs` (route `/jeu/compte`) et `js/connecte.js` (parcours PKCE).
