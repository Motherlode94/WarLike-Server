-- Global Engine catalog moderation only. Runtime asset references remain intact.
CREATE TABLE IF NOT EXISTS engine_catalog_visibility (
 asset_id TEXT PRIMARY KEY NOT NULL CHECK(length(asset_id) BETWEEN 1 AND 160),
 retired INTEGER NOT NULL CHECK(retired IN (0,1)),
 updated_by TEXT NOT NULL REFERENCES members(id),
 updated_at INTEGER NOT NULL
);
