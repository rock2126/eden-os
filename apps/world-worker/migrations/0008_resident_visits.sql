-- One entry per resident and time window, including a record of where
-- people actually went. A forecast alone must never grant energy or mood.
CREATE TABLE resident_visits (
  agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  world_day INTEGER NOT NULL,
  slot_id TEXT NOT NULL,
  stop TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  arrives_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  visit_json TEXT NOT NULL CHECK(json_valid(visit_json)),
  energy_delta INTEGER NOT NULL,
  mood_delta INTEGER NOT NULL,
  settled_at INTEGER,
  acted_at INTEGER,
  PRIMARY KEY(agent_id,world_day,slot_id)
);
CREATE INDEX visits_current ON resident_visits(ends_at);
CREATE INDEX visits_seats ON resident_visits(stop,ends_at);

-- Checking occupancy inside the write serializes concurrent world ticks.
CREATE TRIGGER reserve_empty_stop BEFORE INSERT ON resident_visits
WHEN EXISTS (
  SELECT 1 FROM resident_visits
  WHERE stop = NEW.stop AND ends_at > NEW.started_at AND agent_id <> NEW.agent_id
)
BEGIN
  SELECT RAISE(IGNORE);
END;

CREATE TRIGGER begin_visit AFTER INSERT ON resident_visits
BEGIN
  UPDATE agents SET
    pos_x = json_extract(NEW.visit_json,'$.x'),
    pos_z = json_extract(NEW.visit_json,'$.z'),
    district_id = json_extract(NEW.visit_json,'$.districtId'),
    current_action = json_extract(NEW.visit_json,'$.title'),
    thought = json_extract(NEW.visit_json,'$.reason'),
    status = 'active'
  WHERE id=NEW.agent_id;
END;

-- The change of settled_at and the effects are one atomic SQLite operation.
CREATE TRIGGER settle_visit AFTER UPDATE OF settled_at ON resident_visits
WHEN OLD.settled_at IS NULL AND NEW.settled_at IS NOT NULL
BEGIN
  UPDATE agents SET
    energy = MIN(100, MAX(5, energy + NEW.energy_delta)),
    mood = MIN(100, MAX(0, mood + NEW.mood_delta))
  WHERE id=NEW.agent_id;
END;
