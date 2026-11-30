import { useEffect, useState } from "react"
import "./ApplicantLayout.css"
import NotificationCenter from "../components/common/NotificationCenter"
import ApplicantMessagePopover from "../components/applicant/ApplicantMessagePopover"
export default function ApplicantLayout({ children, active = "dashboard", onNavigate, applicantName = "", applicantPhoto = "", onLogout }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [unreadMessages, setUnreadMessages] = useState(0)
  useEffect(function() {
    let alive = true
    const loadUnread = async function() {
      try {
        const r = await fetch("/api/applicant/messages", { credentials: "include" })
        const d = await r.json()
        if (!alive || !Array.isArray(d?.threads)) return
        let count = 0
        d.threads.forEach(function(t) { (t.messages || []).forEach(function(m) { if (m.sender === "admin" && m.seenByApplicant === false) count += 1 }) })
        setUnreadMessages(active === "messages" ? 0 : count)
      } catch {}
    }
    loadUnread()
    const id = setInterval(loadUnread, 5000)
    window.addEventListener("peso-messages-read", loadUnread)
    return function() { alive = false; clearInterval(id); window.removeEventListener("peso-messages-read", loadUnread) }
  }, [active])
  const initials = String(applicantName || "Applicant").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase()
  return (
    <div className="public-page applicant-portal">
      <div className="public-card applicant-card">
        <aside className={`applicant-sidebar-nav ${mobileNavOpen ? "open" : ""}`} aria-label="Applicant navigation">
          <div className="applicant-brand">
            <div className="public-logo"><img src="/peso-logo.svg" alt="PESO Logo" /></div>
            <div className="applicant-brand-copy"><span>OBRAKONEK · PESO AGOO</span><h1>Applicant</h1></div>
            <button className="applicant-sidebar-close" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}><span aria-hidden="true">×</span></button>
          </div>
{onNavigate && (<nav className="applicant-nav">
<button type="button" className={active==="dashboard"?"active":""} onClick={()=>{onNavigate("applicant-dashboard");setMobileNavOpen(false)}}><span className="applicant-nav-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg></span>Find work</button>
<button type="button" className={active==="applications"?"active":""} onClick={()=>{onNavigate("applicant-applications");setMobileNavOpen(false)}}><span className="applicant-nav-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="m9 15 2 2 4-4"/></svg></span>My applications</button>
<button type="button" className={active==="profile"?"active":""} onClick={()=>{onNavigate("applicant-profile");setMobileNavOpen(false)}}><span className="applicant-nav-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/></svg></span>My profile</button>
<button type="button" className={active==="settings"?"active":""} onClick={()=>{onNavigate("applicant-settings");setMobileNavOpen(false)}}><span className="applicant-nav-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></span>Settings</button>
</nav>)}
<div className="applicant-sidebar-bottom">{onLogout&&<button className="applicant-sidebar-logout" type="button" onClick={onLogout}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>Sign out</button>}</div></aside>
<div className="applicant-app-main"><header className="public-header applicant-header"><div className="applicant-header-leading"><button className="applicant-mobile-menu" type="button" onClick={()=>setMobileNavOpen(v=>!v)}>{mobileNavOpen?"×":"☰"}</button></div>{onNavigate&&<div className="applicant-header-actions"><ApplicantMessagePopover onNavigate={onNavigate}/><NotificationCenter/><button className="applicant-user-button" type="button" onClick={()=>onNavigate("applicant-profile")}><span className="applicant-user-avatar">{applicantPhoto?<img src={applicantPhoto} alt="" className="applicant-user-avatar-img"/>:initials}</span><span className="applicant-user-copy"><strong>{applicantName||"Applicant"}</strong><small>View profile</small></span></button></div>}</header><main className="public-body">{children}</main><footer className="peso-portal-footer">© 2026 Public Employment Service Office - Agoo, La Union. All rights reserved.</footer></div>
{onNavigate&&<nav className="applicant-mobile-tabs"><button type="button" className={active==="dashboard"?"active":""} onClick={()=>onNavigate("applicant-dashboard")}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>Find work</button><button type="button" className={active==="applications"?"active":""} onClick={()=>onNavigate("applicant-applications")}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="m9 15 2 2 4-4"/></svg>Applications</button><button type="button" className={active==="profile"?"active":""} onClick={()=>onNavigate("applicant-profile")}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>Profile</button><button type="button" className={active==="settings"?"active":""} onClick={()=>onNavigate("applicant-settings")}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>Settings</button></nav>}
</div>{mobileNavOpen&&<button className="applicant-sidebar-backdrop" type="button" onClick={()=>setMobileNavOpen(false)}/>}</div>)}