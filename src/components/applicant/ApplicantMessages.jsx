import { useEffect, useMemo, useRef, useState } from "react"
import "./ApplicantMessages.css"
function fmtDate(iso) { const d = new Date(iso); if (Number.isNaN(d.getTime())) return ""; return d.toDateString() === new Date().toDateString() ? "Today · " + d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
function fmtDateTime(iso) { const d = new Date(iso); if (Number.isNaN(d.getTime())) return ""; return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + " · " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
function fmtShort(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
function authHeaders() { const h = { "Content-Type": "application/json" }; try { const t = localStorage.getItem("peso_token") || localStorage.getItem("token") || localStorage.getItem("applicant_token"); if (t) h.Authorization = "Bearer " + t; } catch {} return h; }
export default function ApplicantMessages({ profile = {}, applications = [] }) {
  const bottomRef = useRef(null)
  const [search, setSearch] = useState("")
  const [activeId, setActiveId] = useState("peso-helpdesk")
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [editDraft, setEditDraft] = useState('')
  const saveEdit = async function(msgId) { const text = editDraft.trim(); if (!text || !current) return; await fetch('/api/applicant/messages/' + encodeURIComponent(current.id) + '/' + encodeURIComponent(msgId), { method: 'PATCH', headers: authHeaders(), credentials: 'include', body: JSON.stringify({ text }) }); setEditingId(''); setEditDraft(''); await syncThreads(); }
  const removeMessage = async function(msgId) { if (!current || !window.confirm('Remove this message? It will also be removed from PESO Help Desk.')) return; await fetch('/api/applicant/messages/' + encodeURIComponent(current.id) + '/' + encodeURIComponent(msgId), { method: 'DELETE', headers: authHeaders(), credentials: 'include' }); if (editingId === msgId) setEditingId(''); await syncThreads(); }
  const [serverThreads, setServerThreads] = useState([])
  const syncThreads = async function() { try { const r = await fetch("/api/applicant/messages", { headers: authHeaders(), credentials: "include" }); const d = await r.json(); if (d?.threads) { setServerThreads(d.threads); if (d.threads.some(t => (t.messages || []).some(m => m.sender === "admin" && m.seenByApplicant === false))) { fetch("/api/applicant/messages/seen", { method: "POST", headers: authHeaders(), credentials: "include" }).then(() => window.dispatchEvent(new Event("peso-messages-read"))).catch(() => {}); } } } catch {} }
  useEffect(function() { syncThreads(); const id = setInterval(syncThreads, 5000); return function() { clearInterval(id); }; }, [profile.email])
  const threads = useMemo(function() {
    const byKey = new Map()
    serverThreads.forEach(function(t) { const k = t.threadKey || (t.id.startsWith("helpdesk:") ? "peso-helpdesk" : t.id.split(":")[0]); byKey.set(k, { ...t, id: k }); })
    if (!byKey.has("peso-helpdesk")) { byKey.set("peso-helpdesk", { id: "peso-helpdesk", title: "PESO Agoo Help Desk", subtitle: "Official Municipal PESO Admin Support", badge: "Official Help Desk", messages: [{ id: "m-welcome", sender: "admin", senderName: "PESO Agoo Admin", text: "Magandang araw! Welcome to the PESO Agoo Help Desk. Send your questions about job applications, GIP/SPES programs, or employer verification here—our PESO admin team receives your message directly.", createdAt: new Date().toISOString() }] }); }
    applications.forEach(function(app, idx) { const k = "app-" + (app.id || idx); if (!byKey.has(k)) { byKey.set(k, { id: k, title: app.jobTitle || app.title || "Job Application", subtitle: app.company || "PESO Accredited Employer", badge: app.status || "Submitted", messages: [{ id: k + "-init", sender: "admin", senderName: "PESO Agoo Help Desk", text: "Application logged for " + (app.jobTitle || app.title || "this role") + ". Message PESO Agoo Help Desk anytime for follow-ups.", createdAt: app.appliedAt || new Date().toISOString() }] }); } })
    return Array.from(byKey.values())
  }, [serverThreads, applications])
  const filtered = useMemo(function() { const q = search.trim().toLowerCase(); return !q ? threads : threads.filter(function(t){ return t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q) }); }, [threads, search])
  const current = threads.find(function(t){ return t.id === activeId }) || threads[0]
  useEffect(function() { if (bottomRef.current) bottomRef.current.scrollIntoView({ behavior: "smooth" }) }, [current?.id, current?.messages?.length])
  const sendMessage = async function(textToSend) {
    const body = String(textToSend !== undefined ? textToSend : draft).trim()
    if (!body || !current || sending) return
    setSending(true); if (textToSend === undefined) setDraft("")
    try {
      await fetch("/api/applicant/messages", { method: "POST", headers: authHeaders(), credentials: "include", body: JSON.stringify({ threadId: current.id, title: current.title, subtitle: current.subtitle, badge: current.badge, text: body }) })
      await syncThreads()
    } finally { setSending(false) }
  }
  let lastDay = ""
  return (
    <section className="peso-msg-shell">
      <aside className="peso-msg-side">
        <div className="peso-msg-side-head">
          <h2>Messages</h2>
          <input className="peso-msg-search" type="search" value={search} onChange={function(e){ setSearch(e.target.value) }} placeholder="Search PESO Help Desk or threads..." />
        </div>
        <div className="peso-msg-list">
          {filtered.map(function(t) {
            const last = t.messages[t.messages.length - 1]
            return (
              <button key={t.id} type="button" className={t.id === current?.id ? "peso-thread-btn active" : "peso-thread-btn"} onClick={function(){ setActiveId(t.id) }}>
                <div className="peso-msg-av">{t.threadKey==="employer"||String(t.id||"").startsWith("employer:")?(t.employerLogo||t.logo?<img src={t.employerLogo||t.logo} alt={t.employerName||t.title||"Employer"} className="peso-av-img" />:<span style={{fontWeight:700,fontSize:13}}>{String(t.employerName||t.title||"E").slice(0,2).toUpperCase()}</span>):<img src="/peso-logo.svg" alt="PESO" className="peso-av-img" />}<span className="peso-msg-online" /></div>
                <div className="peso-thread-meta">
                  <div className="peso-thread-top"><strong>{(t.threadKey==="employer"||String(t.id||"").startsWith("employer:"))?(t.employerName||t.title||"Employer"):t.title}</strong><time>{last ? fmtShort(last.createdAt) : ""}</time></div>
                  <p className="peso-thread-prev">{last ? last.text : t.subtitle}</p>
                </div>
              </button>
            )
          })}
        </div>
      </aside>
      <div className="peso-msg-main">
        <div className="peso-chat-head">
          <div className="peso-chat-title">
            <div className="peso-msg-av">{current?.threadKey==="employer"||String(current?.id||"").startsWith("employer:")?(current?.employerLogo||current?.logo?<img src={current.employerLogo||current.logo} alt={current.employerName||current.title||"Employer"} className="peso-av-img" />:<span style={{fontWeight:700,fontSize:13}}>{String(current?.employerName||current?.title||"E").slice(0,2).toUpperCase()}</span>):<img src="/peso-logo.svg" alt="PESO" className="peso-av-img" />}<span className="peso-msg-online" /></div>
            <div>
              <h3>{current?.title} <span className="peso-verified">{current?.badge || "PESO Admin"}</span></h3>
              <p className="peso-chat-sub">● Active · Direct line to PESO Agoo Municipal Admin</p>
            </div>
          </div>
        </div>
        <div className="peso-chat-body">
          {(current?.messages || []).map(function(m) {
            const dayKey = fmtDate(m.createdAt)
            const showDay = dayKey && dayKey !== lastDay
            if (showDay) lastDay = dayKey
            const isMe = m.sender === "me" || m.sender === "applicant"
            const receipt = isMe ? ((m.editedAt ? ' · Edited' : '') + (m.seenByAdmin ? ' · Seen by PESO Admin ✓✓' : ' · Sent to PESO Help Desk ✓')) : (m.editedAt ? ' · Edited' : '')
            return (
              <div key={m.id} style={{ display: "flex", flexDirection: "column" }}>
                {showDay && <div className="peso-date-pill">{dayKey}</div>}
                <div className={isMe ? "peso-bubble-row me" : "peso-bubble-row admin"}>
                  {!isMe && <div className="peso-mini-av peso-logo-av">{current?.threadKey==="employer"||String(current?.id||"").startsWith("employer:")?(m.employerLogo||m.senderLogo||current?.employerLogo||current?.logo?<img src={m.employerLogo||m.senderLogo||current?.employerLogo||current?.logo} alt={m.senderName||current?.employerName||"Employer"} className="peso-av-img" />:<span style={{fontWeight:700,fontSize:11}}>{String(m.senderName||current?.employerName||"E").slice(0,2).toUpperCase()}</span>):<img src="/peso-logo.svg" alt="PESO" className="peso-av-img" />}</div>}
                  <div className="peso-bubble-col">
                    {!isMe && <span className="peso-sender-tag">{m.senderName || "PESO Agoo Admin"}</span>}
                    {editingId === m.id ? (<div className='peso-edit-box'><textarea rows={2} value={editDraft} onChange={function(e){ setEditDraft(e.target.value) }} onKeyDown={function(e){ if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(m.id); } else if (e.key === 'Escape') { setEditingId(''); } }} autoFocus /><div className='peso-edit-btns'><button type='button' className='peso-edit-cancel' onClick={function(){ setEditingId(''); }}>Cancel</button><button type='button' className='peso-edit-save' disabled={!editDraft.trim()} onClick={function(){ saveEdit(m.id); }}>Update</button></div></div>) : (<div className='peso-bubble'>{m.text}</div>)}
                    <span className='peso-stamp'>{fmtDateTime(m.createdAt)}{receipt}</span>{isMe && editingId !== m.id && (<div className='peso-msg-actions'><button type='button' className='peso-msg-act-btn' onClick={function(){ setEditingId(m.id); setEditDraft(m.text); }}>Edit</button><button type='button' className='peso-msg-act-btn del' onClick={function(){ removeMessage(m.id); }}>Remove</button></div>)}
                  </div>
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>
        <div className="peso-quick-bar">
          {["Follow up on my application", "GIP / SPES program inquiry", "Schedule PESO walk-in assistance"].map(function(q) {
            return <button key={q} type="button" className="peso-quick-chip" onClick={function(){ sendMessage(q) }}>{q}</button>
          })}
        </div>
        <form className="peso-composer" onSubmit={function(e){ e.preventDefault(); sendMessage() }}>
          <textarea rows={1} value={draft} onChange={function(e){ setDraft(e.target.value) }} onKeyDown={function(e){ if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage() } }} placeholder="Message PESO Agoo Help Desk..." />
          <button type="submit" className="peso-send-btn" disabled={!draft.trim() || sending}>{sending ? "Sending..." : "Send"}</button>
        </form>
      </div>
    </section>
  )
}