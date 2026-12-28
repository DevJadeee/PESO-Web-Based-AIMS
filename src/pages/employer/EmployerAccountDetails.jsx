import EmployerVerification from './EmployerVerification'
import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import './EmployerAccountDetails.css'

export default function EmployerAccountDetails() {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [savingSecurity, setSavingSecurity] = useState(false)
  const [securityMsg, setSecurityMsg] = useState({ type: '', text: '' })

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

  const handleUpdateSecurity = async (e) => {
    e.preventDefault(); setSecurityMsg({ type: '', text: '' });
    const em = newEmail.trim();
    if (!currentPassword) return setSecurityMsg({ type: 'error', text: 'Enter your current password to verify changes.' });
    if (!em && !newPassword) return setSecurityMsg({ type: 'error', text: 'Enter a new email or a new password.' });
    if (newPassword && newPassword.length < 8) return setSecurityMsg({ type: 'error', text: 'New password must be at least 8 characters.' });
    if (newPassword && newPassword !== confirmPassword) return setSecurityMsg({ type: 'error', text: 'Passwords do not match.' });
    try { setSavingSecurity(true);
      const r = await api.employer.updateSecurity({ currentPassword, newEmail: em || undefined, newPassword: newPassword || undefined });
      setSecurityMsg({ type: 'success', text: r?.message || 'Credentials updated.' });
      if (r?.user?.email) setProfile((pr) => (pr ? { ...pr, email: r.user.email } : pr));
      setNewEmail(''); setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (err) { setSecurityMsg({ type: 'error', text: err?.message || 'Failed to update credentials.' }); }
    finally { setSavingSecurity(false); }
  }

const contactName = profile?.contact_person_name || [
    profile?.contact_first_name,
    profile?.contact_middle_name,
    profile?.contact_last_name,
    profile?.contact_suffix,
  ].filter(Boolean).join(' ')

  const isApproved = profile?.status === 'approved'
  const statusLabel = profile?.status ? profile.status.charAt(0).toUpperCase() + profile.status.slice(1) : 'Not available'
  const initials = (profile?.name || 'EA').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
  const fields = [
    ['Organization / Business Name', profile?.name],
    ['Primary Contact Person', contactName],
    ['Business Email', profile?.email],
    ['Contact Number', profile?.contact_number],
    ['Username', profile?.username],
    ['Account ID', profile?.id],
  ]

  return (
    <section className="employer-page-section">
      <div className="employer-page-heading ead-page-heading">
        <div>
          <span className="employer-eyebrow">Employer workspace</span>
          <h2>Account details</h2>
          <p>Organization and primary contact information saved for your employer account.</p>
        </div>
      </div>
      <div className="ead-layout">
        <div>
          {loading ? (
            <div className="employer-panel candidate-list-message" role="status">Loading account details…</div>
          ) : error ? (
            <div className="employer-panel candidate-list-message error" role="alert">
              <strong>Account details could not be loaded</strong>
              <span>{error}</span>
              <button className="employer-outline-button" type="button" onClick={retryLoadProfile}>Retry</button>
            </div>
          ) : (
            <section className="ead-card">
              <div className="ead-hero">
                <div className="ead-hero-left">
                  <div className="ead-avatar" aria-hidden="true">{initials}</div>
                  <div className="ead-title-wrap">
                    <span className="ead-eyebrow">Registered employer</span>
                    <h3 className="ead-name">{profile?.name || 'Employer account'}</h3>
                    <p className="ead-sub">{profile?.email || 'No business email provided'}</p>
                  </div>
                </div>
                <span className={'ead-badge ' + (isApproved ? 'approved' : 'pending')}>{statusLabel}</span>
              </div>
              <div className="ead-body">
                <div className="ead-grid">
                  {fields.map(([label, value]) => (
                    <div className="ead-field" key={label}>
                      <span className="ead-label">{label}</span>
                      <span className={'ead-value ' + (value ? '' : 'muted')}>{value || 'Not provided'}</span>
                    </div>
                  ))}
                </div>
                <div className="ead-footer">
                  <span aria-hidden="true">🔒</span>
                  <span>For your security, password information is not displayed on this page.</span>
                </div>
              </div>
            </section>
          )}

        </div>
        <div className="ead-side">
          <EmployerVerification isApproved={isApproved} employerProfile={profile} />
        </div>
      </div>
    </section>
  )
}
