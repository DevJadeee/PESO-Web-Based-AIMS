import { useEffect, useState } from "react"
import { api } from "../../services/api"
import "./ApplicantSettings.css"
const DEF = { emailApplicationUpdates: true, emailJobMatches: true, inAppInterviewReminders: true, profileDiscoverable: true, showContactBeforeShortlist: false, activelyLooking: true, defaultEmploymentType: "all", preferredLocation: "all" }
function ToggleRow({ title, desc, checked, onToggle }) {
  return (
    <div className="peso-toggle-row" onClick={onToggle}>
      <div className="peso-toggle-copy"><strong>{title}</strong><span>{desc}</span></div>
      <button type="button" role="switch" aria-checked={checked} className="peso-switch" onClick={function(e){ e.stopPropagation(); onToggle() }}><span className="peso-switch-thumb" /></button>
    </div>
  )
}
export default function ApplicantSettings({ profile = {}, onProfileUpdated, onLogout, onNavigate }) {
  const key = "peso-settings:" + (profile.email || "default")
  const [s, setS] = useState(DEF)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState("")
  const [err, setErr] = useState("")
  const [pw, setPw] = useState({ cur: "", next: "", conf: "" })
  const [showPw, setShowPw] = useState(false)
  const [pwSaving, setPwSaving] = useState(false)
  const [pwMsg, setPwMsg] = useState("")
  const [pwErr, setPwErr] = useState("")
  const initials = String(profile.name || "Applicant").split(/\s+/).filter(Boolean).slice(0,2).map(function(p){ return p[0] }).join("").toUpperCase()
  useEffect(function() {
    let local = {}
    try { const r = localStorage.getItem(key); if (r) local = JSON.parse(r) } catch {}
    const remote = profile.settings && typeof profile.settings === "object" ? profile.settings : {}
    setS({ ...DEF, ...local, ...remote })
  }, [key, profile.settings])
  const tog = function(k) { setS(function(p){ return { ...p, [k]: !p[k] } }); setMsg(""); setErr("") }
  const emit = function(next) {
    localStorage.setItem(key, JSON.stringify(next))
    localStorage.setItem("peso-settings:active", JSON.stringify(next))
    window.dispatchEvent(new CustomEvent("peso-settings-updated", { detail: next }))
  }
  const save = async function(e) {
    e.preventDefault(); setSaving(true); setMsg(""); setErr(""); emit(s)
    try {
      const res = await api.applicant.updateSettings(s)
      if (res?.profile && onProfileUpdated) onProfileUpdated(res.profile)
      setMsg("Preferences saved and synced to your PESO account.")
    } catch (ex) { setErr(ex.message || "Saved locally, but server sync failed.") } finally { setSaving(false) }
  }
  const savePw = async function(e) {
    e.preventDefault(); setPwErr(""); setPwMsg("")
    if (!pw.cur) return setPwErr("Please enter your current password.")
    if (pw.next.length < 8) return setPwErr("New password must be at least 8 characters.")
    if (pw.next !== pw.conf) return setPwErr("New passwords do not match.")
    setPwSaving(true)
    try {
      const res = await api.applicant.changePassword({ currentPassword: pw.cur, newPassword: pw.next, confirmPassword: pw.conf })
      setPw({ cur: "", next: "", conf: "" })
      setPwMsg(res?.message || "Password updated successfully.")
    } catch (ex) { setPwErr(ex.message || "Unable to update password.") } finally { setPwSaving(false) }
  }
  return (
    <section className="peso-settings">
      <div className="peso-settings-header">
        <div><span className="eyebrow">WORKSPACE PREFERENCES</span><h2>Account Settings</h2><p>Configure notification alerts, employer visibility, job matching defaults, and security.</p></div>
        {onNavigate && <button type="button" className="btn" onClick={function(){ onNavigate("applicant-profile") }}>Edit My Profile</button>}
      </div>
      {msg && <div className="peso-settings-alert success">{msg}</div>}
      {err && <div className="peso-settings-alert error">{err}</div>}
      <div className="peso-settings-grid">
        <form className="peso-settings-col" onSubmit={save}>
          <section className="peso-settings-card">
            <div className="peso-settings-card-head"><span className="eyebrow">NOTIFICATIONS</span><h3>Job & Application Alerts</h3><p>Choose which updates appear in your notification center.</p></div>
            <ToggleRow title="Application status updates" desc="Notify me when employers review, shortlist, or update my applications." checked={s.emailApplicationUpdates} onToggle={function(){ tog("emailApplicationUpdates") }} />
            <ToggleRow title="New matched job alerts" desc="Highlight newly posted PESO Agoo vacancies matching my skills." checked={s.emailJobMatches} onToggle={function(){ tog("emailJobMatches") }} />
            <ToggleRow title="Interview & program reminders" desc="Receive reminders for scheduled interviews, GIP, and SPES announcements." checked={s.inAppInterviewReminders} onToggle={function(){ tog("inAppInterviewReminders") }} />
          </section>
          <section className="peso-settings-card">
            <div className="peso-settings-card-head"><span className="eyebrow">PRIVACY & VISIBILITY</span><h3>Employer Discoverability</h3><p>Control how accredited employers view your profile and contact details.</p></div>
            <ToggleRow title="Actively looking for work" desc="Display an active availability indicator to local hiring employers." checked={s.activelyLooking} onToggle={function(){ tog("activelyLooking") }} />
            <ToggleRow title="Visible in PESO talent matching" desc="Allow verified employers to discover your profile in candidate searches." checked={s.profileDiscoverable} onToggle={function(){ tog("profileDiscoverable") }} />
            <ToggleRow title="Show contact info before shortlisting" desc="Keep phone and email masked until an employer shortlists your application." checked={s.showContactBeforeShortlist} onToggle={function(){ tog("showContactBeforeShortlist") }} />
          </section>
          <section className="peso-settings-card">
            <div className="peso-settings-card-head"><span className="eyebrow">JOB PREFERENCES</span><h3>Default Search Filters</h3><p>Pre-apply your preferred job type and location when opening Find work.</p></div>
            <div className="peso-field-grid">
              <div className="peso-field"><label htmlFor="pref-type">Default employment type</label><select id="pref-type" className="peso-select" value={s.defaultEmploymentType} onChange={function(e){ setS(function(p){ return { ...p, defaultEmploymentType: e.target.value } }) }}><option value="all">All job types</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="internship">GIP / SPES / Internship</option></select></div>
              <div className="peso-field"><label htmlFor="pref-loc">Preferred work location</label><select id="pref-loc" className="peso-select" value={s.preferredLocation} onChange={function(e){ setS(function(p){ return { ...p, preferredLocation: e.target.value } }) }}><option value="all">All locations</option><option value="Agoo, La Union">Agoo, La Union</option><option value="La Union">Anywhere in La Union</option><option value="Region I">Region I</option><option value="Remote">Remote / Hybrid</option></select></div>
            </div>
            <div className="peso-settings-actions">
              <button type="submit" className="btn primary" disabled={saving}>{saving ? "Saving changes..." : "Save preferences"}</button>
              <button type="button" className="btn" onClick={async function(){ setS(DEF); emit(DEF); try { await api.applicant.updateSettings(DEF) } catch {}; setMsg("Default preferences restored.") }}>Reset to defaults</button>
            </div>
          </section>
        </form>
        <div className="peso-settings-col">
          <section className="peso-settings-card">
            <div className="peso-settings-card-head"><span className="eyebrow">ACCOUNT & SECURITY</span><h3>Credentials & Password</h3><p>Keep your applicant login credentials secure.</p></div>
            <div className="peso-account-banner">
              <div className="peso-account-avatar">{initials}</div>
              <div className="peso-account-meta"><strong>{profile.name || "Applicant"}</strong><span>{profile.email || "No email on file"}</span><span className="peso-badge">PESO Agoo Applicant</span></div>
            </div>
            <form onSubmit={savePw} style={{ display: "grid", gap: ".85rem" }}>
              {pwErr && <div className="peso-settings-alert error" style={{ padding: ".65rem .85rem", fontSize: ".84rem" }}>{pwErr}</div>}
              {pwMsg && <div className="peso-settings-alert success" style={{ padding: ".65rem .85rem", fontSize: ".84rem" }}>{pwMsg}</div>}
              <div className="peso-field"><label htmlFor="pw-cur">Current password</label><div className="peso-pw-wrap"><input id="pw-cur" className="peso-input" type={showPw ? "text" : "password"} value={pw.cur} onChange={function(e){ setPw(function(p){ return { ...p, cur: e.target.value } }) }} placeholder="Enter current password" /><button type="button" className="peso-pw-toggle" onClick={function(){ setShowPw(function(v){ return !v }) }}>{showPw ? "Hide" : "Show"}</button></div></div>
              <div className="peso-field"><label htmlFor="pw-next">New password</label><input id="pw-next" className="peso-input" type={showPw ? "text" : "password"} value={pw.next} onChange={function(e){ setPw(function(p){ return { ...p, next: e.target.value } }) }} placeholder="Create new password" /><span className={pw.next.length >= 8 ? "peso-pw-hint ok" : "peso-pw-hint"}>{pw.next.length >= 8 ? "✓ Minimum 8 characters met" : "Must be at least 8 characters"}</span></div>
              <div className="peso-field"><label htmlFor="pw-conf">Confirm new password</label><input id="pw-conf" className="peso-input" type={showPw ? "text" : "password"} value={pw.conf} onChange={function(e){ setPw(function(p){ return { ...p, conf: e.target.value } }) }} placeholder="Re-enter new password" /></div>
              <button type="submit" className="btn primary" disabled={pwSaving} style={{ justifySelf: "start", marginTop: ".2rem" }}>{pwSaving ? "Updating password..." : "Update password"}</button>
            </form>
          </section>
          <section className="peso-settings-card">
            <div className="peso-settings-card-head"><span className="eyebrow">SESSION</span><h3>Sign Out</h3><p>End your active applicant session on this device.</p></div>
            {onLogout && <button type="button" className="peso-signout-btn" onClick={onLogout}>Sign out of account</button>}
          </section>
        </div>
      </div>
    </section>
  )
}