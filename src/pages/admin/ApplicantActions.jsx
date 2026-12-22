import { useEffect, useRef, useState } from 'react';

export default function ApplicantActions({ applicant, onRemove }) {
  const [open, setOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [updating, setUpdating] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
        setStatusOpen(false);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  const copyEmail = async () => {
    if (!applicant.email) return;
    try {
      await navigator.clipboard.writeText(applicant.email);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = applicant.email;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => { setCopied(false); setOpen(false); }, 900);
  };

  const setStatus = async (st) => {
    setUpdating(true);
    try {
      await fetch('/api/applicants/' + applicant.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status: st })
      });
      setStatusOpen(false);
      setOpen(false);
      window.location.reload();
    } catch {
      setUpdating(false);
    }
  };

  return (
    <div className="applicant-actions" ref={menuRef}>
      <button type="button" className="icon-action-btn view" data-tooltip="View applicant" aria-label="View applicant" onClick={() => window.open('/admin/applicants/' + applicant.id, '_self')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
      </button>
      <button type="button" className="icon-action-btn edit" data-tooltip="Edit record" aria-label="Edit record" onClick={() => window.open('/admin/applicants/' + applicant.id + '/edit', '_self')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
      </button>
      <button type="button" className="icon-action-btn delete" data-tooltip="Delete applicant" aria-label="Delete applicant" onClick={() => onRemove(applicant.id)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
      </button>
      <button type="button" className="icon-action-btn more" data-tooltip={open ? '' : 'More actions'} aria-label="More actions" aria-expanded={open} onClick={() => { setOpen((v) => !v); setStatusOpen(false); }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>
      </button>
      {open && (
        <div className="action-menu-dropdown" role="menu">
          <button type="button" className="action-menu-item" disabled={!applicant.email} onClick={() => { if (applicant.email) window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(applicant.email), '_blank', 'noopener,noreferrer'); setOpen(false); }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
            Send email
          </button>
          <button type="button" className="action-menu-item" disabled={!applicant.email} onClick={copyEmail}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            {copied ? 'Copied!' : 'Copy email'}
          </button>
          <button type="button" className="action-menu-item" onClick={() => setStatusOpen((v) => !v)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            Change status
          </button>
          {statusOpen && (<div className="status-dropdown-panel"><label className="status-dropdown-label" htmlFor={"st-"+applicant.id}>Select Status</label><div className="status-select-wrap"><select id={"st-"+applicant.id} className="status-dropdown-select" defaultValue={applicant.status||"Pending"} disabled={updating} onChange={(e)=>setStatus(e.target.value)}>{["Pending","Verified","Shortlisted","Hired","Rejected"].map((st)=>(<option key={st} value={st}>{st}</option>))}</select></div>{updating && <span className="status-updating-note">Updating...</span>}</div>)}
        </div>
      )}
    </div>
  );
}