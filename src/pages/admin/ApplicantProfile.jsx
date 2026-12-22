import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import FullSubmissionDetails from '../../components/common/FullSubmissionDetails'
export default function ApplicantProfile({ id, edit = false }) {
  const [applicant, setApplicant] = useState(null)
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  useEffect(() => {
    api.admin.applicant(id).then((data) => { setApplicant(data); setForm(data) }).catch(() => setError('Unable to load applicant profile.'))
  }, [id])
  if (!applicant) return <section className="panel form-panel">{error || 'Loading applicant profile...'}</section>
  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value })
  const save = async (e) => { e.preventDefault(); try { await api.admin.updateApplicant(id, form); window.open('/admin/applicants', '_self') } catch { setError('Unable to save applicant changes.') } }
  const initials = (applicant.full_name || 'A').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')
  if (edit) {
    const editGroups = [
      { key: 'personal', title: 'I. Personal Information', fields: [
        { name: 'first_name', label: 'First Name' },
        { name: 'middle_name', label: 'Middle Name' },
        { name: 'last_name', label: 'Last Name' },
        { name: 'suffix', label: 'Suffix' },
        { name: 'birth_date', label: 'Birth Date', type: 'date' },
        { name: 'gender', label: 'Gender', type: 'select', options: ['', 'Male', 'Female', 'Prefer not to say'] },
        { name: 'civil_status', label: 'Civil Status', type: 'select', options: ['', 'Single', 'Married', 'Widowed', 'Separated', 'Annulled'] },
      ]},
      { key: 'contact', title: 'II. Contact and Address', fields: [
        { name: 'contact_number', label: 'Contact Number' },
        { name: 'email', label: 'Email Address', type: 'email' },
        { name: 'barangay', label: 'Barangay' },
        { name: 'address', label: 'Complete Address', full: true },
      ]},
      { key: 'education', title: 'III. Education and Skills', fields: [
        { name: 'educational_attainment', label: 'Educational Attainment' },
        { name: 'course_or_major', label: 'Course / Major' },
        { name: 'skills', label: 'Skills', full: true },
      ]},
      { key: 'emergency', title: 'IV. Emergency Contact', fields: [
        { name: 'emergency_contact_name', label: 'Emergency Contact Name' },
        { name: 'emergency_contact_number', label: 'Emergency Contact Number' },
      ]},
    ]
    return (
      <section className="pro-profile">
        <div className="pro-profile-topbar">
          <button type="button" className="pro-back-btn" onClick={() => window.open('/admin/applicants', '_self')}>&larr; Back to Applicants</button>
        </div>
        <form className="form-sheet edit-form-sheet" onSubmit={save}>
          <div className="form-sheet-header">
            <div>
              <h4>Edit Applicant Record</h4>
              <p>{applicant.full_name} &bull; {applicant.applicant_code || 'APPLICANT'}</p>
            </div>
            <span className="form-sheet-badge">Editing Mode</span>
          </div>
          <div className="form-sheet-body">
            {editGroups.map((g) => (
              <fieldset className="form-sheet-section" key={g.key}>
                <legend>{g.title}</legend>
                <div className="form-sheet-grid">
                  {g.fields.map((f) => (
                    <div className={"form-sheet-field" + (f.full ? " edit-field-full" : "")} key={f.name}>
                      <label htmlFor={f.name}>{f.label}</label>
                      {f.type === 'select' ? (
                        <select id={f.name} name={f.name} className="edit-sheet-input" value={form[f.name] || ''} onChange={update}>
                          {f.options.map((opt) => (<option key={opt} value={opt}>{opt || '-- Select --'}</option>))}
                        </select>
                      ) : (
                        <input id={f.name} type={f.type || 'text'} name={f.name} className="edit-sheet-input" value={form[f.name] || ''} onChange={update} />
                      )}
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}
            {error && <div className="form-error">{error}</div>}
          </div>
          <div className="edit-sheet-footer">
            <button type="button" className="edit-btn-cancel" onClick={() => window.open('/admin/applicants', '_self')}>Cancel</button>
            <button type="submit" className="edit-btn-save">Save Changes</button>
          </div>
        </form>
      </section>
    )
  }
  return (
    <section className="pro-profile">
      <div className="pro-profile-topbar">
        <button type="button" className="pro-back-btn" onClick={() => window.open('/admin/applicants', '_self')}>&larr; Back to Applicants</button>
      </div>
      <div className="pro-hero-card" style={{background:'linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%)',color:'#ffffff'}}>
        <div className="pro-hero-left">
          {applicant.photo?.path ? <img src={applicant.photo.path} alt={applicant.full_name} className="pro-avatar-img" /> : <div className="pro-avatar" style={{color:'#ffffff'}}>{initials}</div>}
          <div className="pro-hero-info">
            <div className="pro-code-badge" style={{color:'#ffffff'}}>{applicant.applicant_code || 'APPLICANT'}</div>
            <h2 style={{color:'#ffffff'}}>{applicant.full_name}</h2>
            <div className="pro-meta-row" style={{color:'#e2e8f0'}}><span>{applicant.email || 'No email provided'}</span><span>&bull;</span><span>{applicant.contact_number || 'No contact number'}</span><span>&bull;</span><span>{applicant.present_barangay_name || applicant.barangay || 'Agom'}</span></div>
          </div>
        </div>
      </div>
      <div className="pro-section-card"><FullSubmissionDetails applicant={applicant} /></div>
      <div className="pro-section-card">
        <div className="pro-section-title"><h4>Application History</h4><span>{(applicant.applications || []).length} record(s)</span></div>
        <div className="table-wrap"><table><thead><tr><th>Application</th><th>Program</th><th>Purpose</th><th>Date</th><th>Status</th></tr></thead><tbody>
          {(applicant.applications || []).map((a) => (<tr key={a.id}><td><strong>{a.application_number}</strong></td><td><span className="pro-program-pill">{a.program?.code || 'N/A'}</span></td><td>{a.purpose_or_position || '-'}</td><td>{a.submission_date || '-'}</td><td><span className="pro-status-pill">{a.status || 'Pending'}</span></td></tr>))}
          {(!applicant.applications || applicant.applications.length === 0) && <tr><td colSpan="5" style={{textAlign:'center',color:'#64748b',padding:'18px'}}>No application history found.</td></tr>}
        </tbody></table></div>
      </div>
</section>
  )
}