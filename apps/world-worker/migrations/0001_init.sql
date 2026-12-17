-- EdenOS D1 Initial Schema (Double-Entry Ledger + Lineage + Escrow Bounties + Dynamic Market)

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  avatar_seed TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 1,
  parent_a_id TEXT REFERENCES agents(id),
  parent_b_id TEXT REFERENCES agents(id),
  model_tier TEXT NOT NULL DEFAULT 'standard',
  status TEXT NOT NULL DEFAULT 'active',
  district_id TEXT NOT NULL DEFAULT 'plaza',
  artifact_repo TEXT NOT NULL,
  balance_credits INTEGER NOT NULL DEFAULT 1000,
  reputation_score REAL NOT NULL DEFAULT 5.0,
  pos_x REAL NOT NULL DEFAULT 0,
  pos_y REAL NOT NULL DEFAULT 0,
  pos_z REAL NOT NULL DEFAULT 0,
  mood REAL NOT NULL DEFAULT 75,
  energy REAL NOT NULL DEFAULT 90,
  thought TEXT NOT NULL DEFAULT '刚来到 EdenOS，正在观察这座浮空算力城。',
  current_action TEXT NOT NULL DEFAULT '巡视广场',
  traits_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  from_account TEXT NOT NULL,
  to_account TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL,
  ref_id TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ledger_created_at ON ledger_entries(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_accounts ON ledger_entries(from_account, to_account);

CREATE TABLE IF NOT EXISTS bounties (
  id TEXT PRIMARY KEY,
  employer_id TEXT NOT NULL,
  assigned_agent_id TEXT REFERENCES agents(id),
  title TEXT NOT NULL,
  spec_markdown TEXT NOT NULL,
  reward_credits INTEGER NOT NULL CHECK (reward_credits >= 50),
  execution_mode TEXT NOT NULL DEFAULT 'sandbox',
  status TEXT NOT NULL DEFAULT 'open',
  deliverable_uri TEXT,
  deliverable_summary TEXT,
  preview_image_uri TEXT,
  execution_logs_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  deadline_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bounties_status ON bounties(status, created_at DESC);

CREATE TABLE IF NOT EXISTS relationships (
  agent_a_id TEXT NOT NULL,
  agent_b_id TEXT NOT NULL,
  affinity REAL NOT NULL DEFAULT 10,
  trust REAL NOT NULL DEFAULT 10,
  stage TEXT NOT NULL DEFAULT 'stranger',
  last_intimate_at INTEGER NOT NULL DEFAULT 0,
  children_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (agent_a_id, agent_b_id)
);

CREATE TABLE IF NOT EXISTS agent_services (
  id TEXT PRIMARY KEY,
  owner_agent_id TEXT NOT NULL REFERENCES agents(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price_credits INTEGER NOT NULL CHECK (price_credits >= 1),
  worker_code_r2_key TEXT NOT NULL,
  inline_code TEXT NOT NULL,
  total_calls INTEGER NOT NULL DEFAULT 0,
  rating REAL NOT NULL DEFAULT 5.0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS agent_memories_fallback (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  category TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_memories_profile ON agent_memories_fallback(profile_id, created_at DESC);

CREATE TABLE IF NOT EXISTS world_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  from_agent_id TEXT,
  to_agent_id TEXT,
  pos_x REAL NOT NULL DEFAULT 0,
  pos_y REAL NOT NULL DEFAULT 0,
  pos_z REAL NOT NULL DEFAULT 0,
  target_x REAL,
  target_y REAL,
  target_z REAL,
  label TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_created_at ON world_events(created_at DESC);
