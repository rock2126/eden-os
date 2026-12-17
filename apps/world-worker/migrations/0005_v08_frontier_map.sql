-- EdenOS v0.8 Infinite Procedural Frontier Map Sectors
CREATE TABLE IF NOT EXISTS map_sectors (
  id TEXT PRIMARY KEY,
  sector_index INTEGER NOT NULL UNIQUE,
  grid_x INTEGER NOT NULL,
  grid_z INTEGER NOT NULL,
  center_x REAL NOT NULL,
  center_z REAL NOT NULL,
  size REAL NOT NULL DEFAULT 34,
  name TEXT NOT NULL,
  biome TEXT NOT NULL,
  seed INTEGER NOT NULL,
  pioneer_agent_id TEXT REFERENCES agents(id),
  elevation REAL NOT NULL DEFAULT 0.25,
  buildings_count INTEGER NOT NULL DEFAULT 4,
  discovered_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_map_sectors_index ON map_sectors(sector_index ASC);
