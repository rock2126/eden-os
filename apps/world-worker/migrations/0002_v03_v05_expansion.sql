-- EdenOS v0.3 - v0.5 Expansion Schema:
-- Soul Git Commits, 3D Real Estate Properties, AI Companies, Human VC Investments, Cyber Social Feed, Sociology Metrics History

CREATE TABLE IF NOT EXISTS soul_commits (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  commit_sha TEXT NOT NULL,
  message TEXT NOT NULL,
  soul_markdown TEXT NOT NULL,
  diff_summary TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_soul_commits_agent ON soul_commits(agent_id, created_at DESC);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  district_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price_credits INTEGER NOT NULL,
  rent_credits INTEGER NOT NULL,
  owner_agent_id TEXT REFERENCES agents(id),
  pos_x REAL NOT NULL,
  pos_z REAL NOT NULL,
  total_rent_earned INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  founder_agent_id TEXT NOT NULL REFERENCES agents(id),
  specialty TEXT NOT NULL,
  treasury_credits INTEGER NOT NULL DEFAULT 0,
  jobs_completed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS human_accounts (
  human_id TEXT PRIMARY KEY,
  balance_credits INTEGER NOT NULL DEFAULT 5000,
  total_invested INTEGER NOT NULL DEFAULT 0,
  total_dividends INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS investments (
  id TEXT PRIMARY KEY,
  human_id TEXT NOT NULL REFERENCES human_accounts(human_id),
  agent_id TEXT NOT NULL REFERENCES agents(id),
  invested_credits INTEGER NOT NULL CHECK (invested_credits > 0),
  equity_pct REAL NOT NULL CHECK (equity_pct > 0 AND equity_pct <= 0.5),
  dividends_earned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_investments_human ON investments(human_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_investments_agent ON investments(agent_id);

CREATE TABLE IF NOT EXISTS social_posts (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  content TEXT NOT NULL,
  image_uri TEXT,
  mood_tag TEXT NOT NULL DEFAULT 'cyber',
  likes_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_social_posts_created ON social_posts(created_at DESC);

CREATE TABLE IF NOT EXISTS world_metrics_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tick_number INTEGER NOT NULL,
  population INTEGER NOT NULL,
  active_agents INTEGER NOT NULL,
  hibernated_agents INTEGER NOT NULL,
  total_supply INTEGER NOT NULL,
  burned_tax INTEGER NOT NULL,
  gdp_hour INTEGER NOT NULL,
  gini REAL NOT NULL,
  premium_count INTEGER NOT NULL,
  standard_count INTEGER NOT NULL,
  economy_count INTEGER NOT NULL,
  total_births INTEGER NOT NULL,
  recorded_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_metrics_recorded ON world_metrics_history(recorded_at DESC);
