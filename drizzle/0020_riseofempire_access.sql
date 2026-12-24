-- Additive, repeatable migration (ROE.05-INT.04). Only new game_* tables are created: no existing table,
-- account, access right or session is rewritten, and no CHECK constraint of the app_* tables is changed.
-- Common identity for WarLike games (PKCE contract, single role 'player'). WarLike Rise of Empire is the first one;
-- the list of games lives in lib/app-contract.ts, so a later game needs no schema change. No game data is stored here.
CREATE TABLE IF NOT EXISTS game_memberships (
 app_id TEXT NOT NULL CHECK(length(app_id) BETWEEN 3 AND 40),
 member_id TEXT NOT NULL REFERENCES members(id),
 role TEXT NOT NULL CHECK(role='player'),
 status TEXT NOT NULL CHECK(status IN ('active','revoked')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 updated_at INTEGER NOT NULL,
 updated_by TEXT NOT NULL REFERENCES members(id),
 PRIMARY KEY(app_id,member_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS game_pair_codes (
 code_hash TEXT PRIMARY KEY NOT NULL,
 app_id TEXT NOT NULL CHECK(length(app_id) BETWEEN 3 AND 40),
 member_id TEXT NOT NULL REFERENCES members(id),
 origin TEXT NOT NULL,
 challenge TEXT NOT NULL,
 credential_version INTEGER NOT NULL,
 access_version INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL,
 used_at INTEGER,
 redemption_hash TEXT
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS game_pair_member ON game_pair_codes(member_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS game_pair_expiry ON game_pair_codes(expires_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS game_access_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL,
 app_id TEXT NOT NULL CHECK(length(app_id) BETWEEN 3 AND 40),
 member_id TEXT NOT NULL REFERENCES members(id),
 credential_version INTEGER NOT NULL,
 access_version INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL,
 revoked_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS game_sessions_member ON game_access_sessions(member_id,app_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS game_sessions_expiry ON game_access_sessions(expires_at);
