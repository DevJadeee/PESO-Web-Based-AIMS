import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import '../admin/Settings.css'

const EyeOpen = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>)
const EyeClosed = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>)

export default function EmployerSettings() {
  const [securityForm, setSecurityForm] = useState({ currentEmail: '', newEmail: '', currentPassword: '', newPassword: '', confirmPassword: '' })
  const [showPasswords, setShowPasswords] = useState({ current: false, next: false, confirm: false })
  const [savingSecurity, setSavingSecurity] = useState(false)
  const [securityMsg, setSecurityMsg] = useState({ type: '', text: '' })

  useEffect(() => {
    let active = true
    let cached = ''; try { const u = JSON.parse(localStorage.getItem('user') || localStorage.getItem('authUser') || localStorage.getItem('peso_user') || '{}'); cached = u?.email || ''; } catch {} if (cached) setSecurityForm((p) => ({ ...p, currentEmail: cached })); api.employer.profile().then((res) => { const email = res?.email || res?.employer?.email || res?.user?.email || res?.data?.email || res?.profile?.email || cached || ''; if (active && email) setSecurityForm((p) => ({ ...p, currentEmail: email })); }).catch(() => {})
    return () => { active = false }
  }, [])

  function handleSecurityChange(e) {
    const { name, value } = e.target
    setSecurityForm((p) => ({ ...p, [name]: value }))
  }
  function togglePw(e, key) {
    e.preventDefault()
    setShowPasswords((p) => ({ ...p, [key]: !p[key] }))
  }
  async function handleSaveSecurity(e) {
    e.preventDefault()
    setSecurityMsg({ type: '', text: '' })
    
    
    if (securityForm.newPassword && securityForm.newPassword.length < 8) return setSecurityMsg({ type: 'error', text: 'New password must be at least 8 characters.' })
    if (securityForm.newPassword !== securityForm.confirmPassword) return setSecurityMsg({ type: 'error', text: 'New password and confirmation do not match.' })
    setSavingSecurity(true)
    try {
      const json = await api.employer.updateSecurity({
        currentEmail: securityForm.currentEmail,
        currentPassword: securityForm.currentPassword,
        newEmail: securityForm.newEmail.trim(),
        newPassword: securityForm.newPassword,
      })
      setSecurityMsg({ type: 'success', text: json?.message || 'Credentials updated and synced to Supabase.' })
      setSecurityForm((p) => ({ currentEmail: json?.user?.email || p.currentEmail, newEmail: '', currentPassword: '', newPassword: '', confirmPassword: '' }))
    } catch (err) {
      setSecurityMsg({ type: 'error', text: err?.message || 'Failed to update credentials.' })
    } finally {
      setSavingSecurity(false)
    }
  }

  return (
    <section className="pro-settings">
      <div className="pro-card">
        <div className="pro-card-header">
          <div className="pro-sec-head">
            <div className="pro-sec-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <div>
              <h3>Security &amp; Login Credentials</h3>
              <p>Manage your employer email address and account password.</p>
            </div>
          </div>
        </div>
        <form onSubmit={handleSaveSecurity}>
          <div className="pro-card-body pro-sec-body">
            {securityMsg.text && <div className={`pro-alert ${securityMsg.type}`}>{securityMsg.text}</div>}
            <div className="pro-sec-group">
              <div className="pro-sec-group-head"><h4>Login Email</h4><p>Used for employer sign-in and system alerts.</p></div>
              <div className="pro-form-grid">
                <div className="pro-field"><label>Current Email</label><input type="email" name="currentEmail" value={securityForm.currentEmail} readOnly /></div>
                <div className="pro-field"><label>New Email <span className="pro-opt">Optional</span></label><input type="email" name="newEmail" placeholder="Leave blank to keep current" value={securityForm.newEmail} onChange={handleSecurityChange} /></div>
              </div>
            </div>
            <div className="pro-sec-group">
              <div className="pro-sec-group-head"><h4>Password</h4><p>Verify your current password before setting a new one.</p></div>
              <div className="pro-form-grid">
                <div className="pro-field full"><label>Current Password</label><div className="pro-pw-wrap"><input type={showPasswords.current ? 'text' : 'password'} name="currentPassword" placeholder="Enter current password" value={securityForm.currentPassword} onChange={handleSecurityChange} /><button type="button" className="pro-eye-btn" onClick={(e) => togglePw(e, 'current')}>{showPasswords.current ? <EyeClosed /> : <EyeOpen />}</button></div></div>
                <div className="pro-field"><label>New Password <span className="pro-opt">Optional</span></label><div className="pro-pw-wrap"><input type={showPasswords.next ? 'text' : 'password'} name="newPassword" placeholder="Min. 8 characters" value={securityForm.newPassword} onChange={handleSecurityChange} /><button type="button" className="pro-eye-btn" onClick={(e) => togglePw(e, 'next')}>{showPasswords.next ? <EyeClosed /> : <EyeOpen />}</button></div></div>
                <div className="pro-field"><label>Confirm New Password</label><div className="pro-pw-wrap"><input type={showPasswords.confirm ? 'text' : 'password'} name="confirmPassword" placeholder="Re-enter new password" value={securityForm.confirmPassword} onChange={handleSecurityChange} /><button type="button" className="pro-eye-btn" onClick={(e) => togglePw(e, 'confirm')}>{showPasswords.confirm ? <EyeClosed /> : <EyeOpen />}</button></div></div>
              </div>
            </div>
          </div>
          <div className="pro-card-footer"><button type="submit" className="pro-btn-primary" disabled={savingSecurity}>{savingSecurity ? 'Updating...' : 'Update Credentials'}</button></div>
        </form>
      </div>
    </section>
  )
}