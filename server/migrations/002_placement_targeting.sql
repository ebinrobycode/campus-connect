ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS skills TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS verified_skills TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE placement_drives
  ADD COLUMN IF NOT EXISTS required_skills TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS minimum_verified_skill_matches INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS allow_skill_based_cgpa_exception BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS skill_exception_max_cgpa_gap NUMERIC(3, 2) NOT NULL DEFAULT 0.50;

DO $$ BEGIN
  ALTER TABLE placement_drives
    ADD CONSTRAINT placement_drives_minimum_verified_skill_matches_check
    CHECK (
      minimum_verified_skill_matches >= 0
      AND minimum_verified_skill_matches <= cardinality(required_skills)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE placement_drives
    ADD CONSTRAINT placement_drives_skill_exception_gap_check
    CHECK (skill_exception_max_cgpa_gap >= 0 AND skill_exception_max_cgpa_gap <= 0.50);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS placement_notification_sends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_id UUID NOT NULL REFERENCES placement_drives(id) ON DELETE CASCADE,
  recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sent_by UUID REFERENCES users(id),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  eligibility_type TEXT NOT NULL CHECK (eligibility_type IN ('standard', 'skill_exception')),
  content_fingerprint TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (drive_id, recipient_user_id, content_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_student_profiles_skills ON student_profiles USING GIN (skills);
CREATE INDEX IF NOT EXISTS idx_student_profiles_verified_skills ON student_profiles USING GIN (verified_skills);
CREATE INDEX IF NOT EXISTS idx_placement_notification_sends_drive
  ON placement_notification_sends (drive_id, sent_at DESC);
