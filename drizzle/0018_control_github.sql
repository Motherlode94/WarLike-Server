-- CC.03 Control Center GitHub (read-only) and deployment checks. Additive and repeatable.
-- Caches what GitHub and real HTTP checks returned; never a token or a secret.
CREATE TABLE IF NOT EXISTS control_github_snapshots (
 repo_full_name TEXT PRIMARY KEY NOT NULL CHECK(length(repo_full_name) BETWEEN 3 AND 200),
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json) AND length(payload_json)<=900000),
 complete INTEGER NOT NULL CHECK(complete IN (0,1)),
 requests_used INTEGER NOT NULL,
 synced_at INTEGER NOT NULL,
 synced_by TEXT NOT NULL REFERENCES members(id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS control_github_inventory (
 id INTEGER PRIMARY KEY CHECK(id=1),
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json) AND length(payload_json)<=900000),
 complete INTEGER NOT NULL CHECK(complete IN (0,1)),
 synced_at INTEGER NOT NULL,
 synced_by TEXT NOT NULL REFERENCES members(id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS control_deployment_checks (
 deployment_id TEXT PRIMARY KEY NOT NULL CHECK(length(deployment_id) BETWEEN 1 AND 60),
 http_state TEXT NOT NULL CHECK(http_state IN ('reachable','http_error','unreachable')),
 http_status INTEGER,
 api_state TEXT NOT NULL CHECK(api_state IN ('not_applicable','healthy','unhealthy','unreachable','invalid_response')),
 api_status INTEGER,
 latency_ms INTEGER,
 checked_at INTEGER NOT NULL,
 checked_by TEXT NOT NULL REFERENCES members(id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS control_linear_snapshot (
 id INTEGER PRIMARY KEY CHECK(id=1),
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json) AND length(payload_json)<=900000),
 complete INTEGER NOT NULL CHECK(complete IN (0,1)),
 synced_at INTEGER NOT NULL,
 synced_by TEXT NOT NULL REFERENCES members(id)
);
