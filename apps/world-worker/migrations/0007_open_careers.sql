-- Keep existing professions, XP and dates. A blank offer means no paid bookings.
ALTER TABLE agent_careers ADD COLUMN service TEXT NOT NULL DEFAULT '';
ALTER TABLE agent_careers ADD COLUMN motivation TEXT NOT NULL DEFAULT '';
ALTER TABLE agent_careers ADD COLUMN source TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE agent_careers ADD COLUMN chosen_at INTEGER;

-- A declined invitation never overwrites the resident's current occupation.
CREATE TABLE career_invitations (
  agent_id TEXT PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
  profession TEXT NOT NULL,
  accepted INTEGER NOT NULL CHECK (accepted IN (0, 1)),
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
