import { useEffect, useRef, useState } from 'react'
import { api } from '../../services/api'
export default function NotificationCenter() {
  const wrapRef = useRef(null)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const loadNotifications = async function() {
    setLoading(true)
    try {
      const result = await api.notifications.list()
      let prefs = {}; try { prefs = JSON.parse(localStorage.getItem('peso-settings:active') || '{}') } catch {}
      const list = (result.notifications || []).filter(function(item) {
        const t = String(item.type || '').toLowerCase()
        if (prefs.emailApplicationUpdates === false && (t.includes('application') || t.includes('status') || t.includes('shortlist'))) return false
        if (prefs.emailJobMatches === false && (t.includes('job') || t.includes('match'))) return false
        if (prefs.inAppInterviewReminders === false && (t.includes('interview') || t.includes('program') || t.includes('reminder'))) return false
        return true
      })
      try { if (window.location.pathname.includes("/admin")) { const ar = await fetch("/api/admin/messages", { credentials: "include" }); if (ar.ok) { const ad = await ar.json(); const admItems = (ad.threads || []).filter(function(t){ return (Number(t.unreadCount) || 0) > 0; }).map(function(t){ const msgs = t.messages || []; const last = msgs[msgs.length - 1] || {}; const who = t.id === "employer:peso-admin" ? "Employer" : (t.applicantName || t.applicantEmail || "Applicant"); return { id: "adm-msg-" + t.id, type: "new_message", title: "New message from " + who, message: last.text || (t.unreadCount + " unread message(s)"), created_at: last.createdAt || t.updatedAt || new Date().toISOString(), read: false, action_url: "/admin/messages" }; }); list.unshift.apply(list, admItems); } } } catch {}
      try { if (window.location.pathname.includes("/employer") && !window.location.pathname.includes("/admin")) { const mr = await fetch("/api/employer/messages", { credentials: "include" }); if (mr.ok) { const md = await mr.json(); const empItems = (md.threads || []).filter(function(t){ return (Number(t.unreadCount) || 0) > 0; }).map(function(t){ const msgs = t.messages || []; const last = msgs[msgs.length - 1] || {}; const who = t.id === "employer:peso-admin" ? "PESO Admin" : (t.applicantName || t.applicantEmail || "Applicant"); return { id: "emp-msg-" + t.id, type: "new_message", title: "New message from " + who, message: last.text || (t.unreadCount + " unread message(s)"), created_at: last.createdAt || t.updatedAt || new Date().toISOString(), read: false, action_url: "/employer/messages" }; }); list.unshift.apply(list, empItems); } } } catch {} setNotifications(list); setUnreadCount(list.filter(function(i){ return !i.read }).length)
      setSelectedIds(function(prev){ return prev.filter(function(id){ return list.some(function(n){ return n.id === id }) }) })
    } catch { setNotifications([]); setUnreadCount(0) } finally { setLoading(false) }
  }
  useEffect(function() { loadNotifications(); const t = setInterval(loadNotifications, 30000); const onDoc = function(e) { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }; window.addEventListener('peso-settings-updated', loadNotifications); document.addEventListener('mousedown', onDoc); return function() { clearInterval(t); window.removeEventListener('peso-settings-updated', loadNotifications); document.removeEventListener('mousedown', onDoc) } }, [])
  const handleOpen = async function() { const next = !open; setOpen(next); if (next) { setUnreadCount(0); setNotifications(function(p){ return p.map(function(i){ return { ...i, read: true } }) }); try { if (window.location.pathname.includes("/employer") && !window.location.pathname.includes("/admin")) { await fetch("/api/employer/messages/seen", { method: "POST", credentials: "include" }); window.dispatchEvent(new Event("employer-messages-seen")); } if (window.location.pathname.includes("/admin")) { await fetch("/api/admin/messages/seen-all", { method: "POST", credentials: "include" }); } } catch {} try { await api.notifications.markAllRead(); } catch {} } }
  const handleNavigate = function(url) { if (!url) return; window.history.pushState({}, '', url.startsWith('/') ? url : '/' + url); window.dispatchEvent(new PopStateEvent('popstate')); setOpen(false) }
  const toggleSelect = function(e, id) { e.stopPropagation(); setSelectedIds(function(p){ return p.includes(id) ? p.filter(function(x){ return x !== id }) : [...p, id] }) }
  const allSelected = notifications.length > 0 && selectedIds.length === notifications.length
  const toggleSelectAll = function() { setSelectedIds(allSelected ? [] : notifications.map(function(n){ return n.id })) }
  const handleRemoveOne = async function(e, id) { e.stopPropagation(); if (!window.confirm('Remove this notification?')) return; setNotifications(function(p){ return p.filter(function(n){ return n.id !== id }) }); setSelectedIds(function(p){ return p.filter(function(x){ return x !== id }) }); try { await api.notifications.deleteOne(id) } catch {} }
  const handleRemoveSelected = async function() { const targets = selectedIds.length > 0 ? selectedIds : notifications.map(function(n){ return n.id }); if (!targets.length) return; const msg = selectedIds.length > 0 ? ('Remove ' + targets.length + ' selected notification' + (targets.length > 1 ? 's' : '') + '?') : ('Remove all ' + targets.length + ' notification' + (targets.length > 1 ? 's' : '') + '?'); if (!window.confirm(msg)) return; const s = new Set(targets); setNotifications(function(p){ return p.filter(function(n){ return !s.has(n.id) }) }); setSelectedIds([]); try { await api.notifications.deleteBulk(targets) } catch {} }
  return (<div className='notification-center' ref={wrapRef}>
    <button type='button' className='notification-trigger' onClick={handleOpen} aria-label='Notifications' title='Notifications'><svg className='notification-svg' width='19' height='19' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.9' strokeLinecap='round' strokeLinejoin='round'><path d='M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9' /><path d='M10.3 21a1.94 1.94 0 0 0 3.4 0' /></svg>{unreadCount > 0 && <strong className='notification-badge'>{unreadCount}</strong>}</button>
    {open && (<div className='notification-panel' role='dialog' aria-label='Notification center'>
      <div className='notification-header'><div><span className='notification-kicker'>Updates</span><strong>Notifications ({notifications.length})</strong></div>
        {notifications.length > 0 && (<div className='notification-head-actions'>
          <button type='button' className={allSelected ? 'notification-icon-btn active' : 'notification-icon-btn'} onClick={toggleSelectAll} title={allSelected ? 'Unselect all' : 'Select all'}><svg width='15' height='15' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'><rect x='3' y='3' width='18' height='18' rx='4' />{allSelected && <path d='m9 12 2 2 4-4' />}</svg></button>
          <button type='button' className='notification-icon-btn danger' onClick={handleRemoveSelected} title={selectedIds.length > 0 ? ('Remove selected (' + selectedIds.length + ')') : 'Select all & remove'}><svg width='15' height='15' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'><path d='M3 6h18' /><path d='M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' /><path d='M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' /></svg>{selectedIds.length > 0 && <span>{selectedIds.length}</span>}</button>
        </div>)}</div>
      <div className='notification-scroll-list'>
        {loading && !notifications.length && <div className='notification-empty'>Loading notifications…</div>}
        {!loading && !notifications.length && <div className='notification-empty'>You’re all caught up.</div>}
        {notifications.map(function(item) { const checked = selectedIds.includes(item.id); return (<div key={item.id} role='button' tabIndex={0} className={'notification-item ' + (item.read ? 'read' : 'unread') + (checked ? ' selected' : '')} onClick={function() { if (!item.read) api.notifications.markRead(item.id).catch(function(){}); handleNavigate(item.action_url) }}>
          <input type='checkbox' className='notification-check' checked={checked} onChange={function(e){ toggleSelect(e, item.id) }} onClick={function(e){ e.stopPropagation() }} aria-label='Select notification' />
          <div className='notification-body'><div className='notification-meta-row'><span className='notification-type'>{item.type?.replace(/_/g, ' ') || 'Update'}</span><em>{new Date(item.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</em></div><strong>{item.title}</strong><small title={item.message}>{item.message}</small></div>
          <button type='button' className='notification-del-btn' onClick={function(e){ handleRemoveOne(e, item.id) }} title='Remove notification'><svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'><path d='M3 6h18' /><path d='M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' /><path d='M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' /></svg></button>
        </div>) })}
      </div></div>)}</div>)}
