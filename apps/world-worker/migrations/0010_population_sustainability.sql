-- v1.1 Population Sustainability: Memorial Endowment Fund, Aging Clock Guard & Widowed Release
ALTER TABLE city_state ADD COLUMN memorial_fund_credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE city_state ADD COLUMN last_age_advance_at INTEGER NOT NULL DEFAULT 0;

-- Release surviving spouses whose partner already ascended to the Hall of Ancestors
UPDATE relationships
SET stage = 'widowed'
WHERE stage = 'married'
  AND (
    agent_a_id IN (SELECT id FROM agents WHERE status = 'ascended')
    OR agent_b_id IN (SELECT id FROM agents WHERE status = 'ascended')
  );

-- Raise baseline municipal birth subsidy so newborns enter adulthood financially healthy
UPDATE city_state
SET birth_subsidy_credits = MAX(birth_subsidy_credits, 120)
WHERE id = 1;
