-- Supabase schema for PESO project
-- This file is optional and used only when Supabase is configured.

CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  email TEXT UNIQUE,
  role TEXT DEFAULT 'applicant',
  contact_number TEXT,
  address TEXT,
  resume_profile JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resumes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id TEXT,
  jobseeker_id UUID CONSTRAINT resumes_jobseeker_profile_fk REFERENCES profiles(id) ON DELETE CASCADE,
  filename TEXT,
  parsed_at TIMESTAMPTZ DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  extraction_method TEXT,
  extracted_skills JSONB DEFAULT '[]'::jsonb,
  extracted_education TEXT,
  extracted_experience TEXT,
  structured_profile JSONB,
  raw_text TEXT,
  cleaned_text TEXT
);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS contact_number TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS resume_profile JSONB;
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS scan_id TEXT;
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS extraction_method TEXT;
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS structured_profile JSONB;
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS raw_text TEXT;
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS cleaned_text TEXT;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'resumes_jobseeker_profile_fk'
      AND conrelid = 'resumes'::regclass
  ) THEN
    ALTER TABLE resumes
      ADD CONSTRAINT resumes_jobseeker_profile_fk
      FOREIGN KEY (jobseeker_id) REFERENCES profiles(id) ON DELETE CASCADE NOT VALID;
  END IF;
END
$$;
CREATE UNIQUE INDEX IF NOT EXISTS resumes_scan_id_idx
  ON resumes(scan_id);

CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jobseeker_id UUID,
  job_id INTEGER,
  status TEXT DEFAULT 'pending',
  cover_note TEXT,
  submitted_at TIMESTAMPTZ DEFAULT NOW()
);
