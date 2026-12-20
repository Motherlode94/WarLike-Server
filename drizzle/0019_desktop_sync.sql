-- PC.SYNC.01 — WarLike DeskTop synchronisation. Additive and repeatable: desktop_* tables only.
-- File bytes live in R2 (BUCKET, prefix desktop/<member>/); D1 keeps metadata and revisions.
-- Access: every active Hub member by default; the owner can revoke one member (never themselves).
CREATE TABLE IF NOT EXISTS desktop_access (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(id),
 status TEXT NOT NULL CHECK(status IN ('active','revoked')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 updated_at INTEGER NOT NULL,
 updated_by TEXT NOT NULL REFERENCES members(id),
 CHECK(updated_by<>member_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS desktop_pair_codes (
 code_hash TEXT PRIMARY KEY NOT NULL,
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
CREATE INDEX IF NOT EXISTS desktop_pair_member ON desktop_pair_codes(member_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS desktop_pair_expiry ON desktop_pair_codes(expires_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS desktop_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL,
 member_id TEXT NOT NULL REFERENCES members(id),
 credential_version INTEGER NOT NULL,
 access_version INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL,
 revoked_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS desktop_sessions_member ON desktop_sessions(member_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS desktop_sessions_expiry ON desktop_sessions(expires_at);
--> statement-breakpoint
-- One row per path and member; a deletion is a tombstone so other devices learn about it.
CREATE TABLE IF NOT EXISTS desktop_files (
 member_id TEXT NOT NULL REFERENCES members(id),
 path TEXT NOT NULL CHECK(length(path) BETWEEN 1 AND 512),
 storage_key TEXT,
 size INTEGER NOT NULL DEFAULT 0 CHECK(size>=0),
 sha256 TEXT NOT NULL DEFAULT '',
 content_type TEXT NOT NULL DEFAULT 'application/octet-stream' CHECK(length(content_type)<=120),
 revision INTEGER NOT NULL CHECK(revision>=1),
 updated_at INTEGER NOT NULL,
 deleted_at INTEGER,
 PRIMARY KEY(member_id,path),
 CHECK((deleted_at IS NULL AND storage_key IS NOT NULL) OR (deleted_at IS NOT NULL AND storage_key IS NULL AND size=0))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS desktop_files_changes ON desktop_files(member_id,updated_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS desktop_prefs (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(id),
 prefs_json TEXT NOT NULL CHECK(json_valid(prefs_json) AND json_type(prefs_json)='object' AND length(prefs_json)<=65536),
 revision INTEGER NOT NULL CHECK(revision>=1),
 updated_at INTEGER NOT NULL
);
