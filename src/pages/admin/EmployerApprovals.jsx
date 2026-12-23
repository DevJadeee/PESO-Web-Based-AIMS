import { useEffect, useState } from 'react'
import { api } from '../../services/api'

const STATUS_META = {
  pending: { label: 'Pending', bg: '#fef3c7', color: '#92400e', dot: '#d97706' },
  approved: { label: 'Approved', bg: '#dcfce7', color: '#166534', dot: '#16a34a' },
  suspended: { label: 'Suspended', bg: '#fef3c7', color: '#b45309', dot: '#f59e0b' },
  rejected: { label: 'Rejected', bg: '#fee2e2', color: '#991b1b', dot: '#dc2626' },
}

const NEU = {
  bg: '#eef2f6',
  raised: '8px 8px 18px #cfd6df, -8px -8px 18px #ffffff',
  raisedSm: '4px 4px 10px #cfd6df, -4px -4px 10px #ffffff',
  inset: 'inset 4px 4px 8px #cfd6df, inset -4px -4px 8px #ffffff',
  insetSm: 'inset 2px 2px 5px #cfd6df, inset -2px -2px 5px #ffffff',
}

const EyeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
)

const XIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)

export default function EmployerApprovals() {
  const [users, setUsers] = useState([])
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('success')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [filter, setFilter] = useState('pending')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [confirmReject, setConfirmReject] = useState(null)

  const showMsg = (text, type = 'success') => {
    setMessage(text)
    setMessageType(type)
  }

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.admin.settings()
      const list = Array.isArray(res) ? res : (res?.users || [])
      setUsers(list.filter((a) => a.role === 'employer'))
    } catch {
      showMsg('Unable to load employer accounts.', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleStatusChange = async (account, nextStatus) => {
    setBusyId(account.id)
    try {
      if (nextStatus === 'suspended') {
        await api.admin.suspendEmployer(account.id)
        showMsg(`Suspended "${account.company || account.name || 'Employer'}". Email notification sent.`, 'error')
      } else {
        await api.admin.activateEmployer(account.id)
        showMsg(`Activated "${account.company || account.name || 'Employer'}". Email notification sent.`, 'success')
      }
      await load()
    } catch {
      showMsg('Unable to update employer status.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteAccount = async (account) => {
    if (!window.confirm(`Are you sure you want to permanently DELETE "${account.company || account.name || 'Employer'}"? This cannot be undone.`)) return
    setBusyId(account.id)
    try {
      await api.admin.deleteEmployer(account.id)
      showMsg(`Deleted "${account.company || account.name || 'Employer'}".`, 'success')
      setSelected(null)
      await load()
    } catch {
      showMsg('Unable to delete employer account.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const handleApprove = async (account) => {
    setBusyId(account.id)
    try {
      await api.admin.approveEmployer(account.id)
      showMsg(`Approved "${account.company || account.name || 'Employer'}".`, 'success')
      setSelected(null)
      await load()
    } catch {
      showMsg('Unable to approve employer account.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const handleRejectConfirmed = async () => {
    if (!confirmReject) return
    const account = confirmReject
    setBusyId(account.id)
    try {
      await api.admin.rejectEmployer(account.id)
      showMsg(`Rejected "${account.company || account.name || 'Employer'}".`, 'error')
      setConfirmReject(null)
      setSelected(null)
      await load()
    } catch {
      showMsg('Unable to reject employer account.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const counts = {
    pending: users.filter((u) => u.status === 'pending').length,
    approved: users.filter((u) => u.status === 'approved' || u.status === 'suspended').length,
    rejected: users.filter((u) => u.status === 'rejected').length,
    all: users.length,
  }

  const q = search.trim().toLowerCase()
  const filtered = users.filter((u) => {
    const matchStatus = filter === 'all' || u.status === filter || (filter === 'approved' && u.status === 'suspended')
    const matchSearch =
      !q ||
      [u.company, u.name, u.email, u.phone, u.contact, u.address]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    return matchStatus && matchSearch
  })

  const badgeStyle = (status) => {
    const m = STATUS_META[status] || STATUS_META.pending
    return {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      padding: '4px 12px',
      borderRadius: '999px',
      fontSize: '12px',
      fontWeight: 600,
      background: m.bg,
      color: m.color,
      boxShadow: NEU.raisedSm,
    }
  }

  const iconBtnStyle = (color, disabled = false) => ({
    width: '36px',
    height: '36px',
    borderRadius: '50%',
    border: 'none',
    background: NEU.bg,
    color,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: disabled ? 'not-allowed' : 'pointer',
    boxShadow: disabled ? NEU.insetSm : NEU.raisedSm,
    opacity: disabled ? 0.55 : 1,
    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
  })

  return (
    <div
      className="admin-page"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
        padding: '4px',
        background: NEU.bg,
        borderRadius: '20px',
      }}
    >
      {message && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: '14px',
            fontSize: '13px',
            fontWeight: 600,
            background: NEU.bg,
            color: messageType === 'error' ? '#b91c1c' : '#15803d',
            boxShadow: NEU.raisedSm,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{message}</span>
          <button
            type="button"
            title="Dismiss"
            onClick={() => setMessage('')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px', color: 'inherit' }}
          >
            ×
          </button>
        </div>
      )}

      <section
        style={{
          padding: '26px',
          borderRadius: '20px',
          background: NEU.bg,
          boxShadow: NEU.raised,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            marginBottom: '20px',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '20px', color: '#1e293b', letterSpacing: '-0.01em' }}>
              Employer Accounts
            </h3>
            <small style={{ color: '#64748b' }}>
              Review, approve, or reject employer registrations before they can post job vacancies.
            </small>
          </div>
          <input
            type="search"
            placeholder="Search company, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              padding: '10px 16px',
              borderRadius: '14px',
              border: 'none',
              outline: 'none',
              background: NEU.bg,
              color: '#1e293b',
              fontSize: '13px',
              minWidth: '250px',
              boxShadow: NEU.inset,
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '22px' }}>
          {[
            ['pending', 'Pending'],
            ['approved', 'Approved'],
            ['rejected', 'Rejected'],
            ['all', 'All'],
          ].map(([key, label]) => {
            const active = filter === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '999px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: 'none',
                  background: NEU.bg,
                  color: active ? '#1d4ed8' : '#475569',
                  boxShadow: active ? NEU.inset : NEU.raisedSm,
                  transition: 'all 0.15s ease',
                }}
              >
                {label} <span style={{ opacity: 0.75 }}>({counts[key]})</span>
              </button>
            )
          })}
        </div>

        <div
          style={{
            overflowX: 'auto',
            maxHeight: '62vh',
            borderRadius: '16px',
            background: NEU.bg,
            boxShadow: NEU.inset,
            padding: '10px',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '0 8px', fontSize: '13px' }}>
            <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
              <tr style={{ textAlign: 'left', color: '#64748b' }}>
                <th style={{ padding: '10px 14px', fontWeight: 700, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Company / Employer</th>
                <th style={{ padding: '10px 14px', fontWeight: 700, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Email</th>
                <th style={{ padding: '10px 14px', fontWeight: 700, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Contact</th>
                <th style={{ padding: '10px 14px', fontWeight: 700, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
                <th style={{ padding: '10px 14px', fontWeight: 700, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>
                    Loading employer accounts...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>
                    No {filter === 'all' ? '' : `${filter} `}employer accounts found.
                  </td>
                </tr>
              ) : (
                filtered.map((account) => {
                  const meta = STATUS_META[account.status] || { label: account.status || 'Unknown', dot: '#94a3b8' }
                  const isBusy = busyId === account.id
                  return (
                    <tr
                      key={account.id}
                      style={{
                        background: NEU.bg,
                        boxShadow: NEU.raisedSm,
                        borderRadius: '12px',
                      }}
                    >
                      <td style={{ padding: '14px', fontWeight: 600, color: '#0f172a', borderRadius: '12px 0 0 12px' }}>
                        {account.company || account.name || 'Employer'}
                      </td>
                      <td style={{ padding: '14px', color: '#334155' }}>
                        {account.email || '—'}
                      </td>
                      <td style={{ padding: '14px', color: '#334155' }}>
                        {account.phone || account.contact || '—'}
                      </td>
                      <td style={{ padding: '14px' }}>
                        <span style={badgeStyle(account.status)}>
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              borderRadius: '50%',
                              background: meta.dot,
                            }}
                          />
                          {meta.label}
                        </span>
                      </td>
                      <td style={{ padding: '14px', textAlign: 'right', whiteSpace: 'nowrap', borderRadius: '0 12px 12px 0' }}>
                        <div style={{ display: 'inline-flex', gap: '10px', alignItems: 'center' }}>
                          <button
                            type="button"
                            title="View details"
                            aria-label="View details"
                            onClick={() => setSelected(account)}
                            style={iconBtnStyle('#1d4ed8')}
                          >
                            <EyeIcon />
                          </button>
                          {account.status !== 'approved' && (
                            <button
                              type="button"
                              title="Approve account"
                              aria-label="Approve account"
                              disabled={isBusy}
                              onClick={() => handleApprove(account)}
                              style={iconBtnStyle('#16a34a', isBusy)}
                            >
                              <CheckIcon />
                            </button>
                          )}
                          {(account.status === 'approved' || account.status === 'suspended') && (
                            <select
                              aria-label="Account status"
                              disabled={isBusy}
                              value={account.status === 'suspended' ? 'suspended' : 'active'}
                              onChange={(e) => handleStatusChange(account, e.target.value)}
                              style={{ padding: '6px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#fff', color: account.status === 'suspended' ? '#b45309' : '#15803d', fontWeight: 600, fontSize: '12px', cursor: isBusy ? 'not-allowed' : 'pointer' }}
                            >
                              <option value="active">Active</option>
                              <option value="suspended">Suspended</option>
                            </select>
                          )}
                          <button
                            type="button"
                            title="Delete account"
                            aria-label="Delete account"
                            disabled={isBusy}
                            onClick={() => handleDeleteAccount(account)}
                            style={iconBtnStyle('#dc2626', isBusy)}
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a 1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <div
          onClick={() => setSelected(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.35)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: NEU.bg,
              borderRadius: '22px',
              width: '100%',
              maxWidth: '480px',
              padding: '26px',
              boxShadow: '14px 14px 28px rgba(15,23,42,0.18), -10px -10px 24px rgba(255,255,255,0.6)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', color: '#1e293b' }}>Employer Account Details</h3>
              <button
                type="button"
                title="Close"
                aria-label="Close"
                onClick={() => setSelected(null)}
                style={iconBtnStyle('#475569')}
              >
                <XIcon />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '130px 1fr',
                gap: '12px',
                fontSize: '13px',
                marginBottom: '22px',
                padding: '16px',
                borderRadius: '14px',
                boxShadow: NEU.inset,
              }}
            >
              <span style={{ color: '#64748b', fontWeight: 600 }}>Company / Name</span>
              <span style={{ color: '#0f172a', fontWeight: 500 }}>{selected.company || selected.name || '—'}</span>

              <span style={{ color: '#64748b', fontWeight: 600 }}>Email</span>
              <span style={{ color: '#0f172a' }}>{selected.email || '—'}</span>

              <span style={{ color: '#64748b', fontWeight: 600 }}>Contact</span>
              <span style={{ color: '#0f172a' }}>{selected.phone || selected.contact || '—'}</span>

              <span style={{ color: '#64748b', fontWeight: 600 }}>Address</span>
              <span style={{ color: '#0f172a' }}>{selected.address || '—'}</span>

              <span style={{ color: '#64748b', fontWeight: 600 }}>Status</span>
              <span>
                <span style={badgeStyle(selected.status)}>
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      background: (STATUS_META[selected.status] || { dot: '#94a3b8' }).dot,
                    }}
                  />
                  {(STATUS_META[selected.status] || { label: selected.status || 'Unknown' }).label}
                </span>
              </span>

              {selected.created_at && (
                <>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Registered</span>
                  <span style={{ color: '#0f172a' }}>{new Date(selected.created_at).toLocaleString()}</span>
                </>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              
              {selected.status !== 'approved' && (
                <button
                  type="button"
                  title="Approve account"
                  aria-label="Approve account"
                  disabled={busyId === selected.id}
                  onClick={() => handleApprove(selected)}
                  style={iconBtnStyle('#16a34a', busyId === selected.id)}
                >
                  <CheckIcon />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmReject && (
        <div
          onClick={() => busyId !== confirmReject.id && setConfirmReject(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: NEU.bg,
              borderRadius: '22px',
              width: '100%',
              maxWidth: '400px',
              padding: '24px',
              boxShadow: '14px 14px 28px rgba(15,23,42,0.22), -10px -10px 24px rgba(255,255,255,0.6)',
            }}
          >
            <h3 style={{ margin: '0 0 10px', fontSize: '18px', color: '#991b1b' }}>
              Reject Employer Account?
            </h3>
            <p style={{ margin: '0 0 22px', fontSize: '13px', color: '#334155', lineHeight: 1.5 }}>
              Are you sure you want to reject{' '}
              <strong>{confirmReject.company || confirmReject.name || 'this employer'}</strong>? They
              will be notified and will not be able to post job vacancies.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={busyId === confirmReject.id}
                onClick={() => setConfirmReject(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '999px',
                  border: 'none',
                  background: NEU.bg,
                  color: '#475569',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: NEU.raisedSm,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === confirmReject.id}
                onClick={handleRejectConfirmed}
                style={{
                  padding: '8px 18px',
                  borderRadius: '999px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: busyId === confirmReject.id ? 'not-allowed' : 'pointer',
                  boxShadow: '4px 4px 10px rgba(220, 38, 38, 0.35)',
                  opacity: busyId === confirmReject.id ? 0.65 : 1,
                }}
              >
                {busyId === confirmReject.id ? 'Rejecting...' : 'Yes, Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}