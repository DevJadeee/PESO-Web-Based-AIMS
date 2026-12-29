import React, { useEffect, useState } from 'react'
import { api } from '../services/api'
import NotificationCenter from '../components/common/NotificationCenter'
import './EmployerLayout.css'

const navigation = [
  ['employer-dashboard', 'Dashboard'],
  ['employer-jobs', 'Posted Jobs'],
  ['employer-jobs-new', 'Post a Job'],  ['employer-details', 'Account details'],
  ['employer-messages', 'Messages'],
  ['employer-profile', 'Agency Profile'],
  ['employer-settings', 'Settings'],
]

const navIcons = {
  'employer-messages': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>),
  'employer-dashboard': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>),
  'employer-jobs-new': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>),
  'employer-jobs': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>),
  'employer-candidates': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>),
  'employer-verification': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>),
  'employer-profile': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>),
  'employer-settings': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>),
  'employer-details': (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/></svg>),
}

export default function EmployerLayout({ page, setPage, onLogout, children, approved = true }) {
  const [isApproved, setIsApproved] = useState(approved)
  const [profile, setProfile] = useState(null)
  const [unreadMessages, setUnreadMessages] = useState(0)

  useEffect(() => {
    setIsApproved(approved)
  }, [approved])

  useEffect(() => {
    let isMounted = true

    const checkStatus = () => {
      api.employer
        .profile()
        .then((res) => {
          if (!isMounted) return
          const employerProfile = res?.profile || res
          setProfile(employerProfile)
          const userStatus = res?.profile?.status || res?.status
          if (userStatus?.toLowerCase() === 'approved') {
            sessionStorage.setItem('obrakonek-employer-status', 'approved')
            setIsApproved(true)
          } else if (userStatus?.toLowerCase() === 'pending') {
            sessionStorage.setItem('obrakonek-employer-status', 'pending')
            setIsApproved(false)
          }
        })
        .catch(() => {})
    }

    checkStatus()
    const handleFocus = () => checkStatus()
    window.addEventListener('focus', handleFocus)

    return () => {
      isMounted = false
      window.removeEventListener('focus', handleFocus)
    }
  }, [])

  useEffect(() => { let alive = true; const loadUnread = () => { if (page === "employer-messages") { setUnreadMessages(0); return; } fetch("/api/employer/messages", { credentials: "include" }).then(r => r.json()).then(d => { if (!alive) return; const total = (d.threads || []).reduce((sum, t) => sum + (Number(t.unreadCount) || 0), 0); setUnreadMessages(total); }).catch(() => {}); }; loadUnread(); const timer = setInterval(loadUnread, 15000); const onSeen = () => setUnreadMessages(0); window.addEventListener("focus", loadUnread); window.addEventListener("employer-messages-seen", onSeen); if (page === "employer-messages") { fetch("/api/employer/messages/seen", { method: "POST", credentials: "include" }).then(() => setUnreadMessages(0)).catch(() => {}); } return () => { alive = false; clearInterval(timer); window.removeEventListener("focus", loadUnread); window.removeEventListener("employer-messages-seen", onSeen); }; }, [page]);

  const employerName = profile?.name || 'Employer account'
  const initials = employerName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <div className="employer-shell">
      <aside className="sidebar peso-neu-sidebar">
        <div className="sidebar-brand peso-neu-brand">
          <div className="sidebar-logo peso-neu-logo"><img src="/peso-logo.svg" alt="PESO Logo" /></div>
          <div className="peso-neu-brand-copy"><span>OBRAKONEK · PESO AGOO</span><h1>Employer</h1></div>
        </div>
        <nav className="peso-neu-nav">
          {navigation.map(([id, label]) => (
            <button key={id} type="button" className={page === id ? 'active' : ''} aria-current={page === id ? 'page' : undefined} disabled={id === 'employer-jobs-new' && !isApproved} title={id === 'employer-jobs-new' && !isApproved ? 'Account pending PESO approval' : undefined} onClick={() => setPage(id)}>
              <span className="peso-nav-icon" aria-hidden="true">{navIcons[id]}</span><span style={{flex:1,textAlign:"left"}}>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom peso-neu-bottom">
          <button className="peso-neu-logout" type="button" onClick={onLogout}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>Sign out</button>
        </div>
      </aside>
      <div className="employer-main">
        <header className="employer-header">
          <div>
            <span className="employer-eyebrow">Employer workspace</span>
            <h1>{navigation.find(([id]) => id === page)?.[1] || 'Dashboard'}</h1>
          </div>
          <div className="employer-header-actions">

            <NotificationCenter />
            <div className="employer-account-identity">
              <span className="employer-avatar" aria-hidden="true">{initials || 'E'}</span>
              <span>
                <strong>{employerName}</strong>
                <small>{isApproved ? 'Verified employer' : 'Pending PESO review'}</small>
              </span>
            </div>
          </div>
        </header>
        <main className="employer-content">
          {!isApproved && (
            <div className="employer-approval-notice" role="status">
              Your employer account is waiting for PESO approval. You can post vacancies after an administrator approves your account.
            </div>
          )}
          {React.Children.map(children, (child) =>
            React.isValidElement(child) ? React.cloneElement(child, { isApproved, employerProfile: profile }) : child
          )}
        </main>
      </div>
    </div>
  )
}
