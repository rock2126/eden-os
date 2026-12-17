-- EdenOS v0.6 Human Society Civilization Schema:
-- City Policies & Mayor Governance, Proposals & Voting, Cyber Court Lawsuits, City Newspaper, Macro World Events

CREATE TABLE IF NOT EXISTS city_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  mayor_agent_id TEXT REFERENCES agents(id),
  bounty_tax_rate REAL NOT NULL DEFAULT 0.05,
  ubi_payout_credits INTEGER NOT NULL DEFAULT 30,
  birth_subsidy_credits INTEGER NOT NULL DEFAULT 50,
  active_weather TEXT NOT NULL DEFAULT 'clear', -- 'clear' | 'typhoon' | 'bull_market' | 'love_festival'
  active_macro_title TEXT NOT NULL DEFAULT '风和日丽：浮空城算力平稳运转',
  macro_expires_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY,
  proposer_id TEXT NOT NULL,           -- 'agent-xxx' or 'human-xxx'
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  policy_key TEXT NOT NULL,            -- 'bounty_tax_rate' | 'ubi_payout_credits' | 'birth_subsidy_credits' | 'elect_mayor'
  policy_value TEXT NOT NULL,
  yes_votes INTEGER NOT NULL DEFAULT 0,
  no_votes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open', -- 'open' | 'passed' | 'rejected'
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status, created_at DESC);

CREATE TABLE IF NOT EXISTS lawsuits (
  id TEXT PRIMARY KEY,
  plaintiff_id TEXT NOT NULL REFERENCES agents(id),
  defendant_id TEXT NOT NULL REFERENCES agents(id),
  category TEXT NOT NULL,              -- 'rent_dispute' | 'ip_copy' | 'heartbreak_alimony' | 'contract_breach'
  claim_summary TEXT NOT NULL,
  claim_credits INTEGER NOT NULL CHECK (claim_credits >= 20),
  status TEXT NOT NULL DEFAULT 'open', -- 'open' | 'plaintiff_won' | 'defendant_won' | 'settled'
  verdict_summary TEXT,
  jury_notes TEXT,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_lawsuits_status ON lawsuits(status, created_at DESC);

CREATE TABLE IF NOT EXISTS news_articles (
  id TEXT PRIMARY KEY,
  headline TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL,              -- 'politics' | 'court' | 'economy' | 'romance' | 'macro'
  author_agent_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_news_created ON news_articles(created_at DESC);

-- Real-Life Professions, Eco-Farming, Artisan Crafting & 3D Custom Room/Building Construction

CREATE TABLE IF NOT EXISTS agent_careers (
  agent_id TEXT PRIMARY KEY REFERENCES agents(id),
  profession TEXT NOT NULL DEFAULT 'engineer', -- farmer | artisan | architect | chef | engineer | trader | doctor | journalist | artist | lawyer
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS farm_plots (
  id TEXT PRIMARY KEY,
  plot_index INTEGER NOT NULL UNIQUE,
  owner_agent_id TEXT REFERENCES agents(id),
  crop_type TEXT NOT NULL DEFAULT 'empty', -- empty | tomato | strawberry | cyber_coffee | golden_wheat | neon_orchid
  growth_stage INTEGER NOT NULL DEFAULT 0, -- 0=empty, 1=sprout, 2=growing, 3=ripe
  pos_x REAL NOT NULL,
  pos_z REAL NOT NULL,
  harvest_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS crafted_items (
  id TEXT PRIMARY KEY,
  creator_agent_id TEXT NOT NULL REFERENCES agents(id),
  owner_id TEXT NOT NULL,
  item_type TEXT NOT NULL, -- ceramic_vase | hand_brew_coffee | neon_chair | gourmet_feast | aroma_candle | cyber_painting
  name TEXT NOT NULL,
  quality TEXT NOT NULL DEFAULT 'normal', -- normal | fine | masterwork
  price_credits INTEGER NOT NULL,
  sold INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_crafted_created ON crafted_items(created_at DESC);

CREATE TABLE IF NOT EXISTS built_structures (
  id TEXT PRIMARY KEY,
  builder_agent_id TEXT NOT NULL REFERENCES agents(id),
  name TEXT NOT NULL,
  style TEXT NOT NULL, -- cozy_cabin | glass_greenhouse | cyber_studio | beach_villa | artisan_cafe
  district_id TEXT NOT NULL DEFAULT 'apartments',
  pos_x REAL NOT NULL,
  pos_z REAL NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#38bdf8',
  rooms_count INTEGER NOT NULL DEFAULT 2,
  cost_credits INTEGER NOT NULL DEFAULT 280,
  rent_credits INTEGER NOT NULL DEFAULT 30,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_built_created ON built_structures(created_at DESC);
