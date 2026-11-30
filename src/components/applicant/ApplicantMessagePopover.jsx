import { useEffect, useRef, useState } from "react"
import "./ApplicantMessagePopover.css"
function fmtShort(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
function fmtFull(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + " · " + fmtShort(iso); }
export default function ApplicantMessagePopover({ onNavigate }) {
  const wrapRef = useRef(null)
  const bodyRef = useRef(null)
  const [dropOpen, setDropOpen] = useState(false)
  const [threads, setThreads] = useState([])
  const [openHeadIds, setOpenHeadIds] = useState([])
  const [expandedId, setExpandedId] = useState("")
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [editDraft, setEditDraft] = useState('')
  const saveEdit = async function(msgId) { const text = editDraft.trim(); if (!text || !activeChat) return; await fetch('/api/applicant/messages/' + encodeURIComponent(activeChat.id) + '/' + encodeURIComponent(msgId), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ text }) }); setEditingId(''); setEditDraft(''); await loadThreads(); }
  const removeMessage = async function(msgId) { if (!activeChat || !window.confirm('Remove this message? It will also be removed from PESO Help Desk.')) return; await fetch('/api/applicant/messages/' + encodeURIComponent(activeChat.id) + '/' + encodeURIComponent(msgId), { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, credentials: 'include' }); if (editingId === msgId) setEditingId(''); await loadThreads(); }
  const loadThreads = async function() {
    try {
      const r = await fetch("/api/applicant/messages", { credentials: "include" })
      const d = await r.json()
      if (!Array.isArray(d?.threads)) return
      const norm = d.threads.map(function(t) { const msgs = (t.messages || []).map(function(m){ return { ...m, applicantPhoto: t.applicantPhoto || "" }; }); const k = t.threadKey || (t.id.startsWith("helpdesk:") ? "peso-helpdesk" : t.id.split(":")[0]); return { ...t, id: k, messages: msgs }; })
      setThreads(norm)
      
    } catch {}
  }
  useEffect(function() { loadThreads(); const id = setInterval(loadThreads, 5000); return function() { clearInterval(id); }; }, [])
  useEffect(function() {
    const onDocClick = function(e) { if (wrapRef.current && !wrapRef.current.contains(e.target)) setDropOpen(false); }
    document.addEventListener("mousedown", onDocClick)
    return function() { document.removeEventListener("mousedown", onDocClick); }
  }, [])
  const markSeen = async function() {
    try { await fetch("/api/applicant/messages/seen", { method: "POST", credentials: "include" }); await loadThreads(); } catch {}
  }
  const openChatHead = function(threadId) {
    setDropOpen(false)
    setOpenHeadIds(function(prev) { return prev.includes(threadId) ? prev : [...prev, threadId]; })
    setExpandedId(threadId)
    markSeen()
  }
  const closeChatHead = function(e, threadId) {
    e.stopPropagation()
    setOpenHeadIds(function(prev) { return prev.filter(function(id) { return id !== threadId; }); })
    if (expandedId === threadId) setExpandedId("")
  }
  const unreadTotal = threads.reduce(function(sum, t) { return sum + (t.messages || []).filter(function(m) { return m.sender === "admin" && m.seenByApplicant === false; }).length; }, 0)
  const activeChat = threads.find(function(t) { return t.id === expandedId; })
  useEffect(function() { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [activeChat?.id, activeChat?.messages?.length])
  const sendReply = async function(e) {
    e.preventDefault()
    const text = draft.trim()
    if (!text || !activeChat || sending) return
    setSending(true); setDraft("")
    try {
      await fetch("/api/applicant/messages", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ threadId: activeChat.id, title: activeChat.title, subtitle: activeChat.subtitle, badge: activeChat.badge, text }) })
      await loadThreads()
    } finally { setSending(false) }
  }
  return (
    <>
      <div className="notification-center peso-msg-popover-wrap" ref={wrapRef}>
        <button type="button" className="notification-trigger" onClick={function() { const next = !dropOpen; setDropOpen(next); if (next && unreadTotal > 0) markSeen(); }} aria-label="Messages" title="Messages">
          <svg className="notification-svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /><path d="M8 12h.01" /><path d="M12 12h.01" /><path d="M16 12h.01" /></svg>
          {unreadTotal > 0 && <strong className="notification-badge">{unreadTotal}</strong>}
        </button>
        {dropOpen && (
          <div className="peso-msg-dropdown" role="dialog" aria-label="Messages menu">
            <div className="peso-msg-drop-head">
              <strong>Chats · PESO Agoo</strong>
              
            </div>
            <div className="peso-msg-drop-list">
              {threads.map(function(t) {
                const last = (t.messages || [])[t.messages.length - 1]
                const unread = (t.messages || []).filter(function(m) { return m.sender === "admin" && m.seenByApplicant === false; }).length
                return (
                  <button key={t.id} type="button" className={unread > 0 ? "peso-msg-drop-item unread" : "peso-msg-drop-item"} onClick={function() { openChatHead(t.id); }}>
                    <div className="peso-msg-head-av"><img src="/peso-logo.svg" alt="PESO" className="peso-av-img" /><span className="peso-msg-head-dot" /></div>
                    <div className="peso-msg-drop-copy">
                      <div className="peso-msg-drop-top"><strong>{t.title}</strong><time>{last ? fmtShort(last.createdAt) : ""}</time></div>
                      <p className="peso-msg-drop-prev">{last ? last.text : t.subtitle}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
      {openHeadIds.length > 0 && (
        <div className="peso-chat-dock">
          {activeChat && (
            <div className="peso-chat-box">
              <div className="peso-chat-box-head">
                <div className="peso-chat-box-id">
                  <div className="peso-msg-head-av" style={{ width: "34px", height: "34px", fontSize: ".74rem" }}><img src="/peso-logo.svg" alt="PESO" className="peso-av-img" /><span className="peso-msg-head-dot" /></div>
                  <div><strong>{activeChat.title}</strong><small>● Active · PESO Agoo Admin</small></div>
                </div>
                <div className="peso-chat-box-btns">
                  <button type="button" title="Minimize to chat head" onClick={function() { setExpandedId(""); }}>–</button>
                  <button type="button" title="Close chat" onClick={function(e) { closeChatHead(e, activeChat.id); }}>×</button>
                </div>
              </div>
              <div className="peso-chat-box-body" ref={bodyRef}>
                {(activeChat.messages || []).map(function(m) {
                  const isMe = m.sender === "me" || m.sender === "applicant"
                  const st = isMe ? ((m.editedAt ? ' · Edited' : '') + (m.seenByAdmin ? ' · Seen by PESO Admin ✓✓' : ' · Sent ✓')) : (m.editedAt ? ' · Edited' : '')
                  return (
                    <div key={m.id} className={isMe ? "peso-mini-b-row me" : "peso-mini-b-row admin"}>
                      {editingId === m.id ? (<div className='peso-edit-box'><input type='text' value={editDraft} onChange={function(e){ setEditDraft(e.target.value) }} onKeyDown={function(e){ if (e.key === 'Enter') { e.preventDefault(); saveEdit(m.id); } else if (e.key === 'Escape') { setEditingId(''); } }} autoFocus /><div className='peso-edit-btns'><button type='button' className='peso-edit-cancel' onClick={function(){ setEditingId(''); }}>Cancel</button><button type='button' className='peso-edit-save' disabled={!editDraft.trim()} onClick={function(){ saveEdit(m.id); }}>Update</button></div></div>) : (<div className='peso-mini-b'>{m.text}</div>)}
                      <span className='peso-mini-st'>{fmtFull(m.createdAt)}{st}</span>{isMe && editingId !== m.id && (<div className='peso-msg-actions'><button type='button' className='peso-msg-act-btn' onClick={function(){ setEditingId(m.id); setEditDraft(m.text); }}>Edit</button><button type='button' className='peso-msg-act-btn del' onClick={function(){ removeMessage(m.id); }}>Remove</button></div>)}
                    </div>
                  )
                })}
              </div>
              <form className="peso-chat-box-form" onSubmit={sendReply}>
                <input type="text" value={draft} onChange={function(e) { setDraft(e.target.value); }} placeholder="Aa · Message PESO Help Desk..." />
                <button type="submit" disabled={!draft.trim() || sending}>Send</button>
              </form>
            </div>
          )}
          <div className="peso-heads-stack">
            {openHeadIds.map(function(id) {
              const t = threads.find(function(x) { return x.id === id; }); if (!t) return null;
              const u = (t.messages || []).filter(function(m) { return m.sender === "admin" && m.seenByApplicant === false; }).length
              return (
                <div key={id} className="peso-chat-head-bubble" title={t.title} onClick={function() { if (expandedId === id) setExpandedId(""); else openChatHead(id); }}>
                  <img src="/peso-logo.svg" alt="PESO" className="peso-av-img" />
                  <span className="peso-chat-head-close" onClick={function(e) { closeChatHead(e, id); }}>×</span>
                  {u > 0 && <span className="peso-chat-head-unread">{u}</span>}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}
