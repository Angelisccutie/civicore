CREATE TABLE reports (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  created_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  document TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX reports_owner_created ON reports (owner, created_at DESC);
