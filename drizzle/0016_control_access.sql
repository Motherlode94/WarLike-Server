-- CC.01 Control Center access. Additive and repeatable: creates control_* tables only.
-- No existing table (members, credentials, app_*, studio_*) is rebuilt, altered or rewritten.
CREATE TABLE IF NOT EXISTS control_memberships (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(id),
 role TEXT NOT NULL CHECK(role IN ('viewer','operator','approver')),
 projects_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(projects_json) AND json_type(projects_json)='array'),
 status TEXT NOT NULL CHECK(status IN ('active','revoked')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 updated_at INTEGER NOT NULL,
 updated_by TEXT NOT NULL REFERENCES members(id),
 CHECK(updated_by<>member_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS control_pair_codes (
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
CREATE INDEX IF NOT EXISTS control_pair_member ON control_pair_codes(member_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS control_pair_expiry ON control_pair_codes(expires_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS control_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL,
 member_id TEXT NOT NULL REFERENCES members(id),
 credential_version INTEGER NOT NULL,
 access_version INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL,
 revoked_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS control_sessions_member ON control_sessions(member_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS control_sessions_expiry ON control_sessions(expires_at);
--> statement-breakpoint
-- Nominative, time-limited approvals bound to one exact action, project and parameter hash.
CREATE TABLE IF NOT EXISTS control_approvals (
 id TEXT PRIMARY KEY NOT NULL,
 action TEXT NOT NULL CHECK(length(action) BETWEEN 1 AND 80),
 project_id TEXT NOT NULL CHECK(length(project_id) BETWEEN 1 AND 200),
 params_hash TEXT NOT NULL,
 summary TEXT NOT NULL CHECK(length(summary) BETWEEN 1 AND 300),
 requested_by TEXT NOT NULL REFERENCES members(id),
 requested_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','refused','consumed','expired')),
 decided_by TEXT REFERENCES members(id),
 decided_at INTEGER,
 approver_access_version INTEGER,
 consumed_at INTEGER,
 CHECK(decided_by IS NULL OR decided_by<>requested_by)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS control_approvals_status ON control_approvals(status,expires_at);
--> statement-breakpoint
-- Audit details are metadata only: never tokens, codes, verifiers, secrets or request bodies.
CREATE TABLE IF NOT EXISTS control_audit (
 id TEXT PRIMARY KEY NOT NULL,
 actor_id TEXT REFERENCES members(id),
 action TEXT NOT NULL CHECK(length(action) BETWEEN 1 AND 80),
 project_id TEXT,
 target_id TEXT,
 outcome TEXT NOT NULL CHECK(outcome IN ('allowed','denied','error')),
 detail TEXT NOT NULL DEFAULT '' CHECK(length(detail)<=500),
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS control_audit_time ON control_audit(created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS control_audit_actor ON control_audit(actor_id,created_at);
