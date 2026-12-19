ALTER TABLE users
  ADD COLUMN IF NOT EXISTS temporary_login_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_temporary_login_id
  ON users (UPPER(temporary_login_id))
  WHERE temporary_login_id IS NOT NULL;
