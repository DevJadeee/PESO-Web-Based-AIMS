import { useEffect, useMemo, useRef, useState } from 'react';
import '../applicant/ApplicantMessages.css';
function fmtDate(iso) { const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; return d.toDateString() === new Date().toDateString() ? 'Today · ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function fmtDateTime(iso) { const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
function fmtShort(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
export default function AdminHelpDesk() {
  const [threads, setThreads] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [editDraft, setEditDraft] = useState('');
  const saveEdit = async function(msgId) { const text = editDraft.trim(); if (!text || !current?.id) return; await fetch('/api/admin/messages/' + encodeURIComponent(current.id) + '/' + encodeURIComponent(msgId), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ text }) }); setEditingId(''); setEditDraft(''); await loadThreads(); };
  const removeMessage = async function(msgId) { if (!current?.id || !window.confirm('Remove this PESO reply? It will also be removed from the applicant view.')) return; await fetch('/api/admin/messages/' + encodeURIComponent(current.id) + '/' + encodeURIComponent(msgId), { method: 'DELETE', credentials: 'include' }); if (editingId === msgId) setEditingId(''); await loadThreads(); };
  const bottomRef = useRef(null);
  const loadThreads = async function() {
    try {
      const r = await fetch('/api/admin/messages', { credentials: 'include' });
      const data = await r.json();
      if (data?.threads) {
        setThreads(data.threads);
        setActiveId(function(prev) { return prev && data.threads.some(function(t) { return t.id === prev; }) ? prev : (data.threads[0]?.id || ''); });
      }
    } catch {}
  };
  useEffect(function() { loadThreads(); const id = setInterval(loadThreads, 5000); return function() { clearInterval(id); }; }, []);
  const current = threads.find(function(t) { return t.id === activeId; }) || threads[0];
  useEffect(function() {
    if (!current?.id) return;
    if ((current.unreadCount || 0) > 0) {
      fetch('/api/admin/messages/' + encodeURIComponent(current.id) + '/seen', { method: 'POST', credentials: 'include' }).then(loadThreads).catch(function() {});
    }
  }, [current?.id, current?.unreadCount]);
  useEffect(function() { if (bottomRef.current) bottomRef.current.scrollIntoView({ behavior: 'smooth' }); }, [current?.id, current?.messages?.length]);
  const filtered = useMemo(function() {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(function(t) { return String(t.applicantName || '').toLowerCase().includes(q) || String(t.applicantEmail || '').toLowerCase().includes(q) || String(t.title || '').toLowerCase().includes(q); });
  }, [threads, search]);
  const sendReply = async function(preset) {
    const text = String(preset !== undefined ? preset : draft).trim();
    if (!text || !current?.id || sending) return;
    setSending(true);
    try {
      await fetch('/api/admin/messages/' + encodeURIComponent(current.id) + '/reply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ text, adminName: 'PESO Agoo Admin' }) });
      if (preset === undefined) setDraft('');
      await loadThreads();
    } finally { setSending(false); }
  };
  let lastDay = '';
  return (
    <section className='peso-msg-shell'>
      <aside className='peso-msg-side'>
        <div className='peso-msg-side-head'>
          <h2>PESO Help Desk Inbox</h2>
          <input className='peso-msg-search' type='search' value={search} onChange={function(e) { setSearch(e.target.value); }} placeholder='Search applicant name or email...' />
        </div>
        <div className='peso-msg-list'>
          {filtered.length === 0 && <p style={{ padding: '1rem', color: '#64748b', fontSize: '.82rem' }}>No applicant inquiries yet.</p>}
          {filtered.map(function(t) {
            const last = (t.messages || [])[t.messages.length - 1];
            const ini = String(t.applicantName || 'AP').slice(0, 2).toUpperCase();
            return (
              <button key={t.id} type='button' className={t.id === current?.id ? 'peso-thread-btn active' : 'peso-thread-btn'} onClick={function() { setActiveId(t.id); }}>
                <div className='peso-msg-av'>{t.applicantPhoto ? <img src={t.applicantPhoto} alt='' className='peso-av-img' /> : ini}</div>
                <div className='peso-thread-meta'>
                  <div className='peso-thread-top'><strong>{t.applicantName || t.applicantEmail}</strong><time>{last ? fmtShort(last.createdAt) : ''}</time></div>
                  <p className='peso-thread-prev'>{t.unreadCount > 0 ? ('● ' + t.unreadCount + ' new · ') : ''}{last ? last.text : t.title}</p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>
      <div className='peso-msg-main'>
        {current ? (
          <>
            <div className='peso-chat-head'>
              <div className='peso-chat-title'>
                <div className='peso-msg-av'>{current.applicantPhoto ? <img src={current.applicantPhoto} alt='' className='peso-av-img' /> : String(current.applicantName || 'AP').slice(0, 2).toUpperCase()}</div>
                <div><h3>{current.applicantName} <span className='peso-verified'>{current.title}</span></h3><p className='peso-chat-sub' style={{ color: '#475569' }}>{current.applicantEmail}</p></div>
              </div>
            </div>
            <div className='peso-chat-body'>
              {(current.messages || []).map(function(m) {
                const dayKey = fmtDate(m.createdAt); const showDay = dayKey && dayKey !== lastDay; if (showDay) lastDay = dayKey;
                const isAdmin = m.sender === 'admin';
                return (
                  <div key={m.id} style={{ display: 'flex', flexDirection: 'column' }}>
                    {showDay && <div className='peso-date-pill'>{dayKey}</div>}
                    <div className={isAdmin ? 'peso-bubble-row me' : 'peso-bubble-row admin'}>
                      {!isAdmin && <div className='peso-mini-av'>{current.applicantPhoto ? <img src={current.applicantPhoto} alt='' className='peso-av-img' /> : String(current.applicantName || 'AP').slice(0, 2).toUpperCase()}</div>}
                      <div className='peso-bubble-col'>
                        {!isAdmin && <span className='peso-sender-tag'>{m.senderName || current.applicantName}</span>}
                        {editingId === m.id ? (<div className='peso-edit-box'><textarea rows={2} value={editDraft} onChange={function(e) { setEditDraft(e.target.value); }} onKeyDown={function(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(m.id); } else if (e.key === 'Escape') { setEditingId(''); } }} autoFocus /><div className='peso-edit-btns'><button type='button' className='peso-edit-cancel' onClick={function() { setEditingId(''); }}>Cancel</button><button type='button' className='peso-edit-save' disabled={!editDraft.trim()} onClick={function() { saveEdit(m.id); }}>Update</button></div></div>) : (<div className='peso-bubble'>{m.text}</div>)}
                        <span className='peso-stamp'>{fmtDateTime(m.createdAt)}{(m.editedAt ? ' · Edited' : '') + (!isAdmin && m.seenByAdmin ? ' · Marked Seen ✓✓' : '')}</span>{isAdmin && editingId !== m.id && (<div className='peso-msg-actions'><button type='button' className='peso-msg-act-btn' onClick={function() { setEditingId(m.id); setEditDraft(m.text); }}>Edit</button><button type='button' className='peso-msg-act-btn del' onClick={function() { removeMessage(m.id); }}>Remove</button></div>)}
                      </div>
                    </div>{isAdmin && <div className='peso-mini-av peso-logo-av' title='PESO Agoo Admin'><img src='/peso-logo.svg' alt='PESO' className='peso-av-img' /></div>}</div>
                );
              })}
              <div ref={bottomRef} />
            </div>
            <div className='peso-quick-bar'>
              {['Thank you for reaching out to PESO Agoo. We are reviewing your concern.', 'Please visit the PESO Agoo Municipal Office with a valid ID and updated resume.', 'Your application has been forwarded to the hiring employer.'].map(function(q) {
                return <button key={q} type='button' className='peso-quick-chip' onClick={function() { sendReply(q); }}>{q}</button>;
              })}
            </div>
            <form className='peso-composer' onSubmit={function(e) { e.preventDefault(); sendReply(); }}>
              <textarea rows={1} value={draft} onChange={function(e) { setDraft(e.target.value); }} onKeyDown={function(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply(); } }} placeholder='Reply as PESO Agoo Admin...' />
              <button type='submit' className='peso-send-btn' disabled={!draft.trim() || sending}>{sending ? 'Sending...' : 'Send Reply'}</button>
            </form>
          </>
        ) : <div style={{ margin: 'auto', color: '#64748b' }}>Select an applicant conversation to view and reply.</div>}
      </div>
    </section>
  );
}