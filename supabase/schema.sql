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

CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY,
  name TEXT,
  username TEXT,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT DEFAULT 'applicant',
  status TEXT DEFAULT 'active',
  contact_number TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS jobs (
  id BIGINT PRIMARY KEY,
  title TEXT NOT NULL,
  employer TEXT,
  employer_email TEXT,
  location TEXT,
  type TEXT DEFAULT 'Full-time',
  category TEXT DEFAULT 'General',
  work_mode TEXT DEFAULT 'On-site',
  vacancies INTEGER DEFAULT 1,
  salary TEXT,
  salary_rate TEXT DEFAULT 'day',
  skills JSONB DEFAULT '[]'::jsonb,
  description TEXT,
  responsibilities TEXT,
  requirements TEXT,
  education TEXT,
  experience TEXT,
  benefits JSONB DEFAULT '[]'::jsonb,
  school_ready BOOLEAN DEFAULT FALSE,
  verified BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'pending',
  active BOOLEAN DEFAULT TRUE,
  applicants INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
