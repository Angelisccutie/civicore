CREATE TABLE tender_projects (
  owner TEXT NOT NULL,
  reference TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  document TEXT NOT NULL,
  PRIMARY KEY (owner, reference)
);
--> statement-breakpoint
CREATE INDEX tender_projects_owner_updated ON tender_projects (owner, updated_at DESC);
