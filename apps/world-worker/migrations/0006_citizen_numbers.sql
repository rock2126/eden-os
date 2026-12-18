-- Public numbers never replace agent IDs used by the ledger, relationships or souls.
-- Keep the registration when a resident disappears so a number cannot be reassigned.
CREATE TABLE IF NOT EXISTS citizen_registry (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL UNIQUE
);

INSERT OR IGNORE INTO citizen_registry (agent_id)
SELECT id FROM agents ORDER BY created_at, id;

CREATE TRIGGER IF NOT EXISTS register_citizen AFTER INSERT ON agents
BEGIN
  INSERT INTO citizen_registry (agent_id)
  SELECT NEW.id WHERE NOT EXISTS (SELECT 1 FROM citizen_registry WHERE agent_id = NEW.id);
END;
