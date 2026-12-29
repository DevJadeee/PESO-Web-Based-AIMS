import { useEffect, useMemo, useRef, useState } from 'react';

const PAGE_SIZE = 25;

function fmtDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return 'Today · ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtDateTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return (
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) +
    ' · ' +
    d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  );
}

function fmtListTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getInitials(name, email) {
  const src = (name || email || 'AP').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export default function EmployerMessages() {
  const [threads, setThreads] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'unread' | 'read'
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [editDraft, setEditDraft] = useState('');
  const [empLogo, setEmpLogo] = useState('');
  const [empName, setEmpName] = useState('Employer');
  const bottomRef = useRef(null);

  const loadThreads = async function () {
    try {
      const r = await fetch('/api/employer/messages', { credentials: 'include' });
      const data = await r.json();
      if (data?.threads) {
        setThreads(data.threads);
        setActiveId(function (prev) {
          return prev && data.threads.some(function (t) { return t.id === prev; })
            ? prev
            : (data.threads[0]?.id || '');
        });
      }
    } catch {}
  };

  useEffect(function () {
    loadThreads();
    fetch('/api/employer/profile', { credentials: 'include' }).then(r => r.json()).then(d => { const x = d?.profile || d || {}; if (x.logo) setEmpLogo(x.logo); if (x.company_name || x.name) setEmpName(x.company_name || x.name); }).catch(() => {});
    const id = setInterval(loadThreads, 5000);
    return function () { clearInterval(id); };
  }, []);

  const current = threads.find(function (t) { return t.id === activeId; }) || null;

  useEffect(function () {
    if (!current?.id) return;
    if ((current.unreadCount || 0) > 0) {
      fetch('/api/employer/messages/seen', {
        method: 'POST',
        credentials: 'include',
      })
        .then(loadThreads)
        .catch(function () {});
    }
  }, [current?.id, current?.unreadCount]);

  useEffect(function () {
    if (bottomRef.current) bottomRef.current.scrollIntoView({ behavior: 'smooth' });
  }, [current?.id, current?.messages?.length]);

  // Reset pagination when search or filter changes
  useEffect(function () {
    setVisibleCount(PAGE_SIZE);
  }, [search, filter]);

  const counts = useMemo(function () {
    const unread = threads.filter(function (t) { return (t.unreadCount || 0) > 0; }).length;
    return { all: threads.length, unread, read: threads.length - unread };
  }, [threads]);

  const filtered = useMemo(function () {
    const q = search.trim().toLowerCase();
    const list = threads.filter(function (t) {
      const isUnread = (t.unreadCount || 0) > 0;
      if (filter === 'unread' && !isUnread) return false;
      if (filter === 'read' && isUnread) return false;
      if (!q) return true;
      return (
        String(t.applicantName || '').toLowerCase().includes(q) ||
        String(t.applicantEmail || '').toLowerCase().includes(q) ||
        String(t.title || '').toLowerCase().includes(q)
      );
    });

    // Sort unread first, then by latest message date descending
    return list.slice().sort(function (a, b) {
      const pa = (a.pinned || a.id === "employer:peso-admin") ? 1 : 0; const pb = (b.pinned || b.id === "employer:peso-admin") ? 1 : 0; if (pa !== pb) return pb - pa;
      const ua = (a.unreadCount || 0) > 0 ? 1 : 0;
      const ub = (b.unreadCount || 0) > 0 ? 1 : 0;
      if (ua !== ub) return ub - ua;
      const ta = new Date((a.messages?.[a.messages.length - 1]?.createdAt) || 0).getTime();
      const tb = new Date((b.messages?.[b.messages.length - 1]?.createdAt) || 0).getTime();
      return tb - ta;
    });
  }, [threads, search, filter]);

  const displayedThreads = filtered.slice(0, visibleCount);
  const remainingCount = Math.max(0, filtered.length - displayedThreads.length);

  const sendReply = async function (preset) {
    const text = String(preset !== undefined ? preset : draft).trim();
    if (!text || !current?.id || sending) return;
    setSending(true);
    try {
      await fetch('/api/admin/messages/' + encodeURIComponent(current.id) + '/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ text, adminName: empName || 'Employer', senderLogo: empLogo || '', employerLogo: empLogo || '' }),
      });
      if (preset === undefined) setDraft('');
      await loadThreads();
    } finally {
      setSending(false);
    }
  };

  const saveEdit = async function (msgId) {
    const text = editDraft.trim();
    if (!text || !current?.id) return;
    await fetch('/api/admin/messages/' + encodeURIComponent(current.id) + '/' + encodeURIComponent(msgId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ text }),
    });
    setEditingId('');
    setEditDraft('');
    await loadThreads();
  };

  const removeMessage = async function (msgId) {
    if (!current?.id || !window.confirm('Remove this message?')) return;
    await fetch('/api/admin/messages/' + encodeURIComponent(current.id) + '/' + encodeURIComponent(msgId), {
      method: 'DELETE',
      credentials: 'include',
    });
    if (editingId === msgId) setEditingId('');
    await loadThreads();
  };

      const deleteThread = async function (threadId, name) {
      if (!threadId) return;
      const label = name || 'this applicant';
      if (!window.confirm('Delete the entire conversation with ' + label + '? This cannot be undone.')) return;
      try {
        const r = await fetch('/api/admin/messages/' + encodeURIComponent(threadId), { method: 'DELETE', credentials: 'include' });
        if (!r.ok) throw new Error('Failed');
        if (activeId === threadId) setActiveId('');
        await loadThreads();
      } catch {
        alert('Unable to delete this conversation.');
      }
    };
  const toggleSelect = function (id) {
    setSelectedIds(function (prev) {
      return prev.includes(id) ? prev.filter(function (x) { return x !== id; }) : prev.concat([ id ]);
    });
  };
  const allVisibleSelected = displayedThreads.length > 0 && displayedThreads.every(function (t) { return selectedIds.includes(t.id); });
  const toggleSelectAll = function () {
    if (allVisibleSelected) {
      setSelectedIds(prev => prev.filter(id => !displayedThreads.some(t => t.id === id)));
    } else {
      const ids = displayedThreads.map(function (t) { return t.id; });
      setSelectedIds((prev) => Array.from(new Set(prev.concat(ids))));
    }
  };
  const deleteSelected = async function () {
    if (!selectedIds.length || deletingBulk) return;
    if (!window.confirm(selectedIds.length === 1 ? 'Are you sure you want to delete this conversation?' : 'Are you sure you want to delete these ' + selectedIds.length + ' conversations?')) return;
    setDeletingBulk(true);
    try {
      for (const id of selectedIds) {
        await fetch('/api/admin/messages/' + encodeURIComponent(id), { method: 'DELETE', credentials: 'include' });
      }
      if (selectedIds.includes(activeId))setActiveId('');
      setSelectedIds([]);
      await loadThreads();
    } catch {
      alert('Unable to delete some conversations.');
    } finally {
      setDeletingBulk(false);
    }
  };
  let lastDay = '';

  return (
    <section className="hd-shell">
      <style>{`
        .hd-shell {
          display: grid;
          grid-template-columns: 365px minmax(0, 1fr);
          height: calc(100vh - 140px);
          min-height: 540px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 8px 28px rgba(15, 23, 42, 0.06);
          font-family: inherit;
        }
        @media (max-width: 860px) {
          .hd-shell { grid-template-columns: 1fr; height: auto; min-height: 600px; }
          .hd-side { max-height: 320px; border-right: none !important; border-bottom: 1px solid #e2e8f0; }
        }
        .hd-side {
          display: flex;
          flex-direction: column;
          background: #f8fafc;
          border-right: 1px solid #e2e8f0;
          min-height: 0;
        }
        .hd-side-head {
          padding: 16px 14px 12px;
          border-bottom: 1px solid #e2e8f0;
          background: #ffffff;
        }
        .hd-title-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }
        .hd-title-row h2 {
          margin: 0;
          font-size: 15px;
          font-weight: 700;
          color: #0f172a;
        }
        .hd-total-pill {
          font-size: 11px;
          font-weight: 600;
          color: #475569;
          background: #f1f5f9;
          padding: 2px 8px;
          border-radius: 999px;
        }
        .hd-search {
          width: 100%;
          box-sizing: border-box;
          padding: 8px 12px;
          border-radius: 10px;
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          font-size: 13px;
          color: #0f172a;
          outline: none;
          transition: border-color .15s, background .15s;
        }
        .hd-search:focus {
          border-color: #2563eb;
          background: #ffffff;
        }
        .hd-tabs { display: flex; align-items: center; gap: 5px; margin-top: 10px; }
.hd-inline-all { display: inline-flex; align-items: center; cursor: pointer; padding: 0 2px; flex-shrink: 0; }
.hd-inline-all input { width: 15px; height: 15px; accent-color: #2563eb; cursor: pointer; }
        .hd-tabs {
          display: flex;
          gap: 6px;
          margin-top: 10px;
        }
        .hd-tab {
          flex: 1;
          padding: 6px 4px;
          border-radius: 8px;
          border: 1px solid transparent;
          background: transparent;
          font-size: 12px;
          font-weight: 600;
          color: #64748b;
          cursor: pointer;
          transition: all .15s;
        }
        .hd-tab:hover { background: #f1f5f9; color: #334155; }
        .hd-tab.active {
          background: #eff6ff;
          color: #1d4ed8;
          border-color: #bfdbfe;
        }
                .hd-bulk-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; background: #ffffff; border-bottom: 1px solid #e2e8f0; font-size: 12px; color: #334155; }
        .hd-sel-all { display: flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 600; }
        .hd-sel-all input, .hd-row-chk { width: 15px; height: 15px; accent-color: #2563eb; cursor: pointer; flex-shrink: 0; }
        .hd-row-chk { margin-top: 11px; }
        .hd-bulk-del { padding: 4px 10px; border-radius: 7px; border: 1px solid #fecaca; background: #fef2f2; color: #dc2626; font-size: 11.5px; font-weight: 600; cursor: pointer; }
        .hd-bulk-del:hover { background: #fee2e2; }
        .hd-bulk-del:disabled { opacity: 0.5; cursor: not-allowed; }
        .hd-list {
          flex: 1;
          overflow-y: auto;
          padding: 8px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .hd-empty {
          padding: 24px 16px;
          text-align: center;
          color: #64748b;
          font-size: 13px;
        }
        .hd-item {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          width: 100%;
          text-align: left;
          padding: 10px;
          border-radius: 11px;
          border: 1px solid transparent;
          background: transparent;
          cursor: pointer;
          transition: background .12s, border-color .12s;
        }
        .hd-item:hover { background: #f1f5f9; }
        .hd-item.active {
          background: #eff6ff;
          border-color: #bfdbfe;
        }
        .hd-av {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          flex-shrink: 0;
          background: #e2e8f0;
          color: #1e293b;
          font-size: 12px;
          font-weight: 700;
          display: grid;
          place-items: center;
          overflow: hidden;
        }
        .hd-av img { width: 100%; height: 100%; object-fit: cover; }
        .hd-meta { flex: 1; min-width: 0; }
        .hd-row-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
          margin-bottom: 2px;
        }
        .hd-name {
          font-size: 13px;
          font-weight: 600;
          color: #0f172a;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .hd-item.unread .hd-name { font-weight: 700; }
        .hd-time {
          font-size: 11px;
          color: #64748b;
          flex-shrink: 0;
        }
        .hd-row-bot {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
        }
        .hd-prev {
          margin: 0;
          font-size: 12px;
          color: #64748b;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          flex: 1;
        }
        .hd-item.unread .hd-prev { color: #1e293b; font-weight: 500; }
        .hd-badge {
          background: #2563eb;
          color: #ffffff;
          font-size: 10px;
          font-weight: 700;
          min-width: 18px;
          height: 18px;
          padding: 0 5px;
          border-radius: 999px;
          display: inline-grid;
          place-items: center;
          flex-shrink: 0;
        }
        .hd-more-btn {
          margin: 6px auto 4px;
          padding: 7px 14px;
          border-radius: 9px;
          border: 1px solid #cbd5e1;
          background: #ffffff;
          color: #334155;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .hd-more-btn:hover { background: #f8fafc; border-color: #94a3b8; }
        .hd-main {
          display: flex;
          flex-direction: column;
          min-height: 0;
          background: #ffffff;
        }
        .hd-head {
          padding: 14px 20px;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          background: #ffffff;
        }
        .hd-head-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
        .hd-head h3 {
          margin: 0;
          font-size: 15px;
          font-weight: 700;
          color: #0f172a;
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .hd-subject {
          font-size: 11px;
          font-weight: 600;
          color: #1d4ed8;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          padding: 2px 8px;
          border-radius: 999px;
        }
        .hd-sub {
          margin: 2px 0 0;
          font-size: 12px;
          color: #64748b;
        }
                .hd-del-thread { padding: 5px 10px; border-radius: 8px; border: 1px solid #fecaca; background: #fef2f2; color: #dc2626; font-size: 12px; font-weight: 600; cursor: pointer; }
        .hd-del-thread:hover { background: #fee2e2; }
        .hd-msg-count {
          font-size: 11px;
          font-weight: 600;
          color: #64748b;
          background: #f1f5f9;
          padding: 4px 10px;
          border-radius: 999px;
          flex-shrink: 0;
        }
        .hd-body {
          flex: 1;
          overflow-y: auto;
          padding: 18px 20px;
          background: #f8fafc;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .hd-day {
          align-self: center;
          font-size: 11px;
          font-weight: 600;
          color: #64748b;
          background: #e2e8f0;
          padding: 3px 12px;
          border-radius: 999px;
          margin: 8px 0;
        }
        .hd-brow {
          display: flex;
          align-items: flex-end;
          gap: 8px;
          max-width: 78%;
        }
        .hd-brow.me { align-self: flex-end; flex-direction: row-reverse; }
        .hd-brow.them { align-self: flex-start; }
        .hd-mini-av {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          flex-shrink: 0;
          background: #e2e8f0;
          color: #1e293b;
          font-size: 10px;
          font-weight: 700;
          display: grid;
          place-items: center;
          overflow: hidden;
        }
        .hd-mini-av img { width: 100%; height: 100%; object-fit: cover; }
        .hd-bcol { display: flex; flex-direction: column; }
        .hd-brow.me .hd-bcol { align-items: flex-end; }
        .hd-sender { font-size: 11px; font-weight: 600; color: #64748b; margin-bottom: 3px; }
        .hd-bubble {
          padding: 10px 14px;
          border-radius: 14px;
          font-size: 13.5px;
          line-height: 1.45;
          white-space: pre-wrap;
          word-break: break-word;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
        }
        .hd-brow.them .hd-bubble {
          background: #ffffff;
          color: #0f172a;
          border: 1px solid #e2e8f0;
          border-bottom-left-radius: 4px;
        }
        .hd-brow.me .hd-bubble {
          background: #2563eb;
          color: #ffffff;
          border-bottom-right-radius: 4px;
        }
        .hd-stamp-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 4px;
        }
        .hd-stamp { font-size: 10.5px; color: #94a3b8; }
        .hd-act {
          border: none;
          background: none;
          font-size: 11px;
          font-weight: 600;
          color: #64748b;
          cursor: pointer;
          padding: 0;
        }
        .hd-act:hover { color: #1d4ed8; }
        .hd-act.del:hover { color: #dc2626; }
        .hd-edit-box {
          background: #ffffff;
          border: 1px solid #93c5fd;
          border-radius: 12px;
          padding: 8px;
          min-width: 240px;
        }
        .hd-edit-box textarea {
          width: 100%;
          box-sizing: border-box;
          border: none;
          outline: none;
          font-size: 13px;
          resize: vertical;
          font-family: inherit;
        }
        .hd-edit-btns {
          display: flex;
          justify-content: flex-end;
          gap: 6px;
          margin-top: 6px;
        }
        .hd-edit-btns button {
          padding: 4px 10px;
          border-radius: 7px;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          border: 1px solid #cbd5e1;
          background: #ffffff;
        }
        .hd-edit-btns .save {
          background: #2563eb;
          color: #ffffff;
          border-color: #2563eb;
        }
        .hd-quick {
          display: flex;
          gap: 8px;
          padding: 8px 16px;
          border-top: 1px solid #e2e8f0;
          background: #ffffff;
          overflow-x: auto;
        }
        .hd-chip {
          flex-shrink: 0;
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          color: #334155;
          font-size: 11.5px;
          font-weight: 500;
          cursor: pointer;
          transition: all .15s;
        }
        .hd-chip:hover {
          background: #eff6ff;
          border-color: #93c5fd;
          color: #1d4ed8;
        }
        .hd-composer {
          display: flex;
          align-items: flex-end;
          gap: 10px;
          padding: 12px 16px;
          border-top: 1px solid #e2e8f0;
          background: #ffffff;
        }
        .hd-composer textarea {
          flex: 1;
          padding: 10px 12px;
          border-radius: 12px;
          border: 1px solid #cbd5e1;
          font-size: 13.5px;
          font-family: inherit;
          resize: none;
          max-height: 110px;
          outline: none;
        }
        .hd-composer textarea:focus { border-color: #2563eb; }
        .hd-send {
          padding: 10px 18px;
          border-radius: 12px;
          border: none;
          background: #2563eb;
          color: #ffffff;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .hd-send:disabled { background: #94a3b8; cursor: not-allowed; }
        .hd-placeholder {
          margin: auto;
          text-align: center;
          color: #64748b;
          padding: 24px;
        }
        .hd-placeholder strong { display: block; color: #334155; font-size: 15px; margin-bottom: 4px; }
      `}</style>

      <aside className="hd-side">
        <div className="hd-side-head">
          <div className="hd-title-row">
            <h2>Employer Messages</h2>
            <span className="hd-total-pill">{counts.all} total</span>
          </div>
          <input
            className="hd-search"
            type="search"
            value={search}
            onChange={function (e) { setSearch(e.target.value); }}
            placeholder="Search name, email, or subject..."
          />
          <div className="hd-tabs"><label className="hd-inline-all" title="Select all visible"><input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} /></label>
            <button
              type="button"
              className={filter === 'all' ? 'hd-tab active' : 'hd-tab'}
              onClick={function () { setFilter('all'); }}
            >
              All ({counts.all})
            </button>
            <button
              type="button"
              className={filter === 'unread' ? 'hd-tab active' : 'hd-tab'}
              onClick={function () { setFilter('unread'); }}
            >
              Unread ({counts.unread})
            </button>
            <button
              type="button"
              className={filter === 'read' ? 'hd-tab active' : 'hd-tab'}
              onClick={function () { setFilter('read'); }}
            >
              Read ({counts.read})
            </button>
          </div>
        </div>

                {selectedIds.length > 0 && (<div className="hd-bulk-bar"><span>{selectedIds.length} selected</span><button type="button" className="hd-bulk-del" title="Delete selected" aria-label="Delete selected" disabled={deletingBulk} onClick={deleteSelected} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '5px 8px' }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg></button></div>)}
        <div className="hd-list">
          {displayedThreads.length === 0 && (
            <div className="hd-empty">
              {search ? 'No conversations match your search.' : 'No messages in this view.'}
            </div>
          )}

          {displayedThreads.map(function (t) {
            const last = (t.messages || [])[(t.messages || []).length - 1];
            const isUnread = (t.unreadCount || 0) > 0;
            const isActive = t.id === current?.id;
            return (
              <button
                key={t.id}
                type="button"
                className={'hd-item' + (isActive ? ' active' : '') + (isUnread ? ' unread' : '')}
                onClick={function () { setActiveId(t.id); }}
              >
                {(t.pinned || t.id === "employer:peso-admin") ? <span title="Pinned" style={{ fontSize: 11, fontWeight: 700, color: "#1d4ed8", marginTop: 11, flexShrink: 0 }}>PIN</span> : <input type="checkbox" className="hd-row-chk" checked={selectedIds.includes(t.id)} onClick={function (e) { e.stopPropagation(); }} onChange={function () { toggleSelect(t.id); }} />}<div className="hd-av">
                  {t.applicantPhoto
                    ? <img src={t.applicantPhoto} alt="" />
                    : getInitials(t.applicantName, t.applicantEmail)}
                </div>
                <div className="hd-meta">
                  <div className="hd-row-top">
                    <span className="hd-name">{t.applicantName || t.applicantEmail}{(t.pinned || t.id === "employer:peso-admin") && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: "#1d4ed8", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "1px 6px", borderRadius: 999 }}>Pinned</span>}</span>
                    <span className="hd-time">{last ? fmtListTime(last.createdAt) : ''}</span>
                  </div>
                  <div className="hd-row-bot">
                    <p className="hd-prev">{last ? last.text : t.title}</p>
                    {isUnread && <span className="hd-badge">{t.unreadCount}</span>}
                  </div>
                </div>
              </button>
            );
          })}

          {remainingCount > 0 && (
            <button
              type="button"
              className="hd-more-btn"
              onClick={function () { setVisibleCount(function (c) { return c + PAGE_SIZE; }); }}
            >
              Load more ({remainingCount} remaining)
            </button>
          )}
        </div>
      </aside>

      <div className="hd-main">
        {current ? (
          <>
            <div className="hd-head">
              <div className="hd-head-left">
                <div className="hd-av">
                  {current.applicantPhoto
                    ? <img src={current.applicantPhoto} alt="" />
                    : getInitials(current.applicantName, current.applicantEmail)}
                </div>
                <div>
                  <h3>
                    {current.applicantName || 'Applicant'}
                    {current.title && <span className="hd-subject">{current.title}</span>}
                  </h3>
                  <p className="hd-sub">{current.applicantEmail}</p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}><span className="hd-msg-count">{(current.messages || []).length} {((current.messages || []).length === 1 ? 'message' : 'messages')}</span></div>
            </div>

            <div className="hd-body">
              {(current.messages || []).map(function (m) {
                const dayKey = fmtDate(m.createdAt);
                const showDay = dayKey && dayKey !== lastDay;
                if (showDay) lastDay = dayKey;
                const isAdmin = m.sender === 'admin' && !(current.id === 'employer:peso-admin' && m.senderName && /PESO.*Admin/i.test(m.senderName));
                return (
                  <div key={m.id} style={{ display: 'flex', flexDirection: 'column' }}>
                    {showDay && <div className="hd-day">{dayKey}</div>}
                    <div className={'hd-brow ' + (isAdmin ? 'me' : 'them')}>
                      <div className="hd-mini-av" title={isAdmin ? 'Employer' : current.applicantName}>
                        {isAdmin ? (
                          empLogo ? <img src={empLogo} alt={empName} /> : getInitials(empName, '')
                        ) : current.applicantPhoto ? (
                          <img src={current.applicantPhoto} alt="" />
                        ) : (
                          getInitials(current.applicantName, current.applicantEmail)
                        )}
                      </div>
                      <div className="hd-bcol">
                        {!isAdmin && <span className="hd-sender">{m.senderName || current.applicantName}</span>}
                        {editingId === m.id ? (
                          <div className="hd-edit-box">
                            <textarea
                              rows={2}
                              value={editDraft}
                              onChange={function (e) { setEditDraft(e.target.value); }}
                              onKeyDown={function (e) {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  saveEdit(m.id);
                                } else if (e.key === 'Escape') {
                                  setEditingId('');
                                }
                              }}
                              autoFocus
                            />
                            <div className="hd-edit-btns">
                              <button type="button" onClick={function () { setEditingId(''); }}>Cancel</button>
                              <button
                                type="button"
                                className="save"
                                disabled={!editDraft.trim()}
                                onClick={function () { saveEdit(m.id); }}
                              >
                                Update
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="hd-bubble">{m.text}</div>
                        )}
                        <div className="hd-stamp-row">
                          <span className="hd-stamp">
                            {fmtDateTime(m.createdAt)}
                            {m.editedAt ? ' · Edited' : ''}
                            {!isAdmin && m.seenByAdmin ? ' · Seen ✓✓' : ''}
                          </span>
                          {isAdmin && editingId !== m.id && (
                            <>
                              <button
                                type="button"
                                className="hd-act"
                                onClick={function () { setEditingId(m.id); setEditDraft(m.text); }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="hd-act del"
                                onClick={function () { removeMessage(m.id); }}
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <div className="hd-quick">
              {[
                'Thank you for your application. We are reviewing your profile.',
                'Are you available for an interview this week?',
                'Please bring a valid ID and updated resume to the interview.',
              ].map(function (q) {
                return (
                  <button
                    key={q}
                    type="button"
                    className="hd-chip"
                    onClick={function () { sendReply(q); }}
                  >
                    {q}
                  </button>
                );
              })}
            </div>

            <form
              className="hd-composer"
              onSubmit={function (e) { e.preventDefault(); sendReply(); }}
            >
              <textarea
                rows={1}
                value={draft}
                onChange={function (e) { setDraft(e.target.value); }}
                onKeyDown={function (e) {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendReply();
                  }
                }}
                placeholder="Write a reply to the applicant... (Enter to send)"
              />
              <button type="submit" className="hd-send" disabled={!draft.trim() || sending}>
                {sending ? 'Sending...' : 'Send Reply'}
              </button>
            </form>
          </>
        ) : (
          <div className="hd-placeholder">
            <strong>Select a conversation</strong>
            Choose an applicant inquiry from the left to view the full history and reply.
          </div>
        )}
      </div>
    </section>
  );
}