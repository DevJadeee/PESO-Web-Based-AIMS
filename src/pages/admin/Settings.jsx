import { useEffect, useState } from 'react'
import './Settings.css'

const EyeOpen = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

const ViewIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

const EditIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>

)

const TrashIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
)

const EyeClosed = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
)

function authHeaders(extra={}){const h={...extra};try{const t=localStorage.getItem("token")||localStorage.getItem("authToken")||"";if(t&&!h.Authorization)h.Authorization="Bearer "+t}catch{}return h}
export default function Settings() {
  const [data, setData] = useState({ programs: [], users: [], logs: [] })
  const [tab, setTab] = useState('profile')
  const [pesoProfile, setPesoProfile] = useState({ name: 'PESO Agoo', address: 'Agoo, La Union', email: 'pesoagoosystem@gmail.com', phone: '', hours: 'Mon-Fri, 8:00 AM - 5:00 PM', logo: '' })
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' })
    // LOAD_PESO_PROFILE
  useEffect(() => {
    fetch('/api/admin/settings', { cache: 'no-store', credentials: 'include' })
      .then(r => r.json())
      .then(d => {
        const o = d?.settings?.office || d?.office
        if (o) setPesoProfile(prev => ({ ...prev, ...o }))
      })
      .catch(() => {})
  }, [])

  function handleLogoChange(e){const f=e.target.files&&e.target.files[0];if(!f)return;if(f.size>1500000){setProfileMsg({type:'error',text:'Logo must be 1.5 MB or smaller.'});return}const r=new FileReader();r.onload=()=>setPesoProfile(prev=>({...prev,logo:String(r.result||'')}));r.readAsDataURL(f)}
  async function savePesoProfile() {
    setProfileMsg({ type: '', text: '' })
    try {
      const r = await fetch('/api/admin/settings/general', { method: 'PATCH', credentials: 'include', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ office: pesoProfile }) })
      if (!r.ok) throw new Error('Failed to save PESO profile (' + r.status + ')')
      setProfileMsg({ type: 'success', text: 'PESO profile updated.' })
    } catch (e) {
      setProfileMsg({ type: 'error', text: e.message || 'Save failed.' })
    }
  }

  const [showUser, setShowUser] = useState(false)
  const [viewUser, setViewUser] = useState(null)
  const [editUser, setEditUser] = useState(null)
  const [accountFilter, setAccountFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const [securityMsg, setSecurityMsg] = useState({ type: '', text: '' })
  const [savingSecurity, setSavingSecurity] = useState(false)
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  })
  const [securityForm, setSecurityForm] = useState({
    currentEmail: '',
    newEmail: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [user, setUser] = useState({
    name: '',
    email: '',
    role: 'staff',
    password: '',
    status: 'Active',
  })

  async function loadSettings() {
    try {
      const res = await fetch('/api/admin/settings',{cache:'no-store',credentials:'include',headers:authHeaders()})
      if (!res.ok) return
      const json = await res.json()
      setData({
        programs: json.programs || [],
        users: json.users || [],
        logs: json.logs || [],
      })
      const admin = (json.users || []).find((u) => ['super_admin', 'admin'].includes(u.role))
      if (admin) {
        setSecurityForm((prev) => ({
          ...prev,
          currentEmail: prev.currentEmail || admin.email || '',
        }))
      }
    } catch (err) {
      console.error('Failed to load settings:', err)
    }
  }

  useEffect(() => {
    loadSettings()
  }, [])

  function handleSecurityChange(e) {
    const { name, value } = e.target
    setSecurityForm((prev) => ({ ...prev, [name]: value }))
  }

  function togglePw(e, key) {
    e.preventDefault()
    e.stopPropagation()
    setShowPasswords((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  async function handleSaveSecurity(e) {
    e.preventDefault()
    setSecurityMsg({ type: '', text: '' })
    if (securityForm.newPassword && securityForm.newPassword.length < 8) {
      return setSecurityMsg({ type: 'error', text: 'New password must be at least 8 characters.' })
    }
    if (securityForm.newPassword !== securityForm.confirmPassword) {
      return setSecurityMsg({ type: 'error', text: 'New password and confirmation do not match.' })
    }
    setSavingSecurity(true)
    try {
      const res = await fetch('/api/admin/settings/security', {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          currentEmail: securityForm.currentEmail,
          currentPassword: securityForm.currentPassword,
          newEmail: securityForm.newEmail,
          newPassword: securityForm.newPassword,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setSecurityMsg({ type: 'error', text: json.error || 'Failed to update credentials.' })
      } else {
        setSecurityMsg({ type: 'success', text: 'Credentials updated and synced to Supabase.' })
        setSecurityForm((prev) => ({
          currentEmail: json.user?.email || prev.currentEmail,
          newEmail: '',
          currentPassword: '',
          newPassword: '',
          confirmPassword: '',
        }))
        loadSettings()
      }
    } catch {
      setSecurityMsg({ type: 'error', text: 'Network error while updating credentials.' })
    } finally {
      setSavingSecurity(false)
    }
  }

    async function handleUpdateUser(e) {
    e.preventDefault()
    setMessage('')
    try {
      const res = await fetch('/api/admin/settings/users/' + encodeURIComponent(editUser.id || editUser.email), {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(editUser),
      })
      if (!res.ok) return setMessage('Could not update account.')
      setEditUser(null)
      setMessage('Account updated.')
      loadSettings()
    } catch {
      setMessage('Network error updating account.')
    }
  }

  async function handleDeleteUser(u) {
    if (!window.confirm('Delete account ' + (u.email || u.name) + '?')) return
    setMessage('')
    try {
      const res = await fetch('/api/admin/settings/users/' + encodeURIComponent(u.id || u.email), {
        method: 'DELETE',
      })
      if (!res.ok) return setMessage('Could not delete account.')
      setMessage('Account deleted.')
      loadSettings()
    } catch {
      setMessage('Network error deleting account.')
    }
  }

  async function handleAddUser(e) {
    e.preventDefault()
    setMessage('')
    try {
      const res = await fetch('/api/admin/settings/users', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(user),
      })
      if (!res.ok) return setMessage('Could not create user.')
      setShowUser(false)
      setUser({ name: '', email: '', role: 'staff', password: '', status: 'Active' })
      setMessage('Account created.')
      loadSettings()
    } catch {
      setMessage('Network error creating user.')
    }
  }

  const filteredUsers = (data.users || []).filter((u) => {
    const matchRole = accountFilter === 'all' || u.role === accountFilter
    const q = search.trim().toLowerCase()
    const matchQ =
      !q ||
      String(u.name || '').toLowerCase().includes(q) ||
      String(u.email || '').toLowerCase().includes(q)
    return matchRole && matchQ
  })

  return (
    <div className="pro-settings-layout" style={{ display: "block", maxWidth: "760px", margin: "0 auto" }}>

      <main className="pro-settings-content">
        {message && <div className="pro-alert success">{message}</div>}

        {tab === 'profile' && (
                  <>
        <style>{`
  .pro-settings-layout {
    display: block !important;
    max-width: 810px;
    margin: 0 auto;
    padding: 12px 16px 48px;
  }
  .pro-peso-profile-card, .pro-security-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 16px !important;
    padding: 28px 32px !important;
    box-shadow: 0 1px 3px rgba(15,23,42,0.04), 0 8px 24px rgba(15,23,42,0.04) !important;
    margin-bottom: 24px !important;
  }
  .pro-peso-profile-card .pro-card-header,
  .pro-security-card .pro-card-header {
    padding-bottom: 16px;
    margin-bottom: 20px;
    border-bottom: 1px solid #f1f5f9;
  }
  .pro-peso-profile-card h3, .pro-security-card h3 {
    font-size: 1.15rem;
    font-weight: 700;
    color: #0f172a;
    margin: 0 0 4px;
    letter-spacing: -0.01em;
  }
  .pro-peso-profile-card .pro-card-header p,
  .pro-security-card .pro-card-header p {
    font-size: 0.875rem;
    color: #64748b;
    margin: 0;
  }
  .pro-peso-profile-card label,
  .pro-security-card label {
    font-size: 0.82em;
    font-weight: 600;
    color: #334155;
  }
  .pro-peso-profile-card input,
  .pro-security-card input {
    width: 100%;
    box-sizing: border-box;
    padding: 10px 14px;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    font-size: 0.92rem;
    color: #0f172a;
    background: #f8fafc;
    transition: border-color 0.15s ease, box-shack 0.15s ease, background 0.15s ease;
  }
  .pro-peso-profile-card input:focus,
  .pro-security-card input:focus {
    outline: none;
    background: #ffffff;
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37,99,235,0.14);
  }
  .pro-peso-profile-card .btn.primary,
  .pro-security-card .btn.primary {
    padding: 10px 22px;
    border-radius: 10px;
    font-weight: 600;
    font-size: 0.9rem;
    background: #1d4ed8;
    color: #ffffff;
    border: none;
    cursor: pointer;
    transition: background 0.15s ease, transform 0.1s ease;
  }
  .pro-peso-profile-card .btn.primary:hover,
  .pro-security-card .btn.primary:hover {
    background: #1e40af;
  }
  .pro-peso-profile-card .pro-card-footer,
  .pro-security-card .pro-card-footer {
    margin-tor: 22px;
    padding-top: 16px;
    border-tor: 1px solid #f1f5f9;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
  }
`}</style>
        <section className="pro-card pro-peso-profile-card" style={{ width: '100%', padding: '28px', borderRadius: '14px', boxShadow: '0 4px 20px rgba(0,0,0,0.06)', marginBottom: '24px' }}>
          <div className="pro-card-header" style={{marginBottom:"18px"}}><div className="pro-sec-head"><div className="pro-sec-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg></div><div><h3>PESO Profile</h3><p>Edit official office details and contact information.</p></div></div></div>
          {profileMsg.text && <p style={{ color: profileMsg.type === 'error' ? '#dc2626' : '#16a34a', fontWeight: 600, marginBottom: '12px' }}>{profileMsg.text}</p>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '16px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>Office Name<input value={pesoProfile.name} onChange={e => setPesoProfile({ ...pesoProfile, name: e.target.value })} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>Official Email<input type="email" value={pesoProfile.email} onChange={e => setPesoProfile({ ...pesoProfile, email: e.target.value })} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>Contact Number<input value={pesoProfile.phone} onChange={e => setPesoProfile({ ...pesoProfile, phone: e.target.value })} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>Office Hours<input value={pesoProfile.hours} onChange={e => setPesoProfile({ ...pesoProfile, hours: e.target.value })} /></label>
            <label style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: '6px' }}>Address<input value={pesoProfile.address} onChange={e => setPesoProfile({ ...pesoProfile, address: e.target.value })} /></label>
          </div>
          <div className="pro-card-footer" style={{ marginTop: '18px', display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn primary" onClick={savePesoProfile}>Save PESO Profile</button>
          </div>
        </section>
        <section className="pro-card pro-security-card" style={{ width: "100%", padding: "28px", borderRadius: "14px", boxShadow: "0 4px 20px rgba(0,0,0,0.06)" }}>
            <div className="pro-card-header">
              <div className="pro-sec-head">
                <div className="pro-sec-icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                </div>
                <div>
                  <h3>Security &amp; Login Credentials</h3>
                  <p>Manage the administrator email address and account password.</p>
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveSecurity}>
              <div className="pro-card-body pro-sec-body">
                {securityMsg.text && (
                  <div className={`pro-alert ${securityMsg.type}`}>{securityMsg.text}</div>
                )}

                <div className="pro-sec-group">
                  <div className="pro-sec-group-head">
                    <h4>Login Email</h4>
                    <p>Used for admin sign-in and system alerts.</p>
                  </div>
                  <div className="pro-form-grid">
                    <div className="pro-field">
                      <label>Current Email</label>
                      <input
                        type="email"
                        name="currentEmail"
                        placeholder="pesoagoosystem@gmail.com"
                        value={securityForm.currentEmail}
                        onChange={handleSecurityChange}
                      />
                    </div>
                    <div className="pro-field">
                      <label>New Email <span className="pro-opt">Optional</span></label>
                      <input
                        type="email"
                        name="newEmail"
                        placeholder="Leave blank to keep current"
                        value={securityForm.newEmail}
                        onChange={handleSecurityChange}
                      />
                    </div>
                  </div>
                </div>

                <div className="pro-sec-group">
                  <div className="pro-sec-group-head">
                    <h4>Password</h4>
                    <p>Verify your current password before setting a new one.</p>
                  </div>
                  <div className="pro-form-grid">
                    <div className="pro-field full">
                      <label>Current Password</label>
                      <div className="pro-pw-wrap">
                        <input
                          type={showPasswords.current ? 'text' : 'password'}
                          name="currentPassword"
                          placeholder="Enter current password"
                          value={securityForm.currentPassword}
                          onChange={handleSecurityChange}
                        />
                        <button
                          type="button"
                          className="pro-eye-btn"
                          onClick={(e) => togglePw(e, 'current')}
                          aria-label="Toggle current password visibility"
                        >
                          {showPasswords.current ? <EyeClosed /> : <EyeOpen />}
                        </button>
                      </div>
                    </div>
                    <div className="pro-field">
                      <label>New Password <span className="pro-opt">Optional</span></label>
                      <div className="pro-pw-wrap">
                        <input
                          type={showPasswords.next ? 'text' : 'password'}
                          name="newPassword"
                          placeholder="Min. 8 characters"
                          value={securityForm.newPassword}
                          onChange={handleSecurityChange}
                        />
                        <button
                          type="button"
                          className="pro-eye-btn"
                          onClick={(e) => togglePw(e, 'next')}
                          aria-label="Toggle new password visibility"
                        >
                          {showPasswords.next ? <EyeClosed /> : <EyeOpen />}
                        </button>
                      </div>
                    </div>
                    <div className="pro-field">
                      <label>Confirm New Password</label>
                      <div className="pro-pw-wrap">
                        <input
                          type={showPasswords.confirm ? 'text' : 'password'}
                          name="confirmPassword"
                          placeholder="Re-enter new password"
                          value={securityForm.confirmPassword}
                          onChange={handleSecurityChange}
                        />
                        <button
                          type="button"
                          className="pro-eye-btn"
                          onClick={(e) => togglePw(e, 'confirm')}
                          aria-label="Toggle confirm password visibility"
                        >
                          {showPasswords.confirm ? <EyeClosed /> : <EyeOpen />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pro-card-footer">
                <button type="submit" className="btn primary" disabled={savingSecurity}>
                  {savingSecurity ? 'Updating...' : 'Update Credentials'}
                </button>
              </div>
            </form>
          </section>
        </>
        )}
      </main>
    </div>
  )
}