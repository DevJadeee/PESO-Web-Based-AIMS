-- Optional seed data for Supabase
INSERT INTO profiles (name, email, role)
VALUES
  ('Applicant Demo', 'applicant@example.com', 'applicant'),
  ('Employer Demo', 'employer@example.com', 'employer')
ON CONFLICT (email) DO NOTHING;
