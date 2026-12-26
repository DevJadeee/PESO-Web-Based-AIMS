import { useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api';

const REFERRAL_CHANNELS = ['PESO', 'Job Fair', 'SPES', 'GIP', 'TUPAD', 'Others'];
const STATUS_FILTERS = [
  'All',
  'Submitted',
  'Pending',
  'Under Review',
  'Endorsed to Employer',
  'Returned for Revision',
  'Approved',
  'Rejected',
];
const QUICK_REMARKS = [
  'Incomplete Personal Information',
  'Incomplete Present/Permanent Address',
  'Missing Employment Status / Type',
  'Missing Preferred Occupation / Location',
  'Incomplete Education / Course Details',
  'Missing Training / Eligibility / License',
  'Clarify Work Experience Dates',
  'Missing or Unclear E-Signature',
  'Missing Required Supporting Document',
];

const getTodayDate = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

const stripWhiteSignature = (file, onDone) => {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const brightness = (r + g + b) / 3;
        if (brightness > 215 && Math.max(r, g, b) - Math.min(r, g, b) < 30) {
          data[i + 3] = 0;
        } else if (brightness > 175) {
          data[i + 3] = Math.round(((215 - brightness) / 40) * 255);
        }
      }
      ctx.putImageData(imgData, 0, 0);
      onDone(canvas.toDataURL('image/png'));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
};

const formatList = (val) =>
  Array.isArray(val) ? val.filter(Boolean).join(', ') : val || 'N/A';

const getAppTime = (app) => {
  const t = app?.created_at || app?.submitted_at || app?.applied_at || app?.updated_at;
  const ms = t ? new Date(t).getTime() : 0;
  return Number.isFinite(ms) && ms > 0 ? ms : Number(app?.id) || 0;
};

const getStatusStyle = (status) => {
  const st = (status || 'Submitted').toLowerCase();
  if (st === 'endorsed to employer' || st === 'approved') {
    return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0', dot: '#10b981' };
  }
  if (st === 'returned for revision' || st === 'rejected') {
    return { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca', dot: '#ef4444' };
  }
  if (st === 'under review' || st === 'pending') {
    return { bg: '#fffbeb', color: '#b45309', border: '#fde68a', dot: '#f59e0b' };
  }
  return { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe', dot: '#3b82f6' };
};

export default function ApplicantAssessment() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortOrder, setSortOrder] = useState('newest');
  const [selectedId, setSelectedId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ text: '', isError: false });
  const [assessmentForm, setAssessmentForm] = useState({
    referral_source: 'PESO',
    referral_other: '',
    assessor_name: 'PESO Employment Officer',
    assessor_signature_url: '',
    assessment_date: getTodayDate(),
    remarks: '',
  });

  const selectRecord = (app, clearMsg = true) => {
    setSelectedId(app.id);
    if (clearMsg) setFeedback({ text: '', isError: false });
    const saved = app.peso_assessment || {};
    setAssessmentForm({
      referral_source: saved.referral_source || 'PESO',
      referral_other: saved.referral_other || '',
      assessor_name: saved.assessor_name || 'PESO Employment Officer',
      assessor_signature_url: saved.assessor_signature_url || '',
      assessment_date: saved.assessment_date || getTodayDate(),
      remarks: saved.remarks ?? app.remarks ?? '',
    });
  };

  const loadApplications = async () => {
    setLoading(true);
    try {
      const res = await api.admin.applications('JOB', {});
      const list = [...(res?.applications?.data || [])].sort(
        (a, b) => getAppTime(b) - getAppTime(a)
      );
      setApplications(list);
      if (list.length && !selectedId) {
        selectRecord(list[0]);
      } else if (selectedId) {
        const updated = list.find((item) => item.id === selectedId);
        if (updated) selectRecord(updated, false);
      }
    } catch {
      setFeedback({
        text: 'Unable to load NSRP Form 1 applications from the PESO server.',
        isError: true,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, []);

  const stats = useMemo(() => {
    let pending = 0;
    let endorsed = 0;
    let returned = 0;
    applications.forEach((app) => {
      const st = (app.status || 'Submitted').toLowerCase();
      if (st === 'endorsed to employer' || st === 'approved') endorsed += 1;
      else if (st === 'returned for revision' || st === 'rejected') returned += 1;
      else pending += 1;
    });
    return { total: applications.length, pending, endorsed, returned };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    return applications
      .filter((app) => {
        const matchesStatus =
          statusFilter === 'All' ||
          (app.status || 'Submitted').toLowerCase() === statusFilter.toLowerCase();
        const q = search.trim().toLowerCase();
        if (!q) return matchesStatus;
        const hay = [
          app.application_number,
          app.applicant?.full_name,
          app.purpose_or_position,
          app.place_or_agency,
          app.status,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return matchesStatus && hay.includes(q);
      })
      .sort((a, b) =>
        sortOrder === 'oldest' ? getAppTime(a) - getAppTime(b) : getAppTime(b) - getAppTime(a)
      );
  }, [applications, search, statusFilter, sortOrder]);

  const selectedApp = useMemo(
    () => applications.find((item) => item.id === selectedId) || null,
    [applications, selectedId]
  );

  const handleDecision = async (decision) => {
    if (!selectedApp) return;
    if (!assessmentForm.assessor_name.trim()) {
      setFeedback({
        text: 'Please enter the name of the PESO Assessor before completing assessment.',
        isError: true,
      });
      return;
    }
    if (decision === 'return' && !assessmentForm.remarks.trim()) {
      setFeedback({
        text: 'Please provide PESO Remarks explaining what the applicant needs to revise.',
        isError: true,
      });
      return;
    }

    const nextStatus =
      decision === 'endorse' ? 'Endorsed to Employer' : 'Returned for Revision';
    setSaving(true);
    setFeedback({ text: '', isError: false });

    try {
      const pesoAssessmentPayload = {
        ...assessmentForm,
        decision: decision === 'endorse' ? 'Endorsed' : 'Returned for Revision',
        reviewed_at: new Date().toISOString(),
      };
      await api.admin.updateApplication(selectedApp.id, {
        status: nextStatus,
        remarks: assessmentForm.remarks,
        peso_assessment: pesoAssessmentPayload,
      });
      await api.admin.updateStatus(selectedApp.id, { status: nextStatus });
      await loadApplications();
      setFeedback({
        text:
          decision === 'endorse'
            ? `Application ${selectedApp.application_number} has been assessed and endorsed to ${
                selectedApp.place_or_agency || 'the employer'
              }.`
            : `Application ${selectedApp.application_number} was returned to the applicant for revision.`,
        isError: false,
      });
    } catch {
      setFeedback({
        text: 'Failed to save PESO assessment. Please try again.',
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const raw = selectedApp?.applicant?.raw_data || {};
  const applicantSig = raw.e_signature_data_url || selectedApp?.e_signature_data_url || '';
  const fullName =
    [raw.first_name, raw.middle_name, raw.surname, raw.suffix].filter(Boolean).join(' ') ||
    selectedApp?.applicant?.full_name ||
    'N/A';

  const cardStyle = {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '14px',
    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
  };

  const fieldLabelStyle = {
    display: 'block',
    fontSize: '11px',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: '#64748b',
    marginBottom: '3px',
  };

  const fieldValueStyle = {
    fontSize: '13px',
    fontWeight: 600,
    color: '#0f172a',
    lineHeight: 1.4,
  };

  const sectionTitleStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '11.5px',
    fontWeight: 800,
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
    color: '#0f172a',
    paddingBottom: '8px',
    marginBottom: '12px',
    borderBottom: '1px solid #e2e8f0',
  };

  const inputStyle = {
    width: '100%',
    height: '38px',
    padding: '0 11px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    background: '#f8fafc',
    color: '#0f172a',
    fontSize: '13px',
    fontWeight: 500,
    outline: 'none',
    boxSizing: 'border-box',
  };

  return (
    <div style={{ display: 'grid', gap: '18px' }}>
      {/* Professional Header Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0b2545 0%, #134e4a 100%)',
          color: '#ffffff',
          borderRadius: '16px',
          padding: '22px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: '0 6px 20px rgba(11, 37, 69, 0.14)',
        }}
      >
        <div style={{ display: 'grid', gap: '5px', maxWidth: '720px' }}>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 800,
              letterSpacing: '0.09em',
              textTransform: 'uppercase',
              color: '#99f6e4',
            }}
          >
            DOLE / PESO NSRP Form 1 Workflow
          </span>
          <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 800, letterSpacing: '-0.02em' }}>
            Applicant Assessment &amp; Employer Endorsement
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'rgba(255,255,255,0.82)', lineHeight: 1.45 }}>
            Review submitted NSRP Form 1 records, accomplish the For PESO Use Only endorsement
            section, and endorse qualified applicants to partner employers.
          </p>
        </div>

        <button
          type="button"
          onClick={loadApplications}
          style={{
            height: '38px',
            padding: '0 16px',
            borderRadius: '9px',
            border: '1px solid rgba(255,255,255,0.28)',
            background: 'rgba(255,255,255,0.12)',
            color: '#ffffff',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: 'pointer',
            backdropFilter: 'blur(4px)', transition: 'all 0.2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.24)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.55)'; e.currentTarget.style.transform = 'translateY(-1px)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.28)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
          ↻ Refresh Queue
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '12px',
        }}
      >
        {[
          { label: 'Total Applications', value: stats.total, accent: '#0b2545', bg: '#f8fafc' },
          { label: 'Pending Review', value: stats.pending, accent: '#b45309', bg: '#fffbeb' },
          { label: 'Endorsed / Approved', value: stats.endorsed, accent: '#047857', bg: '#ecfdf5' },
          { label: 'Returned / Revision', value: stats.returned, accent: '#b91c1c', bg: '#fef2f2' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            style={{
              ...cardStyle,
              padding: '14px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {kpi.label}
              </div>
              <div style={{ fontSize: '24px', fontWeight: 800, color: kpi.accent, marginTop: '2px' }}>
                {kpi.value}
              </div>
            </div>
            <span
              style={{
                width: '10px',
                height: '36px',
                borderRadius: '99px',
                background: kpi.bg,
                border: `2px solid ${kpi.accent}`,
                opacity: 0.35,
              }}
            />
          </div>
        ))}
      </div>

      {/* Feedback Banner */}
      {feedback.text && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            fontWeight: 600,
            fontSize: '13.5px',
            background: feedback.isError ? '#fef2f2' : '#ecfdf5',
            color: feedback.isError ? '#b91c1c' : '#065f46',
            border: `1px solid ${feedback.isError ? '#fecaca' : '#a7f3d0'}`,
          }}
        >
          {feedback.text}
        </div>
      )}

      {/* Main Split Workspace */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(310px, 0.9fr) minmax(460px, 1.5fr)',
          gap: '18px',
          alignItems: 'start',
        }}
      >
        {/* Left Queue Sidebar */}
        <section style={{ ...cardStyle, padding: '16px', position: 'sticky', top: '16px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800, color: '#0f172a' }}>
                Assessment Queue
              </h3>
              <small style={{ color: '#64748b', fontSize: '12px' }}>
                {filteredApplications.length} of {applications.length} records shown
              </small>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, position, employer, ID..."
              style={inputStyle}
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={inputStyle}
              >
                {STATUS_FILTERS.map((st) => (
                  <option key={st} value={st}>
                    {st === 'All' ? 'All Statuses' : st}
                  </option>
                ))}
              </select>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                style={inputStyle}
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '24px 8px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
              Loading NSRP applications...
            </div>
          ) : filteredApplications.length === 0 ? (
            <div
              style={{
                padding: '24px 12px',
                textAlign: 'center',
                color: '#64748b',
                fontSize: '13px',
                background: '#f8fafc',
                borderRadius: '10px',
                border: '1px dashed #cbd5e1',
              }}
            >
              No NSRP Form 1 applications match the current filter.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gap: '8px',
                maxHeight: '68vh',
                overflowY: 'auto',
                paddingRight: '4px',
              }}
            >
              {filteredApplications.map((app) => {
                const isSelected = app.id === selectedId;
                const st = app.status || 'Submitted';
                const badge = getStatusStyle(st);
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => selectRecord(app)}
                    style={{
                      textAlign: 'left',
                      padding: '12px 13px',
                      borderRadius: '11px',
                      border: isSelected ? '1.5px solid #0f6b5e' : '1px solid #e2e8f0',
                      borderLeft: isSelected ? '4px solid #0f6b5e' : '1px solid #e2e8f0',
                      background: isSelected ? '#f0fdfa' : '#ffffff',
                      cursor: 'pointer',
                      display: 'grid',
                      gap: '5px',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>
                        {app.applicant?.full_name || 'Applicant'}
                      </strong>
                      <span
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {st}
                      </span>
                    </div>
                    <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#0f6b5e' }}>
                      {app.purpose_or_position || 'Job Seeker Application'}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '11.5px',
                        color: '#64748b',
                      }}
                    >
                      <span>{app.place_or_agency || 'PESO Agoo'}</span>
                      <span>
                        {app.application_number} · {app.submission_date || 'N/A'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detail & Assessment Panel */}
        <section style={{ ...cardStyle, padding: '22px' }}>
          {!selectedApp ? (
            <div
              style={{
                padding: '48px 24px',
                textAlign: 'center',
                color: '#64748b',
                background: '#f8fafc',
                borderRadius: '12px',
                border: '1px dashed #cbd5e1',
              }}
            >
              <strong style={{ display: 'block', color: '#0f172a', marginBottom: '4px' }}>
                No application selected
              </strong>
              <span style={{ fontSize: '13px' }}>
                Select an applicant from the left queue to inspect NSRP Form 1 and complete PESO
                assessment.
              </span>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '18px' }}>
              {/* Applicant Header */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: '12px',
                  paddingBottom: '14px',
                  borderBottom: '1px solid #e2e8f0',
                }}
              >
                <div style={{ display: 'grid', gap: '3px' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      letterSpacing: '0.07em',
                      color: '#0f6b5e',
                      textTransform: 'uppercase',
                    }}
                  >
                    NSRP Form 1 Review · {selectedApp.application_number}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>
                    {fullName}
                  </h3>
                  <small style={{ color: '#475569', fontSize: '13px' }}>
                    Applying for <strong>{selectedApp.purpose_or_position}</strong> at{' '}
                    <strong>{selectedApp.place_or_agency || 'PESO Agoo'}</strong>
                  </small>
                </div>

                <button
                  type="button"
                  onClick={() => window.open(`/admin/applications/${selectedApp.id}`, '_blank')}
                  style={{
                    height: '36px',
                    padding: '0 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#0f172a',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Open Full Record ↗
                </button>
              </div>

              {/* Section I */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
                <div style={sectionTitleStyle}>I. Personal Information &amp; Address</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
                  <div>
                    <span style={fieldLabelStyle}>Full Name</span>
                    <div style={fieldValueStyle}>{fullName}</div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Date of Birth / Sex</span>
                    <div style={fieldValueStyle}>
                      {raw.date_of_birth || 'N/A'} · {raw.sex || 'N/A'}
                    </div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Civil Status / Religion</span>
                    <div style={fieldValueStyle}>
                      {raw.civil_status || 'N/A'} · {raw.religion || 'N/A'}
                    </div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Contact Number</span>
                    <div style={fieldValueStyle}>
                      {raw.contact_number || selectedApp.applicant?.contact_number || 'N/A'}
                    </div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Email Address</span>
                    <div style={fieldValueStyle}>
                      {raw.email || selectedApp.applicant?.email || 'N/A'}
                    </div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>TIN / Height</span>
                    <div style={fieldValueStyle}>
                      {raw.tin || 'None'} · {raw.height || 'N/A'}
                    </div>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span style={fieldLabelStyle}>Present Address</span>
                    <div style={fieldValueStyle}>
                      {[
                        raw.present_house_street,
                        raw.present_barangay,
                        raw.present_city,
                        raw.present_province,
                      ]
                        .filter(Boolean)
                        .join(', ') || 'N/A'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section II-III */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
                <div style={sectionTitleStyle}>II–III. Employment Status &amp; Job Preference</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
                  <div>
                    <span style={fieldLabelStyle}>Employment Status</span>
                    <div style={fieldValueStyle}>{raw.employment_status || 'N/A'}</div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>OFW / 4Ps Status</span>
                    <div style={fieldValueStyle}>
                      {raw.ofw === '1' ? 'OFW' : 'Non-OFW'} · 4Ps:{' '}
                      {raw.four_ps_beneficiary === '1' ? 'Yes' : 'No'}
                    </div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Preferred Occupation</span>
                    <div style={fieldValueStyle}>{formatList(raw.preferred_occupation)}</div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Preferred Work Location</span>
                    <div style={fieldValueStyle}>
                      {formatList(raw.preferred_work_location_local)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section V-VIII */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
                <div style={sectionTitleStyle}>
                  V–VIII. Education, Training, Work Experience &amp; Skills
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
                  <div>
                    <span style={fieldLabelStyle}>Currently in School</span>
                    <div style={fieldValueStyle}>
                      {raw.currently_in_school === '1' ? 'Yes' : 'No'}
                    </div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Courses / Degrees</span>
                    <div style={fieldValueStyle}>{formatList(raw.education_course)}</div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Training Courses</span>
                    <div style={fieldValueStyle}>{formatList(raw.training_course)}</div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Eligibility / License</span>
                    <div style={fieldValueStyle}>
                      {formatList(raw.eligibility_name)}{' '}
                      {raw.license_name ? `/ ${formatList(raw.license_name)}` : ''}
                    </div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Work Experience</span>
                    <div style={fieldValueStyle}>
                      {formatList(raw.work_position)}{' '}
                      {raw.work_company ? `at ${formatList(raw.work_company)}` : ''}
                    </div>
                  </div>
                  <div>
                    <span style={fieldLabelStyle}>Other Skills</span>
                    <div style={fieldValueStyle}>
                      {formatList(raw.other_skills)}{' '}
                      {raw.other_skills_specify ? `(${raw.other_skills_specify})` : ''}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-end',
                    flexWrap: 'wrap',
                    gap: '16px',
                    marginTop: '14px',
                    paddingTop: '12px',
                    borderTop: '1px solid #e2e8f0',
                  }}
                >
                  <div>
                    <span style={fieldLabelStyle}>Applicant Printed Name &amp; Date</span>
                    <div style={fieldValueStyle}>
                      {raw.applicant_signature || fullName} ·{' '}
                      <span style={{ fontWeight: 500, color: '#475569' }}>
                        {raw.date_accomplished || selectedApp.submission_date || 'N/A'}
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <span style={fieldLabelStyle}>Applicant E-Signature</span>
                    {applicantSig ? (
                      <img
                        src={applicantSig}
                        alt="Applicant E-Signature"
                        style={{
                          height: '46px',
                          maxWidth: '190px',
                          objectFit: 'contain',
                          borderBottom: '1px solid #0f172a',
                        }}
                      />
                    ) : (
                      <span style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                        No signature attached
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* For PESO Use Only Box */}
              <div
                style={{
                  border: '1.5px solid #0f6b5e',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  background: '#ffffff',
                }}
              >
                <div
                  style={{
                    background: '#0f6b5e',
                    color: '#ffffff',
                    padding: '10px 16px',
                    fontSize: '12px',
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}
                >
                  For PESO Use Only — Assessment &amp; Endorsement
                </div>

                <div style={{ padding: '16px', display: 'grid', gap: '16px' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: '16px',
                    }}
                  >
                    {/* Referral Channel Pills */}
                    <div>
                      <span style={fieldLabelStyle}>Referred To</span>
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '6px',
                          marginTop: '6px',
                        }}
                      >
                        {REFERRAL_CHANNELS.map((channel) => {
                          const active = assessmentForm.referral_source === channel;
                          return (
                            <button
                              key={channel}
                              type="button"
                              onClick={() =>
                                setAssessmentForm({ ...assessmentForm, referral_source: channel })
                              }
                              style={{
                                padding: '6px 12px',
                                borderRadius: '999px',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                border: active ? '1px solid #0f6b5e' : '1px solid #cbd5e1',
                                background: active ? '#0f6b5e' : '#f8fafc',
                                color: active ? '#ffffff' : '#334155',
                              }}
                            >
                              {channel}
                            </button>
                          );
                        })}
                      </div>
                      {assessmentForm.referral_source === 'Others' && (
                        <input
                          type="text"
                          placeholder="Specify referral channel..."
                          value={assessmentForm.referral_other}
                          onChange={(e) =>
                            setAssessmentForm({
                              ...assessmentForm,
                              referral_other: e.target.value,
                            })
                          }
                          style={{ ...inputStyle, marginTop: '8px' }}
                        />
                      )}
                    </div>

                    {/* Officer Fields */}
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <label style={{ display: 'grid', gap: '3px' }}>
                        <span style={fieldLabelStyle}>Assessed By (PESO Officer) *</span>
                        <input
                          type="text"
                          value={assessmentForm.assessor_name}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, assessor_name: e.target.value })
                          }
                          placeholder="e.g. Maria Clara D. Santos, PESO Officer"
                          style={inputStyle}
                        />
                      </label>
                      <label style={{ display: 'grid', gap: '3px' }}>
                        <span style={fieldLabelStyle}>Assessment Date</span>
                        <input
                          type="date"
                          value={assessmentForm.assessment_date}
                          onChange={(e) =>
                            setAssessmentForm({
                              ...assessmentForm,
                              assessment_date: e.target.value,
                            })
                          }
                          style={inputStyle}
                        />
                      </label>
                      <div>
                        <span style={fieldLabelStyle}>Assessor Signature (PNG)</span>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            flexWrap: 'wrap',
                            marginTop: '4px',
                          }}
                        >
                          <label
                            style={{
                              padding: '6px 12px',
                              borderRadius: '8px',
                              border: '1px solid #cbd5e1',
                              background: '#f8fafc',
                              color: '#0f172a',
                              cursor: 'pointer',
                              fontSize: '12px',
                              fontWeight: 600,
                            }}
                          >
                            Attach Signature
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: 'none' }}
                              onChange={(e) =>
                                stripWhiteSignature(e.target.files?.[0], (url) =>
                                  setAssessmentForm((prev) => ({
                                    ...prev,
                                    assessor_signature_url: url,
                                  }))
                                )
                              }
                            />
                          </label>
                          {assessmentForm.assessor_signature_url && (
                            <img
                              src={assessmentForm.assessor_signature_url}
                              alt="Assessor Signature"
                              style={{
                                height: '40px',
                                maxWidth: '170px',
                                objectFit: 'contain',
                                borderBottom: '1px solid #0f172a',
                              }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Remarks & Quick Chips */}
                  <div
                    style={{
                      padding: '12px',
                      borderRadius: '10px',
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      display: 'grid',
                      gap: '8px',
                    }}
                  >
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#92400e' }}>
                      PESO Remarks — Missing Details / Requirements (Sent to Applicant if Returned)
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {QUICK_REMARKS.filter(
                        (chip) => !assessmentForm.remarks.toLowerCase().includes(chip.toLowerCase())
                      ).map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            setAssessmentForm((prev) => ({
                              ...prev,
                              remarks: prev.remarks.trim()
                                ? `${prev.remarks.trim().replace(/[;,.]+$/, '')}; ${chip}`
                                : chip,
                            }))
                          }
                          style={{
                            fontSize: '11px',
                            fontWeight: 600,
                            padding: '4px 9px',
                            borderRadius: '999px',
                            border: '1px solid #f59e0b',
                            background: '#ffffff',
                            color: '#92400e',
                            cursor: 'pointer',
                          }}
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={3}
                      value={assessmentForm.remarks}
                      onChange={(e) =>
                        setAssessmentForm({ ...assessmentForm, remarks: e.target.value })
                      }
                      placeholder="Write a clear comment for the applicant on what is missing or needs correction..."
                      style={{
                        width: '100%',
                        padding: '9px 11px',
                        borderRadius: '8px',
                        border: '1px solid #f59e0b',
                        background: '#ffffff',
                        fontSize: '13px',
                        fontFamily: 'inherit',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  {/* Action Buttons */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-end',
                      gap: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDecision('return')}
                      style={{
                        height: '40px',
                        padding: '0 18px',
                        borderRadius: '9px',
                        border: '1px solid #dc2626',
                        background: '#fef2f2',
                        color: '#dc2626',
                        fontSize: '13px',
                        fontWeight: 700,
                        cursor: saving ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {saving ? 'Saving...' : 'Return for Revision'}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDecision('endorse')}
                      style={{
                        height: '40px',
                        padding: '0 20px',
                        borderRadius: '9px',
                        border: 'none',
                        background: '#0f6b5e',
                        color: '#ffffff',
                        fontSize: '13px',
                        fontWeight: 700,
                        cursor: saving ? 'not-allowed' : 'pointer',
                        boxShadow: '0 2px 6px rgba(15, 107, 94, 0.25)',
                      }}
                    >
                      {saving ? 'Endorsing...' : 'Approve & Endorse to Employer'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}