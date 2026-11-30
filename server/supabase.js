import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { getProfileSkills } from './resumeProfile.js'

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || ''
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

export const supabase =
  supabaseUrl && (supabaseServiceRoleKey || supabaseAnonKey)
    ? createClient(supabaseUrl, supabaseServiceRoleKey || supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null

export const supabaseEnabled = Boolean(supabase)

export function getSupabaseStatus() {
  return {
    enabled: supabaseEnabled,
    urlConfigured: Boolean(supabaseUrl),
    mode: supabaseEnabled ? 'supabase' : 'local-json',
  }
}

export async function pingSupabase() {
  if (!supabase) return { ok: false, message: 'Supabase is not configured' }

  try {
    const { error } = await supabase.from('profiles').select('id').limit(1)
    if (error) return { ok: false, message: error.message }
    return { ok: true, message: 'Supabase connection is active' }
  } catch (error) {
    return { ok: false, message: error.message }
  }
}

export async function saveConfirmedResumeToSupabase({
  user,
  scanId,
  filename,
  rawText,
  cleanedText,
  method,
  profile,
}) {
  if (!supabase) return { saved: false }

  const personal = profile.personalInformation
  const education = profile.education
    .map((item) => [item.degreeOrCourse, item.school, item.educationalLevel, item.yearOrDate, item.details]
      .filter(Boolean)
      .join(' - '))
    .filter(Boolean)
    .join('\n')
  const experience = profile.workExperience
    .map((item) => [item.position, item.company, item.duration, item.jobDescription].filter(Boolean).join(' - '))
    .filter(Boolean)
    .join('\n')
  const skills = getProfileSkills(profile)

  const { data: savedProfile, error: profileError } = await supabase
    .from('profiles')
    .upsert({
      name: personal.fullName || user.name || null,
      email: user.email,
      role: 'applicant',
      contact_number: personal.contactNumber || null,
      address: personal.address || null,
      resume_profile: profile,
    }, { onConflict: 'email' })
    .select('id')
    .single()

  if (profileError) throw new Error(`Unable to save the confirmed applicant profile: ${profileError.message}`)

  const { error: resumeError } = await supabase
    .from('resumes')
    .upsert({
      scan_id: scanId,
      jobseeker_id: savedProfile.id,
      filename,
      parsed_at: new Date().toISOString(),
      confirmed_at: new Date().toISOString(),
      extraction_method: method,
      extracted_skills: skills,
      extracted_education: education,
      extracted_experience: experience,
      structured_profile: profile,
      raw_text: rawText,
      cleaned_text: cleanedText,
    }, { onConflict: 'scan_id' })

  if (resumeError) throw new Error(`Unable to save the confirmed resume: ${resumeError.message}`)
  return { saved: true, profileId: savedProfile.id }
}


function mapJobToRow(job) {
  return {
    id: Number(job.id),
    title: job.title || '',
    employer: job.employer || '',
    employer_email: job.employer_email || '',
    location: job.location || '',
    type: job.type || 'Full-time',
    category: job.category || 'General',
    work_mode: job.workMode || job.work_mode || 'On-site',
    vacancies: Number(job.vacancies) || 1,
    salary: job.salary || '',
    salary_rate: job.salaryRate || job.salary_rate || 'day',
    skills: Array.isArray(job.skills) ? job.skills : [],
    description: job.description || '',
    responsibilities: job.responsibilities || '',
    requirements: job.requirements || '',
    education: job.education || '',
    experience: job.experience || '',
    benefits: Array.isArray(job.benefits) ? job.benefits : [],
    school_ready: Boolean(job.schoolReady ?? job.school_ready),
    verified: Boolean(job.verified),
    status: job.status || 'pending',
    active: Boolean(job.active),
    applicants: Number(job.applicants) || 0,
    created_at: job.created_at || new Date().toISOString(),
  }
}
function mapRowToJob(row) {
  return {
    id: Number(row.id),
    title: row.title || '',
    employer: row.employer || '',
    employer_email: row.employer_email || '',
    location: row.location || '',
    type: row.type || 'Full-time',
    category: row.category || 'General',
    workMode: row.work_mode || 'On-site',
    vacancies: Number(row.vacancies) || 1,
    salary: row.salary || '',
    salaryRate: row.salary_rate || 'day',
    skills: Array.isArray(row.skills) ? row.skills : [],
    description: row.description || '',
    responsibilities: row.responsibilities || '',
    requirements: row.requirements || '',
    education: row.education || '',
    experience: row.experience || '',
    benefits: Array.isArray(row.benefits) ? row.benefits : [],
    schoolReady: Boolean(row.school_ready),
    verified: Boolean(row.verified),
    status: row.status || 'pending',
    active: Boolean(row.active),
    applicants: Number(row.applicants) || 0,
    created_at: row.created_at || new Date().toISOString(),
  }
}
export async function syncJobsWithSupabase(localJobs = []) {
  if (!supabase) return localJobs
  try {
    const { data, error } = await supabase.from('jobs').select('*').order('id', { ascending: true })
    if (error) { console.warn('Supabase jobs fetch skipped:', error.message); return localJobs }
    if (Array.isArray(data) && data.length > 0) return data.map(mapRowToJob)
    if (Array.isArray(localJobs) && localJobs.length > 0) {
      await upsertJobsToSupabase(localJobs)
    }
    return localJobs
  } catch (err) { console.warn('Supabase jobs sync warning:', err.message); return localJobs }
}
export async function upsertJobsToSupabase(jobs) {
  if (!supabase) return
  const list = (Array.isArray(jobs) ? jobs : [jobs]).filter(Boolean).map(mapJobToRow)
  if (!list.length) return
  const { error } = await supabase.from('jobs').upsert(list, { onConflict: 'id' })
  if (error) console.warn('Supabase jobs upsert warning:', error.message)
}


export async function syncUsersWithSupabase(localUsers = []) {
  if (!supabase) return localUsers
  try {
    const { data, error } = await supabase.from('users').select('*').order('id', { ascending: true })
    if (error) { console.warn('Supabase users fetch skipped:', error.message); return localUsers }
    if (Array.isArray(data) && data.length > 0) {
      const byEmail = new Map(localUsers.map(u => [String(u.email || '').trim().toLowerCase(), u]))
      for (const row of data) {
        const em = String(row.email || '').trim().toLowerCase()
        if (!em) continue
        const existing = byEmail.get(em)
        if (existing) Object.assign(existing, row)
        else localUsers.push(row)
      }
      if(data.some(function(r){return r.password&&r.password.startsWith('scrypt$')===false;})){localUsers.forEach(function(u){if(u&&u.password)u.password=hashPassword(u.password);});await upsertUsersToSupabase(localUsers);}
      return localUsers
    }
    if (Array.isArray(localUsers) && localUsers.length > 0) await upsertUsersToSupabase(localUsers)
    return localUsers
  } catch (err) { console.warn('Supabase users sync warning:', err.message); return localUsers }
}

export function hashPassword(pw) {
  const s = String(pw || "");
  if (s === "" || s.startsWith("scrypt$")) return s;
  const salt = crypto.randomBytes(16).toString("hex");
  return "scrypt$" + salt + "$" + crypto.scryptSync(s, salt, 64).toString("hex");
}
export async function upsertUsersToSupabase(users) {
  if (!supabase) return
  const list = (Array.isArray(users) ? users : [users]).filter(u => u && u.email).map(u => ({
    id: Number(u.id),
    name: u.name || "",
    username: u.username || u.email,
    email: String(u.email).trim().toLowerCase(),
    password: hashPassword(u.password),
    role: u.role || "applicant",
    status: u.status || "active",
    contact_number: u.contact_number || "",
    created_at: u.created_at || new Date().toISOString()
  }))
  if (!list.length) return
  const deduped = Array.from(new Map(list.map(function(u){return[u.email,u]})).values())
  const { error } = await supabase.from("users").upsert(deduped, { onConflict: "email" })
  if (error) console.warn("Supabase users upsert warning:", error.message)
}
