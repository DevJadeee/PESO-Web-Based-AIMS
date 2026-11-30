import { useEffect, useState } from 'react'
import { api } from '../../services/api'

const SKILL_PRESETS = [
  { label: 'Administrative Assistant', skills: ['Microsoft Office', 'Records Management', 'Data Entry', 'Communication'] },
  { label: 'IT Support', skills: ['Troubleshooting', 'Networking', 'Windows OS', 'Hardware Maintenance'] },
  { label: 'Customer Service', skills: ['Communication', 'Active Listening', 'Problem Solving', 'Data Entry'] },
  { label: 'Warehouse Staff', skills: ['Inventory Control', 'Stocking', 'Safety Protocols', 'Forklift Operation'] },
  { label: 'Accounting / Bookkeeper', skills: ['Bookkeeping', 'Microsoft Excel', 'Financial Reporting', 'Accounts Payable'] },
  { label: 'OJT / Intern', skills: ['Documentation', 'Learning Agility', 'Teamwork', 'Microsoft Office'] },
]

const BENEFIT_OPTIONS = [
  'Mandatory Benefits (SSS, PhilHealth, Pag-IBIG)',
  'Paid Overtime & Night Differential',
  'OJT / Training Allowance',
  'Health Insurance (HMO)',
  'Flexible Work Hours',
  'Performance Bonus',
  'Free Uniform / Meal Allowance',
]

export default function EmployerJobs({ newJob = false, setPage, isApproved = true }) {
  const [jobs, setJobs] = useState([])
  const [selectedJob, setSelectedJob] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const loadJobs = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const result = await api.employer.jobs()
      if (!Array.isArray(result)) throw new Error('The server returned an invalid vacancy list.')
      setJobs(result)
    } catch (error) {
      setLoadError(error.message || 'Unable to load your job vacancies. Check your server connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadJobs() }, [])

  if (newJob) return <VacancyForm setPage={setPage} isApproved={isApproved} onCreated={loadJobs} />

  const filtered = jobs.filter((job) => {
    const q = search.toLowerCase()
    const matchSearch = !q || job.title?.toLowerCase().includes(q) || job.location?.toLowerCase().includes(q)
    const matchStatus =
      statusFilter === 'all' ? true :
        statusFilter === 'approved' ? job.status === 'approved' :
          statusFilter === 'pending' ? job.status !== 'approved' :
            statusFilter === 'PESO Verified' ? !!job.schoolReady : true
    return matchSearch && matchStatus
  })

  const counts = {
    total: jobs.length,
    active: jobs.filter((j) => j.status === 'approved').length,
    pending: jobs.filter((j) => j.status !== 'approved').length,
    applicants: jobs.reduce((sum, job) => sum + (Number(job.applicants) || 0), 0),
  }

  return (
    <section className="employer-page-section">
      {/* Page heading */}
      <div className="employer-page-heading">
        <div>
          <span className="employer-eyebrow">Vacancy Management</span>
          <h2>Job Vacancies</h2>
          <p>Post opportunities, track PESO review status, and manage your candidate pipeline.</p>
        </div>
      </div>

      {/* Metrics row */}
      <div className="employer-metrics" style={{ marginBottom: '22px' }}>
        <div className="employer-metric">
          <span>Total listings</span>
          <strong>{counts.total}</strong>
          <small>all postings</small>
        </div>
        <div className="employer-metric green">
          <span>Active & published</span>
          <strong>{counts.active}</strong>
          <small>visible to job seekers</small>
        </div>
        <div className="employer-metric orange">
          <span>Under PESO review</span>
          <strong>{counts.pending}</strong>
          <small>awaiting approval</small>
        </div>
        <div className="employer-metric blue">
          <span>Total applicants</span>
          <strong>{counts.applicants}</strong>
          <small>across all listings</small>
        </div>
      </div>

      {/* Search & Filter bar */}
      <div className="employer-vacancy-toolbar">
        <input
          aria-label="Search vacancies by title or location"
          type="text"
          className="employer-vacancy-search"
          placeholder="Search titles or locations"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="employer-vacancy-filters" role="group" aria-label="Filter vacancies">
          {[
            { key: 'all', label: `All (${counts.total})` },
            { key: 'approved', label: `Active (${counts.active})` },
            { key: 'pending', label: `Review (${counts.pending})` },
            { key: 'PESO Verified', label: '🎓 School-Ready' },
          ].map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={statusFilter === key}
              onClick={() => setStatusFilter(key)}
              className={statusFilter === key ? 'active' : ''}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty state */}
      {loading ? (
        <div className="employer-panel vacancy-list-message" role="status">Loading your job vacancies…</div>
      ) : loadError ? (
        <div className="employer-panel vacancy-list-error" role="alert">
          <strong>Your vacancies couldn’t be loaded</strong>
          <p>{loadError}</p>
          <button className="employer-outline-button" type="button" onClick={loadJobs}>Retry</button>
        </div>
      ) : filtered.length === 0 && (
        <div className="employer-panel" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <div style={{ fontSize: '40px', marginBottom: '12px' }}>💼</div>
          <h3 style={{ color: '#0f2d28', marginBottom: '8px' }}>No vacancies found</h3>
          <p style={{ color: '#79918c', fontSize: '13px', margin: 0 }}>
            {search ? 'No listings match your search.' : 'You haven\'t posted any job vacancies yet.'}
          </p>
        </div>
      )}

      {/* Job cards grid */}
      {!loading && !loadError && filtered.length > 0 && (
        <div className="employer-job-cards">
          {filtered.map((job) => (
            <article
              className="employer-job-card"
              key={job.id}
              onClick={() => setSelectedJob(job)}
              style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column' }}
            >
            {/* Card top: status badge + applicant count */}
            <div className="employer-job-card-top">
              <span className={`job-status ${job.status === 'approved' ? 'active' : 'review'}`}>
                {job.status === 'approved' ? '● Active' : '◌ Under Review'}
              </span>
              <span style={{ fontSize: '11px', color: '#79918c', fontWeight: 700 }}>
                {Number(job.applicants) || 0} applicants
              </span>
            </div>

            {/* Title & meta */}
            <h3>{job.title}</h3>
            <p style={{ marginBottom: '6px' }}>
              {job.type} · {job.location}
            </p>

            {/* Salary */}
            {job.salary && (
              <p style={{ color: '#0f6b5e', fontWeight: 800, fontSize: '12px', margin: '0 0 8px' }}>
                {job.salary}
              </p>
            )}

            {/* Work mode + School-Ready chips */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
              {job.workMode && (
                <span style={{ background: '#eaf4f1', color: '#0f6b5e', padding: '3px 8px', borderRadius: '6px', fontSize: '10px', fontWeight: 700 }}>
                  {job.workMode}
                </span>
              )}
              {job.schoolReady && (
                <span style={{ background: '#fef9e7', color: '#a35b05', padding: '3px 8px', borderRadius: '6px', fontSize: '10px', fontWeight: 700 }}>
                  🎓 School-Ready
                </span>
              )}
            </div>

            {/* Skill chips (max 3) */}
            {job.skills && job.skills.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '10px' }}>
                {job.skills.slice(0, 3).map((s) => (
                  <span key={s} style={{ background: '#e9f3f0', color: '#2d6a5f', fontSize: '10px', fontWeight: 700, padding: '3px 8px', borderRadius: '5px' }}>{s}</span>
                ))}
                {job.skills.length > 3 && (
                  <span style={{ background: '#f1f5f9', color: '#79918c', fontSize: '10px', fontWeight: 700, padding: '3px 8px', borderRadius: '5px' }}>+{job.skills.length - 3}</span>
                )}
              </div>
            )}

            {/* Card footer */}
            <div className="employer-job-card-bottom" style={{ marginTop: 'auto' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                {job.verified ? (
                  <span style={{ color: '#24804f', fontSize: '11px', fontWeight: 700 }}>✓ PESO Verified</span>
                ) : (
                  <span style={{ color: '#a35b05', fontSize: '11px' }}>⏳ Awaiting verification</span>
                )}
              </span>
              <button
                className="employer-text-button"
                type="button"
                onClick={(e) => { e.stopPropagation(); setSelectedJob(job) }}
              >
                View details →
              </button>
            </div>
            </article>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selectedJob && (
        <JobDetailModal job={selectedJob} onClose={() => setSelectedJob(null)} />
      )}
    </section>
  )
}

/* ========================================================
   VACANCY FORM — Professional multi-step form
   ======================================================== */
function VacancyForm({ setPage, isApproved = true, onCreated }) {
  const [manualSkills, setManualSkills] = useState([])
  const [activeTemplates, setActiveTemplates] = useState([])
  const [excludedSkills, setExcludedSkills] = useState([])
  const [title, setTitle] = useState('')
  const [skillInput, setSkillInput] = useState('')
  const [benefits, setBenefits] = useState(['Mandatory Benefits (SSS, PhilHealth, Pag-IBIG)'])
  const [benefitOptions, setBenefitOptions] = useState(BENEFIT_OPTIONS)
  const [customBenefit, setCustomBenefit] = useState('')
  const [showOtherBenefit, setShowOtherBenefit] = useState(false)
  const [isSalaryNeg, setIsSalaryNeg] = useState(false)
  const [salaryRate, setSalaryRate] = useState('day')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const skills = Array.from(new Set([
    ...manualSkills,
    ...activeTemplates.flatMap((label) => SKILL_PRESETS.find((preset) => preset.label === label)?.skills || []),
  ])).filter((skill) => !excludedSkills.includes(skill))

  const addSkill = (s) => {
    const t = (s || skillInput).trim()
    if (t) {
      setManualSkills((current) => current.includes(t) ? current : [...current, t])
      setExcludedSkills((current) => current.filter((skill) => skill !== t))
    }
    setSkillInput('')
  }
  const removeSkill = (s) => {
    setManualSkills((current) => current.filter((skill) => skill !== s))
    setExcludedSkills((current) => current.includes(s) ? current : [...current, s])
  }
  const toggleTemplate = (preset) => {
    const applied = activeTemplates.includes(preset.label)
    setActiveTemplates((current) => applied
      ? current.filter((label) => label !== preset.label)
      : [...current, preset.label])
    if (!applied) {
      setTitle(preset.label)
      setExcludedSkills((current) => current.filter((skill) => !preset.skills.includes(skill)))
    }
  }

  const toggleBenefit = (b) =>
    setBenefits(benefits.includes(b) ? benefits.filter((x) => x !== b) : [...benefits, b])
  const addCustomBenefit = () => {
    const enteredBenefit = customBenefit.trim()
    if (!enteredBenefit) return
    const benefit = benefitOptions.find((option) => option.toLowerCase() === enteredBenefit.toLowerCase()) || enteredBenefit
    setBenefitOptions((current) => current.includes(benefit) ? current : [...current, benefit])
    setBenefits((current) => current.includes(benefit) ? current : [...current, benefit])
    setCustomBenefit('')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!isApproved) { setError('Account pending PESO approval — cannot post vacancies.'); return }
    const f = new FormData(e.currentTarget)

    const minSal = f.get('minSalary')
    const maxSal = f.get('maxSalary')
    let salary = 'Salary to be discussed'
    if (isSalaryNeg) {
      salary = 'Negotiable / To be discussed'
    } else if (minSal && maxSal) {
      salary = `₱${minSal} – ₱${maxSal} / ${salaryRate}`
    } else if (minSal) {
      salary = `₱${minSal} / ${salaryRate}`
    }

    setSubmitting(true)
    setError('')
    try {
      await api.employer.createJob({
        title: f.get('title'),
        category: f.get('category'),
        type: f.get('type'),
        workMode: f.get('workMode'),
        location: f.get('location'),
        vacancies: Number(f.get('vacancies')) || 1,
        salary,
        salaryRate,
        education: f.get('education'),
        experience: f.get('experience'),
        description: f.get('description'),
        responsibilities: f.get('responsibilities'),
        requirements: f.get('requirements'),
        skills,
        benefits,
      })
      if (onCreated) onCreated()
      setPage('employer-jobs')
    } catch (err) {
      setError(err?.message || 'Failed to submit. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // Minimum wage compliance check (Region 1 = ₱455/day)
  const minSalInput = document.querySelector?.('input[name="minSalary"]')?.value
  const wageOk = isSalaryNeg || salaryRate !== 'day' || !minSalInput || Number(minSalInput) >= 455

  return (
    <section className="employer-page-section">
      <div className="employer-page-heading">
        <div>
          <span className="employer-eyebrow">Create Opportunity</span>
          <h2>Post a Job Vacancy</h2>
          <p>Your posting will appear in the applicant console after PESO approval.</p>
        </div>
        <button className="employer-text-button" onClick={() => setPage('employer-jobs')}>
          ← Cancel
        </button>
      </div>

      {!isApproved && (
        <div className="form-error" style={{ marginBottom: '20px' }}>
          <strong>Action Blocked:</strong> Your employer account is waiting for PESO approval. Posting requires an approved account.
        </div>
      )}
      {error && <div className="form-error" style={{ marginBottom: '20px' }}>{error}</div>}

      <form className="employer-form" onSubmit={submit}>

        {/* ── Quick-start templates ── */}
        <div className="employer-form-section employer-form-templates">
          <div className="employer-form-section-heading">
            <span className="employer-form-step">Start</span>
            <h3>Quick-start templates</h3>
          </div>
          <p style={{ color: '#79918c', fontSize: '12px', marginBottom: '14px', marginTop: '-10px' }}>
            Click a template to auto-fill common skill sets for that role.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {SKILL_PRESETS.map((p) => {
              const applied = activeTemplates.includes(p.label)
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={applied}
                  onClick={() => toggleTemplate(p)}
                  style={{
                    padding: '7px 14px',
                    border: `1px solid ${applied ? '#0f766e' : '#b9d2cc'}`,
                    borderRadius: '8px',
                    background: applied ? '#eaf7f2' : '#f4fbf8',
                    color: '#0f6b5e',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {applied ? '✓ ' : '+ '}{p.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* ── Section 2: Role Details ── */}
        <div className="employer-form-section">
          <div className="employer-form-section-heading">
            <span className="employer-form-step">01</span>
            <h3>Role information</h3>
          </div>
          <div className="employer-form-grid">
            <label className="wide">
              Job Title <span style={{ color: '#c2410c' }}>*</span>
              <input
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                disabled={!isApproved}
                placeholder="e.g. Administrative Assistant"
              />
            </label>

            <label>
              Industry / Category
              <select name="category" disabled={!isApproved}>
                <option>Administrative &amp; Clerical</option>
                <option>Information Technology</option>
                <option>Customer Service &amp; BPO</option>
                <option>Logistics &amp; Warehousing</option>
                <option>Finance &amp; Accounting</option>
                <option>Healthcare &amp; Medical</option>
                <option>Sales &amp; Marketing</option>
                <option>Skilled Trades &amp; Maintenance</option>
                <option>Education &amp; Training</option>
                <option>Internship &amp; OJT Placement</option>
              </select>
            </label>

            <label>
              Employment Type
              <select name="type" disabled={!isApproved}>
                <option>Full-time</option>
                <option>Part-time</option>
                <option>Internship / OJT</option>
                <option>Contractual</option>
                <option>Freelance / Project-based</option>
              </select>
            </label>

            <label>
              Work Setup
              <select name="workMode" disabled={!isApproved}>
                <option>On-site</option>
                <option>Hybrid (Office &amp; Home)</option>
                <option>Work From Home / Remote</option>
              </select>
            </label>

            <label>
              Work Location <span style={{ color: '#c2410c' }}>*</span>
              <input name="location" required disabled={!isApproved} placeholder="e.g. Agoo, La Union" />
            </label>

            <label>
              Number of Vacancies
              <input name="vacancies" type="number" min="1" max="100" defaultValue="1" disabled={!isApproved} />
            </label>
          </div>
        </div>

        {/* ── Section 3: Compensation & Qualifications ── */}
        <div className="employer-form-section">
          <div className="employer-form-section-heading">
            <span className="employer-form-step">02</span>
            <h3>Compensation &amp; qualifications</h3>
          </div>
          <div className="employer-form-grid">

            {/* Salary block */}
            <div className="wide" style={{ display: 'grid', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#58736d' }}>Salary (₱ PHP)</span>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '11px', color: '#58736d' }}>
                  <input
                    type="checkbox"
                    checked={isSalaryNeg}
                    onChange={(e) => setIsSalaryNeg(e.target.checked)}
                    disabled={!isApproved}
                    style={{ width: 'auto' }}
                  />
                  Negotiable / undisclosed
                </label>
              </div>

              {!isSalaryNeg && (
                <div className="employer-salary-range" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <input
                    name="minSalary"
                    type="number"
                    placeholder="Min (e.g. 455)"
                    disabled={!isApproved}
                    style={{ flex: 1, padding: '11px 12px', border: '1px solid #d5e4df', borderRadius: '8px', background: '#fbfdfc', font: 'inherit', fontSize: '12px' }}
                  />
                  <span className="employer-salary-separator" style={{ color: '#79918c', fontSize: '12px' }}>to</span>
                  <input
                    name="maxSalary"
                    type="number"
                    placeholder="Max (e.g. 700)"
                    disabled={!isApproved}
                    style={{ flex: 1, padding: '11px 12px', border: '1px solid #d5e4df', borderRadius: '8px', background: '#fbfdfc', font: 'inherit', fontSize: '12px' }}
                  />
                  <select
                    value={salaryRate}
                    onChange={(e) => setSalaryRate(e.target.value)}
                    disabled={!isApproved}
                    style={{ padding: '11px 12px', border: '1px solid #d5e4df', borderRadius: '8px', background: '#fbfdfc', font: 'inherit', fontSize: '12px' }}
                  >
                    <option value="day">/ day</option>
                    <option value="month">/ month</option>
                    <option value="hour">/ hour</option>
                    <option value="project">fixed project</option>
                  </select>
                </div>
              )}

              {/* Wage compliance notice */}
              {!isSalaryNeg && (
                <div style={{
                  padding: '10px 14px',
                  borderLeft: `3px solid ${wageOk ? '#4b9b70' : '#e9b949'}`,
                  background: wageOk ? '#f0fbf5' : '#fffbeb',
                  borderRadius: '0 6px 6px 0',
                  fontSize: '11px',
                  color: wageOk ? '#24804f' : '#8c5705',
                }}>
                  {wageOk
                    ? '✓ Salary appears compliant with Region 1 minimum wage (₱455/day).'
                    : '⚠ Salary may be below Region 1 daily minimum wage (₱455). PESO may flag this during review.'}
                </div>
              )}
            </div>

            <label>
              Minimum Education
              <select name="education" disabled={!isApproved}>
                <option>High School Graduate</option>
                <option>Technical / Vocational Graduate</option>
                <option>College Undergraduate (2+ yrs)</option>
                <option>College Graduate (Bachelor's)</option>
                <option>Master's / Professional Degree</option>
              </select>
            </label>

            <label>
              Experience Level
              <select name="experience" disabled={!isApproved}>
                <option>No Experience / Fresh Graduate</option>
                <option>Entry level (0–1 yr)</option>
                <option>Mid level (2–4 yrs)</option>
                <option>Senior level (5+ yrs)</option>
              </select>
            </label>
          </div>
        </div>

        {/* ── Section 4: Skills ── */}
        <div className="employer-form-section">
          <div className="employer-form-section-heading">
            <span className="employer-form-step">03</span>
            <h3>Required skills</h3>
          </div>
          <p style={{ color: '#79918c', fontSize: '12px', marginBottom: '14px', marginTop: '-10px' }}>
            Add skill tags to match candidates via the PESO AI matching engine.
          </p>

          {/* Active skill chips */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px', marginBottom: '12px', minHeight: '34px' }}>
            {skills.length === 0 && (
              <span style={{ color: '#aac4bc', fontSize: '12px', alignSelf: 'center' }}>No skills added yet.</span>
            )}
            {skills.map((s) => (
              <span key={s} style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#daf3e5',
                color: '#28754b',
                padding: '5px 11px',
                borderRadius: '99px',
                fontSize: '11px',
                fontWeight: 700,
              }}>
                {s}
                <button
                  type="button"
                  onClick={() => removeSkill(s)}
                  style={{ padding: 0, border: 0, background: 'transparent', color: '#28754b', cursor: 'pointer', fontSize: '13px', lineHeight: 1 }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          {/* Skill input */}
          <div className="employer-skill-entry" style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
            <input
              type="text"
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }}
              placeholder="Type a skill and press Enter (e.g. Microsoft Excel)"
              disabled={!isApproved}
              style={{ flex: 1, padding: '10px 12px', border: '1px solid #d5e4df', borderRadius: '8px', background: '#fbfdfc', font: 'inherit', fontSize: '12px' }}
            />
            <button
              type="button"
              className="employer-outline-button"
              onClick={() => addSkill()}
              disabled={!isApproved || !skillInput.trim()}
            >
              Add
            </button>
          </div>

          {/* Suggested skills */}
          <div>
            <span style={{ fontSize: '10px', fontWeight: 800, color: '#79918c', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Suggested:</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
              {[
                'Microsoft Excel', 'Data Entry', 'Communication', 'Customer Support',
                'Troubleshooting', 'Bookkeeping', 'Inventory Control', 'Social Media Management',
                'Graphic Design', 'React / Web Dev', 'Driving (Professional)',
              ].filter((s) => !skills.includes(s)).map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!isApproved}
                  onClick={() => addSkill(s)}
                  style={{
                    padding: '5px 10px',
                    border: '1px dashed #b9d2cc',
                    borderRadius: '7px',
                    background: 'transparent',
                    color: '#0f6b5e',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ── Section 5: Job Description ── */}
        <div className="employer-form-section">
          <div className="employer-form-section-heading">
            <span className="employer-form-step">04</span>
            <h3>Role description &amp; duties</h3>
          </div>
          <div className="employer-form-grid">
            <label className="wide">
              Job Overview <span style={{ color: '#c2410c' }}>*</span>
              <textarea
                name="description"
                required
                disabled={!isApproved}
                rows="4"
                placeholder="Describe the overall role and daily work environment…"
              />
            </label>
            <label className="wide">
              Key Responsibilities <span style={{ color: '#aac4bc', fontWeight: 400 }}>(optional)</span>
              <textarea
                name="responsibilities"
                disabled={!isApproved}
                rows="3"
                placeholder="• Prepare monthly financial summaries&#10;• Coordinate front-desk visitors&#10;• File and maintain official records"
              />
            </label>
            <label className="wide">
              Prerequisites &amp; Requirements <span style={{ color: '#aac4bc', fontWeight: 400 }}>(optional)</span>
              <textarea
                name="requirements"
                disabled={!isApproved}
                rows="3"
                placeholder="• Valid professional license&#10;• Proficient in MS Office&#10;• Willing to work on shifting schedule"
              />
            </label>

            {/* Benefits */}
            <div className="wide" style={{ display: 'grid', gap: '10px' }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#58736d' }}>Employee Benefits &amp; Perks</span>
              <div className="employer-benefit-grid" style={{ display: 'grid', gap: '8px' }}>
                {benefitOptions.map((b) => (
                  <label className="employer-benefit-option" key={b} style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 13px',
                    border: `1px solid ${benefits.includes(b) ? 'var(--employer-teal)' : '#dfe9e4'}`,
                    borderRadius: '8px',
                    background: benefits.includes(b) ? '#eaf7f2' : '#fbfdfc',
                    cursor: 'pointer',
                    fontSize: '12px',
                    color: '#334155',
                    fontWeight: benefits.includes(b) ? 700 : 400,
                  }}>
                    <input
                      type="checkbox"
                      checked={benefits.includes(b)}
                      onChange={() => toggleBenefit(b)}
                      disabled={!isApproved}
                      style={{ width: 'auto', flexShrink: 0 }}
                    />
                    {b}
                  </label>
                ))}
                <label className="employer-benefit-option" style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 13px',
                  border: `1px solid ${showOtherBenefit ? 'var(--employer-teal)' : '#dfe9e4'}`,
                  borderRadius: '8px',
                  background: showOtherBenefit ? '#eaf7f2' : '#fbfdfc',
                  cursor: 'pointer',
                  fontSize: '12px',
                  color: '#334155',
                  fontWeight: showOtherBenefit ? 700 : 400,
                }}>
                  <input
                    type="checkbox"
                    checked={showOtherBenefit}
                    onChange={(event) => setShowOtherBenefit(event.target.checked)}
                    disabled={!isApproved}
                    aria-controls="employer-custom-benefit"
                    aria-expanded={showOtherBenefit}
                    style={{ width: 'auto', flexShrink: 0 }}
                  />
                  Others
                </label>
              </div>
              {showOtherBenefit && (
                <div className="employer-benefit-add" id="employer-custom-benefit">
                  <input
                    type="text"
                    value={customBenefit}
                    onChange={(event) => setCustomBenefit(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        addCustomBenefit()
                      }
                    }}
                    disabled={!isApproved}
                    aria-label="Add a custom benefit or perk"
                    placeholder="Add a custom benefit or perk"
                  />
                  <button
                    className="employer-outline-button"
                    type="button"
                    onClick={addCustomBenefit}
                    disabled={!isApproved || !customBenefit.trim()}
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="employer-form-actions" style={{ paddingTop: '8px', gap: '12px' }}>
          <button
            type="button"
            className="employer-outline-button"
            onClick={() => setPage('employer-jobs')}
          >
            Cancel
          </button>
          <button
            className="employer-primary"
            type="submit"
            disabled={!isApproved || submitting}
            style={(!isApproved || submitting) ? { opacity: 0.6, cursor: 'not-allowed' } : {}}
          >
            {submitting ? 'Submitting…' : 'Submit for PESO approval'}
          </button>
        </div>
      </form>
    </section>
  )
}

/* ========================================================
   JOB DETAIL MODAL — Tabbed professional view
   ======================================================== */
function JobDetailModal({ job, onClose, isPreview = false }) {
  const [tab, setTab] = useState('overview')

  const tabStyle = (active) => ({
    padding: '10px 18px',
    border: 0,
    borderBottom: `2px solid ${active ? 'var(--employer-teal)' : 'transparent'}`,
    background: 'transparent',
    color: active ? 'var(--employer-teal)' : '#79918c',
    fontSize: '12px',
    fontWeight: 800,
    cursor: 'pointer',
    transition: 'all .15s',
  })

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '640px', padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>

        {/* Banner header */}
        <div style={{
          background: 'linear-gradient(135deg, #183b3f 0%, #0f6b5e 100%)',
          padding: '28px 28px 22px',
          color: '#fff',
          position: 'relative',
        }}>
          {isPreview && (
            <div style={{
              position: 'absolute',
              top: '10px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(233,185,73,.9)',
              color: '#183b3f',
              fontSize: '10px',
              fontWeight: 900,
              padding: '4px 12px',
              borderRadius: '99px',
              letterSpacing: '0.08em',
            }}>
              PREVIEW — Applicant View
            </div>
          )}

          <button
            onClick={onClose}
            style={{
              position: 'absolute',
              top: '16px',
              right: '18px',
              width: '30px',
              height: '30px',
              border: 0,
              borderRadius: '50%',
              background: 'rgba(255,255,255,.15)',
              color: '#fff',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            ✕
          </button>

          {/* Status badges */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: isPreview ? '18px' : '0', marginBottom: '14px' }}>
            <span className={`job-status ${job.status === 'approved' ? 'active' : 'review'}`}>
              {job.status === 'approved' ? '● Active & Verified' : '◌ Under PESO Review'}
            </span>
            {job.schoolReady && (
              <span style={{ display: 'inline-flex', padding: '5px 8px', borderRadius: '99px', background: 'rgba(233,185,73,.25)', color: '#f5d67d', fontSize: '9px', fontWeight: 800 }}>
                🎓 School-Ready OJT
              </span>
            )}
            {job.workMode && (
              <span style={{ display: 'inline-flex', padding: '5px 8px', borderRadius: '99px', background: 'rgba(255,255,255,.15)', color: '#d9f3ed', fontSize: '9px', fontWeight: 800 }}>
                {job.workMode}
              </span>
            )}
          </div>

          <h2 style={{ margin: '0 0 6px', fontSize: '22px', fontWeight: 900, lineHeight: 1.2 }}>{job.title}</h2>
          <p style={{ margin: 0, fontSize: '13px', color: '#a8cfca' }}>
            <strong style={{ color: '#fff' }}>{job.employer || 'Your Company'}</strong>
            {' · '}{job.location}
            {job.category && <> · <em style={{ fontStyle: 'normal', color: '#9fc4be' }}>{job.category}</em></>}
          </p>
        </div>

        {/* Quick-stat row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 0,
          borderBottom: '1px solid #e8efec',
          background: '#f8fafc',
        }}>
          {[
            { label: 'Compensation', value: job.salary || 'Negotiable', highlight: true },
            { label: 'Employment', value: job.type || '—' },
            { label: 'Vacancies', value: `${job.vacancies || 1} slot${job.vacancies !== 1 ? 's' : ''}` },
            { label: 'Education', value: job.education || 'Not specified' },
          ].map(({ label, value, highlight }) => (
            <div key={label} style={{
              padding: '14px 16px',
              borderRight: '1px solid #e8efec',
              lastChild: { borderRight: 0 },
            }}>
              <div style={{ fontSize: '10px', color: '#79918c', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '4px' }}>{label}</div>
              <div style={{ fontSize: '12px', fontWeight: 800, color: highlight ? 'var(--employer-teal)' : '#0f2d28' }}>{value}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #e8efec', padding: '0 20px' }}>
          <button style={tabStyle(tab === 'overview')} onClick={() => setTab('overview')}>📋 Overview</button>
          <button style={tabStyle(tab === 'skills')} onClick={() => setTab('skills')}>🎯 Skills ({(job.skills || []).length})</button>
          <button style={tabStyle(tab === 'benefits')} onClick={() => setTab('benefits')}>🎁 Benefits</button>
        </div>

        {/* Tab content */}
        <div style={{ padding: '22px 26px', maxHeight: '320px', overflowY: 'auto' }}>
          {tab === 'overview' && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#0f2d28' }}>About the Role</h4>
              <p style={{ fontSize: '13px', color: '#334155', lineHeight: '1.65', whiteSpace: 'pre-wrap', margin: '0 0 18px', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e8efec' }}>
                {job.description || 'No description provided.'}
              </p>
              {job.responsibilities && (
                <>
                  <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#0f2d28' }}>Key Responsibilities</h4>
                  <p style={{ fontSize: '13px', color: '#334155', lineHeight: '1.65', whiteSpace: 'pre-wrap', margin: 0, background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e8efec' }}>
                    {job.responsibilities}
                  </p>
                </>
              )}
            </div>
          )}

          {tab === 'skills' && (
            <div>
              <h4 style={{ margin: '0 0 12px', fontSize: '13px', color: '#0f2d28' }}>Required Skills &amp; Competencies</h4>
              {job.skills && job.skills.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {job.skills.map((s) => (
                    <span key={s} style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: '#eaf7f2',
                      color: '#24804f',
                      padding: '6px 13px',
                      borderRadius: '99px',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}>
                      ✓ {s}
                    </span>
                  ))}
                </div>
              ) : (
                <p style={{ color: '#79918c', fontSize: '13px' }}>No specific skills listed.</p>
              )}
              {job.requirements && (
                <>
                  <h4 style={{ margin: '18px 0 8px', fontSize: '13px', color: '#0f2d28' }}>Prerequisites</h4>
                  <p style={{ fontSize: '13px', color: '#334155', lineHeight: '1.65', whiteSpace: 'pre-wrap', margin: 0, background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e8efec' }}>
                    {job.requirements}
                  </p>
                </>
              )}
              <div style={{ marginTop: '18px', padding: '10px 14px', background: '#f0fbf5', borderRadius: '8px', fontSize: '12px', color: '#24804f' }}>
                Experience Level: <strong>{job.experience || 'Entry level'}</strong>
              </div>
            </div>
          )}

          {tab === 'benefits' && (
            <div>
              <h4 style={{ margin: '0 0 12px', fontSize: '13px', color: '#0f2d28' }}>Employee Benefits &amp; Perks</h4>
              {job.benefits && job.benefits.length > 0 ? (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {job.benefits.map((b) => (
                    <div key={b} style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '11px 14px',
                      background: '#eaf7f2',
                      borderRadius: '8px',
                      fontSize: '13px',
                      color: '#0f2d28',
                      fontWeight: 600,
                    }}>
                      <span style={{ color: '#24804f', fontSize: '16px', lineHeight: 1 }}>✓</span>
                      {b}
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: '#79918c', fontSize: '13px' }}>Standard government-mandated benefits apply.</p>
              )}

              <div style={{
                marginTop: '18px',
                padding: '14px 16px',
                border: '1px solid #d5e4df',
                borderRadius: '10px',
                background: '#f8fafc',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '12px',
              }}>
                <span style={{ fontSize: '22px' }}>🛡</span>
                <div>
                  <strong style={{ display: 'block', fontSize: '12px', color: '#0f2d28', marginBottom: '4px' }}>
                    {job.verified ? 'PESO Verified Listing' : 'PESO Review Pending'}
                  </strong>
                  <span style={{ fontSize: '11px', color: '#79918c', lineHeight: 1.5 }}>
                    All vacancies on PESO Webase are reviewed for wage compliance, employer accreditation, and safety standards.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal footer */}
        <div className="modal-actions" style={{ padding: '16px 26px', borderTop: '1px solid #e8efec' }}>
          <button className="btn secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}
