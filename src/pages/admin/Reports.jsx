import { useEffect, useState } from 'react'
import { api, SERVER_WEB_URL } from '../../services/api'
import DatePicker from '../../components/common/DatePicker'
import './Reports.css'
import { exportActiveReportToSheet } from './exportToSheets'
import { PesFormA, PesFormB, PesFormC, PesFormD } from './PesoForms'

const statuses = ['Approved', 'Pending', 'Under Review', 'Completed', 'Rejected']

function MetricCard({ title, value, note, tone = '' }) {
  return (
    <div className={`stat-card ${tone}`}>
      <div className="stat-info">
        <h3>{title}</h3>
        <div className="metric-value">{value ?? 0}</div>
        <p>{note}</p>
      </div>
      <div className="stat-icon">▤</div>
    </div>
  )
}

function formatDate(value) {
  if (!value) return 'N/A'
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  })
}

export default function Reports() {
  const [filters, setFilters] = useState({ date_from: '', date_to: '', program_id: '', status: '' })
  const [data, setData] = useState({
    dateFrom: '',
    dateTo: '',
    metrics: {},
    applications: [],
    programs: [],
  })
  const [error, setError] = useState('')
  const [activeForm, setActiveForm] = useState('summary')
  const load = async () => {
    setError('')
    try {
      setData(await api.admin.reports(filters))
    } catch {
      setError('Unable to connect to the PESO server.')
    }
  }
  useEffect(() => {
    load()
  }, [])
  const update = (event) => setFilters({ ...filters, [event.target.name]: event.target.value })
  const reset = () => {
    setFilters({ date_from: '', date_to: '', program_id: '', status: '' })
    setTimeout(load, 0)
  }
  const printUrl = `${SERVER_WEB_URL}/admin/reports/print?${new URLSearchParams(filters)}`
  const previewUrl = `${SERVER_WEB_URL}/admin/reports/preview?${new URLSearchParams(filters)}`
  const pdfUrl = `${SERVER_WEB_URL}/admin/reports/pdf?${new URLSearchParams(filters)}`
  return (
    <>
      <section className="panel report-filter-card">
        <div className="panel-header">
          <h3>
            <span className="report-icon">☷</span>Report Filter Options
          </h3>
        </div>
        <div className="report-filter-form" style={{ display: "flex", flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: "12px", flexWrap: "nowrap", width: "100%" }}>
          <DatePicker name="date_from" label="Date From" value={filters.date_from} onChange={update} compact />
          <DatePicker name="date_to" label="Date To" value={filters.date_to} onChange={update} compact />
          <div className="report-header-actions" style={{ display: "flex", gap: "8px", flexShrink: 0, whiteSpace: "nowrap" }}>
            <button className="btn secondary" onClick={reset}>
              Reset Filters
            </button>
            <button className="btn primary" onClick={load}>
              ⌕ Generate Report
            </button>
          </div>
        </div>
      </section>
      {error && <div className="form-error">{error}</div>}
      
      <div className="peso-form-tabs"><button className={"peso-tab "+(activeForm==="summary"?"active":"")} onClick={()=>setActiveForm("summary")}>Summary Report</button><button className={"peso-tab "+(activeForm==="A"?"active":"")} onClick={()=>setActiveForm("A")}>PES Form A (Referrals)</button><button className={"peso-tab "+(activeForm==="B"?"active":"")} onClick={()=>setActiveForm("B")}>PES Form B (Placement)</button><button className={"peso-tab "+(activeForm==="C"?"active":"")} onClick={()=>setActiveForm("C")}>PES Form C (Registration)</button><button className={"peso-tab "+(activeForm==="D"?"active":"")} onClick={()=>setActiveForm("D")}>PES Form D (Employers)</button><div style={{marginLeft:'auto',display:'flex',gap:'8px'}}><button className="btn secondary" title="Export to Excel (.xlsx)" aria-label="Export to Excel (.xlsx)" style={{padding:"5px 10px",fontSize:"12.5px",lineHeight:1.2,display:"inline-flex",alignItems:"center",gap:"5px"}} onClick={()=>exportActiveReportToSheet(activeForm,data.applications,data.dateFrom)}>📊 Export</button>{activeForm!=='summary'&&<button className="btn primary" title={"Print Form "+activeForm} aria-label={"Print Form "+activeForm} style={{padding:"5px 10px",fontSize:"12.5px",lineHeight:1.2,display:"inline-flex",alignItems:"center",gap:"5px"}} onClick={()=>window.print()}>⎙ Print</button>}</div></div>{activeForm==="A"&&<PesFormA applications={data.applications} dateFrom={data.dateFrom}/>}{activeForm==="B"&&<PesFormB applications={data.applications} dateFrom={data.dateFrom}/>}{activeForm==="C"&&<PesFormC applications={data.applications} dateFrom={data.dateFrom}/>}{activeForm==="D"&&<PesFormD applications={data.applications} dateFrom={data.dateFrom}/>}{activeForm==="summary"&&<section className="panel report-details">
        <div className="panel-header">
          <h3>
            <span className="report-icon">▦</span>Report Details Summary Data
          </h3>
          <span className="report-period">
            Period: {formatDate(data.dateFrom)} - {formatDate(data.dateTo)}
          </span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>App Number</th>
                <th>Submission Date</th>
                <th>Applicant Name</th>
                <th>Barangay</th>
                <th>Program</th>
                <th>Purpose / Position</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.applications.length ? (
                data.applications.map((application, index) => (
                  <tr key={application.id}>
                    <td>{index + 1}</td>
                    <td>
                      <strong className="link-text">{application.application_number}</strong>
                    </td>
                    <td>{formatDate(application.submission_date)}</td>
                    <td>
                      <strong>{application.applicant?.full_name || 'N/A'}</strong>
                    </td>
                    <td>
                      {application.applicant?.barangay ||
                        application.applicant?.present_barangay_name ||
                        'Agoo'}
                    </td>
                    <td>
                      <span className={`program-pill ${application.program?.code?.toLowerCase()}`}>
                        {application.program?.code}
                      </span>
                    </td>
                    <td>{application.purpose_or_position}</td>
                    <td>
                      <span
                        className={`badge ${application.status?.toLowerCase().replace(' ', '-')}`}
                      >
                        {application.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="empty-report">
                    No applications match the selected report criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>}
    </>
  )
}
