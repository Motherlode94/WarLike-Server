-- Additive, repeatable migration (ROE.05-INT.04). Only new game_* tables are created: no existing table,
-- account, access right or session is rewritten, and no CHECK constraint of the app_* tables is changed.
-- WarLike Rise of Empire uses the common PKCE contract for identity only; kingdoms stay on the game's own runtime.
CREATE TABLE IF NOT EXISTS game_memberships (
 app_id TEXT NOT NULL CHECK(app_id='riseofempire'),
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
 app_id TEXT NOT NULL CHECK(app_id='riseofempire'),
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
 app_id TEXT NOT NULL CHECK(app_id='riseofempire'),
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
