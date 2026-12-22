import { useEffect, useState } from 'react'
import { api } from '../../services/api'

function formatPosted(job){const raw=job?.posted_at||job?.created_at||job?.postedAt||job?.createdAt||job?.date_posted||job?.datePosted;if(!raw)return 'Not recorded';const d=new Date(raw);return Number.isNaN(d.getTime())?String(raw):d.toLocaleString('en-PH',{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}

export default function JobVacancies({ initialFilter = '' }) {
  const [jobs, setJobs] = useState([])
  const [filter, setFilter] = useState(initialFilter)
  const [search, setSearch] = useState('')
  const [selectedMonth, setSelectedMonth] = useState('')
  const [selectedYear, setSelectedYear] = useState('')
  const [selectedJob, setSelectedJob] = useState(null)
  const [tab, setTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const load = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const result = await api.adminJobs.list()
      if (!Array.isArray(result)) throw new Error('The server returned an invalid vacancy list.')
      setJobs(result)
    } catch (error) {
      setLoadError(error.message || 'Unable to load job vacancies. Check your server connection and try again.')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])
  useEffect(() => { setFilter(initialFilter) }, [initialFilter])

  const approve = async (id) => {
    await api.adminJobs.approve(id)
    if (selectedJob && selectedJob.id === id) {
      setSelectedJob((prev) => (prev ? { ...prev, status: 'approved', verified: true } : null))
    }
    load()
  }

  const getJobDate = (job) => { const raw = job?.approved_at || job?.posted_at || job?.created_at || job?.approvedAt || job?.postedAt || job?.createdAt; const d = raw ? new Date(raw) : null; return d && !Number.isNaN(d.getTime()) ? d : null; }
  const availableYears = Array.from(new Set(jobs.map((j) => { const d = getJobDate(j); return d ? String(d.getFullYear()) : null; }).filter(Boolean))).sort((a, b) => Number(b) - Number(a))
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"]
  const handleRefresh = () => { setSearch(""); setFilter(""); setSelectedMonth(""); setSelectedYear(""); load(); }
  const visible = jobs.filter((job) => {
    const matchFilter = !filter || job.status === filter
    const q = search.toLowerCase()
    const matchSearch = !q ||
      job.title?.toLowerCase().includes(q) ||
      job.employer?.toLowerCase().includes(q) ||
      job.location?.toLowerCase().includes(q)||job.type?.toLowerCase().includes(q)||job.salary?.toLowerCase().includes(q)||(Array.isArray(job.skills)&&job.skills.some((sk)=>String(sk).toLowerCase().includes(q)))
    const d = getJobDate(job); const matchMonth = !selectedMonth || (d && String(d.getMonth() + 1) === selectedMonth); const matchYear = !selectedYear || (d && String(d.getFullYear()) === selectedYear); return matchFilter && matchSearch && matchMonth && matchYear
  }).sort((a, b) => ((getJobDate(b)?.getTime() || 0) - (getJobDate(a)?.getTime() || 0)))

  const counts = {
    total: jobs.length,
    active: jobs.filter((j) => j.status === 'approved').length,
    pending: jobs.filter((j) => j.status !== 'approved').length,
  }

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
    <section className="panel full-panel vacancy-admin-page">
      {/* Header */}
      <div className="panel-header" style={{ borderBottom: '1px solid #e8efec', paddingBottom: '18px', marginBottom: '20px' }}>
        <div>
          <h3 style={{ margin: '0 0 4px', fontSize: '18px', color: '#0f2d28' }}>Job Vacancy Moderation</h3>
          <small style={{ color: '#79918c', fontSize: '12px' }}>
            Audit employer postings, verify wage compliance, and publish approved jobs to the applicant console.
          </small>
        </div>

        {/* Metric chips */}
        <div className="vacancy-admin-metrics" style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          {[
            { label: 'Total', value: counts.total, color: '#0f2d28' },
            { label: 'Active', value: counts.active, color: '#24804f' },
            { label: 'Pending', value: counts.pending, color: '#a35b05' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{
              padding: '10px 16px',
              background: '#f8fafc',
              border: '1px solid #e8efec',
              borderRadius: '10px',
              textAlign: 'center',
              minWidth: '70px',
            }}>
              <strong style={{ display: 'block', fontSize: '22px', color, lineHeight: 1 }}>{value}</strong>
              <span style={{ fontSize: '10px', color: '#79918c', fontWeight: 700, textTransform: 'uppercase' }}>{label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Filter toolbar */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap' }}>
        <input
          type="text"
          placeholder="Search by job title, employer, location, type, or skills..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            flex: '1',
            minWidth: '220px',
            padding: '10px 14px',
            border: '1px solid #d5e4df',
            borderRadius: '9px',
            background: '#fbfdfc',
            color: '#0f2d28',
            font: 'inherit',
            fontSize: '12px',
          }}
        />
        <select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} style={{ height: '40px', padding: '0 10px', border: '1px solid #cbd5e1', borderRadius: '9px', background: '#f8fafc', color: '#0f172a', fontSize: '12px', fontWeight: 600 }}><option value="">All Months</option>{months.map((m, i) => (<option key={m} value={String(i + 1)}>{m}</option>))}</select><select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} style={{ height: '40px', padding: '0 10px', border: '1px solid #cbd5e1', borderRadius: '9px', background: '#f8fafc', color: '#0f172a', fontSize: '12px', fontWeight: 600 }}><option value="">All Years</option>{availableYears.map((y) => (<option key={y} value={y}>{y}</option>))}</select><button type="button" className="btn primary" onClick={handleRefresh} style={{ height: '40px', padding: '0 16px', fontSize: '12px', fontWeight: 700, borderRadius: '9px' }}>↻ Refresh</button><div style={{ display: 'flex', gap: '6px' }}>
          {[          ].map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              style={{
                padding: '8px 14px',
                border: `1px solid ${filter === key ? 'var(--employer-teal)' : '#d5e4df'}`,
                borderRadius: '8px',
                background: filter === key ? 'var(--employer-teal)' : '#fff',
                color: filter === key ? '#fff' : '#58736d',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                transition: 'all .15s',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Job list */}
      <div className="vacancy-admin-list">
        {loading ? (
          <div className="employer-panel vacancy-list-message" role="status">Loading job vacancies…</div>
        ) : loadError ? (
          <div className="employer-panel vacancy-list-error" role="alert">
            <strong>Vacancies couldn’t be loaded</strong>
            <p>{loadError}</p>
            <button className="btn primary small" type="button" onClick={load}>Retry</button>
          </div>
        ) : visible.length === 0 ? (
          <div className="employer-panel" style={{ textAlign: 'center', padding: '48px 24px' }}>
            <div style={{ fontSize: '40px', marginBottom: '12px' }}>📋</div>
            <h3 style={{ color: '#0f2d28', marginBottom: '8px' }}>{filter === 'pending' ? 'No pending job postings' : 'No listings found'}</h3>
            <p style={{ color: '#79918c', fontSize: '13px', margin: 0 }}>
              {search ? 'No postings match your search.' : filter === 'pending' ? 'New employer submissions will appear here for PESO review.' : 'No job vacancies have been submitted yet.'}
            </p>
          </div>
        ) : (
          (<div className="jv-table-wrap"><table className="jv-table"><thead><tr><th>Job Posting</th><th>Salary</th><th>Vacant</th><th>Applicants</th><th>Posted</th><th>Status</th><th>Action</th></tr></thead><tbody>{visible.map((job)=>(<tr key={job.id}><td><div className="jv-cell-title">{job.title}</div><div className="jv-cell-sub">{job.employer} · {job.location}</div></td><td><span className="jv-salary">{job.salary||'N/A'}</span></td><td><span className="jv-num jv-vacant">{job.vacancies||job.openings||1}</span></td><td><span className="jv-num">{job.applicants||job.applicants_count||0}</span></td><td className="jv-date">{formatPosted(job)}</td><td><span className={'job-status '+(job.status==='approved'?'active':'review')}>{job.status==='approved'?'Active':'Review'}</span></td><td><div className="jv-actions"><button type="button" className="jv-icon-btn" onClick={()=>{setSelectedJob(job);setTab('overview')}} title="Audit Details" aria-label="Audit Details"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg></button>{job.status!=='approved'&&<button type="button" className="btn primary small" onClick={()=>approve(job.id)}>Approve</button>}</div></td></tr>))}</tbody></table></div>)
        )}
      </div>

      {/* Detail / Audit Modal */}
      {selectedJob && (
        <div className="modal-backdrop" onClick={() => setSelectedJob(null)}>
          <div className="modal-content" style={{ maxWidth: '640px', padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>

            {/* Banner */}
            <div style={{
              background: 'linear-gradient(135deg, #183b3f 0%, #0f6b5e 100%)',
              padding: '28px 28px 22px',
              color: '#fff',
              position: 'relative',
            }}>
              <button
                onClick={() => setSelectedJob(null)}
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

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                <span className={`job-status ${selectedJob.status === 'approved' ? 'active' : 'review'}`}>
                  {selectedJob.status === 'approved' ? '● Active & Published' : '◌ Under PESO Review'}
                </span>
                {selectedJob.schoolReady && (
                  <span style={{ display: 'inline-flex', padding: '5px 8px', borderRadius: '99px', background: 'rgba(233,185,73,.25)', color: '#f5d67d', fontSize: '9px', fontWeight: 800 }}>
                    🎓 School-Ready OJT
                  </span>
                )}
              </div>

              <h2 style={{ margin: '0 0 6px', fontSize: '22px', fontWeight: 900, lineHeight: 1.2 }}>{selectedJob.title}</h2>
              <p style={{ margin: 0, fontSize: '13px', color: '#a8cfca' }}>
                <strong style={{ color: '#fff' }}>{selectedJob.employer}</strong>
                {' · '}{selectedJob.location} · {selectedJob.type}
              </p>
            </div>

            {/* Quick stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', borderBottom: '1px solid #e8efec', background: '#f8fafc' }}>
              {[
                { label: 'Compensation', value: selectedJob.salary || 'N/A', highlight: true },
                { label: 'Open Slots', value: `${selectedJob.vacancies || 1} slot(s)` },
                { label: 'Applicants', value: `${selectedJob.applicants || 0}` },
                { label: 'PESO Verified', value: selectedJob.schoolReady ? 'Yes ✓' : 'No' },
              ].map(({ label, value, highlight }) => (
                <div key={label} style={{ padding: '14px 16px', borderRight: '1px solid #e8efec' }}>
                  <div style={{ fontSize: '10px', color: '#79918c', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '4px' }}>{label}</div>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: highlight ? 'var(--employer-teal)' : '#0f2d28' }}>{value}</div>
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid #e8efec', padding: '0 20px' }}>
              <button style={tabStyle(tab === 'overview')} onClick={() => setTab('overview')}>📋 Description</button>
              <button style={tabStyle(tab === 'skills')} onClick={() => setTab('skills')}>🎯 Skills ({(selectedJob.skills || []).length})</button>
              <button style={tabStyle(tab === 'audit')} onClick={() => setTab('audit')}>Audit Record</button>
            </div>

            {/* Tab content */}
            <div style={{ padding: '22px 26px', maxHeight: '300px', overflowY: 'auto' }}>
              {tab === 'overview' && (
                <div>
                  <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#0f2d28' }}>Job Description</h4>
                  <p style={{
                    fontSize: '13px', color: '#334155', lineHeight: '1.65',
                    whiteSpace: 'pre-wrap', margin: '0 0 16px',
                    background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e8efec',
                  }}>
                    {selectedJob.description || 'No description provided.'}
                  </p>
                  {selectedJob.responsibilities && (
                    <>
                      <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#0f2d28' }}>Key Responsibilities</h4>
                      <p style={{
                        fontSize: '13px', color: '#334155', lineHeight: '1.65',
                        whiteSpace: 'pre-wrap', margin: 0,
                        background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e8efec',
                      }}>
                        {selectedJob.responsibilities}
                      </p>
                    </>
                  )}
                  {selectedJob.requirements && (
                    <>
                      <h4 style={{ margin: '16px 0 8px', fontSize: '13px', color: '#0f2d28' }}>Prerequisites &amp; Requirements</h4>
                      <p style={{
                        fontSize: '13px', color: '#334155', lineHeight: '1.65',
                        whiteSpace: 'pre-wrap', margin: 0,
                        background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e8efec',
                      }}>
                        {selectedJob.requirements}
                      </p>
                    </>
                  )}
                </div>
              )}

              {tab === 'skills' && (
                <div>
                  <h4 style={{ margin: '0 0 12px', fontSize: '13px', color: '#0f2d28' }}>Required Skills</h4>
                  {selectedJob.skills && selectedJob.skills.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {selectedJob.skills.map((s) => (
                        <span key={s} style={{
                          display: 'inline-flex', alignItems: 'center', gap: '5px',
                          background: '#eaf7f2', color: '#24804f',
                          padding: '6px 13px', borderRadius: '99px', fontSize: '12px', fontWeight: 700,
                        }}>
                          ✓ {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: '#79918c', fontSize: '13px' }}>No skills specified.</p>
                  )}
                </div>
              )}
            </div>

              {tab === 'audit' && (<div style={{display:'grid',gap:'10px'}}>{[['Posting ID','#'+selectedJob.id],['Employer',selectedJob.employer||'Not specified'],['Date & Time Posted',formatPosted(selectedJob)],['Employment Type',selectedJob.type||'Full-time'],['Vacant Positions',String(selectedJob.vacancies||selectedJob.openings||1)+' slot(s)'],['Total Applicants',String(selectedJob.applicants||selectedJob.applicants_count||0)],['Moderation Status',selectedJob.status==='approved'?'Approved & Published':'Pending Review']].map(([k,v])=>(<div key={k} style={{display:'flex',justifyContent:'space-between',padding:'10px 14px',background:'#f8fafc',borderRadius:'8px',border:'1px solid #e2e8f0',fontSize:'13px'}}><span style={{color:'#64748b',fontWeight:700}}>{k}</span><strong style={{color:'#0f172a'}}>{v}</strong></div>))}</div>)}
            {/* Footer */}
            <div className="modal-actions" style={{ padding: '16px 26px', borderTop: '1px solid #e8efec', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                {selectedJob.status !== 'approved' && (
                  <button className="btn primary" onClick={() => approve(selectedJob.id)}>
                    ✓ Approve &amp; Publish to Job Seekers
                  </button>
                )}
                {selectedJob.status === 'approved' && (
                  <span style={{ fontSize: '12px', color: '#24804f', fontWeight: 700 }}>✓ This listing is live and visible to applicants.</span>
                )}
              </div>
              <button className="btn secondary" onClick={() => setSelectedJob(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
