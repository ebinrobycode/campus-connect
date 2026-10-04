ALTER TABLE admission_submissions
  ADD COLUMN IF NOT EXISTS date_of_birth DATE;

-- Existing applications keep their historical values; new applicants do not
-- need a college-issued admission number or a semester before enrollment.
ALTER TABLE admission_submissions
  ALTER COLUMN admission_number DROP NOT NULL,
  ALTER COLUMN semester DROP NOT NULL;

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS date_of_birth DATE;

DROP INDEX IF EXISTS idx_admission_submissions_open_number;
