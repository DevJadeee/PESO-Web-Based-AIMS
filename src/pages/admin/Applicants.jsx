import ApplicantActions from './ApplicantActions';
import { useEffect, useState } from 'react'
import { api } from '../../services/api'

export default function Applicants() {
  const [filters, setFilters] = useState({ search: '', program: '', education: '' })
  const [data, setData] = useState({ data: [], total: 0 })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const load = () =>
    api
      .applicants(filters)
      .then(setData)
      .catch(() => setError('Unable to connect to the PESO server.'))
  const refresh = () => { const e = { search: '', program: '', education: '' }; setFilters(e); setLoading(true); setError(''); api.applicants(e).then(setData).catch(() => setError('Unable to connect to the PESO server.')).finally(() => setLoading(false)); }
  useEffect(() => {
    load()
  }, [])
  const update = (event) => setFilters({ ...filters, [event.target.name]: event.target.value })
  const remove = async (id) => {
    if (!window.confirm('Permanently delete this applicant record?')) return
    try {
      await api.admin.deleteApplicant(id)
      load()
    } catch {
      setError('Unable to delete applicant record.')
    }
  }
  return (
    <section className="panel full-panel">
      <div className="panel-header">
        <h3>Master Applicant Information Records</h3>
        <button
          className="btn primary"
          onClick={() => window.open('/applicant/account', '_blank')}
        >
          Create Applicant Account
        </button>
      </div>
      <div className="filters modern-filters">
        <div className="filter-intro">
          <strong>Find applicants</strong>
          <span>Search and narrow the records below</span>
        </div>
        <label className="filter-control filter-search-control">
          <span>Search</span>
          <input
            name="search"
            value={filters.search}
            onChange={update}
            placeholder="Name, code, contact, barangay"
          />
        </label>
        <label className="filter-control">
          <span>Program</span>
          <select name="program" value={filters.program} onChange={update}>
            <option value="">All programs</option>
            <option>GIP</option>
            <option>JOB</option>
            <option>SPES</option>
          </select>
        </label>
        <label className="filter-control">
          <span>Education</span>
          <select name="education" value={filters.education} onChange={update}>
            <option value="">All education</option>
            <option>High School</option>
            <option>College Undergraduate</option>
            <option>College Graduate</option>
            <option>Vocational</option>
          </select>
        </label>
        <button type="button" className="btn secondary filter-submit" onClick={refresh} disabled={loading} title="Refresh applicant records" style={{display:"inline-flex",alignItems:"center",justifyContent:"center"}}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{marginRight:"6px",verticalAlign:"-2px"}}><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>{loading ? "Refreshing..." : "Refresh"}</button>
        <button className="btn primary filter-submit" onClick={() => load()}>
          Apply filters
        </button>
      </div>
      {error && <div className="form-error">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Applicant Code</th>
              <th>Full Name</th>
              <th>Contact & Email</th> <th>Complete Address</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.data.map((applicant) => (
              <tr key={applicant.id}>
                <td><strong>{applicant.applicant_code || '-'}</strong></td>
                <td><strong>{applicant.full_name}</strong></td>
                <td>
                  <div>{applicant.contact_number || '-'}</div>
                  <div style={{fontSize:'0.8rem',color:'#64748b'}}>{applicant.email || '-'}</div>
                </td>
                <td>{[applicant.address, applicant.present_barangay_name || applicant.barangay].filter(Boolean).join(', ') || '-'}</td>
                <td><ApplicantActions applicant={applicant} onRemove={remove} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pagination">
        <span>
          Showing {data.data.length} of {data.total} records
        </span>
        <span>Pagination is available through the API response.</span>
      </div>
    </section>
  )
}
