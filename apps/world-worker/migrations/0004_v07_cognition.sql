-- EdenOS v0.7 Multi-Round Agent Cognitive Reflections Table
CREATE TABLE IF NOT EXISTS agent_reflections (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  depth INTEGER NOT NULL DEFAULT 1,
  theme TEXT NOT NULL,
  insight TEXT NOT NULL,
  source_memory_count INTEGER NOT NULL DEFAULT 0,
  mood_delta INTEGER NOT NULL DEFAULT 6,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reflections_agent ON agent_reflections(agent_id, created_at DESC);
