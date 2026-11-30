import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import './EmployerCandidates.css'

export default function EmployerCandidates() {
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedCandidate, setSelectedCandidate] = useState(null)

  useEffect(() => {
    let active = true

    api.employer.candidates()
      .then((result) => {
        if (active) setCandidates(result.candidates || [])
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load applicants.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedCandidate) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedCandidate(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedCandidate])

  const renderDossierModal = () => {
    if (!selectedCandidate) return null
    const dossier = selectedCandidate.candidateProfile || {}
    const initials = String(selectedCandidate.name || 'Applicant')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase()

    const skills = Array.isArray(dossier.skills) ? dossier.skills : []
    const workExperience = Array.isArray(dossier.workExperience) ? dossier.workExperience : []
    const certifications = Array.isArray(dossier.certifications) ? dossier.certifications : []
    const languages = Array.isArray(dossier.languages) && dossier.languages.length > 0
      ? dossier.languages
      : ['English', 'Filipino']

    return (
      <div
        className="dossier-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="candidate-dossier-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedCandidate(null)
        }}
      >
        <div className="dossier-modal-card">
          <header className="dossier-modal-header">
            <div className="dossier-modal-identity">
              {dossier.photoUrl ? <img src={dossier.photoUrl} alt={`${selectedCandidate.name} profile photo`} className="dossier-modal-photo" /> : <div className="dossier-modal-avatar" aria-hidden="true">{initials}</div>}
              <div>
                <div className="dossier-modal-badges">
                  {dossier.verifiedPesoApplicant && (
                    <span className="dossier-badge-verified">✓ PESO Verified Applicant</span>
                  )}
                  {dossier.applicantCode && (
                    <span className="dossier-badge-code">{dossier.applicantCode}</span>
                  )}
                  <span className="dossier-badge-status">{selectedCandidate.applicationStatus}</span>
                </div>
                <h3 id="candidate-dossier-title">{selectedCandidate.name}</h3>
                <p className="dossier-modal-headline">
                  {dossier.headline || dossier.preferredRole || dossier.courseOrMajor || 'Registered PESO Applicant'}
                </p>
                <div className="dossier-modal-contact">
                  {dossier.location && <span>📍 {dossier.location}</span>}
                  {dossier.email && <span>✉️ {dossier.email}</span>}
                  {dossier.contactNumber && <span>📞 {dossier.contactNumber}</span>}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="dossier-modal-close"
              onClick={() => setSelectedCandidate(null)}
              aria-label="Close candidate profile"
            >
              ✕
            </button>
          </header>

          <div className="dossier-modal-body">
            {/* Application & Match Highlight */}
            <div className="dossier-match-banner">
              <div>
                <small>APPLIED VACANCY</small>
                <strong>{selectedCandidate.jobTitle}</strong>
                <span>Application #{selectedCandidate.applicationId}</span>
              </div>
              <div className="dossier-match-score-box">
                <small>PROFILE SIMILARITY</small>
                <strong>
                  {selectedCandidate.matchScore === null ? 'N/A' : `${selectedCandidate.matchScore}%`}
                </strong>
                {selectedCandidate.matchedTerms?.length > 0 && (
                  <span>Matched: {selectedCandidate.matchedTerms.slice(0, 6).join(', ')}</span>
                )}
              </div>
            </div>

            {/* Key Readiness Metrics */}
            <div className="dossier-metrics-grid">
              <div className="dossier-metric">
                <small>Availability</small>
                <strong>{dossier.availability || 'Immediately available'}</strong>
              </div>
              <div className="dossier-metric">
                <small>Work Setup</small>
                <strong>{dossier.workSetup || 'On-site'}</strong>
              </div>
              <div className="dossier-metric">
                <small>Target Role</small>
                <strong>{dossier.preferredRole || selectedCandidate.jobTitle}</strong>
              </div>
              <div className="dossier-metric">
                <small>Expected Salary</small>
                <strong>{dossier.expectedSalary || 'Negotiable'}</strong>
              </div>
            </div>

            {/* External Portfolio / LinkedIn Links */}
            {(dossier.portfolioUrl || dossier.linkedinUrl) && (
              <div className="dossier-links-row">
                {dossier.portfolioUrl && (
                  <a href={dossier.portfolioUrl} target="_blank" rel="noreferrer" className="dossier-ext-link">
                    View Portfolio / GitHub ↗
                  </a>
                )}
                {dossier.linkedinUrl && (
                  <a href={dossier.linkedinUrl} target="_blank" rel="noreferrer" className="dossier-ext-link">
                    View LinkedIn Profile ↗
                  </a>
                )}
              </div>
            )}

            {/* Executive Summary */}
            <section className="dossier-section">
              <h4>Executive Summary</h4>
              <p className="dossier-summary-text">
                {dossier.careerSummary || 'No executive summary provided yet.'}
              </p>
              <div className="dossier-langs">
                <span>Languages:</span>
                {languages.map((lang) => (
                  <strong key={lang}>{lang}</strong>
                ))}
              </div>
            </section>

            {/* Work Experience & OJT */}
            <section className="dossier-section">
              <h4>Work Experience &amp; OJT / Internships</h4>
              {workExperience.length > 0 ? (
                <div className="dossier-timeline">
                  {workExperience.map((item, idx) => (
                    <div className="dossier-timeline-entry" key={idx}>
                      <div className="dossier-entry-head">
                        <div>
                          <strong>{item.role}</strong>
                          <span>{item.company}</span>
                        </div>
                        <div className="dossier-entry-meta">
                          {item.type && <em>{item.type}</em>}
                          {item.period && <small>{item.period}</small>}
                        </div>
                      </div>
                      {item.summary && <p>{item.summary}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="dossier-empty-text">No structured work or OJT history listed.</p>
              )}
            </section>

            {/* Education & Capstone */}
            <section className="dossier-section">
              <h4>Education &amp; Capstone Project</h4>
              <div className="dossier-edu-box">
                <div>
                  <strong>{dossier.courseOrMajor || dossier.education || 'Education not specified'}</strong>
                  <p>
                    {[dossier.schoolName, dossier.graduationYear ? `Class of ${dossier.graduationYear}` : '']
                      .filter(Boolean)
                      .join(' · ') || 'Institution not specified'}
                  </p>
                  {dossier.education && dossier.courseOrMajor && (
                    <span className="dossier-edu-tag">{dossier.education}</span>
                  )}
                </div>
                {dossier.honors && <span className="dossier-honor-pill">🏅 {dossier.honors}</span>}
              </div>

              {dossier.capstone?.title && (
                <div className="dossier-capstone-box">
                  <small>CAPSTONE / THESIS PROJECT</small>
                  <strong>{dossier.capstone.title}</strong>
                  {dossier.capstone.output && <p>{dossier.capstone.output}</p>}
                  {dossier.capstone.tools && <span>Tools: {dossier.capstone.tools}</span>}
                </div>
              )}
            </section>

            {/* Licenses & Certifications */}
            {certifications.length > 0 && (
              <section className="dossier-section">
                <h4>Licenses, TESDA NC &amp; Certifications</h4>
                <div className="dossier-certs-grid">
                  {certifications.map((cert, idx) => {
                    const name = typeof cert === 'string' ? cert : cert.name
                    const meta = typeof cert === 'string' ? '' : [cert.issuer, cert.year].filter(Boolean).join(' · ')
                    return (
                      <div className="dossier-cert-item" key={idx}>
                        <strong>{name}</strong>
                        {meta && <span>{meta}</span>}
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Verified Skills */}
            <section className="dossier-section">
              <h4>Verified Skills &amp; Competencies</h4>
              {skills.length > 0 ? (
                <div className="dossier-skills-list">
                  {skills.map((skill) => (
                    <span key={skill}>{skill}</span>
                  ))}
                </div>
              ) : (
                <p className="dossier-empty-text">No skills listed on this profile yet.</p>
              )}
            </section>
          </div>

          <footer className="dossier-modal-footer">
            <span className="dossier-resume-note">
              {dossier.resumeFilename ? `📎 Resume on file: ${dossier.resumeFilename}` : 'No PDF resume attached'}
            </span>
            <button type="button" className="btn primary" onClick={() => setSelectedCandidate(null)}>
              Close Profile
            </button>
          </footer>
        </div>
      </div>
    )
  }

  return (
    <section className="employer-page-section">
      <div className="employer-page-heading">
        <div>
          <span className="employer-eyebrow">Applicant review</span>
          <h2>Candidate matching</h2>
          <p>Click any candidate to inspect their full verified PESO profile, experience, credentials, and job fit.</p>
        </div>
        <span className="candidate-total" role="status" aria-live="polite">
          {loading ? 'Loading applicants…' : `${candidates.length} ${candidates.length === 1 ? 'applicant' : 'applicants'}`}
        </span>
      </div>
      <div className="employer-panel candidate-panel">
        <div className="candidate-table-head">
          <span>Candidate</span>
          <span>Vacancy</span>
          <span>Profile similarity</span>
          <span>Application status</span>
        </div>
        {loading ? (
          <div className="candidate-list-message" role="status">Loading applicant matches…</div>
        ) : error ? (
          <div className="candidate-list-message error" role="alert">{error}</div>
        ) : candidates.length === 0 ? (
          <div className="candidate-list-message">
            <strong>No applications to your vacancies yet</strong>
            <span>Applicants will appear here after they apply to one of your job postings.</span>
          </div>
        ) : candidates.map((candidate) => {
          const headline = candidate.candidateProfile?.headline || candidate.candidateProfile?.preferredRole || ''
          return (
            <div
              className="candidate-row candidate-row-interactive"
              key={candidate.applicationId}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedCandidate(candidate)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setSelectedCandidate(candidate)
                }
              }}
            >
              <div className="candidate-identity-col candidate-identity-with-photo">
                {candidate.candidateProfile?.photoUrl ? <img src={candidate.candidateProfile.photoUrl} alt="" className="candidate-row-thumb" /> : <span className="candidate-row-initials" aria-hidden="true">{String(candidate.name || 'A').slice(0, 2).toUpperCase()}</span>}
                <div>
                  <strong>{candidate.name}</strong>
                  {headline && <span className="candidate-row-headline">{headline}</span>}
                  <small>Application #{candidate.applicationId}</small>
                </div>
              </div>
              <span>{candidate.jobTitle}</span>
              <div className="candidate-match-cell">
                {candidate.matchScore === null ? (
                  <strong className="match-score unavailable">Not enough profile data</strong>
                ) : (
                  <>
                    <strong className="match-score">{candidate.matchScore}%</strong>
                    {candidate.matchedTerms.length > 0 && <small>Shared: {candidate.matchedTerms.slice(0, 5).join(', ')}</small>}
                  </>
                )}
              </div>
              <div className="candidate-status-col">
                <span className="candidate-application-status">{candidate.applicationStatus}</span>
                <button
                  type="button"
                  className="candidate-inspect-btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedCandidate(candidate)
                  }}
                >
                  View Profile
                </button>
              </div>
            </div>
          )
        })}
        <p className="candidate-match-disclaimer">Similarity is a text-based aid using available profile details, not a hiring recommendation or probability.</p>
      </div>

      {renderDossierModal()}
    </section>
  )
}