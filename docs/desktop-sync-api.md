# PC.SYNC.01 — Synchronisation du PC WarLike (WarLike DeskTop)

Le PC WarLike (`https://warlike-desktop.pages.dev`) peut enregistrer les fichiers et les préférences d'un compte WarLike dans Server, pour les retrouver sur un autre appareil. Server reste l'autorité : accès, quotas et révisions sont vérifiés à chaque requête.

## Accès

- **Tout membre actif du Hub** (compte validé, identifiants personnels, non suspendu). Le propriétaire peut retirer l'accès d'un membre (`GET/POST /api/desktop/access`, cookie Server, origine Server), jamais le sien ; la base l'interdit aussi. Retrait, suspension, refus Hub ou changement d'identifiants révoquent les sessions et les codes en attente.
- Association PKCE identique au Control Center, factorisée dans `lib/pkce-pairing.ts` : `/connect/desktop` → `POST /api/desktop/authorize` (origine Server) → `#warlike_desktop_code` → `POST /api/desktop/exchange` (**origine du PC WarLike obligatoire**) → bearer de 8 h, gardé en mémoire, envoyé sans cookie. `POST /api/desktop/revoke`.
- Un bearer Control Center, Academy ou Business n'est pas accepté, et inversement.

## Fichiers (R2 + D1)

| Méthode | Route | Rôle |
| --- | --- | --- |
| GET | `/api/desktop/me` | Compte, quota (`used`, `limit` 500 Mo, `maxFile` 50 Mo), préférences synchronisées |
| GET | `/api/desktop/files?since=<ms>` | Changements depuis une date, suppressions comprises (marques gardées 30 jours) |
| GET | `/api/desktop/files/content?path=` | Contenu (`application/octet-stream`, `Content-Disposition: attachment` ; type réel dans `X-Desktop-Content-Type`, révision et SHA-256 en en-têtes) |
| PUT | `/api/desktop/files/content?path=&expectedRevision=` | Corps binaire (`application/octet-stream`). `0` crée, `N` remplace la révision N ; sinon **409** |
| DELETE | `/api/desktop/files/content?path=&expectedRevision=` | Marque de suppression |

- Chemins : mêmes règles que le bureau (segments de 120 caractères au plus, sans `.`, `..`, segment vide ni caractère de contrôle ; 512 caractères).
- **Quota de 500 Mo par compte, 50 Mo par fichier** (507 au-delà). Contenu dans R2 sous `desktop/<membre>/<uuid>` ; l'ancien objet est supprimé après remplacement. Un écrivain concurrent qui perd reçoit 409 et son objet est retiré.
- Le fichier est lu entièrement en mémoire avant l'envoi vers R2 (Workers : 128 Mo de mémoire) : 50 Mo est la limite raisonnable.

## Préférences

`GET/PUT /api/desktop/prefs` `{prefs, expectedRevision}` : uniquement `wl.theme`, `wl.accent`, `wl.wallpaper`, `wl.desktop.pins`, `wl.desktop.layout`, `wl.desktop.display`, `wl.folders`, `wl.files.places`, `wl.files.openwith`, `wl.files.view`, `wl.browser.favorites` (64 Kio). Les fenêtres ouvertes, onglets, historique de navigation, brouillons et notifications restent sur l'appareil.

## Conflits

Choix du propriétaire : **garder les deux versions**. Le bureau garde la version de Server sous le nom d'origine et enregistre la sienne à côté, sous « (conflit <appareil>) ».

## Mise en production

Migration additive `0019_desktop_sync.sql` (tables `desktop_*` seulement), appliquée par `deploy-cloudflare-runtime.yml` lors de la fusion dans `main`. Le binding `BUCKET` (R2) doit exister sur le runtime Workers.
