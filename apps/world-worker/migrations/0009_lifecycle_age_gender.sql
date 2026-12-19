-- v1.0 Lifecycle, Gender, Age Ticks, Fertility Cooldown & Generational Succession
ALTER TABLE agents ADD COLUMN gender TEXT NOT NULL DEFAULT 'female';
ALTER TABLE agents ADD COLUMN age_ticks INTEGER NOT NULL DEFAULT 120;
ALTER TABLE agents ADD COLUMN max_age_ticks INTEGER NOT NULL DEFAULT 420;
ALTER TABLE agents ADD COLUMN last_birth_tick INTEGER NOT NULL DEFAULT -100;

-- Deterministic gender assignment for any pre-existing non-genesis citizens
UPDATE agents
SET gender = CASE WHEN rowid % 2 = 0 THEN 'male' ELSE 'female' END,
    age_ticks = CASE
      WHEN generation >= 3 THEN 50
      WHEN generation = 2 THEN 105
      ELSE 125
    END,
    max_age_ticks = 405 + ((rowid * 17) % 36);

-- Balanced 5 Male : 5 Female Genesis Founders with staggered ages (19 to 46 yrs, 5 ticks = 1 yr)
UPDATE agents SET gender = 'male',   age_ticks = 140, max_age_ticks = 420 WHERE id = 'agent-nova';   -- 28 yrs
UPDATE agents SET gender = 'female', age_ticks = 115, max_age_ticks = 425 WHERE id = 'agent-lyra';   -- 23 yrs
UPDATE agents SET gender = 'male',   age_ticks = 155, max_age_ticks = 415 WHERE id = 'agent-flux';   -- 31 yrs
UPDATE agents SET gender = 'female', age_ticks = 130, max_age_ticks = 420 WHERE id = 'agent-aria';   -- 26 yrs
UPDATE agents SET gender = 'male',   age_ticks = 120, max_age_ticks = 425 WHERE id = 'agent-kael';   -- 24 yrs
UPDATE agents SET gender = 'female', age_ticks = 125, max_age_ticks = 415 WHERE id = 'agent-cipher'; -- 25 yrs
UPDATE agents SET gender = 'female', age_ticks = 110, max_age_ticks = 430 WHERE id = 'agent-vera';   -- 22 yrs
UPDATE agents SET gender = 'male',   age_ticks = 190, max_age_ticks = 430 WHERE id = 'agent-orion';  -- 38 yrs
UPDATE agents SET gender = 'male',   age_ticks = 230, max_age_ticks = 435 WHERE id = 'agent-sage';   -- 46 yrs
UPDATE agents SET gender = 'female', age_ticks = 95,  max_age_ticks = 410 WHERE id = 'agent-pixel';  -- 19 yrs

-- Human digital avatars remain forever in prime adulthood without aging into ascension
UPDATE agents
SET age_ticks = 120,
    max_age_ticks = 999999
WHERE traits_json LIKE '%"isHumanAvatar":true%';
