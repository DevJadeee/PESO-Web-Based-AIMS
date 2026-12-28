import { useEffect, useRef, useState } from 'react'
import { api } from '../../services/api'
import FullSubmissionDetails from '../common/FullSubmissionDetails'
import './ProfessionalProfile.css'

export default function ProfessionalProfile({ profile = {}, loading, error, onLogout, onProfileUpdated }) {
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const [showOfficialRecord, setShowOfficialRecord] = useState(false)
  const [photoUploading, setPhotoUploading] = useState(false)
  const fileInputRef = useRef(null)

  const handlePhotoSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setSaveError('Please upload a JPG, PNG, or WebP image.'); return; }
    if (file.size > 5 * 1024 * 1024) { setSaveError('Profile photo must be 5 MB or smaller.'); return; }
    setPhotoUploading(true); setSaveError(''); setSaveNotice('');
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const result = await api.applicant.uploadPhoto(formData);
      if (onProfileUpdated) onProfileUpdated({ ...(result?.profile || {}), photo_url: result?.photo_url || result?.profile?.photo_url || '' });
      setSaveNotice('Profile picture updated! Employers will now see your photo.');
    } catch (err) { setSaveError(err.message || 'Unable to upload profile picture.'); }
    finally { setPhotoUploading(false); }
  }

  const handleRemovePhoto = async () => {
    setPhotoUploading(true); setSaveError(''); setSaveNotice('');
    try {
      await api.applicant.removePhoto();
      if (onProfileUpdated) onProfileUpdated({ photo_url: '', photo: null });
      setSaveNotice('Profile picture removed.');
    } catch (err) { setSaveError(err.message || 'Unable to remove profile picture.'); }
    finally { setPhotoUploading(false); }
  }

  const normalizeSkills = (raw) => {
    const list = Array.isArray(raw)
      ? raw
      : String(raw || '').split(/[,;/]/).map((s) => s.trim()).filter(Boolean)
    return list.filter((skill, idx, arr) =>
      arr.findIndex((entry) => entry.toLowerCase() === skill.toLowerCase()) === idx
    )
  }

  const normalizeCerts = (raw) => {
    let list = raw
    if (typeof raw === 'string') {
      try { list = JSON.parse(raw) } catch { list = raw.split(/[,\n]/).map((s) => s.trim()).filter(Boolean) }
    }
    if (!Array.isArray(list)) return []
    const toStr = (v) => {
      if (v == null) return ''
      if (typeof v === 'string') return v.trim() === '[object Object]' ? '' : v.trim()
      if (typeof v === 'number') return String(v)
      if (typeof v === 'object') {
        const inner = v.name ?? v.title ?? v.label ?? v.certificate ?? v.value ?? ''
        return typeof inner === 'string' ? (inner.trim() === '[object Object]' ? '' : inner.trim()) : ''
      }
      return ''
    }
    return list
      .map((item) => {
        if (typeof item === 'string') return { name: toStr(item), issuer: '', year: '' }
        return {
          name: toStr(item?.name ?? item?.title ?? item?.certificate ?? item?.label),
          issuer: toStr(item?.issuer ?? item?.organization ?? item?.provider),
          year: toStr(item?.year ?? item?.date ?? item?.issued),
        }
      })
      .filter((item) => item.name)
  }

  const normalizeExperience = (raw) => {
    if (!Array.isArray(raw)) return []
    return raw
      .map((item) => ({
        role: item?.role || '',
        company: item?.company || '',
        period: item?.period || '',
        type: item?.type || 'Full-time',
        summary: item?.summary || '',
      }))
      .filter((item) => item.role || item.company)
  }

  const buildFormState = (src = {}) => ({
    headline: src.headline || '',
    career_summary: src.career_summary || '',
    availability: src.availability || 'Not specified',
    work_setup: src.work_setup || 'Not specified',
    preferred_role: src.preferred_role || '',
    expected_salary: src.expected_salary || '',
    languages: Array.isArray(src.languages) ? src.languages.join(', ') : (src.languages || 'English, Filipino'),
    portfolio_url: src.portfolio_url || '',
    linkedin_url: src.linkedin_url || '',
    contact_number: src.contact_number || '',
    present_barangay_name: src.present_barangay_name || '',
    present_address: src.present_address || '',
    education: src.education || src.educational_attainment || '',
    course_or_major: src.course_or_major || '',
    school_name: src.school_name || '',
    graduation_year: src.graduation_year || '',
    honors: src.honors || '',
    skillsText: normalizeSkills(src.skills).join(', '),
    work_experience: normalizeExperience(src.work_experience),
    certifications: normalizeCerts(src.certifications),
  })

  const [formState, setFormState] = useState(() => buildFormState(profile))

  useEffect(() => {
    if (!isEditing) {
      setFormState(buildFormState(profile))
    }
  }, [profile, isEditing])

  const skills = normalizeSkills(profile.skills)
  const certifications = normalizeCerts(profile.certifications)
  const workExperience = normalizeExperience(profile.work_experience)
  const languages = Array.isArray(profile.languages)
    ? profile.languages
    : String(profile.languages || 'English, Filipino').split(/[,;/]/).map((s) => s.trim()).filter(Boolean)

  const initials = String(profile.name || 'Applicant')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  const applicantCode = profile.applicant_code || (profile.id ? `PESO-${String(profile.id).padStart(5, '0')}` : 'VERIFIED')
  const locationLabel = [profile.present_barangay_name, 'Agoo, La Union'].filter(Boolean).join(', ')
  const hasResume = Boolean(profile.resumeFilename || profile.resumeStatus === 'Profile confirmed')
  const photoUrl = profile.photo_url || profile.photo?.path || ''

  const readinessChecks = [
    { label: 'Professional headline', done: Boolean(profile.headline) },
    { label: 'Career summary', done: Boolean(profile.career_summary) },
    { label: 'Core skills (3+)', done: skills.length >= 3 },
    { label: 'Education & school', done: Boolean(profile.education && (profile.course_or_major || profile.school_name)) },
    { label: 'Experience or Capstone', done: workExperience.length > 0 || Boolean(profile.capstone?.title) },
    { label: 'Resume on file', done: hasResume },
  ]
  const completedChecks = readinessChecks.filter((c) => c.done).length
  const readinessPercent = Math.round((completedChecks / readinessChecks.length) * 100)

  const updateField = (field, value) => {
    setFormState((prev) => ({ ...prev, [field]: value }))
  }

  const addExperienceRow = () => {
    setFormState((prev) => ({
      ...prev,
      work_experience: [...prev.work_experience, { role: '', company: '', period: '', type: 'Full-time', summary: '' }],
    }))
  }

  const updateExperienceRow = (index, key, value) => {
    setFormState((prev) => ({
      ...prev,
      work_experience: prev.work_experience.map((row, idx) => (idx === index ? { ...row, [key]: value } : row)),
    }))
  }

  const removeExperienceRow = (index) => {
    setFormState((prev) => ({
      ...prev,
      work_experience: prev.work_experience.filter((_, idx) => idx !== index),
    }))
  }

  const addCertRow = () => {
    setFormState((prev) => ({
      ...prev,
      certifications: [...prev.certifications, { name: '', issuer: '', year: '' }],
    }))
  }

  const updateCertRow = (index, key, value) => {
    setFormState((prev) => ({
      ...prev,
      certifications: prev.certifications.map((row, idx) => (idx === index ? { ...row, [key]: value } : row)),
    }))
  }

  const removeCertRow = (index) => {
    setFormState((prev) => ({
      ...prev,
      certifications: prev.certifications.filter((_, idx) => idx !== index),
    }))
  }

  const handleSaveProfile = async (event) => {
    event.preventDefault()
    setIsSaving(true)
    setSaveError('')
    setSaveNotice('')
    try {
      const payload = {
        ...formState,
        skills: formState.skillsText,
      }
      const result = await api.applicant.updateProfile(payload)
      if (onProfileUpdated && result?.profile) {
        onProfileUpdated(result.profile)
      }
      setIsEditing(false)
      setSaveNotice('Your applicant profile has been updated and is now visible to employers.')
    } catch (err) {
      setSaveError(err.message || 'Unable to save profile updates.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="applicant-profile-page pro-dossier-page">
      <div className="applicant-profile-heading pro-dossier-topbar">
        <div>
          <span className="eyebrow">EMPLOYER-FACING CANDIDATE PROFILE</span>
          <h2>Applicant Profile</h2>
          <p>Showcase verified credentials, experience, and skills employers see when reviewing your application.</p>
        </div>
        {!loading && !error && (
          <div className="pro-dossier-top-actions">
            {isEditing ? (
              <button
                type="button"
                className="btn secondary"
                onClick={() => {
                  setIsEditing(false)
                  setSaveError('')
                  setFormState(buildFormState(profile))
                }}
                disabled={isSaving}
              >
                Cancel editing
              </button>
            ) : (
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  setSaveNotice('')
                  setSaveError('')
                  setIsEditing(true)
                }}
              >
                Edit Applicant Profile
              </button>
            )}
          </div>
        )}
      </div>

      {saveNotice && (
        <div className="form-success pro-dossier-banner" role="status">
          {saveNotice}
        </div>
      )}
      {saveError && (
        <div className="form-error pro-dossier-banner" role="alert">
          {saveError}
        </div>
      )}

      {loading ? (
        <div className="applicant-profile-message" role="status">Loading your profile…</div>
      ) : error ? (
        <div className="applicant-profile-message error" role="alert">{error}</div>
      ) : isEditing ? (
        <form className="pro-profile-editor" onSubmit={handleSaveProfile}>
          <div className="pro-editor-card">
            <div className="pro-editor-section-head">
              <h3>1. Professional Identity &amp; Career Pitch</h3>
              <p>A clear headline and summary help employers immediately understand your strengths.</p>
            </div>
            <div className="pro-editor-grid">
              <label className="pro-span-2">
                <span>Professional Headline</span>
                <input
                  type="text"
                  placeholder="e.g., BS Computer Science Student | Full-Stack Developer & UI/UX Designer"
                  value={formState.headline}
                  onChange={(e) => updateField('headline', e.target.value)}
                />
              </label>
              <label className="pro-span-2">
                <span>Executive Career Summary</span>
                <textarea
                  rows="3"
                  placeholder="Summarize your core strengths, OJT or work focus, and the value you bring to an employer..."
                  value={formState.career_summary}
                  onChange={(e) => updateField('career_summary', e.target.value)}
                />
              </label>
              <label>
                <span>Target Role / Position</span>
                <input
                  type="text"
                  placeholder="e.g., Junior Software Developer, UI/UX Designer"
                  value={formState.preferred_role}
                  onChange={(e) => updateField('preferred_role', e.target.value)}
                />
              </label>
              <label>
                <span>Expected Monthly Salary (PHP)</span>
                <input
                  type="text"
                  placeholder="e.g., PHP 18,000 - 25,000 or Negotiable"
                  value={formState.expected_salary}
                  onChange={(e) => updateField('expected_salary', e.target.value)}
                />
              </label>
              <label>
                <span>Availability Status</span>
                <select value={formState.availability} onChange={(e) => updateField('availability', e.target.value)}>
                  <option value="Immediately available">Immediately available</option>
                  <option value="2 weeks notice">2 weeks notice</option>
                  <option value="1 month notice">1 month notice</option>
                  <option value="Open to offers">Open to offers</option>
                </select>
              </label>
              <label>
                <span>Preferred Work Setup</span>
                <select value={formState.work_setup} onChange={(e) => updateField('work_setup', e.target.value)}>
                  <option value="On-site">On-site (Agoo, La Union)</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote</option>
                  <option value="Flexible">Flexible / Any</option>
                </select>
              </label>
              <label>
                <span>Portfolio / GitHub URL</span>
                <input
                  type="url"
                  placeholder="https://github.com/username or portfolio link"
                  value={formState.portfolio_url}
                  onChange={(e) => updateField('portfolio_url', e.target.value)}
                />
              </label>
              <label>
                <span>LinkedIn Profile URL</span>
                <input
                  type="url"
                  placeholder="https://linkedin.com/in/username"
                  value={formState.linkedin_url}
                  onChange={(e) => updateField('linkedin_url', e.target.value)}
                />
              </label>
            </div>
          </div>

          <div className="pro-editor-card">
            <div className="pro-editor-section-head">
              <h3>2. Contact, Location &amp; Languages</h3>
              <p>Verified contact information for interview invitations.</p>
            </div>
            <div className="pro-editor-grid">
              <label>
                <span>Mobile Number</span>
                <input
                  type="tel"
                  placeholder="09XX XXX XXXX"
                  value={formState.contact_number}
                  onChange={(e) => updateField('contact_number', e.target.value)}
                />
              </label>
              <label>
                <span>Barangay</span>
                <input
                  type="text"
                  placeholder="e.g., Balibago, Pulung Maragul, Santo Rosario"
                  value={formState.present_barangay_name}
                  onChange={(e) => updateField('present_barangay_name', e.target.value)}
                />
              </label>
              <label>
                <span>Languages Spoken (comma-separated)</span>
                <input
                  type="text"
                  placeholder="e.g., English, Filipino, Kapampangan"
                  value={formState.languages}
                  onChange={(e) => updateField('languages', e.target.value)}
                />
              </label>
              <label>
                <span>Street / Complete Address</span>
                <input
                  type="text"
                  placeholder="House/Lot No., Street, Subdivision"
                  value={formState.present_address}
                  onChange={(e) => updateField('present_address', e.target.value)}
                />
              </label>
            </div>
          </div>

          <div className="pro-editor-card">
            <div className="pro-editor-section-head">
              <h3>3. Education</h3>
              <p>Highlight your degree, institution, and academic distinctions.</p>
            </div>
            <div className="pro-editor-grid">
              <label>
                <span>Highest Educational Attainment</span>
                <select value={formState.education} onChange={(e) => updateField('education', e.target.value)}>
                  <option value="">Select level</option>
                  <option value="College Graduate">College Graduate</option>
                  <option value="College Undergraduate">College Undergraduate</option>
                  <option value="Technical / Vocational Graduate">Technical / Vocational Graduate</option>
                  <option value="Senior High School Graduate">Senior High School Graduate</option>
                  <option value="High School Graduate">High School Graduate</option>
                  <option value="Post-Graduate / Master's">Post-Graduate / Master&apos;s</option>
                </select>
              </label>
              <label>
                <span>Course / Degree / Strand</span>
                <input
                  type="text"
                  placeholder="e.g., BS Computer Science, BS Information Technology"
                  value={formState.course_or_major}
                  onChange={(e) => updateField('course_or_major', e.target.value)}
                />
              </label>
              <label>
                <span>School / University</span>
                <input
                  type="text"
                  placeholder="DMMMSU-SLUC"
                  value={formState.school_name}
                  onChange={(e) => updateField('school_name', e.target.value)}
                />
              </label>
              <label>
                <span>Graduation Year (or Expected)</span>
                <input
                  type="text"
                  placeholder="e.g., 2027"
                  value={formState.graduation_year}
                  onChange={(e) => updateField('graduation_year', e.target.value)}
                />
              </label>
              <label className="pro-span-2">
                <span>Academic Honors / Awards (Optional)</span>
                <input
                  type="text"
                  placeholder="e.g., Cum Laude, Dean's Lister, Best Capstone Award"
                  value={formState.honors}
                  onChange={(e) => updateField('honors', e.target.value)}
                />
              </label>
            </div>
          </div>

          <div className="pro-editor-card">
            <div className="pro-editor-section-head pro-row-head">
              <div>
                <h3>4. Work Experience</h3>
                <p>Include full-time roles, part-time work, or practicum / OJT placements.</p>
              </div>
              <button type="button" className="btn secondary" onClick={addExperienceRow}>+ Add Experience</button>
            </div>
            {formState.work_experience.length === 0 ? (
              <p className="pro-empty-hint">No experience added yet. Click &ldquo;+ Add Experience&rdquo; to include jobs or OJT.</p>
            ) : (
              <div className="pro-repeater-list">
                {formState.work_experience.map((exp, idx) => (
                  <div className="pro-repeater-item" key={idx}>
                    <div className="pro-editor-grid">
                      <label>
                        <span>Role / Job Title</span>
                        <input
                          type="text"
                          placeholder="e.g., Web Developer Intern"
                          value={exp.role}
                          onChange={(e) => updateExperienceRow(idx, 'role', e.target.value)}
                        />
                      </label>
                      <label>
                        <span>Company / Organization</span>
                        <input
                          type="text"
                          placeholder="e.g., Clark Development Corp."
                          value={exp.company}
                          onChange={(e) => updateExperienceRow(idx, 'company', e.target.value)}
                        />
                      </label>
                      <label>
                        <span>Inclusive Dates / Duration</span>
                        <input
                          type="text"
                          placeholder="e.g., Jan 2026 - May 2026 (486 hrs)"
                          value={exp.period}
                          onChange={(e) => updateExperienceRow(idx, 'period', e.target.value)}
                        />
                      </label>
                      <label>
                        <span>Employment Type</span>
                        <select value={exp.type} onChange={(e) => updateExperienceRow(idx, 'type', e.target.value)}>
                          <option value="Full-time">Full-time</option>
                          <option value="Internship / OJT">Internship / OJT</option>
                          <option value="Part-time">Part-time</option>
                          <option value="Contract / Freelance">Contract / Freelance</option>
                        </select>
                      </label>
                      <label className="pro-span-2">
                        <span>Key Responsibilities &amp; Measurable Outcomes</span>
                        <textarea
                          rows="2"
                          placeholder="Describe your duties, tools used, or accomplishments..."
                          value={exp.summary}
                          onChange={(e) => updateExperienceRow(idx, 'summary', e.target.value)}
                        />
                      </label>
                    </div>
                    <button type="button" className="text-button pro-remove-row" onClick={() => removeExperienceRow(idx)}>
                      Remove entry
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pro-editor-card">
            <div className="pro-editor-section-head pro-row-head">
              <div>
                <h3>5. Trainings and Certifications</h3>
                <p>Add TESDA National Certificates, PRC licenses, Civil Service Eligibility, or verified trainings.</p>
              </div>
              <button type="button" className="btn secondary" onClick={addCertRow}>+ Add Credential</button>
            </div>
            {formState.certifications.length === 0 ? (
              <p className="pro-empty-hint">No certifications listed yet. Add TESDA NC II/III, Civil Service, or training certificates.</p>
            ) : (
              <div className="pro-repeater-list">
                {formState.certifications.map((cert, idx) => (
                  <div className="pro-repeater-item pro-cert-row" key={idx}>
                    <label>
                      <span>Certification / License Name</span>
                      <input
                        type="text"
                        placeholder="e.g., TESDA Computer Systems Servicing NC II"
                        value={cert.name}
                        onChange={(e) => updateCertRow(idx, 'name', e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Issuing Organization</span>
                      <input
                        type="text"
                        placeholder="e.g., TESDA / PRC / CSC"
                        value={cert.issuer}
                        onChange={(e) => updateCertRow(idx, 'issuer', e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Year / Validity</span>
                      <input
                        type="text"
                        placeholder="e.g., 2025"
                        value={cert.year}
                        onChange={(e) => updateCertRow(idx, 'year', e.target.value)}
                      />
                    </label>
                    <button type="button" className="text-button pro-remove-row" onClick={() => removeCertRow(idx)}>
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pro-editor-card">
            <div className="pro-editor-section-head">
              <h3>6. Core Skills &amp; Competencies</h3>
              <p>Separate each skill with a comma. These power employer search and automated job matching.</p>
            </div>
            <label className="pro-span-2">
              <span>Skills List</span>
              <textarea
                rows="2"
                placeholder="e.g., Web Development, UI/UX Design, React, Node.js, Microsoft Office Suite"
                value={formState.skillsText}
                onChange={(e) => updateField('skillsText', e.target.value)}
              />
            </label>
          </div>

          <div className="pro-editor-sticky-actions">
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                setIsEditing(false)
                setFormState(buildFormState(profile))
              }}
              disabled={isSaving}
            >
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={isSaving}>
              {isSaving ? 'Saving Profile…' : 'Save Applicant Profile'}
            </button>
          </div>
        </form>
      ) : (
        <div className="applicant-profile-layout pro-dossier-layout">
          <div className="pro-dossier-main">
            {/* Hero Credential Banner */}
            <section className="applicant-profile-card pro-hero-card">
              <div className="pro-hero-top">
                <div className="pro-avatar-column">
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="pro-hidden-file-input" onChange={handlePhotoSelected} />
                  {photoUrl ? <img src={photoUrl} alt={`${profile.name || 'Applicant'} profile photo`} className="pro-hero-photo" /> : <span className="applicant-profile-avatar pro-hero-avatar" aria-hidden="true">{initials}</span>}
                  <button type="button" className="pro-photo-btn" disabled={photoUploading} onClick={() => fileInputRef.current?.click()}>
                    {photoUploading ? 'Uploading...' : photoUrl ? 'Change Photo' : 'Upload Photo'}
                  </button>
                  {photoUrl && <button type="button" className="pro-photo-remove-btn" disabled={photoUploading} onClick={handleRemovePhoto}>Remove</button>}
                </div>
                <div className="pro-hero-identity">
                  <div className="pro-badge-strip">
                    <span className="pro-verified-chip">✓ PESO Verified Applicant</span>
                    <span className="pro-code-chip">ID: {applicantCode}</span>
                    {hasResume && <span className="pro-resume-chip">Resume Verified</span>}
                  </div>
                  <h3>{profile.name || 'Applicant'}</h3>
                  <p className="pro-headline-text">
                    {profile.headline || profile.preferred_role || profile.course_or_major || 'Add a professional headline to stand out to employers'}
                  </p>
                  <div className="pro-meta-inline">
                    <span>✉️ {profile.email || 'Email not provided'}</span>
                    {profile.contact_number && <span>📞 {profile.contact_number}</span>}
                  </div>
                </div>
              </div>
            </section>

            {/* Career Objective */}
            <section className="applicant-profile-card pro-section-card">
              <div className="pro-section-title-row">
                <h4>Career Objective</h4>
                {(profile.portfolio_url || profile.linkedin_url) && (
                  <div className="pro-external-links">
                    {profile.portfolio_url && (
                      <a href={profile.portfolio_url} target="_blank" rel="noreferrer" className="pro-link-pill">
                        Portfolio / GitHub ↗
                      </a>
                    )}
                    {profile.linkedin_url && (
                      <a href={profile.linkedin_url} target="_blank" rel="noreferrer" className="pro-link-pill">
                        LinkedIn ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
              {profile.career_summary ? (
                <p className="pro-summary-body">{profile.career_summary}</p>
              ) : (
                <div className="pro-empty-callout">
                  <p>No career objective added yet. Employers spend their first 10 seconds reading your summary.</p>
                  <button type="button" className="text-button" onClick={() => setIsEditing(true)}>
                    + Add a career objective
                  </button>
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'auto auto minmax(0, 1fr)', gap: '10px 40px', alignItems: 'start', margin: '14px 0', padding: 12, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 13 }}>
                {(profile.target_role || profile.desired_position) && (
                  <div><span style={{ display: 'block', fontSize: 11, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Target Role</span><strong style={{ color: '#0f172a' }}>{profile.target_role || profile.desired_position}</strong></div>
                )}
                {profile.expected_salary && (
                  <div><span style={{ display: 'block', fontSize: 11, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Expected Salary</span><strong style={{ color: '#0f172a' }}>{profile.expected_salary}</strong></div>
                )}
                {profile.availability && profile.availability !== 'Not specified' && (
                  <div><span style={{ display: 'block', fontSize: 11, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Availability</span><strong style={{ color: '#0f172a' }}>{profile.availability}</strong></div>
                )}
                {profile.work_setup && profile.work_setup !== 'Not specified' && (
                  <div><span style={{ display: 'block', fontSize: 11, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Preferred Work Setup</span><strong style={{ color: '#0f172a' }}>{profile.work_setup}</strong></div>
                )}
                {(profile.barangay || profile.address || profile.street_address) && (
                  <div style={{ minWidth: 0 }}><span style={{ display: 'block', fontSize: 11, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Address</span><strong style={{ color: '#0f172a' }}>{[profile.address || profile.street_address, profile.barangay].filter(Boolean).join(', ')}</strong></div>
                )}
              </div>
              <div className="pro-language-bar">
                <span className="pro-sub-label">Languages:</span>
                {languages.map((lang) => (
                  <span key={lang} className="pro-lang-pill">{lang}</span>
                ))}
              </div>
            </section>

            {/* Work Experience & OJT */}
            <section className="applicant-profile-card pro-section-card">
              <div className="pro-section-title-row">
                <h4>Work Experience</h4>
                <button type="button" className="text-button" onClick={() => setIsEditing(true)}>+ Update</button>
              </div>
              {workExperience.length > 0 ? (
                <div className="pro-timeline-list">
                  {workExperience.map((item, index) => (
                    <article className="pro-timeline-item" key={index}>
                      <div className="pro-timeline-head">
                        <div>
                          <h5>{item.role}</h5>
                          <span className="pro-company-name">{item.company}</span>
                        </div>
                        <div className="pro-timeline-meta">
                          {item.type && <span className="pro-type-tag">{item.type}</span>}
                          {item.period && <small>{item.period}</small>}
                        </div>
                      </div>
                      {item.summary && <p className="pro-timeline-desc">{item.summary}</p>}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="pro-muted-note">
                  No structured work or OJT entries added yet. Include internships, part-time roles, or full-time positions to boost employer confidence.
                </p>
              )}
            </section>

            {/* Education & Capstone Spotlight */}
            <section className="applicant-profile-card pro-section-card">
              <div className="pro-section-title-row">
                <h4>Highest Educational Attainment</h4>
                <button type="button" className="text-button" onClick={() => setIsEditing(true)}>+ Update</button>
              </div>
              <div className="pro-edu-block">
                <div className="pro-edu-main">
                  <h5>{profile.course_or_major || profile.education || 'Educational background not specified'}</h5>
                  <p>
                    {profile.school_name || (profile.course_or_major ? 'Institution not specified' : '')}
                    {profile.graduation_year ? ` · Class of ${profile.graduation_year}` : ''}
                  </p>
                </div>
                {profile.honors && (
                  <span className="pro-honor-badge">🏅 {profile.honors}</span>
                )}
              </div>

              {profile.capstone?.title && (
                <div className="pro-capstone-spotlight">
                  <span className="eyebrow">CAPSTONE / THESIS PROJECT</span>
                  <h5>{profile.capstone.title}</h5>
                  {profile.capstone.output && <p>{profile.capstone.output}</p>}
                  {profile.capstone.tools && (
                    <div className="pro-capstone-tools">
                      <strong>Tools &amp; Stack:</strong> {profile.capstone.tools}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Licenses & Certifications */}
            <section className="applicant-profile-card pro-section-card">
              <div className="pro-section-title-row">
                <h4>Trainings and Certifications</h4>
                <button type="button" className="text-button" onClick={() => setIsEditing(true)}>+ Add</button>
              </div>
              {certifications.length > 0 ? (
                <div className="pro-cert-grid">
                  {certifications.map((cert, idx) => (
                    <div className="pro-cert-card" key={idx}>
                      <strong>{cert.name}</strong>
                      <span>{[cert.issuer, cert.year].filter(Boolean).join(' · ') || 'Verified Credential'}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="pro-muted-note">
                  No licenses or certifications listed yet (e.g., TESDA NC II, Civil Service Eligibility, PRC License).
                </p>
              )}
            </section>

            {/* Core Skills */}
            <section className="applicant-profile-card pro-section-card">
              <div className="pro-section-title-row">
                <h4>Skills</h4>
                <button type="button" className="text-button" onClick={() => setIsEditing(true)}>+ Edit skills</button>
              </div>
              {skills.length ? (
                <div className="skill-list pro-skill-pills">
                  {skills.map((skill) => <span key={skill}>{skill}</span>)}
                </div>
              ) : (
                <p className="pro-muted-note">No skills have been added to your profile yet.</p>
              )}
            </section>


          </div>

          {/* Right Rail: Profile Strength & Account Access */}
          <aside className="pro-dossier-sidebar">
            <div className="applicant-account-panel pro-strength-card">
              <span className="eyebrow">EMPLOYER VISIBILITY</span>
              <h3>Profile Strength: {readinessPercent}%</h3>
              <div className="pro-strength-bar" role="progressbar" aria-valuenow={readinessPercent} aria-valuemin="0" aria-valuemax="100">
                <span style={{ width: `${readinessPercent}%` }} />
              </div>
              <p>Complete profiles attract significantly more employer views and interview invitations.</p>
              <ul className="pro-checklist">
                {readinessChecks.map((item) => (
                  <li key={item.label} className={item.done ? 'done' : 'missing'}>
                    <span>{item.done ? '✓' : '○'}</span> {item.label}
                  </li>
                ))}
              </ul>
              <button type="button" className="btn primary pro-full-btn" onClick={() => setIsEditing(true)}>
                Complete / Edit Profile
              </button>
            </div>

            <div className="applicant-account-panel">
              <span className="eyebrow">ACCOUNT ACCESS</span>
              <h3>Sign-in details</h3>
              <p>You are signed in with this applicant account.</p>
              <div className="applicant-account-email">
                <span>Email address</span>
                <strong>{profile.email || 'Not available'}</strong>
              </div>
              <div className="applicant-account-email">
                <span>Resume file</span>
                <strong>{profile.resumeFilename || profile.resumeStatus || 'Not uploaded yet'}</strong>
              </div>
              <button className="applicant-signout-button" type="button" onClick={onLogout}>Sign out</button>
            </div>
          </aside>
        </div>
      )}
    </section>
  )
}