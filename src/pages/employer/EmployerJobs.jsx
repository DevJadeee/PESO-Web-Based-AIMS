import './EmployerJobs.css'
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
  const isSchoolReady = (j) => { if (!j) return false; if (j.schoolReady) return true; const exp = String(j.experience_level || j.experienceLevel || j.experience || '').toLowerCase(); const type = String(j.employment_type || j.employmentType || j.type || '').toLowerCase(); const ben = Array.isArray(j.benefits) ? j.benefits.join(' ').toLowerCase() : String(j.benefits || '').toLowerCase(); const title = String(j.title || '').toLowerCase(); return exp.includes('no experience') || exp.includes('fresh graduate') || exp.includes('entry') || type.includes('ojt') || type.includes('intern') || ben.includes('ojt') || ben.includes('training allowance') || title.includes('ojt') || title.includes('intern'); };
  const [jobs, setJobs] = useState([])
  const [selectedJob, setSelectedJob] = useState(null)
  const [selectedApplicant, setSelectedApplicant] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [appliedFilters, setAppliedFilters] = useState({ search: '', status: 'all', type: 'all', from: '', to: '', sort: 'newest' })
  const applyFilters = () => setAppliedFilters({ search, status: statusFilter, type: typeFilter, from: dateFrom, to: dateTo, sort: sortBy })
  const resetFilters = () => { setSearch(''); setStatusFilter('all'); setTypeFilter('all'); setDateFrom(''); setDateTo(''); setSortBy('newest'); setAppliedFilters({ search: '', status: 'all', type: 'all', from: '', to: '', sort: 'newest' }); }
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [activeMatchJob, setActiveMatchJob] = useState(null)
  const [topMatches, setTopMatches] = useState([])
  const [matchLoading, setMatchLoading] = useState(false)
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
    const q = (appliedFilters.search || "").trim().toLowerCase()
    const matchSearch = !q || String(job.title || "").toLowerCase().includes(q)
    const matchStatus = appliedFilters.status === "all" ? true : appliedFilters.status === "approved" ? job.status === "approved" : appliedFilters.status === "pending" ? job.status !== "approved" : appliedFilters.status === "PESO Verified" ? isSchoolReady(job) : true
    const jobType = String(job.employment_type || job.employmentType || job.type || "").toLowerCase()
    const ft = (appliedFilters.type || "all").toLowerCase()
    const matchType = ft === "all" || jobType.includes(ft)
    const rawDate = job.created_at || job.postedAt || job.createdAt
    const jd = rawDate ? new Date(rawDate) : null
    const matchFrom = !appliedFilters.from || (jd && jd >= new Date(appliedFilters.from + "T00:00:00"))
    const matchTo = !appliedFilters.to || (jd && jd <= new Date(appliedFilters.to + "T23:59:59"))
    return matchSearch && matchStatus && matchType && matchFrom && matchTo
  })

  const loadTopMatches = (job) => { setActiveMatchJob(job); setMatchLoading(true); setTopMatches([]); fetch('/api/employer/jobs/' + job.id + '/top-applicants').then(r => r.json()).then(d => { setTopMatches(d.topApplicants || []); setMatchLoading(false) }).catch(() => setMatchLoading(false)) }
  const counts = {
    total: jobs.length,
    active: jobs.filter((j) => j.status === 'approved').length,
    pending: jobs.filter((j) => j.status !== 'approved').length,
    applicants: jobs.reduce((sum, job) => sum + (Number(job.applicants) || 0), 0),
  }

  return (
    <section className="employer-page-section">
      {/* Page heading */}
      <div className="ej-header-card"><div className="employer-page-heading">
        <div>
          <span className="employer-eyebrow">Vacancy Management</span>
          <h2>Job Vacancies</h2>
          <p>Post opportunities, track PESO review status, and manage your candidate pipeline.</p></div><button type="button" className="ej-head-cta" onClick={()=>setPage("employer-jobs-new")}>+ Post New Vacancy</button>
      </div></div>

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
        <div className="ej-search-wrap"><svg className="ej-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg><input
          aria-label="Search vacancies by job title"
          type="text"
          className="employer-vacancy-search"
          placeholder="Search job title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        /></div>
        <div className="ej-filter-selects"><select className="ej-select" value={typeFilter} onChange={(e)=>setTypeFilter(e.target.value)}><option value="all">All Types</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="ojt">OJT / Internship</option><option value="contract">Contract / Project</option></select><div className="ej-toolbar-dates"><label className="ej-date-label">From <input type="date" value={dateFrom} onChange={(e)=>setDateFrom(e.target.value)} /></label><label className="ej-date-label">To <input type="date" value={dateTo} onChange={(e)=>setDateTo(e.target.value)} /></label>{(dateFrom||dateTo)&&<button type="button" className="employer-text-button" onClick={() => { setDateFrom(""); setDateTo(""); setAppliedFilters(f => ({ ...f, from: "", to: "" })) }}>Clear</button>}</div></div>
        <div className="employer-vacancy-filters" role="group" aria-label="Filter vacancies">
          
          <div className="ej-toolbar-actions"><button type="button" className="ej-btn-refresh" onClick={loadJobs} title="Refresh jobs">↻ Refresh</button> <button type="button" className="ej-btn-apply" onClick={applyFilters}>Apply Filter</button></div>
        </div>
      </div>

      <div className="ej-split"><div>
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
          <div className="ej-empty-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg></div>
          <h3 style={{ color: '#0f2d28', marginBottom: '8px' }}>No vacancies found</h3>
          <p style={{ color: '#79918c', fontSize: '13px', margin: 0 }}>
            {search ? 'No listings match your search.' : 'You haven\'t posted any job vacancies yet.'}
          </p>
        </div>
      )}

      {/* Job cards grid */}
      {!loading && !loadError && filtered.length > 0 && (
        <div className="employer-job-cards">
          {filtered.slice().sort((a,b)=>(new Date(b.created_at||b.postedAt||b.createdAt||0)-new Date(a.created_at||a.postedAt||a.createdAt||0))||((Number(b.id)||0)-(Number(a.id)||0))).map((job)=> (
            <article
              className={activeMatchJob?.id===job.id?"employer-job-card ej-job-selected":"employer-job-card"}
              key={job.id}
              onClick={() => loadTopMatches(job)}
              style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column' }}
            >
            {/* Card top: status badge + applicant count */}
            <div className="employer-job-card-top">
              <span className={job.status==='approved'?'ej-peso-badge':'job-status review'}>
                {job.status==='approved'?'PESO Approved':'Under Review'}
              </span>
              <span style={{ fontSize: '11px', color: '#79918c', fontWeight: 700 }}>
                {Number(job.applicants) || 0} applicants
              </span>
            </div>

            {/* Title & meta */}
            <h3>{job.title}</h3>{job.created_at&&<p className="ej-posted-date">Posted {new Date(job.created_at).toLocaleDateString("en-PH",{month:"short",day:"numeric",year:"numeric"})}</p>}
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
              {isSchoolReady(job) && (
                <span className="ej-school-badge" style={{ background: '#fef9e7', color: '#a35b05', padding: '3px 8px', borderRadius: '6px', fontSize: '10px', fontWeight: 700 }}>
                  School-Ready ({jobs.filter(isSchoolReady).length})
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
                type="button" className="ej-view-apps-btn" onClick={(e)=>{e.stopPropagation();setPage("employer-candidates")}}
              >
                View Applicants</button>
            </div>
            </article>
          ))}
        </div>
      )}

      </div><aside className="ej-side-panel"><div className="ej-side-head"><span>Semantic Applicant Matching</span><h3>{activeMatchJob?"Top 5 Matches: "+activeMatchJob.title:"Top 5 Applicant Matches"}</h3><small>{activeMatchJob?"Ranked across all web applicants by resume relevance":"Click any posted job card to view its Top 5 matched applicants."}</small></div>{!activeMatchJob?<div className="ej-idle-preview"><div className="ej-idle-row"><span className="ej-idle-dot">#1</span><div className="ej-idle-bar"/><span className="ej-idle-pill">Match %</span></div><div className="ej-idle-row"><span className="ej-idle-dot">#2</span><div className="ej-idle-bar"/><span className="ej-idle-pill">Match %</span></div><div className="ej-idle-row"><span className="ej-idle-dot">#3</span><div className="ej-idle-bar"/><span className="ej-idle-pill">Match %</span></div><small style={{color:"#64748b",fontSize:11,marginTop:4}}>Select a job on the left to rank all registered jobseekers by resume relevance.</small></div>:matchLoading?<p style={{color:'#64748b',fontSize:13}}>Ranking applicants by resume relevance...</p>:topMatches.length===0?<p style={{color:'#64748b',fontSize:13}}>No matching resumes found yet.</p>:<div className="ej-match-list">{topMatches.map((app,i)=>(<div className="ej-match-card" key={app.id} style={{cursor:"pointer"}} onClick={()=>setSelectedApplicant(app)}><span className="ej-rank">{i+1}</span><div className="ej-match-body"><div className="ej-match-top"><strong>{app.name}</strong><span className="ej-score">{app.matchScore}%</span></div><div className="ej-match-meta">{app.current_title||"Applicant"} - {app.email}</div>{app.matchedTerms?.length>0&&<div className="ej-terms">{app.matchedTerms.slice(0,5).map((t)=><span className="ej-term" key={t}>{t}</span>)}</div>}</div></div>))}</div>}</aside></div>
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
  const [selectedCategory, setSelectedCategory] = useState('Administrative & Clerical')
  const [customCategory, setCustomCategory] = useState('')
  const [skillInput, setSkillInput] = useState('')
  const [benefits, setBenefits] = useState(['Mandatory Benefits (SSS, PhilHealth, Pag-IBIG)'])
  const [benefitOptions, setBenefitOptions] = useState(BENEFIT_OPTIONS)
  const [customBenefit, setCustomBenefit] = useState('')
  const [showOtherBenefit, setShowOtherBenefit] = useState(false)
  const [isSalaryNeg, setIsSalaryNeg] = useState(false)
  const [salaryRate, setSalaryRate] = useState('day')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState(1)
  const validateStep = (targetStep) => {
    const form = document.querySelector(".employer-form");
    if (!form) return true;
    form.querySelectorAll("[data-missing]").forEach((el) => { el.removeAttribute("data-missing"); el.style.borderColor = ""; el.style.boxShadow = ""; });
    const sections = form.querySelectorAll(".employer-form-section");
    const maxCheck = Math.min(targetStep - 1, sections.length);
    const missing = [];
    let firstStep = null;
    for (let st = 1; st <= maxCheck; st++) {
      const sec = sections[st - 1];
      if (!sec) continue;
      const controls = sec.querySelectorAll("input:not([type='checkbox']):not([type='radio']):not([type='hidden']):not([type='button']):not([type='submit']), select, textarea");
      controls.forEach((el) => {
        if (el.disabled) return;
        const val = String(el.value || "").trim();
        if (!val) {
          const rawLbl = (el.closest("label")?.textContent || el.closest(".wide")?.querySelector("label, .field-label")?.textContent || el.placeholder || el.name || "").replace(/\*/g, "").trim();
          const lbl = (rawLbl.length <= 3 || /^to$/i.test(rawLbl)) ? (el.placeholder || el.name || "Required field").replace(/^min/i, "Minimum ").replace(/^max/i, "Maximum ").trim() : rawLbl.slice(0, 40);
          if (!missing.includes(lbl)) missing.push(lbl);
          if (!firstStep) firstStep = st;
          el.setAttribute("data-missing", "1");
          el.style.borderColor = "#dc2626";
          el.style.boxShadow = "0 0 0 3px rgba(220,38,38,0.15)";
        }
      });
    }
    if (missing.length > 0) {
      setError(`⚠️ Please fill out all fields before proceeding: ${missing.join(", ")}.`);
      if (firstStep && firstStep !== step) setStep(firstStep);
      return false;
    }
    setError("");
    return true;
  };

  const totalSteps = 4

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
    if (!validateStep(5)) return;
    const f = new FormData(e.currentTarget)
    const confirmed = window.confirm('Are you sure you want to submit this job vacancy for PESO approval?')
    if (!confirmed) return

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
        category: selectedCategory === 'Others' ? (customCategory.trim() || 'Others') : selectedCategory,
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
      window.alert('Success! Your job vacancy has been submitted for PESO approval.')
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
  const wageOk = isSalaryNeg || salaryRate !== 'day' || !minSalInput || Number(minSalInput) >= 505

  return (
    <section className="employer-page-section">
      <div className="ej-header-card ej-form-header-card"><div className="employer-page-heading"><div><span className="employer-eyebrow">Create Opportunity</span><h2>Post a Job Vacancy</h2><p>Your posting will appear in the applicant console after PESO approval.</p></div></div></div>

      {!isApproved && (
        <div className="form-error" style={{ marginBottom: '20px' }}>
          <strong>Action Blocked:</strong> Your employer account is waiting for PESO approval. Posting requires an approved account.
        </div>
      )}
      

      <div style={{ maxWidth: "100%", margin: "0 auto 12px", background: "#fff", border: "1px solid #e2e8f0", borderRadius: "14px", boxShadow: "0 4px 14px rgba(15,23,42,0.05)", padding: "12px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#111827" }}>
          <span>Step {step} of {totalSteps}</span>
          <span>{Math.round((step / totalSteps) * 100)}% Complete</span>
        </div>
        <div style={{ width: "100%", height: "8px", background: "#e5e7eb", border: "none", borderRadius: "999px", overflow: "hidden" }}>
          <div style={{ width: `${(step / totalSteps) * 100}%`, height: "100%", background: "linear-gradient(90deg, #4f46e5, #6366f1)", borderRadius: "999px", transition: "width 0.3s ease" }} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "6px", marginTop: "8px" }}>
          {["01 Role", "02 Compensation", "03 Skills", "04 Description"].map((lbl, idx) => {
            const num = idx + 1;
            const active = step === num;
            const done = step > num;
            return (
              <button key={lbl} type="button" onClick={() => { if (num > step && !validateStep(num)) return; setStep(num); }} style={{ all: "unset", boxSizing: "border-box", textAlign: "center", padding: "4px 2px", fontSize: "10px", fontWeight: active || done ? 700 : 500, textTransform: "uppercase", letterSpacing: "0.04em", border: active ? "1px solid #4f46e5" : done ? "1px solid #c7d2fe" : "1px solid #e2e8f0", borderRadius: "8px", background: active ? "#4f46e5" : done ? "#eef2ff" : "#f8fafc", color: active ? "#fff" : done ? "#4338ca" : "#64748b", padding: "6px 4px", cursor: "pointer" }}>
                {done ? `✓ ${lbl}` : lbl}
              </button>
            );
          })}
        </div>
      </div>

      <form className="employer-form" onSubmit={submit}>

        {/* ── Section 2: Role Details ── */}
        <div className="employer-form-section" style={{ display: step === 1 ? "block" : "none" }}>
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
              <select name="category" value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} disabled={!isApproved}>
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
                <option value="Others">Others (Please specify)</option>
              </select>
              {selectedCategory === "Others" && (
                <input
                  type="text"
                  name="customCategory"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  required
                  disabled={!isApproved}
                  placeholder="Type industry or category..."
                  style={{ marginTop: "8px" }}
                />
              )}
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
        <div className="employer-form-section" style={{ display: step === 2 ? "block" : "none" }}>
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
                    placeholder="Min (e.g. 505)"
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
                    ? '✓ Salary appears compliant with Region 1 minimum wage (₱505–₱545/day, WO No. RB I-25).'
                    : '⚠ Salary may be below Region 1 daily minimum wage (₱505–₱545/day, WO No. RB I-25). PESO may flag this during review.'}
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
        <div className="employer-form-section" style={{ display: step === 3 ? "block" : "none" }}>
          <div className="employer-form-section-heading">
            <span className="employer-form-step">03</span>
            <h3>Required skills</h3>
          </div>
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
        <div className="employer-form-section" style={{ display: step === 4 ? "block" : "none" }}>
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
        {error && (
          <div data-step-warning="1" role="alert" style={{ marginTop: "16px", padding: "10px 14px", borderRadius: "10px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px" }}>
            {error}
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", paddingTop: "14px", marginTop: "14px", borderTop: "1px solid #f1f5f9", paddingTop: "20px", marginTop: "24px" }}>
          <button type="button" onClick={() => { if (window.confirm("Are you sure you want to cancel? Your unsaved changes will be lost.")) setPage("employer-jobs"); }} style={{ all: "unset", boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", height: "36px", padding: "0 16px", fontSize: "13px", fontWeight: 600, borderRadius: "9px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#334155", cursor: "pointer", whiteSpace: "nowrap" }}>Cancel</button>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {step > 1 && (
              <button type="button" onClick={() => setStep(step - 1)} style={{ all: "unset", boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", height: "36px", padding: "0 16px", fontSize: "13px", fontWeight: 600, borderRadius: "9px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#334155", cursor: "pointer", whiteSpace: "nowrap" }}>← Back</button>
            )}
            {step < totalSteps ? (
              <button type="button" onClick={() => { if (!validateStep(step + 1)) return; setStep(step + 1); }} style={{ all: "unset", boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", height: "36px", padding: "0 18px", fontSize: "13px", fontWeight: 600, borderRadius: "9px", border: "1px solid #4f46e5", background: "#4f46e5", color: "#ffffff", boxShadow: "0 2px 6px rgba(79,70,229,0.25)", cursor: "pointer", whiteSpace: "nowrap" }}>Next →</button>
            ) : (
              <button type="submit" disabled={!isApproved || submitting} style={{ all: "unset", boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", height: "36px", padding: "0 18px", fontSize: "13px", fontWeight: 600, borderRadius: "9px", border: "1px solid #4f46e5", background: "#4f46e5", color: "#ffffff", boxShadow: "0 2px 6px rgba(79,70,229,0.25)", cursor: (!isApproved || submitting) ? "not-allowed" : "pointer", opacity: (!isApproved || submitting) ? 0.6 : 1, whiteSpace: "nowrap" }}>{submitting ? "Submitting…" : "Submit for PESO approval"}</button>
            )}
          </div>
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
            {isSchoolReady(job) && (
              <span className="ej-school-badge" style={{ display: 'inline-flex', padding: '5px 8px', borderRadius: '99px', background: 'rgba(233,185,73,.25)', color: '#f5d67d', fontSize: '9px', fontWeight: 800 }}>
                School-Ready ({jobs.filter(isSchoolReady).length}) OJT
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
