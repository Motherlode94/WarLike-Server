-- CC.02 Control Center connectors. Additive and repeatable: one control_* table only.
-- Stores the result of real verifications. Never a secret: only a short fingerprint
-- of the configured secret, used to know whether the last proof still applies.
CREATE TABLE IF NOT EXISTS control_connector_checks (
 connector_id TEXT PRIMARY KEY NOT NULL CHECK(length(connector_id) BETWEEN 1 AND 40),
 state TEXT NOT NULL CHECK(state IN ('operational','degraded','unavailable','revoked')),
 secret_fingerprint TEXT NOT NULL CHECK(length(secret_fingerprint)=16),
 http_status INTEGER,
 latency_ms INTEGER,
 detail TEXT NOT NULL DEFAULT '' CHECK(length(detail)<=300),
 attempts INTEGER NOT NULL DEFAULT 1 CHECK(attempts BETWEEN 1 AND 5),
 consecutive_failures INTEGER NOT NULL DEFAULT 0,
 checked_at INTEGER NOT NULL,
 checked_by TEXT NOT NULL REFERENCES members(id)
);
