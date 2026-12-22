import { useCallback, useEffect, useMemo, useState } from 'react'
import ApplicationsTable from '../../components/common/ApplicationsTable'
import { api } from '../../services/api'
import './Dashboard.css'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export default function Dashboard({ setPage }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [hoveredMonth, setHoveredMonth] = useState(null)
  const [programFilter, setProgramFilter] = useState('ALL')

  const loadDashboard = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .dashboard()
      .then((res) => setData(res))
      .catch(() => setError('Unable to connect to the PESO server.'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const metrics = data?.metrics || { totalApplicants: 0, gip: 0, job: 0, spes: 0 }
  const totalApps = (metrics.gip || 0) + (metrics.job || 0) + (metrics.spes || 0)
  const share = (n) => (totalApps > 0 ? Math.round((n / totalApps) * 100) : 0)

  const monthlyData = useMemo(() => {
    if (Array.isArray(data?.monthlyApplicants) && data.monthlyApplicants.length === 12) {
      return data.monthlyApplicants.map((val, i) => ({
        month: MONTHS[i],
        count: Number(typeof val === 'object' ? val.count : val) || 0,
      }))
    }
    const counts = Array(12).fill(0)
    const apps = data?.recentApplications || []
    apps.forEach((app) => {
      if (!app?.submission_date) return
      const d = new Date(app.submission_date)
      if (!Number.isNaN(d.getTime())) counts[d.getMonth()] += 1
    })
    return MONTHS.map((month, i) => ({ month, count: counts[i] }))
  }, [data])

  const maxCount = Math.max(...monthlyData.map((m) => m.count), 1)
  const peakMonth = monthlyData.reduce((best, cur) => (cur.count > best.count ? cur : best), monthlyData[0])
  const ytdCount = monthlyData.reduce((sum, m) => sum + m.count, 0)

  const filteredRows = useMemo(() => {
  const rows = (data?.recentApplications || []).map((application) => ({
    id: application.id,
    code: application.applicant?.applicant_code,
    name: application.applicant?.full_name,
    program: application.program?.code,
    purpose: application.purpose_or_position,
    status: application.status,
    date: application.submission_date,
  }))
  if (programFilter === 'ALL') return rows
  return rows.filter((r) => String(r.program || '').toUpperCase() === programFilter)
}, [data, programFilter])



  const kpiCards = [
    {
      label: 'Total Applicants',
      value: metrics.totalApplicants,
      note: 'Central database profiles',
      pill: 'View all',
      accent: '#1e3a8a',
      onClick: () => setPage('applicants'),
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      label: 'GIP Applications',
      value: metrics.gip,
      note: 'Government Internship',
      pill: `${share(metrics.gip)}% share`,
      accent: '#0284c7',
      onClick: () => setPage('applicants'),
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
          <path d="M6 12v5c3 3 9 3 12 0v-5" />
        </svg>
      ),
    },
    {
      label: 'Job Applications',
      value: metrics.job,
      note: 'Referral & placement',
      pill: `${share(metrics.job)}% share`,
      accent: '#059669',
      onClick: () => setPage('applicants'),
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </svg>
      ),
    },
    {
      label: 'SPES Applications',
      value: metrics.spes,
      note: 'Student employment',
      pill: `${share(metrics.spes)}% share`,
      accent: '#d97706',
      onClick: () => setPage('applicants'),
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 6v6l4 2" />
        </svg>
      ),
    },
  ]

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  const programBars = [
    { label: 'Job Referral & Placement', count: metrics.job || 0, color: 'linear-gradient(90deg, #059669, #10b981)' },
    { label: 'GIP — Government Internship', count: metrics.gip || 0, color: 'linear-gradient(90deg, #0284c7, #38bdf8)' },
    { label: 'SPES — Student Employment', count: metrics.spes || 0, color: 'linear-gradient(90deg, #d97706, #fbbf24)' },
  ]

  return (
    <div className="admin-dash">
      {/* Executive Header */}
      <div className="admin-dash-head">
        <div>
          <span className="admin-dash-eyebrow">PESO Agoo · Analytics Overview</span>
          <h2>Executive Dashboard</h2>
          <p>Real-time summary of registered applicants, program distribution, and recent submissions.</p>
        </div>
        <div className="admin-dash-head-actions">
          <span className="admin-dash-date">{todayLabel}</span>
          <button
            type="button"
            className="admin-dash-btn-neu"
            onClick={loadDashboard}
            disabled={loading}
            title="Refresh dashboard metrics"
          >
            <svg
              className={loading ? 'admin-spin' : ''}
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="admin-dash-btn-primary"
            onClick={() => setPage('reports')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <path d="M8 13h8M8 17h5" />
            </svg>
            Generate Report
          </button>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}

      {/* KPI Cards (Clickable) */}
      <div className="admin-kpi-grid">
        {kpiCards.map((card) => (
          <button
            type="button"
            className="admin-kpi-card"
            key={card.label}
            style={{ '--kpi-accent': card.accent }}
            onClick={card.onClick}
            title={`Open records for ${card.label}`}
          >
            <div>
              <h3 className="admin-kpi-label">{card.label}</h3>
              <div className="admin-kpi-value">{card.value}</div>
              <div className="admin-kpi-meta">
                <span className="admin-kpi-pill">{card.pill}</span>
                <span>{card.note}</span>
              </div>
            </div>
            <div className="admin-kpi-icon">{card.icon}</div>
          </button>
        ))}
      </div>

      {/* Analytics Row: Monthly Applicants Line Chart + Program Share */}
      <div className="admin-analytics-grid">
        <section className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <h3>Total Applicants per Month</h3>
              <small>Monthly intake trend across GIP, Job Placement, and SPES programs</small>
            </div>
            <div className="admin-chart-badges">
              <span className="admin-chart-stat">
                YTD Logged: <strong>{ytdCount}</strong>
              </span>
              <span className="admin-chart-stat">
                Peak: <strong>{peakMonth?.count > 0 ? `${peakMonth.month} (${peakMonth.count})` : '—'}</strong>
              </span>
            </div>
          </div>

          <div className="admin-linechart-wrap" aria-label="Line chart of total applicants per month">
            {hoveredMonth && (
              <div className="admin-chart-tooltip">
                {hoveredMonth.month}: <strong>{hoveredMonth.count}</strong> applicant{hoveredMonth.count === 1 ? '' : 's'}
                {ytdCount > 0 ? ` (${Math.round((hoveredMonth.count / ytdCount) * 100)}%)` : ''}
              </div>
            )}
            {(() => {
              const W = 720
              const H = 220
              const padL = 36
              const padR = 18
              const padT = 26
              const padB = 34
              const plotW = W - padL - padR
              const plotH = H - padT - padB
              const stepX = plotW / (monthlyData.length - 1)
              const ticks = 4

              const points = monthlyData.map((m, i) => {
                const x = padL + i * stepX
                const y = padT + plotH - (m.count / maxCount) * plotH
                const isPeak = m.count > 0 && m.count === peakMonth?.count
                return { ...m, x, y, isPeak }
              })

              const linePath = points
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ')

              const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`

              return (
                <svg className="admin-linechart-svg" viewBox={`0 0 ${W} ${H}`} role="img">
                  <defs>
                    <linearGradient id="pesoLineArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563eb" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {Array.from({ length: ticks + 1 }).map((_, idx) => {
                    const y = padT + (plotH / ticks) * idx
                    const val = Math.round(maxCount - (maxCount / ticks) * idx)
                    return (
                      <g key={idx}>
                        <line x1={padL} y1={y} x2={W - padR} y2={y} className="admin-linechart-grid" />
                        <text x={padL - 8} y={y + 4} className="admin-linechart-ylabel">
                          {val}
                        </text>
                      </g>
                    )
                  })}

                  <path d={areaPath} fill="url(#pesoLineArea)" />
                  <path d={linePath} className="admin-linechart-path" />

                  {points.map((p) => {
                    const isActive = hoveredMonth?.month === p.month
                    return (
                      <g
                        key={p.month}
                        onMouseEnter={() => setHoveredMonth(p)}
                        onMouseLeave={() => setHoveredMonth(null)}
                      >
                        {p.count > 0 && (
                          <text
                            x={p.x}
                            y={p.y - 12}
                            className={`admin-linechart-val ${p.isPeak ? 'peak' : ''}`}
                          >
                            {p.count}
                          </text>
                        )}
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isActive ? 7.5 : p.isPeak ? 5.8 : 4.5}
                          fill={p.isPeak ? '#059669' : '#2563eb'}
                          stroke="#ffffff"
                          strokeWidth="2.4"
                          className="admin-linechart-dot"
                        />
                        <text x={p.x} y={H - 10} className="admin-linechart-xlabel">
                          {p.month}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              )
            })()}
          </div>
        </section>

        <section className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <h3>Program Distribution</h3>
              <small>Click a program to view its applicant records</small>
            </div>
          </div>
          <div className="admin-dist-list">
            {programBars.map((p) => {
              const pct = share(p.count)
              return (
                <div
                  className="admin-dist-row"
                  key={p.label}
                  onClick={() => setPage('applicants')}
                  title={`View ${p.label} applicants`}
                >
                  <div className="admin-dist-top">
                    <strong>{p.label}</strong>
                    <span>
                      {p.count} ({pct}%)
                    </span>
                  </div>
                  <div className="admin-dist-bar">
                    <span style={{ width: `${pct}%`, background: p.color }} />
                  </div>
                </div>
              )
            })}
          </div>
          <div className="admin-dist-summary">
            <span>Total Program Submissions</span>
            <strong>{totalApps}</strong>
          </div>
        </section>
      </div>

      {/* Bottom Grid: Recent Submissions + System Activity Log */}
      <div className="admin-bottom-grid">
        <section className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <h3>
                Recent Application Submissions
                <span className="admin-count-badge">{filteredRows.length}</span>
              </h3>
              <small>Latest applicant records logged in the PESO Agoo system</small>
            </div>
            <div className="admin-table-tools">
              <select
  className="admin-search-input"
  value={programFilter}
  onChange={(e) => setProgramFilter(e.target.value)}
  aria-label="Filter recent application submissions by program"
>
  <option value="ALL">All Programs</option>
  <option value="GIP">GIP</option>
  <option value="JOB">JOB</option>
  <option value="SPES">SPES</option>
</select>
              <button
                type="button"
                className="admin-dash-btn-neu"
                onClick={() => setPage('applicants')}
              >
                View All Records
              </button>
            </div>
          </div>
          {filteredRows.length > 0 ? (
            <ApplicationsTable rows={filteredRows} />
          ) : (
            <p className="admin-empty-state">
              {programFilter !== 'ALL' ? `No recent ${programFilter} submissions yet.` : 'No recent submissions yet.'}
            </p>
          )}
        </section>

        <section className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <h3>
                System Activity Log
                <span className="admin-count-badge">{(data?.recentActivity || []).length}</span>
              </h3>
              <small>Recent administrative events</small>
            </div>
          </div>
          <div className="admin-activity-list">
            {(data?.recentActivity || []).length === 0 ? (
              <p className="admin-empty-state">No recent activity recorded yet.</p>
            ) : (
              (data?.recentActivity || []).map((item) => (
                <div className="admin-activity-item" key={item.id}>
                  <strong>{item.action}</strong>
                  <span>{item.description}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  )
}