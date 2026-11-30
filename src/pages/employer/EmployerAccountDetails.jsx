import { useEffect, useState } from 'react'
import { api } from '../../services/api'

export default function EmployerAccountDetails() {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.employer.profile()
      .then((result) => {
        if (active) setProfile(result?.profile || result)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load employer account details.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const retryLoadProfile = async () => {
    setLoading(true)
    setError('')
    try {
      const result = await api.employer.profile()
      setProfile(result?.profile || result)
    } catch (requestError) {
      setError(requestError.message || 'Unable to load employer account details.')
    } finally {
      setLoading(false)
    }
  }

  const contactName = profile?.contact_person_name || [
    profile?.contact_first_name,
    profile?.contact_middle_name,
    profile?.contact_last_name,
    profile?.contact_suffix,
  ].filter(Boolean).join(' ')
  const statusLabel = profile?.status
    ? profile.status.charAt(0).toUpperCase() + profile.status.slice(1)
    : 'Not available'

  return (
    <section className="employer-page-section">
      <div className="employer-page-heading">
        <div>
          <span className="employer-eyebrow">Employer workspace</span>
          <h2>Account details</h2>
          <p>Organization and primary contact information saved for your employer account.</p>
        </div>
      </div>
      {loading ? (
        <div className="employer-panel candidate-list-message" role="status">Loading account details…</div>
      ) : error ? (
        <div className="employer-panel candidate-list-message error" role="alert">
          <strong>Account details couldn’t be loaded</strong>
          <span>{error}</span>
          <button className="employer-outline-button" type="button" onClick={retryLoadProfile}>Retry</button>
        </div>
      ) : (
        <section className="employer-panel verification-documents">
          <div className="employer-panel-heading">
            <div>
              <span className="employer-eyebrow">Registered employer</span>
              <h3>{profile?.name || 'Employer account'}</h3>
            </div>
            <span className={`job-status ${profile?.status === 'approved' ? 'active' : 'review'}`}>
              {statusLabel}
            </span>
          </div>
          {[
            ['Organization / business name', profile?.name],
            ['Primary contact', contactName],
            ['Business email', profile?.email],
            ['Contact number', profile?.contact_number],
            ['Username', profile?.username],
            ['Account ID', profile?.id],
          ].map(([label, value]) => (
            <div className="verification-detail" key={label}>
              <span>{label}</span>
              <strong>{value || 'Not provided'}</strong>
            </div>
          ))}
          <p className="verification-note">For your security, password information is not displayed on this page.</p>
        </section>
      )}
    </section>
  )
}
