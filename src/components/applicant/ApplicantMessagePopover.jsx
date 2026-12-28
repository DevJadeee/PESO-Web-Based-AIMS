import { useEffect, useRef, useState } from "react"
import "./ApplicantMessagePopover.css"

function fmtShort(iso) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
}

function fmtFull(iso) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + " · " + fmtShort(iso)
}

export default function ApplicantMessagePopover({ onNavigate }) {
  const wrapRef = useRef(null)
  const bodyRef = useRef(null)
  const [dropOpen, setDropOpen] = useState(false)
  const [threads, setThreads] = useState([])
  const [expandedId, setExpandedId] = useState("")
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [editingId, setEditingId] = useState("")
  const [editDraft, setEditDraft] = useState("")

  const loadThreads = async function () {
    try {
      const r = await fetch("/api/applicant/messages", { credentials: "include" })
      const d = await r.json()
      if (!Array.isArray(d?.threads)) return
      const norm = d.threads.map(function (t) {
        const msgs = (t.messages || []).map(function (m) {
          return { ...m, applicantPhoto: t.applicantPhoto || "" }
        })
        const k = t.threadKey || (t.id.startsWith("helpdesk:") ? "peso-helpdesk" : t.id.split(":")[0])
        return { ...t, id: k, messages: msgs }
      })
      setThreads(norm)
    } catch {}
  }

  const saveEdit = async function (msgId) {
    const text = editDraft.trim()
    if (!text || !activeChat) return
    await fetch("/api/applicant/messages/" + encodeURIComponent(activeChat.id) + "/" + encodeURIComponent(msgId), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ text }),
    })
    setEditingId("")
    setEditDraft("")
    await loadThreads()
  }

  const removeMessage = async function (msgId) {
    if (!activeChat || !window.confirm("Remove this message? It will also be removed from PESO Help Desk.")) return
    await fetch("/api/applicant/messages/" + encodeURIComponent(activeChat.id) + "/" + encodeURIComponent(msgId), {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
    })
    if (editingId === msgId) setEditingId("")
    await loadThreads()
  }

  useEffect(function () {
    loadThreads()
    const id = setInterval(loadThreads, 5000)
    return function () {
      clearInterval(id)
    }
  }, [])

  useEffect(function () {
    const onDocClick = function (e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setDropOpen(false)
        setExpandedId("")
      }
    }
    const onEsc = function (e) {
      if (e.key === "Escape") {
        setDropOpen(false)
        setExpandedId("")
      }
    }
    document.addEventListener("mousedown", onDocClick)
    document.addEventListener("keydown", onEsc)
    return function () {
      document.removeEventListener("mousedown", onDocClick)
      document.removeEventListener("keydown", onEsc)
    }
  }, [])

  const markSeen = async function () {
    try {
      await fetch("/api/applicant/messages/seen", { method: "POST", credentials: "include" })
      await loadThreads()
    } catch {}
  }

  const openChatBelowIcon = function (threadId) {
    setDropOpen(false)
    setExpandedId(threadId)
    markSeen()
  }

  const unreadTotal = threads.reduce(function (sum, t) {
    return (
      sum +
      (t.messages || []).filter(function (m) {
        return m.sender === "admin" && m.seenByApplicant === false
      }).length
    )
  }, 0)

  const activeChat = threads.find(function (t) {
    return t.id === expandedId
  })

  useEffect(
    function () {
      if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
    },
    [activeChat?.id, activeChat?.messages?.length]
  )

  const sendReply = async function (e) {
    e.preventDefault()
    const text = draft.trim()
    if (!text || !activeChat || sending) return
    setSending(true)
    setDraft("")
    try {
      await fetch("/api/applicant/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          threadId: activeChat.id,
          title: activeChat.title,
          subtitle: activeChat.subtitle,
          badge: activeChat.badge,
          text,
        }),
      })
      await loadThreads()
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="notification-center peso-msg-popover-wrap" ref={wrapRef} style={{ position: "relative" }}>
      <button
        type="button"
        className="notification-trigger"
        onClick={function () {
          if (expandedId) {
            setExpandedId("")
            setDropOpen(false)
            return
          }
          const next = !dropOpen
          setDropOpen(next)
          if (next && unreadTotal > 0) markSeen()
        }}
        aria-label="Messages"
        title="Messages"
      >
        <svg className="notification-svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
          <path d="M8 12h.01" />
          <path d="M12 12h.01" />
          <path d="M16 12h.01" />
        </svg>
        {unreadTotal > 0 && <strong className="notification-badge">{unreadTotal}</strong>}
      </button>

      {dropOpen && !activeChat && (
        <div className="peso-msg-dropdown" role="dialog" aria-label="Messages menu">
          <div className="peso-msg-drop-head">
            <strong>Chats · PESO Agoo</strong>
          </div>
          <div className="peso-msg-drop-list">
            {threads.map(function (t) {
              const last = (t.messages || [])[t.messages.length - 1]
              const unread = (t.messages || []).filter(function (m) {
                return m.sender === "admin" && m.seenByApplicant === false
              }).length
              return (
                <button
                  key={t.id}
                  type="button"
                  className={unread > 0 ? "peso-msg-drop-item unread" : "peso-msg-drop-item"}
                  onClick={function () {
                    openChatBelowIcon(t.id)
                  }}
                >
                  <div className="peso-msg-head-av">
                    {(t.threadKey==="employer"||String(t.id||"").startsWith("employer:"))?(t.employerLogo||t.logo?<img src={t.employerLogo||t.logo} alt={t.employerName||t.title||"Employer"} className="peso-av-img" />:<span style={{fontWeight:700,fontSize:13}}>{String(t.employerName||t.title||"E").slice(0,2).toUpperCase()}</span>):<img src="/peso-logo.svg" alt="PESO" className="peso-av-img" />}
                    <span className="peso-msg-head-dot" />
                  </div>
                  <div className="peso-msg-drop-copy">
                    <div className="peso-msg-drop-top">
                      <strong>{t.title}</strong>
                      <time>{last ? fmtShort(last.createdAt) : ""}</time>
                    </div>
                    <p className="peso-msg-drop-prev">{last ? last.text : t.subtitle}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {activeChat && (
        <div
          className="peso-chat-box"
          role="dialog"
          aria-label={activeChat.title}
          style={{
            position: "absolute",
            top: "calc(100% + 10px)",
            right: 0,
            width: "365px",
            maxWidth: "calc(100vw - 24px)",
            height: "470px",
            maxHeight: "calc(100vh - 96px)",
            zIndex: 1300,
            display: "flex",
            flexDirection: "column",
            borderRadius: "16px",
            overflow: "hidden",
            boxShadow: "0 20px 50px rgba(15, 23, 42, 0.22), 0 4px 14px rgba(15, 23, 42, 0.08)",
            border: "1px solid #e2e8f0",
            background: "#fff",
          }}
        >
          <div
            className="peso-chat-box-head"
            style={{
              background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 65%, #1d4ed8 100%)",
              color: "#fff",
              padding: "12px 14px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div className="peso-chat-box-id" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div className="peso-msg-head-av" style={{ width: "36px", height: "36px", fontSize: ".74rem" }}>
                {(activeChat?.threadKey==="employer"||String(activeChat?.id||"").startsWith("employer:"))?(activeChat?.employerLogo||activeChat?.logo?<img src={activeChat.employerLogo||activeChat.logo} alt={activeChat.employerName||activeChat.title||"Employer"} className="peso-av-img" />:<span style={{fontWeight:700,fontSize:11}}>{String(activeChat?.employerName||activeChat?.title||"E").slice(0,2).toUpperCase()}</span>):<img src="/peso-logo.svg" alt="PESO" className="peso-av-img" />}
                <span className="peso-msg-head-dot" />
              </div>
              <div>
                <strong style={{ display: "block", fontSize: "13.5px", lineHeight: 1.2 }}>{activeChat.title}</strong>
                <small style={{ color: "#cbd5e1", fontSize: "11px" }}>● Active · PESO Agoo Admin</small>
              </div>
            </div>
            <div className="peso-chat-box-btns" style={{ display: "flex", alignItems: "center", gap: "6px" }}><button type="button" title="Back to chats" aria-label="Back to chats" onClick={function () { setExpandedId(""); setDropOpen(true); }} style={{ background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff", width: "30px", height: "30px", borderRadius: "9px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, transition: "background 150ms ease" }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg></button><button type="button" title="Close chat" aria-label="Close chat" onClick={function () { setExpandedId(""); setDropOpen(false); }} style={{ background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff", width: "30px", height: "30px", borderRadius: "9px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, transition: "background 150ms ease" }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
          </div>

          <div
            className="peso-chat-box-body"
            ref={bodyRef}
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "14px 12px",
              background: "#f8fafc",
            }}
          >
            {(activeChat.messages || []).map(function (m) {
              const isMe = m.sender === "me" || m.sender === "applicant"
              const st = isMe
                ? (m.editedAt ? " · Edited" : "") + (m.seenByAdmin ? " · Seen by PESO Admin ✓✓" : " · Sent ✓")
                : m.editedAt
                  ? " · Edited"
                  : ""
              return (
                <div key={m.id} className={isMe ? "peso-mini-b-row me" : "peso-mini-b-row admin"}>
                  {editingId === m.id ? (
                    <div className="peso-edit-box">
                      <input
                        type="text"
                        value={editDraft}
                        onChange={function (e) {
                          setEditDraft(e.target.value)
                        }}
                        onKeyDown={function (e) {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            saveEdit(m.id)
                          } else if (e.key === "Escape") {
                            setEditingId("")
                          }
                        }}
                        autoFocus
                      />
                      <div className="peso-edit-btns">
                        <button
                          type="button"
                          className="peso-edit-cancel"
                          onClick={function () {
                            setEditingId("")
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="peso-edit-save"
                          disabled={!editDraft.trim()}
                          onClick={function () {
                            saveEdit(m.id)
                          }}
                        >
                          Update
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="peso-mini-b">{m.text}</div>
                  )}
                  <span className="peso-mini-st">
                    {fmtFull(m.createdAt)}
                    {st}
                  </span>
                  {isMe && editingId !== m.id && (
                    <div className="peso-msg-actions">
                      <button
                        type="button"
                        className="peso-msg-act-btn"
                        onClick={function () {
                          setEditingId(m.id)
                          setEditDraft(m.text)
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="peso-msg-act-btn del"
                        onClick={function () {
                          removeMessage(m.id)
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <form
            className="peso-chat-box-form"
            onSubmit={sendReply}
            style={{
              padding: "10px 12px",
              background: "#fff",
              borderTop: "1px solid #e2e8f0",
              display: "flex",
              gap: "8px",
            }}
          >
            <input
              type="text"
              value={draft}
              onChange={function (e) {
                setDraft(e.target.value)
              }}
              placeholder="Aa · Message PESO Help Desk..."
              style={{
                flex: 1,
                padding: "8px 12px",
                borderRadius: "10px",
                border: "1.5px solid #cbd5e1",
                fontSize: "13px",
                outline: "none",
              }}
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              style={{
                padding: "8px 14px",
                borderRadius: "10px",
                border: "none",
                background: !draft.trim() || sending ? "#cbd5e1" : "linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)",
                color: "#fff",
                fontWeight: 600,
                fontSize: "12.8px",
                cursor: !draft.trim() || sending ? "not-allowed" : "pointer",
              }}
            >
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  )
}