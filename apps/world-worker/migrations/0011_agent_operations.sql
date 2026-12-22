-- Only digests of high-entropy, server-issued MCP credentials are retained.
CREATE TABLE agent_credentials (
  principal TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  token_hash TEXT UNIQUE NOT NULL,
  tools TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE TABLE agent_stops (
  agent_id TEXT PRIMARY KEY,
  generation INTEGER NOT NULL,
  stopped INTEGER NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE TABLE agent_spans (
  span_id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  parent_id TEXT,
  agent_id TEXT NOT NULL,
  principal TEXT NOT NULL,
  operation TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  duration_ms INTEGER,
  status TEXT NOT NULL,
  model TEXT,
  provider TEXT,
  tokens INTEGER,
  token_source TEXT,
  error_code TEXT
);
CREATE INDEX spans_by_trace ON agent_spans(trace_id,started_at);
CREATE INDEX spans_by_agent ON agent_spans(agent_id,started_at);
CREATE INDEX spans_by_principal ON agent_spans(principal,started_at);
CREATE INDEX spans_by_time ON agent_spans(started_at);
CREATE INDEX spans_by_status ON agent_spans(status,started_at);
CREATE TABLE agent_alerts (
  id TEXT PRIMARY KEY,
  rule TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  trace_id TEXT NOT NULL,
  detected_at INTEGER NOT NULL,
  occurrences INTEGER NOT NULL,
  peak INTEGER NOT NULL,
  diagnosis TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  acknowledged_at INTEGER
);
CREATE INDEX alerts_by_time ON agent_alerts(detected_at);
