import { useEffect, useState } from 'react'
import { api } from '../../services/api'

const metrics = [
  ['Total vacancies', 'total', 'Across all statuses', 'teal'],
  ['Published', 'active', 'Visible to applicants', 'green'],
  ['Under review', 'pending', 'Awaiting PESO review', 'orange'],
  ['Applications', 'applicants', 'For your vacancies', 'blue'],
]

// 1. ADD THIS NEW COMPONENT ABOVE YOUR MAIN DASHBOARD COMPONENT
function JobTopMatches({ jobId }) {
  const [applicants, setApplicants] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/employer/jobs/${jobId}/top-applicants`)
      .then(res => res.json())
      .then(data => {
        setApplicants(data.topApplicants || [])
        setLoading(false)
      })
      .catch(err => {
        console.error(err)
        setLoading(false)
      })
  }, [jobId])

  if (loading) return <small style={{ color: '#6b7280', display: 'block', marginTop: '8px' }}>Scanning for matches...</small>
  if (applicants.length === 0) return null

  return (
    <div style={{ marginTop: '12px', padding: '10px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px' }}>
      <strong style={{ fontSize: '12px', color: '#166534', display: 'block', marginBottom: '6px' }}>
        ✨ Top AI Matches
      </strong>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {applicants.map(app => (
          <div key={app.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
            <span style={{ color: '#374151' }}>{app.name}</span>
            <span style={{ fontWeight: 'bold', color: '#10b981' }}>{app.matchScore}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function EmployerDashboard({ setPage, isApproved = true, employerProfile }) {
  const [jobs, setJobs] = useState([])
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const today = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date())

  useEffect(() => {
    let active = true

    Promise.all([api.employer.jobs(), api.employer.candidates()])
      .then(([jobResults, candidateResults]) => {
        if (!active) return
        setJobs(jobResults)
        setCandidates(candidateResults.candidates || [])
      })
      .catch((error) => {
        if (active) setLoadError(error.message || 'Unable to load your employer overview.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [])

  const counts = {
    total: jobs.length,
    active: jobs.filter((job) => job.status === 'approved' && job.active !== false).length,
    pending: jobs.filter((job) => job.status === 'pending').length,
    applicants: candidates.length,
  }
  const recentJobs = [...jobs]
    .sort((left, right) => new Date(right.created_at || 0) - new Date(left.created_at || 0))
    .slice(0, 3)
  const recentCandidates = candidates.slice(0, 3)
  const pipelineStages = [
    ['New', ['submitted', 'new', 'pending']],
    ['Reviewing', ['under review', 'for review']],
    ['Interview', ['interview', 'interview scheduled']],
    ['Decision', ['approved', 'rejected', 'completed', 'hired']],
  ].map(([label, statuses]) => ({
    label,
    count: candidates.filter((candidate) => statuses.includes(String(candidate.applicationStatus).toLowerCase())).length,
  }))
  const maxStageCount = Math.max(1, ...pipelineStages.map((stage) => stage.count))

  return (
    <>
      <section className="employer-welcome">
        <div>
          <span className="employer-eyebrow">{today}</span>
          <h2>Welcome back, {employerProfile?.name || 'employer'}.</h2>
          <p>Your hiring activity and vacancy status at a glance.</p>
        </div>
      </section>
      {loadError && <div className="employer-data-error" role="alert">{loadError}</div>}
      <section className="employer-metrics" aria-label="Hiring overview">
        {metrics.map(([label, key, note, tone]) => (
          <article className={`employer-metric ${tone}`} key={label}>
            <span>{label}</span><strong>{loading ? '—' : counts[key]}</strong><small>{note}</small>
          </article>
        ))}
      </section>
      <div className="employer-dashboard-grid">
        <section className="employer-panel response-panel">
          <div className="employer-panel-heading"><div><span className="employer-eyebrow">Recent activity</span><h3>Latest applicants</h3></div><button className="employer-text-button" onClick={() => setPage('employer-candidates')}>View candidates</button></div>
          <div className="response-list">
            {loading ? <p className="employer-dashboard-empty">Loading applicant activity…</p> : recentCandidates.length ? recentCandidates.map((candidate) => (
              <div className="response-item" key={candidate.applicationId}>
                <span className="response-dot" />
                <div><strong>{candidate.name}</strong><small>{candidate.jobTitle}</small></div>
                <em>{candidate.applicationStatus}</em>
              </div>
            )) : <p className="employer-dashboard-empty">No applications have been submitted to your vacancies yet.</p>}
          </div>
        </section>
        <section className="employer-panel">
          <div className="employer-panel-heading"><div><span className="employer-eyebrow">Application pipeline</span><h3>Hiring progress</h3></div></div>
          <div className="pipeline-bars">
            {pipelineStages.map((stage) => <div key={stage.label}><span>{stage.label}<b>{loading ? '—' : stage.count}</b></span><i><em style={{ width: `${stage.count / maxStageCount * 100}%` }} /></i></div>)}
          </div>
          <button className="employer-outline-button" onClick={() => setPage('employer-candidates')}>Review candidates</button>
        </section>
      </div>
      <section className="employer-panel employer-list-panel">
        <div className="employer-panel-heading"><div><span className="employer-eyebrow">Vacancy activity</span><h3>Recent job postings</h3></div><button className="employer-text-button" onClick={() => setPage('employer-jobs')}>Manage vacancies</button></div>
        <div className="employer-jobs-preview">
          {loading ? <p className="employer-dashboard-empty">Loading your vacancies…</p> : recentJobs.length ? recentJobs.map((job) => (
            <div key={job.id}>
            <span className={`job-status ${job.status === 'approved' ? 'active' : 'review'}`}>{job.status === 'approved' ? 'Published' : job.status}</span>
            <strong>{job.title}</strong>
            <small>{job.type || 'Full-time'} · {job.location || 'Location not set'}</small>
            <small>{candidates.filter((candidate) => Number(candidate.jobId) === Number(job.id)).length} applications</small>
            
            {/* 2. PASTE THE NEW TAG RIGHT HERE */}
            <JobTopMatches jobId={job.id} />
            
          </div>
          )) : <p className="employer-dashboard-empty">You have not posted a vacancy yet.</p>}
        </div>
        
      </section>
    </>
  )
}
