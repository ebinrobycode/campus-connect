CREATE TABLE IF NOT EXISTS admission_form_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admission_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_link_id UUID REFERENCES admission_form_links(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  admission_number TEXT NOT NULL,
  department TEXT NOT NULL,
  semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 12),
  course_id UUID NOT NULL REFERENCES courses(id),
  guardian_name TEXT NOT NULL,
  guardian_phone TEXT NOT NULL,
  address TEXT NOT NULL,
  previous_qualification TEXT NOT NULL,
  aggregate_percentage NUMERIC(5, 2) NOT NULL CHECK (aggregate_percentage BETWEEN 0 AND 100),
  documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected')),
  reviewer_notes TEXT,
  reviewed_by UUID REFERENCES users(id),
  approved_user_id UUID UNIQUE REFERENCES users(id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_admission_submissions_open_email
  ON admission_submissions (LOWER(email))
  WHERE status IN ('submitted', 'under_review', 'approved');
CREATE UNIQUE INDEX IF NOT EXISTS idx_admission_submissions_open_number
  ON admission_submissions (LOWER(admission_number))
  WHERE status IN ('submitted', 'under_review', 'approved');
CREATE INDEX IF NOT EXISTS idx_admission_submissions_review_queue
  ON admission_submissions (status, submitted_at DESC);
