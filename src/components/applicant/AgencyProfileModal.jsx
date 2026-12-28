import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import './AgencyProfileModal.css'

export default function AgencyProfileModal({ email, name, onClose, onSelectJob }) {
  const [data, setData] = useState({ profile: null, jobs: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let a = true
    setLoading(true)
    api.employer
      .publicProfile({ email: email || '', name: name || '' })
      .then((r) => {
        if (a) {
          setData({
            profile: r?.profile || null,
            jobs: Array.isArray(r?.jobs) ? r.jobs : [],
          })
        }
      })
      .catch(() => {
        if (a) {
          setData({ profile: { name: name || 'Agency', email: email || '' }, jobs: [] })
        }
      })
      .finally(() => {
        if (a) setLoading(false)
      })
    return () => {
      a = false
    }
  }, [email, name])

  const prof = data.profile || { name: name || 'Agency', email: email || '' }
  const ini = (prof.name || 'A').trim().charAt(0).toUpperCase()
  const perks = String(prof.benefits || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const val = (v) => (v ? v : 'Not provided')

  return createPortal(
    <div className="agency-modal-backdrop" onClick={onClose}>
      <div className="agency-modal" onClick={(e) => e.stopPropagation()}>
        <div className="agency-modal-cover">
          {prof.cover_image ? <img src={prof.cover_image} alt="Company banner" /> : null}
          <button type="button" className="agency-modal-close" onClick={onClose}>
            x
          </button>
        </div>

        <div className="agency-modal-body">
          <div className="agency-modal-brand">
            <div className="agency-modal-logo">
              {prof.logo ? <img src={prof.logo} alt="Company logo" /> : ini}
            </div>
            <div className="agency-modal-title">
              <h3>{prof.name || name || 'Agency'}</h3>
              {prof.tagline ? <p className="agency-modal-tagline">{prof.tagline}</p> : null}
            </div>
          </div>

          {loading ? (
            <p>Loading company profile...</p>
          ) : (
            <>
              <div className="agency-modal-sec">
                <h4>Company Overview</h4>
                <div className="agency-modal-meta">
                  <div className="agency-meta-item">
                    <strong>Company / Agency Name</strong>
                    {val(prof.name)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Tagline / Headline</strong>
                    {val(prof.tagline)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Industry / Sector</strong>
                    {val(prof.industry)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Organization Type</strong>
                    {val(prof.company_type)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Company Size</strong>
                    {val(prof.company_size)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Year Founded</strong>
                    {val(prof.founded_year)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Registration / Accreditation No.</strong>
                    {val(prof.registration_no)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Office Hours</strong>
                    {val(prof.office_hours)}
                  </div>
                </div>
              </div>

              <div className="agency-modal-sec">
                <h4>Contact &amp; Location</h4>
                <div className="agency-modal-meta">
                  <div className="agency-meta-item">
                    <strong>Public Email</strong>
                    {val(prof.email)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Website</strong>
                    {val(prof.website)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Primary Contact Number</strong>
                    {val(prof.contact)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Alternate Phone / Landline</strong>
                    {val(prof.alt_contact)}
                  </div>
                  <div className="agency-meta-item">
                    <strong>Full Office Address</strong>
                    {val(prof.address)}
                  </div>
                </div>
              </div>

              <div className="agency-modal-sec">
                <h4>About, Mission &amp; Benefits</h4>
                <p className="agency-modal-desc">
                  {prof.description || 'No company description added yet.'}
                </p>
                <div className="agency-mv-grid">
                  <div className="agency-mv-box">
                    <strong>Mission</strong>
                    <p>{prof.mission || 'Not provided'}</p>
                  </div>
                  <div className="agency-mv-box">
                    <strong>Vision</strong>
                    <p>{prof.vision || 'Not provided'}</p>
                  </div>
                </div>
                {perks.length > 0 ? (
                  <div className="agency-modal-pills" style={{ marginTop: 12 }}>
                    {perks.map((pk, i) => (
                      <span className="agency-pill perk" key={i}>
                        {pk}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: '#64748b', fontSize: '0.88rem', marginTop: 10 }}>
                    Benefits: Not provided
                  </p>
                )}
              </div>

              <div className="agency-modal-sec">
                <h4>Active Job Posts ({data.jobs.length})</h4>
                <div className="agency-jobs-scroll">
                  {data.jobs.length === 0 ? (
                    <p style={{ color: '#64748b' }}>No active job posts found.</p>
                  ) : (
                    data.jobs.map((jb, idx) => (
                      <button
                        type="button"
                        className="agency-job-item agency-job-btn"
                        key={jb.id || idx}
                        onClick={() => {
                          if (onSelectJob) {
                            onClose()
                            onSelectJob(jb)
                          }
                        }}
                      >
                        <div>
                          <strong>{jb.title}</strong>
                          <span>{[jb.location, jb.type, jb.salary].filter(Boolean).join(' - ')}</span>
                        </div>
                        <span className="agency-job-arrow">View →</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}