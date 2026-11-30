import { useEffect, useMemo, useRef, useState } from 'react'
import ApplicantLayout from '../../layouts/ApplicantLayout'
import { api } from '../../services/api'
import { localGeography } from '../../services/geography'
import FullSubmissionDetails from '../../components/common/FullSubmissionDetails'
import ResumeProfileReview from '../../components/applicant/ResumeProfileReview'
import ProfessionalProfile from '../../components/applicant/ProfessionalProfile'
import ApplicantSettings from '../../components/applicant/ApplicantSettings'
import ApplicantMessages from '../../components/applicant/ApplicantMessages'

const repeatedApplicationFields = [
  'education_level', 'education_school', 'education_course', 'education_year', 'education_level_reached',
  'education_from', 'education_to', 'education_degree', 'education_attendance', 'education_year_last_attended',
  'training_course', 'training_hours', 'training_institution', 'training_skills_acquired', 'training_certificate',
  'company_name', 'company_address', 'position', 'months', 'work_status', 'skills_list',
  'language_english', 'language_filipino', 'language_mandarin', 'language_others',
  'preferred_occupation', 'preferred_work_location', 'preferred_work_location_type',
  'preferred_work_location_local', 'preferred_work_location_overseas',
  'employment_type', 'employment_preference', 'employment_subtype', 'disability_types', 'eligibility_name',
  'eligibility_date', 'professional_license', 'license_valid_until',
  'spes_availment_establishment', 'spes_availment_year', 'spes_availment_id', 'spes_document_requirements',
]

function getTodayLocalDate() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function ApplicantDashboard({ mode = 'dashboard', jobId, onNavigate, onLogout }) {
  const [data, setData] = useState({
    jobs: [],
    profile: { skills: [] },
    applications: [],
  })
  const [jobMatches, setJobMatches] = useState([])
  const [showExplain, setShowExplain] = useState(null)
  const [jobSearch, setJobSearch] = useState('')
  const [jobTypeFilter, setJobTypeFilter] = useState('all')
  const [jobLocationFilter, setJobLocationFilter] = useState('all')
  const [message, setMessage] = useState('')
  const [messageIsError, setMessageIsError] = useState(false)
  const [capstoneOpen, setCapstoneOpen] = useState(false)
  const [isMatching, setIsMatching] = useState(false)
  const [isScanningResume, setIsScanningResume] = useState(false)
  const [isConfirmingResume, setIsConfirmingResume] = useState(false)
  const [resumeReviewError, setResumeReviewError] = useState('')
  const [resumeDraft, setResumeDraft] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [isScanConfirmOpen, setIsScanConfirmOpen] = useState(false)
  const [isDragActive, setIsDragActive] = useState(false)
  const [hasUploadedResume, setHasUploadedResume] = useState(false)
  const [applicationsLoading, setApplicationsLoading] = useState(true)
  const [applicationsError, setApplicationsError] = useState('')
  const fileInputRef = useRef(null)

  const hasResume =
    hasUploadedResume ||
    Boolean(data.profile.resumeProfile) ||
    data.profile.resumeStatus === 'Profile confirmed' ||
    data.profile.resumeStatus === 'Parsed successfully'

  const updateMessage = (text, isError = false) => {
    setMessage(text)
    setMessageIsError(isError)
  }

  const refreshMatches = async () => {
    setIsMatching(true)
    try {
      const response = await api.applicant.matchJobs()
      setJobMatches(response.results || [])
    } catch {
      setJobMatches([])
    } finally {
      setIsMatching(false)
    }
  }

  useEffect(() => {
    let active = true
    setApplicationsLoading(true)
    setApplicationsError('')

    api.applicant.dashboard()
      .then((result) => {
        if (!active) return
        setData(result); const savedPrefs = result?.profile?.settings || (() => { try { return JSON.parse(localStorage.getItem('peso-settings:' + (result?.profile?.email || 'default')) || '{}') } catch { return {} } })(); if (savedPrefs.defaultEmploymentType) setJobTypeFilter(savedPrefs.defaultEmploymentType); if (savedPrefs.preferredLocation) setJobLocationFilter(savedPrefs.preferredLocation);
        if (mode === 'dashboard' || mode === 'job') {
          setIsMatching(true)
          api.applicant.matchJobs()
            .then((matchResult) => {
              if (active) setJobMatches(matchResult.results || [])
            })
            .catch(() => {
              if (active) setJobMatches([])
            })
            .finally(() => {
              if (active) setIsMatching(false)
            })
        }
      })
      .catch((error) => {
        if (!active) return
        if (error.message === 'Applicant login required') {
          sessionStorage.removeItem('peso-applicant')
          sessionStorage.setItem('peso-applicant-session-expired', 'true')
          onNavigate('login')
          return
        }
        setApplicationsError(error.message || 'Unable to load your applications.')
      })
      .finally(() => {
        if (active) setApplicationsLoading(false)
      })

    return () => { active = false }
  }, [mode, onNavigate])

  const rankedJobs = useMemo(() => {
    if (jobMatches.length) {
      const jobMap = new Map((data.jobs || []).map((job) => [String(job.id), job]))
      const recommendations = jobMatches
        .filter((match) => Number(match.score) > 0)
        .map((match) => {
          const job = jobMap.get(String(match.jobId)) || {}
          const matched = (job.skills || []).filter((skill) => {
            const skillText = skill.toLowerCase()
            return (match.matchedTerms || []).some(
              (term) => skillText.includes(term.toLowerCase()) || term.toLowerCase().includes(skillText),
            )
          })

          return {
            ...job,
            ...match,
            matched,
            score: Number(match.score),
          }
        })
        .sort((a, b) => b.score - a.score)
      const recommendedIds = new Set(recommendations.map((job) => String(job.id)))
      const otherJobs = (data.jobs || []).filter((job) => !recommendedIds.has(String(job.id))).map((job) => ({ ...job, score: 0, matched: [] }))
      return [...recommendations, ...otherJobs]
    }

    return (data.jobs || []).map((job) => ({ ...job, score: 0, matched: [] }))
  }, [data, jobMatches])

  const isTopFiveMode = Boolean((hasUploadedResume || data.profile?.resumeFilename) && jobMatches.length > 0)

  const visibleJobs = useMemo(() => {
    if (hasUploadedResume || Boolean(data.profile?.resumeFilename)) {
      return rankedJobs.filter((job) => Number(job.score) > 0).slice(0, 5)
    }
    return rankedJobs
  }, [data.profile?.resumeFilename, hasUploadedResume, rankedJobs])

  const jobLocations = useMemo(
    () => [...new Set(visibleJobs.map((job) => job.location).filter(Boolean))].sort(),
    [visibleJobs],
  )

  const filteredJobs = useMemo(() => {
    const query = jobSearch.trim().toLowerCase()
    return visibleJobs.filter((job) => {
      const searchableText = [job.title, job.employer, job.location, ...(job.skills || [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      const matchesSearch = !query || searchableText.includes(query)
      const type = String(job.type || '').toLowerCase()
      const matchesType = jobTypeFilter === 'all' || (
        jobTypeFilter === 'internship'
          ? type.includes('intern') || type.includes('ojt')
          : type.includes(jobTypeFilter)
      )
      const matchesLocation = jobLocationFilter === 'all' || String(job.location || '').toLowerCase().includes(String(jobLocationFilter || '').toLowerCase())
      return matchesSearch && matchesType && matchesLocation
    })
  }, [jobLocationFilter, jobSearch, jobTypeFilter, visibleJobs])

  const applications = data.applications || []
  const pendingApplications = applications.filter((application) => {
    const status = String(application.status || '').toLowerCase()
    return status.includes('pending') || status.includes('review') || status === 'submitted' || status === 'processing'
  })
  const recentApplications = applications.slice(0, 3)
  const activeJob = rankedJobs.find((job) => String(job.id) === String(jobId))

  if (mode === 'messages') return <ApplicantLayout active="messages" applicantName={data.profile.name} applicantPhoto={data.profile.photo_url || data.profile.photo?.path || ''} onNavigate={onNavigate} onLogout={onLogout}><ApplicantMessages profile={data.profile} applications={applications} onNavigate={onNavigate} /></ApplicantLayout>
  if (mode === 'settings') return <ApplicantLayout active="settings" applicantName={data.profile.name} applicantPhoto={data.profile.photo_url || data.profile.photo?.path || ''} onNavigate={onNavigate} onLogout={onLogout}><ApplicantSettings profile={data.profile} onProfileUpdated={(nextProfile) => setData((prev) => ({ ...prev, profile: { ...prev.profile, ...nextProfile } }))} onLogout={onLogout} onNavigate={onNavigate} /></ApplicantLayout>
  if (mode === 'profile') {
    return (
      <ApplicantLayout active="profile" applicantName={data.profile.name} applicantPhoto={data.profile.photo_url || data.profile.photo?.path || ''} onNavigate={onNavigate} onLogout={onLogout}>
        <ProfessionalProfile
          profile={data.profile}
          loading={applicationsLoading}
          error={applicationsError}
          onLogout={onLogout}
          onProfileUpdated={(updatedProfile) =>
            setData((current) => ({
              ...current,
              profile: { ...current.profile, ...updatedProfile },
            }))
          }
        />
    </ApplicantLayout>
    )
  }

  if (mode === 'job' || mode === 'apply') {
    if (!activeJob) {
      return (
        <ApplicantLayout applicantName={data.profile.name} applicantPhoto={data.profile.photo_url || data.profile.photo?.path || ''} onNavigate={onNavigate} onLogout={onLogout}>
          <section className="applicant-hero">
            <div>
              <span className="eyebrow">JOB NOT FOUND</span>
              <h2>That job is no longer available.</h2>
              <p>Please return to the dashboard and choose another listing.</p>
              <button className="btn primary" type="button" onClick={() => onNavigate('applicant-dashboard')}>
                Back to dashboard
              </button>
            </div>
          </section>
        </ApplicantLayout>
      )
    }
  }

  const validateFile = (file) => {
    if (!file) return false

    const extension = file.name.split('.').pop()?.toLowerCase()
    const allowedExtensions = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png']
    if (!allowedExtensions.includes(extension)) {
      setSelectedFile(null)
      updateMessage('Please select a PDF, DOC, DOCX, JPG, or PNG resume file.', true)
      return false
    }

    return true
  }

  const handleFileSelection = (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!validateFile(file)) {
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setSelectedFile(file)
    setIsScanConfirmOpen(true)
    updateMessage(`Selected: ${file.name}`)
  }

  const handleDroppedFile = (file) => {
    if (!validateFile(file)) return

    setSelectedFile(file)
    setIsScanConfirmOpen(true)
    updateMessage(`Selected: ${file.name}`)
  }

  const activeResumeName = selectedFile?.name || data.profile.resumeFilename || ''

  const clearSelectedFile = async () => {
    const isStagedOnly = false
    setSelectedFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''

    if (!hasResume && !data.profile.resumeFilename && !resumeDraft) { setJobMatches([]);
      updateMessage('Resume file removed. Choose another file to upload.')
      return
    }

    try {
      const result = await api.applicant.removeResume()
      setData((current) => ({ ...current, profile: { ...current.profile, ...result.profile } }))
      setHasUploadedResume(false)
      setResumeDraft(null)
      setJobMatches([])
      updateMessage('Uploaded resume removed. All job matches reset to 0%.')
    } catch (error) {
      updateMessage(error instanceof Error ? error.message : 'Unable to remove uploaded resume.', true)
    }
  }

  const scanResumeFile = async (file) => {
    const form = new FormData()
    form.append('resume', file)

    setIsScanningResume(true)
    try {
      const result = await api.applicant.scanResume(form)
      setResumeDraft(result); setHasUploadedResume(true); if (Array.isArray(result.matchResults)) { setJobMatches(result.matchResults); } else { await refreshMatches(); }
      setResumeReviewError('')
      if (result.formatCheck && !result.formatCheck.isPrescribedFormat) {
        updateMessage(result.formatCheck.warningMessage, true)
      } else {
        updateMessage('Prescribed format verified. Review your extracted profile before confirming.')
      }
    } catch (error) {
      const message = error instanceof Error && error.message
        ? error.message
        : 'Unable to scan your resume. Please use a valid PDF, DOC, DOCX, JPG, or PNG file.'
      updateMessage(message, true)
    } finally {
      setIsScanningResume(false)
    }
  }

  const scanSelectedResume = async () => {
    if (isScanningResume) return
    if (!selectedFile) return
    setIsScanConfirmOpen(false)
    await scanResumeFile(selectedFile)
  }

  const confirmResumeProfile = async () => {
    if (!resumeDraft?.scanId || isConfirmingResume) return

    setIsConfirmingResume(true)
    setResumeReviewError('')
    try {
      const result = await api.applicant.confirmResume({
        scanId: resumeDraft.scanId,
        profile: resumeDraft.profile,
      })
      setData((current) => ({
        ...current,
        profile: { ...current.profile, ...result.profile },
      }))
      setHasUploadedResume(true)
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setResumeDraft(null)
      await refreshMatches()
      updateMessage('Confirmed profile saved. Job matches were refreshed.')
    } catch (error) {
      setResumeReviewError(error instanceof Error && error.message
        ? error.message
        : 'Unable to save the confirmed profile. Please try again.')
    } finally {
      setIsConfirmingResume(false)
    }
  }

  const submitApplication = async (event) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const programId = String(formData.get('program_id') || '')
    const applicationProgram = { 1: 'GIP', 2: 'JOB', 3: 'SPES' }[programId]
    if (!applicationProgram) {
      updateMessage('Choose GIP, SPES, or Job Seeker before submitting.', true)
      return
    }

    const fields = Object.fromEntries(formData.entries())
    repeatedApplicationFields.forEach((fieldName) => {
      const values = formData.getAll(`${fieldName}[]`)
      fields[fieldName] = values
      delete fields[`${fieldName}[]`]
    })
    if (applicationProgram === 'JOB') {
      const educationFields = [
        'education_course',
        'education_year',
        'education_level_reached',
        'education_year_last_attended',
      ]
      const educationRowIndexes = (fields.education_level || [])
        .map((_, index) => index)
        .filter((index) =>
          educationFields.some((fieldName) => String(fields[fieldName]?.[index] || '').trim()),
        )
      fields.education_level = educationRowIndexes.map((index) => fields.education_level[index])
      educationFields.forEach((fieldName) => {
        fields[fieldName] = educationRowIndexes.map((index) => fields[fieldName][index])
      })
      const preferenceCount = Math.max(
        fields.preferred_occupation?.length || 0,
        fields.preferred_work_location_local?.length || 0,
        fields.preferred_work_location_overseas?.length || 0,
      )
      fields.preferred_work_location = Array.from({ length: preferenceCount }, (_, index) => {
        const local = String(fields.preferred_work_location_local?.[index] || '').trim()
        const overseas = String(fields.preferred_work_location_overseas?.[index] || '').trim()
        return local || overseas
      })
      fields.preferred_work_location_type = Array.from({ length: preferenceCount }, (_, index) => {
        if (String(fields.preferred_work_location_local?.[index] || '').trim()) return 'Local'
        if (String(fields.preferred_work_location_overseas?.[index] || '').trim()) return 'Overseas'
        return ''
      })
    }
    fields.same_as_present_address = fields.same_as_present_address ? '1' : '0'
    if (fields.same_as_present_address === '1') {
      ;['country', 'region', 'province', 'city_municipality', 'barangay', 'street'].forEach((fieldName) => {
        fields[`permanent_${fieldName}`] = fields[`present_${fieldName}`] || ''
      })
    }

    try {
      const result = ['GIP', 'SPES'].includes(applicationProgram)
        ? await api.applicant.submitProgramApplication(toProgramFormData(fields, applicationProgram))
        : await api.applicant.submitProgramApplication({ program_code: applicationProgram, ...fields })
      setData((current) => ({
        ...current,
        applications: [result.application, ...current.applications],
      }))
      const programLabel = applicationProgram === 'JOB' ? 'Job Seeker' : applicationProgram
      updateMessage(`${programLabel} application submitted. PESO will keep you updated at every stage.`)
      onNavigate('applicant-applications')
    } catch (error) {
      updateMessage(error.message || 'We could not submit your application. Please try again.', true)
    }
  }

  const toProgramFormData = (fields, programCode) => {
    const payload = new FormData()
    Object.entries(fields).forEach(([fieldName, value]) => {
      if (Array.isArray(value)) {
        value.forEach((entry) => payload.append(`${fieldName}[]`, String(entry)))
      } else if (value instanceof File) {
        if (value.size) payload.append(fieldName, value)
      } else {
        payload.append(fieldName, String(value ?? ''))
      }
    })
    payload.set('program_code', programCode)
    return payload
  }

  if (mode === 'applications') {
    return (
      <ApplicantLayout active="applications" applicantName={data.profile.name} applicantPhoto={data.profile.photo_url || data.profile.photo?.path || ''} onNavigate={onNavigate} onLogout={onLogout}>
        <Tracking
          applications={data.applications}
          loading={applicationsLoading}
          error={applicationsError}
          onFindJobs={() => onNavigate('applicant-dashboard')}
        />
      </ApplicantLayout>
    )
  }

  if (mode === 'job' || mode === 'apply') {
    return (
      <ApplicantLayout applicantName={data.profile.name} applicantPhoto={data.profile.photo_url || data.profile.photo?.path || ''} onNavigate={onNavigate} onLogout={onLogout}>
        <JobView
          job={activeJob}
          apply={mode === 'apply'}
          profile={data.profile}
          onApply={() => onNavigate(`applicant-apply-${activeJob.id}`)}
          onSubmit={submitApplication}
          onBack={() => onNavigate('applicant-dashboard')}
          onReport={async () => {
            try {
              await api.applicant.reportJob(activeJob.id, {
                reason: 'Applicant flagged this listing for review',
              })
            } catch {}
            updateMessage('Thank you. PESO will review this listing.')
          }}
          showMatchScore={Number.isFinite(Number(activeJob?.score))}
          message={message}
        />
      </ApplicantLayout>
    )
  }

  return (
    <ApplicantLayout active="dashboard" applicantName={data.profile.name} applicantPhoto={data.profile.photo_url || data.profile.photo?.path || ''} onNavigate={onNavigate} onLogout={onLogout}>
      <div className="applicant-dashboard-summary">
        <section className="applicant-hero">
          <div>
            <span className="eyebrow">PESO AGOO CAREER PORTAL</span>
            <h2>{(() => { const h = new Date().getHours(); const g = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; const raw = data.profile.name?.trim().split(/\s+/)[0] || ""; const first = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : "there"; return `${g}, ${first}!`; })()}</h2>
            <p>Browse local opportunities matched to your skills and experience.</p></div>
        </section>

        <section className="applicant-overview" aria-label="Applicant overview">
          <article className="applicant-overview-item">
            <span>Total applications</span>
            <strong>{applicationsLoading ? '—' : applications.length}</strong>
            <small>Submitted through PESO</small>
          </article>
          <article className="applicant-overview-item">
            <span>Awaiting an update</span>
            <strong>{applicationsLoading ? '—' : pendingApplications.length}</strong>
            <small>Submitted or in review</small>
          </article>
          <article className="applicant-overview-item">
            <span>Resume status</span>
            <strong className="applicant-overview-status">
              {applicationsLoading ? '—' : hasResume ? 'On file' : 'Not uploaded'}
            </strong>
            <small>{applicationsLoading ? 'Loading profile' : data.profile.resumeStatus || 'Upload a resume to build your matching profile'}</small>
          </article>
        </section>
      </div>

      <div className="applicant-grid">
        <aside className="applicant-sidebar">
          <section className="applicant-filter-panel" aria-label="Filter jobs">
            <div className="applicant-filter-heading">
              <strong>Job filters</strong>
              <button
                className="text-button"
                type="button"
                onClick={() => { setJobSearch(''); setJobTypeFilter('all'); setJobLocationFilter('all') }}
              >
                Clear
              </button>
            </div>
            <label className="applicant-filter-search">
              <span>Search jobs</span>
              <input
                type="search"
                aria-label="Search by job title, employer, or skill"
                placeholder="Title, company, skill"
                value={jobSearch}
                onChange={(event) => setJobSearch(event.target.value)}
              />
            </label>
            <label className="applicant-filter-field">
              <span>Employment type</span>
              <select value={jobTypeFilter} onChange={(event) => setJobTypeFilter(event.target.value)}>
                <option value="all">All job types</option>
                <option value="full-time">Full-time</option>
                <option value="part-time">Part-time</option>
                <option value="internship">Internship / OJT</option>
                <option value="contract">Contract</option>
              </select>
            </label>
            <label className="applicant-filter-field">
              <span>Location</span>
              <select value={jobLocationFilter} onChange={(event) => setJobLocationFilter(event.target.value)}>
                <option value="all">All locations</option>
                {jobLocations.map((location) => <option key={location} value={location}>{location}</option>)}
              </select>
            </label>
          </section>

          <section className="profile-progress pro-resume-card">
            <div className="section-heading">
              <span className="eyebrow">SEMANTIC MATCHING</span>
              <span className={`pro-status-pill ${hasResume ? 'ready' : 'pending'}`}>
                {applicationsLoading ? 'Loading…' : hasResume ? 'Verified' : 'Action needed'}
              </span>
            </div>
            <h4 className="pro-card-title">Resume &amp; Skills Extraction</h4>
            <p className="applicant-resume-guidance">
              Upload your resume using the PESO prescribed format for accurate OCR extraction and job matching.
            </p>

            <div className="pro-template-box">
              <div className="pro-template-info">
                <strong>PESO Prescribed Resume Format</strong>
                <span>Standardized 7-section layout for reliable OCR &amp; matching</span>
              </div>
              <a
                href="/api/applicant/resume-template"
                download="PESO-Agoo-Prescribed-Resume-Format.docx"
                className="pro-template-download-btn"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Download Template (.DOCX)
              </a>
            </div>

            <div
              className={`upload-box ${isDragActive ? 'drag-active' : ''}`}
              onDragOver={(event) => {
                event.preventDefault()
                setIsDragActive(true)
              }}
              onDragLeave={(event) => {
                event.preventDefault()
                setIsDragActive(false)
              }}
              onDrop={(event) => {
                event.preventDefault()
                setIsDragActive(false)
                const droppedFile = event.dataTransfer.files?.[0]
                if (droppedFile) handleDroppedFile(droppedFile)
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
                onChange={handleFileSelection}
              />

              <div className="dropzone-label">
                <strong>{isDragActive ? 'Drop resume file here' : 'Upload resume'}</strong>
                <span>PDF, DOCX, DOC, JPG, or PNG · Max 5 MB</span>
              </div>

              {activeResumeName ? (
                <div className="selected-file-row">
                  <span>{activeResumeName}</span>
                  <button
                    type="button"
                    className="remove-file-button"
                    onClick={clearSelectedFile}
                    aria-label={`Remove ${activeResumeName}`}
                    title="Remove resume and reset matches to 0%"
                  >
                    ×
                  </button>
                </div>
              ) : null}

              {message && (
                <div className={messageIsError ? "form-error" : "form-success"} role={messageIsError ? "alert" : "status"} style={{ marginTop: "8px", fontSize: "12px" }}>
                  {message}
                </div>
              )}

              <div className="upload-actions">
                <button
                  type="button"
                  className="upload-button resume-scan-button"
                  onClick={() => { if (fileInputRef.current) fileInputRef.current.value = ""; fileInputRef.current?.click(); }}
                  disabled={isScanningResume}
                >
                  Choose file
                </button>
              </div>
            </div>

          

            <button className="text-button" type="button" onClick={() => setCapstoneOpen(!capstoneOpen)}>
              + Add capstone / project profile
            </button>

            {capstoneOpen && (
              <CapstoneForm
                onSaved={(capstone) => {
                  setData((current) => ({
                    ...current,
                    profile: { ...current.profile, capstone },
                  }))
                  updateMessage('Capstone profile added to your matching profile.')
                  setCapstoneOpen(false)
                }}
              />
            )}
          </section>

          <section className="tracking-preview">
            <div className="section-heading">
              <span className="eyebrow">APPLICATION TRACKING</span>
              <button className="text-button" onClick={() => onNavigate('applicant-applications')}>
                View all
              </button>
            </div>

            <strong>{applicationsLoading ? '—' : `${applications.length} total applications`}</strong>
            <p>{applications.length ? 'Follow each application’s latest status and PESO update.' : 'Your submitted applications and their current status will appear here.'}</p>
          </section>

          {message && (
            <div className={messageIsError ? 'form-error' : 'form-success'} role={messageIsError ? 'alert' : 'status'}>
              {message}
            </div>
          )}
        </aside>

        <main>
          <div className="applicant-toolbar">
            <div>
              <span className="eyebrow">{isTopFiveMode ? 'TOP 5 CURATED MATCHES' : 'OPPORTUNITIES FOR YOU'}</span>
              <h3>{isTopFiveMode ? 'Top 5 Matched Jobs' : 'Job opportunities'}</h3>
              <p className="applicant-match-copy">Recommended vacancies are ranked against your available profile details. Other approved listings follow.</p>
            </div>
            <div className="applicant-results-actions">
              {isTopFiveMode && (<div className='top5-scroll-controls' role='group' aria-label='Slide matched jobs'><button type='button' className='top5-scroll-btn' aria-label='Previous job' onClick={()=>document.querySelector('.top5-matched-grid')?.scrollBy({left:-310,behavior:'smooth'})}><svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.4' strokeLinecap='round' strokeLinejoin='round'><polyline points='15 18 9 12 15 6'/></svg></button><button type='button' className='top5-scroll-btn' aria-label='Next job' onClick={()=>document.querySelector('.top5-matched-grid')?.scrollBy({left:310,behavior:'smooth'})}><svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.4' strokeLinecap='round' strokeLinejoin='round'><polyline points='9 18 15 12 9 6'/></svg></button></div>)}<span className="applicant-result-count" aria-live="polite">{isTopFiveMode ? `Top ${filteredJobs.length} of 5` : `${filteredJobs.length} results`}</span>
              <button className="btn secondary" type="button" onClick={refreshMatches} disabled={isMatching}>
                {isMatching ? 'Updating...' : 'Refresh matches'}
              </button>
            </div>
          </div>

          <div className="applicant-job-scroll" role="region" aria-label="Available job postings" tabIndex={0}>
            {isTopFiveMode && (<div className="top5-match-banner" role="region"><div className="top5-banner-text"><span className="top5-banner-pill">SEMANTIC RESUME MATCHING COMPLETE</span><h3>Your Top {filteredJobs.length} Best-Matched Opportunities</h3><p>Ranked by skill alignment, qualifications, and experience from your confirmed profile.</p></div>{filteredJobs[0] && (<div className="top5-banner-stat"><strong>{Number(filteredJobs[0].score)}%</strong><span>Highest Match</span></div>)}</div>)}<div className={isTopFiveMode ? "job-feed top5-matched-grid" : "job-feed"}>
              {applicationsLoading ? (
                <div className="applicant-no-results" role="status">Loading job opportunities…</div>
              ) : filteredJobs.length === 0 ? (
                <div className="applicant-no-results" role="status">
                  <strong>{jobSearch || jobTypeFilter !== 'all' || jobLocationFilter !== 'all' ? 'No jobs match these filters' : 'No active jobs right now'}</strong>
                  <span>{jobSearch || jobTypeFilter !== 'all' || jobLocationFilter !== 'all' ? 'Try another title, skill, location, or job type.' : 'Check back soon for new local opportunities.'}</span>
                  {(jobSearch || jobTypeFilter !== 'all' || jobLocationFilter !== 'all') && (
                    <button className="text-button" type="button" onClick={() => { setJobSearch(''); setJobTypeFilter('all'); setJobLocationFilter('all') }}>
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                filteredJobs.map((job, index) => {
                  const jobKey = `${job.id}-${job.title}-${job.employer}-${job.location}`
                  return (
                    <JobCard
                      key={`${jobKey}-${index}`}
                      job={job}
                      rank={isTopFiveMode ? index + 1 : null}
                      isTopFiveMode={isTopFiveMode}
                      showMatchScore={job.score !== undefined && job.score !== null && Number.isFinite(Number(job.score))}
                      showExplain={showExplain === jobKey}
                      onExplain={() => setShowExplain(showExplain === jobKey ? null : jobKey)}
                      onOpen={() => onNavigate(`applicant-job-${job.id}`)}
                    />
                  )
                })
              )}
            </div>
          </div>

          <section className="applicant-recent-applications">
            <div className="applicant-section-heading">
              <div>
                <span className="eyebrow">APPLICATION ACTIVITY</span>
                <h3>Recent applications</h3>
              </div>
              <button className="text-button" type="button" onClick={() => onNavigate('applicant-applications')}>
                View all
              </button>
            </div>
            {applicationsLoading ? (
              <div className="applicant-recent-empty" role="status">Loading applications…</div>
            ) : applicationsError ? (
              <div className="applicant-recent-empty error" role="alert">{applicationsError}</div>
            ) : recentApplications.length ? (
              <div className="applicant-recent-list">
                {recentApplications.map((application) => {
                  const appliedDate = application.submitted_at || application.submission_date
                  const status = application.status || 'Submitted'
                  return (
                    <article className="applicant-recent-item" key={application.id || application.application_number}>
                      <div>
                        <strong>{application.job_title || application.purpose_or_position || application.title || 'Job application'}</strong>
                        <span>{application.employer || application.place_or_agency || 'Employer not listed'}</span>
                      </div>
                      <time dateTime={appliedDate || undefined}>
                        {appliedDate ? new Date(appliedDate).toLocaleDateString() : 'Date not available'}
                      </time>
                      <span className={`applicant-status-badge ${getApplicationStatusTone(status)}`}>{status}</span>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="applicant-recent-empty">
                <strong>No applications yet</strong>
                <span>Browse a vacancy and submit an application to start tracking progress.</span>
              </div>
            )}
          </section>
        </main>
      </div>
      {isScanningResume ? (
        <div
          className="resume-scan-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resume-scan-modal-title"
          aria-busy="true"
        >
          <div className="resume-scan-modal">
            <div className="resume-scan-spinner" aria-hidden="true" />
            <h3 id="resume-scan-modal-title">Scanning &amp; Extracting Resume</h3>
            <p>
              Running OCR preprocessing and mapping your details into the PESO prescribed sections. Please wait…
            </p>
            <div className="resume-scan-progress-bar" aria-hidden="true">
              <span />
            </div>
          </div>
        </div>
      ) : null}
      {resumeDraft ? (
        <ResumeProfileReview
          profile={resumeDraft.profile}
          rawText={resumeDraft.rawText}
          cleanedText={resumeDraft.cleanedText}
          extractionMethod={resumeDraft.method}
          formatCheck={resumeDraft.formatCheck}
          error={resumeReviewError}
          isSaving={isConfirmingResume}
          onChange={(profile) => setResumeDraft((current) => ({ ...current, profile }))}
          onConfirm={confirmResumeProfile}
          onCancel={() => {
            setResumeDraft(null)
            setResumeReviewError('')
            updateMessage('Resume review cancelled. No profile changes were saved.')
          }}
        />
      ) : null}
      

  
      {isScanConfirmOpen && selectedFile ? (
        <div className="modal-backdrop" onClick={() => { if (!isScanningResume) { setIsScanConfirmOpen(false); setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; } }}>
          <div className="modal-content" style={{ width: 'min(440px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Confirm Resume Scan</h3>
              <button type="button" className="modal-close" disabled={isScanningResume} onClick={() => { setIsScanConfirmOpen(false); setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; updateMessage('Resume upload cancelled.'); }}>×</button>
            </div>
            <div style={{ padding: '20px 24px', display: 'grid', gap: '16px' }}>
              <p style={{ margin: 0, fontSize: '13px', color: '#475569', lineHeight: 1.55 }}>
                Ready to scan <strong style={{ color: '#0f172a' }}>{selectedFile.name}</strong> ({Math.max(1, Math.round(selectedFile.size / 1024))} KB) and extract your skills and profile details?
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="secondary-button" disabled={isScanningResume} onClick={() => { setIsScanConfirmOpen(false); setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; updateMessage('Resume upload cancelled.'); }}>Cancel</button>
                <button type="button" className="upload-button" disabled={isScanningResume} onClick={scanSelectedResume}>{isScanningResume ? 'Scanning...' : 'Scan & Extract'}</button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </ApplicantLayout>
  )
}

function JobCard({ job, onOpen, onExplain, showExplain, showMatchScore, rank, isTopFiveMode }) {
  const matchedSkills = Array.isArray(job.matched) ? job.matched : []
  const score = Math.max(0, Math.min(100, Number(job.score) || 0))
  const isTopOne = isTopFiveMode && rank === 1
  const tier = score >= 75 ? 'high' : score >= 45 ? 'medium' : 'low'
  if (isTopFiveMode) {
    return (
      <article className={`top5-job-card ${isTopOne ? 'is-rank-1' : ''}`}>
        <div className="top5-card-header">
          <div className="top5-rank-group">
            <span className={`top5-rank-badge rank-${rank}`}>{isTopOne ? '★ #1 Best Match' : `#${rank} Match`}</span>
            <span className="job-type">{job.type}</span>
            {job.workMode && <span className="top5-mode-pill">{job.workMode}</span>}
            {job.schoolReady && <span className="verified-badge">PESO VERIFIED</span>}
            {!job.schoolReady && job.verified && <span className="verified-badge">PESO VERIFIED</span>}
          </div>
          {showMatchScore && (<div className={`top5-score-pill tier-${tier}`}><strong>{score}%</strong><span>Match</span></div>)}
        </div>
        <div className="top5-card-body">
          <h4 className="top5-job-title">{job.title}</h4>
          <p className="top5-job-meta"><strong>{job.employer}</strong> · {job.location}</p>
          {job.salary && <p className="top5-job-salary">{job.salary}</p>}
          {showMatchScore && (<div className="top5-progress-wrap"><div className="top5-progress-labels"><span>Profile Compatibility</span><span>{matchedSkills.length} of {(job.skills || []).length} key skills matched</span></div><div className="top5-progress-track"><div className={`top5-progress-fill tier-${tier}`} style={{ width: `${score}%` }} /></div></div>)}
          <div className="skill-list top5-skill-list">{(job.skills || []).map((skill) => (<span className={matchedSkills.includes(skill) ? 'matched' : ''} key={skill}>{matchedSkills.includes(skill) && '✓ '}{skill}</span>))}</div>
          {showExplain && (<div className="explain-box top5-explain-box"><strong>Why this is ranked #{rank} for you</strong><p>{matchedSkills.length ? `Matched skills: ${matchedSkills.join(', ')}.` : 'Ranked based on overall title, education, and experience similarity.'}</p></div>)}
        </div>
        <div className="top5-card-footer">
          {showMatchScore ? (<button className="text-button" type="button" onClick={onExplain}>{showExplain ? 'Hide match breakdown' : 'Why this match?'}</button>) : <span />}
          <button className="btn primary" type="button" onClick={onOpen}>View & Apply <span>→</span></button>
        </div>
      </article>
    )
  }

  return (
    <article className="ranked-job-card">
      {showMatchScore && (
        <div className="match-score">
          <strong>{score}%</strong>
          <span>match</span>
        </div>
      )}

      <div className="job-card-main">
        <div className="job-card-top">
          <span className="job-type">{job.type}</span>
          {showMatchScore && score > 0 && <span className="job-recommendation-label">Recommended</span>}
          {job.schoolReady && <span className="verified-badge">PESO VERIFIED</span>}
          {!job.schoolReady && job.verified && <span className="verified-badge">PESO VERIFIED</span>}
        </div>

        <h4>{job.title}</h4>
        <p className="job-employer">
          {job.employer} · {job.location}
        </p>
        <p className="job-salary">{job.salary}</p>

        <div className="skill-list">
          {(job.skills || []).map((skill) => (
            <span className={matchedSkills.includes(skill) ? 'matched' : ''} key={skill}>
              {matchedSkills.includes(skill) && '✓ '}
              {skill}
            </span>
          ))}
        </div>

        {showExplain && (
          <div className="explain-box">
            <strong>Why this is recommended</strong>
            <p>
              {matchedSkills.length
                ? `Your profile matches ${matchedSkills.join(', ')}.`
                : 'No direct skill overlap was found in the profile details available to the matching service.'}
            </p>
          </div>
        )}

        <div className="job-card-actions">
          {showMatchScore && (
            <button className="text-button" onClick={onExplain}>
              {showExplain ? 'Hide match details' : 'Why this match?'}
            </button>
          )}
          <button className="btn primary" onClick={onOpen}>
            View job <span>→</span>
          </button>
        </div>
      </div>
    </article>
  )
}

const applicationPrograms = [
  { id: '1', code: 'GIP', label: 'Government Internship Program', shortLabel: 'GIP' },
  { id: '3', code: 'SPES', label: 'Special Program for Employment of Students', shortLabel: 'SPES' },
  { id: '2', code: 'JOB', label: 'Job Seeker / National Skills Registration Program', shortLabel: 'JOB' },
]

function ApplicationForm({ job, profile, onSubmit }) {
  const [program, setProgram] = useState(null)

  if (program?.code === 'GIP') {
    return <GIPApplicationForm profile={profile} onSubmit={onSubmit} onBack={() => setProgram(null)} />
  }

  if (program?.code === 'SPES') {
    return <SPESApplicationForm profile={profile} onSubmit={onSubmit} onBack={() => setProgram(null)} />
  }

  if (program?.code === 'JOB') {
    return <JobSeekerApplicationForm job={job} profile={profile} onSubmit={onSubmit} onBack={() => setProgram(null)} />
  }

  if (program) {
    return <SharedProgramApplicationForm job={job} profile={profile} program={program} onSubmit={onSubmit} onBack={() => setProgram(null)} />
  }

  return (
    <section className="application-panel peso-application-form peso-program-selection">
      <span className="eyebrow">PUBLIC EMPLOYMENT SERVICE OFFICE</span>
      <h2 id="application-dialog-title">Choose an application program</h2>
      <p>Select the PESO application form you need. Your applicant information will be collected on the next screen.</p>
      <div className="peso-program-cards" role="group" aria-label="PESO application programs">
        {applicationPrograms.map((option) => (
          <button
            className={`peso-program-card ${option.code.toLowerCase()}`}
            type="button"
            key={option.code}
            onClick={() => setProgram(option)}
          >
            <span className={`peso-program-pill ${option.code.toLowerCase()}`}>{option.shortLabel}</span>
            <strong>{option.label}</strong>
            {option.code === 'JOB' && <small>{job.title} · {job.employer}</small>}
          </button>
        ))}
      </div>
    </section>
  )
}

function GIPApplicationForm({ profile, onSubmit, onBack }) {
  const rawData = profile?.raw_data || {}
  const nameParts = String(profile?.name || '').trim().split(/\s+/).filter(Boolean)
  const [educationRows, setEducationRows] = useState(() => Math.max(
    rawData.education_school?.length || 0,
    rawData.education_from?.length || 0,
    rawData.education_to?.length || 0,
    rawData.education_degree?.length || 0,
    3,
  ))
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState('')
  const getValue = (name, fallback = '') => {
    const value = rawData[name] ?? profile?.[name] ?? fallback
    return Array.isArray(value) ? value[0] || '' : value
  }
  const getEducationValue = (name, index) => rawData[name]?.[index] || ''
  const educationLevels = ['Elementary', 'Secondary', 'Tertiary']

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview('')
      return undefined
    }

    const previewUrl = URL.createObjectURL(photoFile)
    setPhotoPreview(previewUrl)
    return () => URL.revokeObjectURL(previewUrl)
  }, [photoFile])

  return (
    <form className="application-panel peso-application-form gip-application-form" onSubmit={onSubmit}>
      <input type="hidden" name="program_id" value="1" />
      <input type="hidden" name="purpose_or_position" value="Government Internship Program" />
      <input type="hidden" name="place_or_agency" value="PESO Agoo" />

      <header className="gip-form-heading">
        <span className="eyebrow">DOLE REGIONAL OFFICE NO. 1</span>
        <h2 id="application-dialog-title">Government Internship Program</h2>
        <p>Application Form</p>
      </header>

      <p className="gip-form-instructions"><strong>Instructions to applicants:</strong> Complete all required information. A recent 2×2 photo with your name and signature is optional.</p>

      <fieldset className="peso-form-section">
        <legend>Applicant Name and Residential Address</legend>
        <div className="gip-identity-photo-layout">
          <div className="gip-identity-details">
            <div className="gip-subsection-heading">1. Name of Applicant</div>
            <div className="peso-application-grid gip-name-grid">
              <label>Family name<input name="last_name" defaultValue={getValue('last_name', nameParts.at(-1) || '')} required /></label>
              <label>First name<input name="first_name" defaultValue={getValue('first_name', nameParts[0] || '')} required /></label>
              <label>Middle name<input name="middle_name" defaultValue={getValue('middle_name')} /></label>
            </div>
            <div className="gip-subsection-heading">2. Residential Address</div>
            <ApplicantAddressFields prefix="present" title="Residential address" initial={rawData} />
            <div className="gip-contact-fields">
              <label>Telephone number<input name="telephone_number" type="tel" defaultValue={getValue('telephone_number')} /></label>
              <label>Mobile number<input name="contact_number" type="tel" defaultValue={getValue('contact_number')} required /></label>
              <label>Email address<input name="email" type="email" defaultValue={getValue('email', profile?.email || '')} /></label>
            </div>
          </div>
          <label className="gip-photo-upload">
            <span className="gip-photo-preview" aria-hidden="true">
              {photoPreview ? <img src={photoPreview} alt="" /> : <span className="gip-photo-placeholder">2 × 2<br />PHOTO</span>}
            </span>
            <span className="gip-photo-copy">
              <strong>{photoFile ? 'Photo selected' : 'Attach 2×2 photo'}</strong>
              <span>{photoFile?.name || 'Include your name and signature. Photo taken within the last three months.'}</span>
              <span className="gip-photo-file-control">{photoFile ? 'Change photo' : 'Upload photo'}</span>
              <span className="gip-photo-filename">JPG, PNG, or WebP · Optional</span>
            </span>
            <input
              type="file"
              name="photo"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>3–6. Applicant Details</legend>
        <div className="gip-applicant-detail-grid">
          <label><span className="gip-subsection-heading">3. Place of Birth (city / province)</span><input name="place_of_birth" defaultValue={getValue('place_of_birth')} required /></label>
          <label><span className="gip-subsection-heading">4. Date of Birth (mm/dd/yyyy)</span><input name="birth_date" type="date" defaultValue={getValue('birth_date')} required /></label>
        </div>
        <div className="gip-choice-row">
          <span>5. Gender</span>
          {['Male', 'Female'].map((gender) => <label key={gender}><input type="radio" name="gender" value={gender} defaultChecked={getValue('gender') === gender} required />{gender}</label>)}
        </div>
        <div className="gip-choice-row">
          <span>6. Civil status</span>
          {['Single', 'Married', 'Widow/Widower'].map((status) => <label key={status}><input type="radio" name="civil_status" value={status} defaultChecked={getValue('civil_status') === status} required />{status}</label>)}
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>7. Educational Attainment</legend>
        <div className="gip-education-table" role="group" aria-label="Educational attainment entries">
          <table>
            <colgroup>
              <col className="gip-education-school-column" />
              <col className="gip-education-date-column" />
              <col className="gip-education-date-column" />
              <col className="gip-education-degree-column" />
            </colgroup>
            <thead>
              <tr>
                <th rowSpan="2" scope="col">Name of school</th>
                <th colSpan="2" scope="colgroup">Inclusive dates</th>
                <th rowSpan="2" scope="col">Degree or diploma</th>
              </tr>
              <tr>
                <th scope="col">From</th>
                <th scope="col">To</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: educationRows }, (_, index) => (
                <tr key={`gip-education-${index}`}>
                  <td>
                    {educationLevels[index] && (
                      <span className="gip-education-level-hint">{educationLevels[index]}</span>
                    )}
                    <input aria-label={`${educationLevels[index] || 'Additional'} school name`} name="education_school[]" defaultValue={getEducationValue('education_school', index)} />
                  </td>
                  <td><input aria-label={`From date ${index + 1}`} name="education_from[]" defaultValue={getEducationValue('education_from', index)} /></td>
                  <td><input aria-label={`To date ${index + 1}`} name="education_to[]" defaultValue={getEducationValue('education_to', index)} /></td>
                  <td><input aria-label={`Degree or diploma ${index + 1}`} name="education_degree[]" defaultValue={getEducationValue('education_degree', index)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="text-button peso-add-row" type="button" onClick={() => setEducationRows((count) => count + 1)}>+ Add education entry</button>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>8. Disadvantage Group</legend>
        <div className="gip-disadvantage-list">
          {[
            ['pwd', 'PWDs'],
            ['indigenous_people', 'IPs'],
            ['victims_armed_conflict', 'Victims of Armed Conflict'],
            ['rebel_returnee', 'Rebel Returnee'],
            ['four_ps_beneficiary', '4Ps'],
          ].map(([name, label]) => <label key={name}><input type="checkbox" name={name} value="1" defaultChecked={getValue(name) === '1'} />{label}</label>)}
          <label className="gip-disadvantage-other"><input type="checkbox" name="disadvantage_other_selected" value="1" defaultChecked={getValue('disadvantage_other_selected') === '1' || Boolean(getValue('disadvantage_other'))} />Others<input className="gip-other-input" name="disadvantage_other" defaultValue={getValue('disadvantage_other')} /></label>
        </div>
      </fieldset>

      <fieldset className="peso-form-section gip-certification">
        <legend>Certification</legend>
        <p>I certify that all information provided in this application, including the attached documents, is complete and accurate to the best of my knowledge. I attest to the veracity of the attached requirements. I understand and agree that any misrepresentation in this document or its attachments may result in disqualification, cancellation of the service or contract, and forfeiture of any refunds received or pay damages to DOLE or comply with any other sanctions in accordance with the law.</p>
        <label><input type="checkbox" name="consent_certified" value="1" required /> I certify that the information provided is true and correct.</label>
        <label><input type="checkbox" name="data_privacy_consent" value="1" required /> I agree to the PESO data privacy and consent terms for this application.</label>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>In Case of Emergency, Please Notify</legend>
        <div className="gip-emergency-signature-grid">
          <div className="gip-emergency-fields">
            <strong>In case of emergency, please notify:</strong>
            <label>Name<input name="emergency_contact_name" defaultValue={getValue('emergency_contact_name')} required /></label>
            <label>Contact details<input name="emergency_contact_number" type="tel" defaultValue={getValue('emergency_contact_number')} required /></label>
            <label>Address<input name="emergency_contact_address" defaultValue={getValue('emergency_contact_address')} required /></label>
          </div>
          <div className="gip-signature-fields">
            <label>Signature of Applicant (type full legal name)<input name="applicant_signature" defaultValue={getValue('applicant_signature', profile?.name || '')} required /></label>
            <label>Date Accomplished<input name="date_accomplished" type="date" defaultValue={getTodayLocalDate()} required /></label>
          </div>
        </div>
      </fieldset>

      <fieldset className="peso-form-section gip-office-section" disabled>
        <legend>For DOLE-RO/FO Use Only</legend>
        <div className="gip-office-validation">
          <strong>Interviewed and validated by:</strong>
          <div className="gip-office-signatures"><span>Name and signature / position</span><span>Date</span></div>
          <strong>Documents received:</strong>
          <div className="gip-office-documents">
            {[
              'Birth certificate or equivalent',
              'Form 137 / 138',
              'Transcript of Records',
              'Diploma',
              'Certification from school or equivalent documents',
              'Barangay Certification',
              'Others',
            ].map((document) => <label key={document}><input type="checkbox" />{document}{document === 'Others' && <span className="gip-office-other-line" />}</label>)}
          </div>
        </div>
      </fieldset>

      <div className="gip-form-actions">
        <button className="text-button" type="button" onClick={onBack}>Choose another program</button>
        <button className="btn primary" type="submit">Submit GIP application</button>
      </div>
    </form>
  )
}

function SPESApplicationForm({ profile, onSubmit, onBack }) {
  const rawData = profile?.raw_data || {}
  const nameParts = String(profile?.name || '').trim().split(/\s+/).filter(Boolean)
  const [educationRows, setEducationRows] = useState(() => Math.max(
    rawData.education_level?.length || 0,
    rawData.education_school?.length || 0,
    rawData.education_course?.length || 0,
    rawData.education_level_reached?.length || 0,
    rawData.education_attendance?.length || 0,
    4,
  ))
  const getValue = (name, fallback = '') => {
    const value = rawData[name] ?? profile?.[name] ?? fallback
    return Array.isArray(value) ? value[0] || '' : value
  }
  const getEducationValue = (name, index) => rawData[name]?.[index] || ''
  const isChecked = (name, value = '1') => {
    const storedValue = rawData[name] ?? profile?.[name]
    return Array.isArray(storedValue)
      ? storedValue.includes(value)
      : storedValue === value || storedValue === true
  }
  const previousAvailments = Math.max(
    rawData.spes_availment_establishment?.length || 0,
    rawData.spes_availment_year?.length || 0,
    rawData.spes_availment_id?.length || 0,
    4,
  )

  return (
    <form className="application-panel peso-application-form spes-application-form" onSubmit={onSubmit}>
      <input type="hidden" name="program_id" value="3" />
      <input type="hidden" name="purpose_or_position" value="Special Program for Employment of Students" />
      <input type="hidden" name="place_or_agency" value="PESO Agoo" />

      <header className="gip-form-heading spes-form-heading">
        <span className="eyebrow">REPUBLIC OF THE PHILIPPINES · DEPARTMENT OF LABOR AND EMPLOYMENT</span>
        <p>Regional Office No. 1 · Public Employment Service Office</p>
        <h2 id="application-dialog-title">Special Program for Employment of Students</h2>
        <p>Application Form · RA 7323, as amended by RA 9547 and RA 10917</p>
      </header>

      <p className="gip-form-instructions"><strong>Instructions to applicants:</strong> Complete all required information. A passport-size photo (3.5 cm × 4.5 cm) is optional.</p>

      <fieldset className="peso-form-section">
        <legend>Applicant Information</legend>
        <div className="spes-applicant-information-grid">
          <div className="spes-applicant-fields">
            <label>Surname<input name="last_name" defaultValue={getValue('last_name', nameParts.at(-1) || '')} required /></label>
            <label>First name<input name="first_name" defaultValue={getValue('first_name', nameParts[0] || '')} required /></label>
            <label>Middle name<input name="middle_name" defaultValue={getValue('middle_name')} /></label>
            <label>GSIS beneficiary / relationship<input name="gsis_beneficiary" defaultValue={getValue('gsis_beneficiary')} /></label>
            <label>Date of birth<input name="birth_date" type="date" defaultValue={getValue('birth_date')} required /></label>
            <label>Place of birth<input name="place_of_birth" defaultValue={getValue('place_of_birth')} required /></label>
            <label>Citizenship<input name="citizenship" defaultValue={getValue('citizenship', 'Filipino')} required /></label>
            <label>Contact / cellphone number<input name="contact_number" type="tel" defaultValue={getValue('contact_number')} required /></label>
            <label>Email address<input name="email" type="email" defaultValue={getValue('email', profile?.email || '')} /></label>
            <label className="spes-social-media">Social media account (Facebook, Twitter, Instagram, etc.)<input name="social_media_account" defaultValue={getValue('social_media_account')} /></label>
          </div>
          <label className="spes-photo-upload">
            <strong>Passport-size picture</strong>
            <span>3.5 cm × 4.5 cm</span>
            <span className="spes-photo-optional">Optional</span>
            <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
          </label>
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Status and Eligibility</legend>
        <div className="peso-application-grid">
          <fieldset className="peso-language-group">
            <legend>Status</legend>
            {['Single', 'Married', 'Widow/Widower', 'Separated'].map((status) => <label key={status}><input type="radio" name="civil_status" value={status} defaultChecked={getValue('civil_status') === status} required />{status}</label>)}
          </fieldset>
          <fieldset className="peso-language-group">
            <legend>Sex</legend>
            {['Male', 'Female'].map((sex) => <label key={sex}><input type="radio" name="gender" value={sex} defaultChecked={getValue('gender') === sex} required />{sex}</label>)}
          </fieldset>
          <fieldset className="peso-language-group peso-form-wide">
            <legend>Applicant type</legend>
            {[
              ['Student', 'Student'],
              ['ALS student', 'ALS student'],
              ['OSY', 'Out-of-school youth (OSY)'],
            ].map(([value, label]) => <label key={value}><input type="radio" name="spes_applicant_type" value={value} defaultChecked={getValue('spes_applicant_type') === value} required />{label}</label>)}
          </fieldset>
        </div>
        <fieldset className="peso-language-group spes-parent-status">
          <legend>Current status of parents</legend>
          {['Living together', 'Solo parent', 'Separated'].map((status) => <label key={status}><input type="radio" name="spes_parent_status" value={status} defaultChecked={getValue('spes_parent_status') === status} />{status}</label>)}
          {[
            ['pwd', 'Person with disability'],
            ['senior_citizen', 'Senior citizen'],
            ['sugar_plantation_worker', 'Sugar plantation worker'],
            ['indigenous_people', 'Indigenous People'],
            ['displaced_worker', 'Displaced worker'],
            ['spes_parent_local', 'Local'],
            ['spes_parent_ofw', 'OFW'],
          ].map(([name, label]) => <label key={name}><input type="checkbox" name={name} value="1" defaultChecked={isChecked(name)} />{label}</label>)}
        </fieldset>
      </fieldset>

      <ApplicantAddressFields prefix="present" title="Present Address" initial={rawData} />
      <ApplicantAddressFields prefix="permanent" title="Permanent Address" initial={rawData} />

      <fieldset className="peso-form-section">
        <legend>Parents’ Information</legend>
        <div className="spes-parent-fields">
          <label>Father’s name<input name="father_name" defaultValue={getValue('father_name')} /></label>
          <label>Father’s contact number<input name="father_contact_number" defaultValue={getValue('father_contact_number')} /></label>
          <label>Mother’s maiden name<input name="mother_maiden_name" defaultValue={getValue('mother_maiden_name')} /></label>
          <label>Mother’s contact number<input name="mother_contact_number" defaultValue={getValue('mother_contact_number')} /></label>
          <label>Father’s occupation<input name="father_occupation" defaultValue={getValue('father_occupation')} /></label>
          <label>Mother’s occupation<input name="mother_occupation" defaultValue={getValue('mother_occupation')} /></label>
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Education</legend>
        <div className="spes-education-table">
          <div className="spes-education-header"><span>Level</span><span>Name of school</span><span>Degree earned / course</span><span>Year / level</span><span>Date of attendance</span></div>
          {Array.from({ length: educationRows }, (_, index) => (
            <div className="spes-education-row" key={`spes-education-${index}`}>
              <label><span className="sr-only">Level</span><select name="education_level[]" defaultValue={getEducationValue('education_level', index)}><option value="">Select</option>{['Elementary', 'Secondary', 'Tertiary', 'Tech-Voc'].map((level) => <option key={level}>{level}</option>)}</select></label>
              <label><span className="sr-only">Name of school</span><input name="education_school[]" defaultValue={getEducationValue('education_school', index)} /></label>
              <label><span className="sr-only">Degree earned or course</span><input name="education_course[]" defaultValue={getEducationValue('education_course', index)} /></label>
              <label><span className="sr-only">Year or level</span><input name="education_level_reached[]" defaultValue={getEducationValue('education_level_reached', index)} /></label>
              <label><span className="sr-only">Date of attendance</span><input name="education_attendance[]" defaultValue={getEducationValue('education_attendance', index)} /></label>
            </div>
          ))}
        </div>
        <button className="text-button peso-add-row" type="button" onClick={() => setEducationRows((count) => count + 1)}>+ Add education row</button>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Documentary Requirements</legend>
        <p className="spes-document-note">Present original documents and copies for validation. Student and OSY applicants must also provide the applicable school or OSY certification.</p>
        <div className="peso-check-list spes-document-list">
          {[
            'Birth certificate or document indicating date of birth',
            'Parents’/guardian’s latest Income Tax Return or applicable BIR certification',
            'Proof of average passing grade / class card / Form 138',
            'School Registrar certification of passing grade',
            'Out-of-School Youth certification',
          ].map((document) => <label key={document}><input type="checkbox" name="spes_document_requirements[]" value={document} defaultChecked={isChecked('spes_document_requirements', document)} />{document}</label>)}
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Special Skills</legend>
        <label>List your special skills<input name="skills_list[]" defaultValue={rawData.skills_list?.[0] || ''} /></label>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>History of SPES Availment</legend>
        <div className="spes-availment-table">
          <div className="spes-availment-header"><span>Availment</span><span>Name of establishment</span><span>Year</span><span>SPES ID number</span></div>
          {Array.from({ length: previousAvailments }, (_, index) => (
            <div className="spes-availment-row" key={`spes-availment-${index}`}>
              <strong>{index + 1}{['st', 'nd', 'rd'][index] || 'th'} availment</strong>
              <input aria-label={`SPES establishment ${index + 1}`} name="spes_availment_establishment[]" defaultValue={rawData.spes_availment_establishment?.[index] || ''} />
              <input aria-label={`SPES year ${index + 1}`} name="spes_availment_year[]" defaultValue={rawData.spes_availment_year?.[index] || ''} />
              <input aria-label={`SPES ID ${index + 1}`} name="spes_availment_id[]" defaultValue={rawData.spes_availment_id?.[index] || ''} />
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Other Related Information / Requests / Interventions from DOLE</legend>
        <textarea className="spes-other-information" name="spes_other_information" rows="4" defaultValue={getValue('spes_other_information')} />
      </fieldset>

      <fieldset className="peso-form-section peso-consent-section">
        <legend>Certification and Disclaimer</legend>
        <p>I certify that the information above is true and correct to the best of my knowledge, including attached documents and requirements. I understand that false statements may result in disqualification or cancellation of the service/contract/grant.</p>
        <p className="spes-document-note">Personal information will be used for legitimate purposes only and stored in the DOLE database in accordance with the Data Privacy Act of 2012.</p>
        <label><input type="checkbox" name="consent_certified" value="1" required /> I certify that the information provided is true and correct.</label>
        <label><input type="checkbox" name="data_privacy_consent" value="1" required /> I agree to the PESO/DOLE data privacy terms for this application.</label>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Applicant Signature</legend>
        <div className="peso-application-grid">
          <label>Signature of applicant (type full legal name)<input name="applicant_signature" defaultValue={getValue('applicant_signature', profile?.name || '')} required /></label>
          <label>Date accomplished<input name="date_accomplished" type="date" defaultValue={getTodayLocalDate()} required /></label>
        </div>
      </fieldset>

      <div className="gip-form-actions">
        <button className="text-button peso-program-back" type="button" onClick={onBack}>Choose another program</button>
        <button className="btn primary" type="submit">Submit SPES application</button>
      </div>
    </form>
  )
}

function JobSeekerApplicationForm({ job, profile, onSubmit, onBack }) {
  const rawData = profile?.raw_data || {}
  const nameParts = String(profile?.name || '').trim().split(/\s+/).filter(Boolean)
  const [preferenceRows, setPreferenceRows] = useState(() => Math.max(rawData.preferred_occupation?.length || 0, 3))
  const [trainingRows, setTrainingRows] = useState(() => Math.max(rawData.training_course?.length || 0, 3))
  const [eligibilityRows, setEligibilityRows] = useState(() => Math.max(rawData.eligibility_name?.length || 0, 2))
  const [licenseRows, setLicenseRows] = useState(() => Math.max(rawData.professional_license?.length || 0, 2))
  const [workRows, setWorkRows] = useState(() => Math.max(rawData.company_name?.length || 0, 3))
  const getValue = (name, fallback = '') => {
    const value = rawData[name] ?? profile?.[name] ?? fallback
    return Array.isArray(value) ? value[0] || '' : value
  }
  const getArrayValue = (name, index, fallback = '') => rawData[name]?.[index] ?? (index === 0 ? fallback : '')
  const educationLevels = [
    'Elementary',
    'Secondary (Non-K12)',
    'Secondary (K-12)',
    'Senior High School',
    'Tertiary',
    'Graduate Studies / Post-graduate',
  ]
  const getEducationValue = (name, level, index) => {
    const savedLevels = Array.isArray(rawData.education_level) ? rawData.education_level : []
    const savedIndex = savedLevels.findIndex(
      (savedLevel) => String(savedLevel).trim().toLowerCase() === level.toLowerCase(),
    )
    const valueIndex = savedIndex >= 0 ? savedIndex : index
    return getArrayValue(name, valueIndex)
  }
  const getPreferenceLocation = (locationType, index) => {
    const locationField = locationType === 'Local'
      ? 'preferred_work_location_local'
      : 'preferred_work_location_overseas'
    const savedLocation = getArrayValue(locationField, index)
    if (savedLocation) return savedLocation
    const legacyType = String(getArrayValue('preferred_work_location_type', index)).toLowerCase()
    const legacyLocation = getArrayValue('preferred_work_location', index)
    if (legacyType === locationType.toLowerCase()) return legacyLocation
    return locationType === 'Local' && index === 0 ? job.location : ''
  }
  const disabilityTypes = [
    ['Visual', 'Visual'], ['Speech', 'Speech'], ['Mental', 'Mental'],
    ['Hearing', 'Hearing'], ['Physical', 'Physical'], ['Others', 'Others'],
  ]
  const uncertifiedSkills = [
    'Auto mechanic', 'Beautician', 'Carpentry work', 'Computer literate', 'Domestic chores', 'Driver',
    'Electrician', 'Embroidery', 'Gardening', 'Masonry', 'Painter / artist', 'Painting jobs',
    'Photography', 'Plumbing', 'Sewing dresses', 'Stenography', 'Tailoring',
  ]
  const languageRows = [
    ['English', 'language_english'], ['Filipino', 'language_filipino'],
    ['Mandarin', 'language_mandarin'],
  ]
  const languageSkills = ['Read', 'Write', 'Speak', 'Understand']

  return (
    <form className="application-panel peso-application-form jobseeker-application-form" onSubmit={onSubmit}>
      <input type="hidden" name="program_id" value="2" />
      <input type="hidden" name="program_code" value="JOB" />
      {job?.id && <input type="hidden" name="job_id" value={job.id} />}
      {job?.title && <input type="hidden" name="vacancy_title" value={job.title} />}
      {job?.employer && <input type="hidden" name="vacancy_employer" value={job.employer} />}
      <input type="hidden" name="purpose_or_position" value="National Skills Registration Program" />
      <input type="hidden" name="place_or_agency" value="PESO Agoo" />

      <div className="jobseeker-paper-page jobseeker-paper-page-one">
        <header className="gip-form-heading jobseeker-form-heading">
          <span className="eyebrow">Republic of the Philippines</span>
          <p className="jobseeker-department">Department of Labor and Employment</p>
          <h2 id="application-dialog-title">National Skills Registration Program</h2>
          <p>Jobseeker Registration Form · NSRP Form 1</p>
        </header>
        <p className="gip-form-instructions"><strong>Instructions:</strong> Please fill out the form legibly in block letters using a ballpoint pen. Check appropriate boxes. Please do not leave any items unanswered. Indicate “N/A” if not applicable. You may use extra sheet if needed. Submit accomplished form to the Public Employment Service Office (PESO) Manager or Officer in your city/municipality.</p>

        <fieldset className="peso-form-section">
          <legend>I. Personal Information</legend>
          <div className="peso-application-grid jobseeker-personal-grid">
            <label>Surname<input name="last_name" defaultValue={getValue('last_name', nameParts.at(-1) || '')} required /></label>
            <label>First name<input name="first_name" defaultValue={getValue('first_name', nameParts[0] || '')} required /></label>
            <label>Middle name<input name="middle_name" defaultValue={getValue('middle_name', nameParts.slice(1, -1).join(' '))} /></label>
            <label>Suffix<input name="suffix" defaultValue={getValue('suffix')} /></label>
            <label>Date of birth<input name="birth_date" type="date" defaultValue={getValue('birth_date')} required /></label>
            <label>Religion<input name="religion" defaultValue={getValue('religion')} /></label>
            <label>TIN<input name="tin" defaultValue={getValue('tin')} /></label>
            <label>Height (ft.)<input name="height_feet" defaultValue={getValue('height_feet')} /></label>
            <label>Contact number(s)<input name="contact_number" type="tel" defaultValue={getValue('contact_number')} required /></label>
            <label>Email address<input name="email" type="email" defaultValue={getValue('email', profile?.email || '')} /></label>
          </div>
          <div className="jobseeker-personal-choice-grid">
            <div className="gip-choice-row">
              <span>Sex</span>
              {['Male', 'Female'].map((sex) => <label key={sex}><input type="radio" name="gender" value={sex} defaultChecked={getValue('gender') === sex} required />{sex}</label>)}
            </div>
            <div className="gip-choice-row">
              <span>Civil status</span>
              {['Single', 'Married', 'Widowed'].map((status) => <label key={status}><input type="radio" name="civil_status" value={status} defaultChecked={getValue('civil_status') === status} required />{status}</label>)}
            </div>
          </div>
          <ApplicantAddressFields prefix="present" title="Present Address" initial={rawData} showCountry={false} />
          <div className="peso-check-list jobseeker-disability-list">
            <strong>Disability</strong>
            {disabilityTypes.map(([value, label]) => <label key={value}><input type="checkbox" name="disability_types[]" value={value} defaultChecked={(rawData.disability_types || []).includes(value)} />{label}</label>)}
            <label>Specify<input name="disability_other" defaultValue={getValue('disability_other')} /></label>
          </div>
        </fieldset>

        <fieldset className="peso-form-section">
          <legend>Employment Status / Type</legend>
          <div className="jobseeker-employment-status-grid">
            <section className="jobseeker-employment-status-column" aria-label="Employed status and type">
              <label className="jobseeker-status-choice">
                <input
                  className="jobseeker-status-checkbox"
                  type="radio"
                  name="employment_status"
                  value="Employed"
                  defaultChecked={getValue('employment_status') === 'Employed'}
                  required
                />
                <strong>Employed</strong>
              </label>
              <div className="jobseeker-employment-options">
                {['Wage employed', 'Self-employed'].map((type) => (
                  <label key={type}>
                    <input
                      type="checkbox"
                      name="employment_type[]"
                      value={type}
                      defaultChecked={(rawData.employment_type || []).includes(type)}
                    />
                    <span>{type === 'Self-employed' ? 'Self-employed (Please specify)' : type}</span>
                  </label>
                ))}
                <div className="jobseeker-self-employed-options" role="group" aria-label="Self-employed work type">
                  {[
                    'Fisherman / Fisherfolk',
                    'Vendor / Retailer',
                    'Home-based worker',
                    'Transport',
                    'Domestic worker',
                    'Freelancer',
                    'Artisan / Craft worker',
                  ].map((type) => (
                    <label key={type}>
                      <input
                        type="checkbox"
                        name="employment_type[]"
                        value={type}
                        defaultChecked={(rawData.employment_type || []).includes(type)}
                      />
                      <span>{type}</span>
                    </label>
                  ))}
                  <label className="jobseeker-specify-choice">
                    <input
                      type="checkbox"
                      name="employment_type[]"
                      value="Others (self-employed)"
                      defaultChecked={(rawData.employment_type || []).includes('Others (self-employed)')}
                    />
                    <span>Others, please specify:</span>
                    <input
                      className="jobseeker-inline-specify"
                      name="employment_subtype[]"
                      aria-label="Other self-employed work"
                      defaultValue={getArrayValue('employment_subtype', 0)}
                    />
                  </label>
                </div>
              </div>
            </section>

            <section className="jobseeker-employment-status-column" aria-label="Unemployed status and type">
              <label className="jobseeker-status-choice">
                <input
                  className="jobseeker-status-checkbox"
                  type="radio"
                  name="employment_status"
                  value="Unemployed"
                  defaultChecked={getValue('employment_status') === 'Unemployed'}
                  required
                />
                <strong>Unemployed</strong>
              </label>
              <div className="jobseeker-unemployment-duration">
                <label htmlFor="jobseeker-unemployed-months">
                  How long have you been looking for work? (months)
                </label>
                <input
                  id="jobseeker-unemployed-months"
                  name="unemployed_months"
                  type="number"
                  min="0"
                  defaultValue={getValue('unemployed_months')}
                />
              </div>
              <div className="jobseeker-unemployment-columns">
                {[
                  [
                    ['New Entrant / Fresh Graduate', 'New entrant / Fresh graduate'],
                    ['Finished Contract', 'Finished contract'],
                    ['Resigned', 'Resigned'],
                    ['Retired', 'Retired'],
                    ['Terminated / Laid off due to calamity', 'Terminated / Laid off due to calamity'],
                  ],
                  [
                    ['Terminated / Laid off (local)', 'Terminated / Laid off (local)'],
                    ['Terminated / Laid off (abroad)', 'Terminated / Laid off (abroad)'],
                    ['Others, please specify:', 'Others (unemployed)'],
                  ],
                ].map((column, columnIndex) => (
                  <div className="jobseeker-unemployment-options" key={columnIndex}>
                    {column.map(([label, value]) => (
                      <label
                        className={value === 'Terminated / Laid off (abroad)' || value === 'Others (unemployed)'
                          ? 'jobseeker-specify-choice'
                          : ''}
                        key={value}
                      >
                        <input
                          type="checkbox"
                          name="employment_type[]"
                          value={value}
                          defaultChecked={(rawData.employment_type || []).includes(value)}
                        />
                        <span>{label}</span>
                        {value === 'Terminated / Laid off (abroad)' && (
                          <>
                            <span className="jobseeker-specify-note">specify country:</span>
                            <input
                              className="jobseeker-inline-specify"
                              name="employment_termination_reason"
                              aria-label="Country of overseas termination"
                              defaultValue={getValue('employment_termination_reason')}
                            />
                          </>
                        )}
                        {value === 'Others (unemployed)' && (
                          <input
                            className="jobseeker-inline-specify"
                            name="employment_type_other"
                            aria-label="Other unemployment type"
                            defaultValue={getValue('employment_type_other')}
                          />
                        )}
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="jobseeker-employment-followups">
            <div className="jobseeker-employment-followup">
              <strong>Are you an OFW?</strong>
              <div className="jobseeker-yes-no">
                {[['1', 'Yes'], ['0', 'No']].map(([value, label]) => (
                  <label key={value}>
                    <input type="radio" name="ofw" value={value} defaultChecked={String(getValue('ofw')) === value} />
                    {label}
                  </label>
                ))}
              </div>
              <label className="jobseeker-followup-detail">
                Specify country
                <input name="ofw_country" defaultValue={getValue('ofw_country')} />
              </label>
            </div>

            <div className="jobseeker-employment-followup">
              <strong>Are you a former OFW?</strong>
              <div className="jobseeker-yes-no">
                {[['1', 'Yes'], ['0', 'No']].map(([value, label]) => (
                  <label key={value}>
                    <input type="radio" name="former_ofw" value={value} defaultChecked={String(getValue('former_ofw')) === value} />
                    {label}
                  </label>
                ))}
              </div>
              <label className="jobseeker-followup-detail">
                Last country of employment
                <input name="former_ofw_country" defaultValue={getValue('former_ofw_country')} />
              </label>
              <label className="jobseeker-followup-detail">
                Month and year returned to the Philippines
                <input type="month" name="ofw_return_date" defaultValue={getValue('ofw_return_date')} />
              </label>
            </div>

            <div className="jobseeker-employment-followup jobseeker-four-ps-followup">
              <strong>Are you a 4Ps beneficiary?</strong>
              <div className="jobseeker-yes-no">
                {[['1', 'Yes'], ['0', 'No']].map(([value, label]) => (
                  <label key={value}>
                    <input type="radio" name="four_ps_beneficiary" value={value} defaultChecked={String(getValue('four_ps_beneficiary')) === value} />
                    {label}
                  </label>
                ))}
              </div>
              <label className="jobseeker-followup-detail">
                If yes, provide Household ID No.
                <input name="household_id" defaultValue={getValue('household_id')} />
              </label>
            </div>
          </div>
        </fieldset>

        <fieldset className="peso-form-section">
          <legend>II. Job Preference</legend>
          <div className="jobseeker-work-schedule">
            <strong>Work schedule</strong>
            {['Part-time', 'Full-time'].map((schedule) => (
              <label key={schedule}>
                <input
                  type="checkbox"
                  name="employment_preference[]"
                  value={schedule}
                  defaultChecked={(rawData.employment_preference || []).includes(schedule)}
                />
                {schedule}
              </label>
            ))}
          </div>
          <div className="jobseeker-preference-table">
            <div className="jobseeker-preference-header">
              <strong aria-hidden="true">No.</strong>
              <strong>Preferred occupation</strong>
              <strong className="jobseeker-location-heading">Preferred work location</strong>
              <span className="jobseeker-location-subhead">Local (city / municipality)</span>
              <span className="jobseeker-location-subhead">Overseas (specify country)</span>
            </div>
            {Array.from({ length: preferenceRows }, (_, index) => (
              <div className="jobseeker-preference-row" key={`preference-${index}`}>
                <strong className="jobseeker-preference-number">{index + 1}.</strong>
                <label>
                  <span className="jobseeker-preference-mobile-label">Preferred occupation</span>
                  <input
                    name="preferred_occupation[]"
                    aria-label={`Preferred occupation ${index + 1}`}
                    defaultValue={getArrayValue('preferred_occupation', index, index === 0 ? job.title : '')}
                  />
                </label>
                <label>
                  <span className="jobseeker-preference-mobile-label">Local (city / municipality)</span>
                  <input
                    name="preferred_work_location_local[]"
                    aria-label={`Preferred local work location ${index + 1}`}
                    defaultValue={getPreferenceLocation('Local', index)}
                  />
                </label>
                <label>
                  <span className="jobseeker-preference-mobile-label">Overseas (specify country)</span>
                  <input
                    name="preferred_work_location_overseas[]"
                    aria-label={`Preferred overseas work location ${index + 1}`}
                    defaultValue={getPreferenceLocation('Overseas', index)}
                  />
                </label>
              </div>
            ))}
          </div>
          <button className="text-button peso-add-row" type="button" onClick={() => setPreferenceRows((count) => count + 1)}>
            + Add preference row
          </button>
        </fieldset>

        <fieldset className="peso-form-section">
          <legend>III. Language / Dialect Proficiency (check if applicable)</legend>
          <div className="jobseeker-language-table">
            <div className="jobseeker-language-header"><span>Language / dialect</span>{languageSkills.map((skill) => <span key={skill}>{skill}</span>)}</div>
            {languageRows.map(([label, fieldName]) => (
              <div className="jobseeker-language-row" key={fieldName}>
                <strong>{label}</strong>
                {languageSkills.map((skill) => <label key={skill}><span className="sr-only">{label} {skill}</span><input type="checkbox" name={`${fieldName}[]`} value={skill} defaultChecked={(rawData[fieldName] || []).includes(skill)} /></label>)}
              </div>
            ))}
            <div className="jobseeker-language-row">
              <label className="jobseeker-other-language">
                <span>Others:</span>
                <input
                  name="language_other_name"
                  aria-label="Other language or dialect"
                  defaultValue={getValue('language_other_name')}
                />
              </label>
              {languageSkills.map((skill) => (
                <label key={skill}>
                  <span className="sr-only">Other language {skill}</span>
                  <input
                    type="checkbox"
                    name="language_others[]"
                    value={skill}
                    defaultChecked={(rawData.language_others || []).includes(skill)}
                  />
                </label>
              ))}
            </div>
          </div>
        </fieldset>
        <div className="jobseeker-page-number">Page 1 of 2</div>
      </div>

      <div className="jobseeker-paper-page jobseeker-paper-page-two">
        <fieldset className="peso-form-section">
          <legend>IV. Educational Background</legend>
          <div className="jobseeker-current-school" role="group" aria-label="Currently in school">
            <strong>Currently in school?</strong>
            {[
              ['1', 'Yes'],
              ['0', 'No'],
            ].map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="currently_in_school"
                  value={value}
                  defaultChecked={String(getValue('currently_in_school')) === value}
                  required
                />
                {label}
              </label>
            ))}
          </div>
          <div className="jobseeker-education-table">
            <div className="jobseeker-education-header" aria-hidden="true">
              <strong>Level</strong>
              <strong>Course / strand</strong>
              <strong>Year graduated</strong>
              <strong>Level reached<br />(if undergraduate)</strong>
              <strong>Year last attended</strong>
            </div>
            {educationLevels.map((level, index) => (
              <div className="jobseeker-education-row" key={level}>
                <strong className="jobseeker-education-level">{level}</strong>
                <input type="hidden" name="education_level[]" value={level} />
                <label>
                  <span className="jobseeker-education-mobile-label">Course / strand</span>
                  <input
                    name="education_course[]"
                    aria-label={`${level} course or strand`}
                    defaultValue={getEducationValue('education_course', level, index)}
                  />
                </label>
                <label>
                  <span className="jobseeker-education-mobile-label">Year graduated</span>
                  <input
                    name="education_year[]"
                    aria-label={`${level} year graduated`}
                    defaultValue={getEducationValue('education_year', level, index)}
                  />
                </label>
                <label>
                  <span className="jobseeker-education-mobile-label">Level reached (if undergraduate)</span>
                  <input
                    name="education_level_reached[]"
                    aria-label={`${level} level reached if undergraduate`}
                    defaultValue={getEducationValue('education_level_reached', level, index)}
                  />
                </label>
                <label>
                  <span className="jobseeker-education-mobile-label">Year last attended</span>
                  <input
                    name="education_year_last_attended[]"
                    aria-label={`${level} year last attended`}
                    defaultValue={getEducationValue('education_year_last_attended', level, index)}
                  />
                </label>
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset className="peso-form-section">
          <legend>V. Technical / Vocational and Other Training</legend>
          <p className="jobseeker-table-note">(Include courses taken as part of college education.)</p>
          <div className="jobseeker-data-table jobseeker-training-table">
            <div className="jobseeker-data-table-header">
              <strong>No.</strong>
              <strong>Training / vocational course</strong>
              <strong>Hours of training</strong>
              <strong>Training institution</strong>
              <strong>Skills acquired</strong>
              <strong>Certificates received<br />(NC I, NC II, NC III, etc.)</strong>
            </div>
            {Array.from({ length: trainingRows }, (_, index) => (
              <div className="jobseeker-data-table-row" key={`training-${index}`}>
                <strong>{index + 1}.</strong>
                <input name="training_course[]" aria-label={`Training or vocational course ${index + 1}`} defaultValue={getArrayValue('training_course', index)} />
                <input name="training_hours[]" aria-label={`Hours of training ${index + 1}`} defaultValue={getArrayValue('training_hours', index)} />
                <input name="training_institution[]" aria-label={`Training institution ${index + 1}`} defaultValue={getArrayValue('training_institution', index)} />
                <input name="training_skills_acquired[]" aria-label={`Skills acquired ${index + 1}`} defaultValue={getArrayValue('training_skills_acquired', index)} />
                <input name="training_certificate[]" aria-label={`Certificates received ${index + 1}`} defaultValue={getArrayValue('training_certificate', index)} />
              </div>
            ))}
          </div>
          <button className="text-button peso-add-row" type="button" onClick={() => setTrainingRows((count) => count + 1)}>
            + Add training row
          </button>
        </fieldset>

        <fieldset className="peso-form-section">
          <legend>VI. Eligibility / Professional License</legend>
          <div className="jobseeker-data-table jobseeker-eligibility-table">
            <div className="jobseeker-data-table-header">
              <strong>No.</strong>
              <strong>Eligibility (Civil Service)</strong>
              <strong>Date taken</strong>
              <strong>No.</strong>
              <strong>Professional license (PRC)</strong>
              <strong>Valid until</strong>
            </div>
            {Array.from({ length: Math.max(eligibilityRows, licenseRows) }, (_, index) => (
              <div className="jobseeker-data-table-row" key={`eligibility-license-${index}`}>
                <strong>{index + 1}.</strong>
                <input name="eligibility_name[]" aria-label={`Civil service eligibility ${index + 1}`} defaultValue={getArrayValue('eligibility_name', index)} />
                <input name="eligibility_date[]" aria-label={`Eligibility date taken ${index + 1}`} defaultValue={getArrayValue('eligibility_date', index)} />
                <strong>{index + 1}.</strong>
                <input name="professional_license[]" aria-label={`Professional license ${index + 1}`} defaultValue={getArrayValue('professional_license', index)} />
                <input name="license_valid_until[]" aria-label={`Professional license valid until ${index + 1}`} defaultValue={getArrayValue('license_valid_until', index)} />
              </div>
            ))}
          </div>
          <button
            className="text-button peso-add-row"
            type="button"
            onClick={() => {
              setEligibilityRows((count) => count + 1)
              setLicenseRows((count) => count + 1)
            }}
          >
            + Add eligibility / license row
          </button>
        </fieldset>

        <fieldset className="peso-form-section">
          <legend>VII. Work Experience (Limit to 10 years; start with the most recent employment)</legend>
          <div className="jobseeker-data-table jobseeker-work-table">
            <div className="jobseeker-data-table-header">
              <strong>Company name</strong>
              <strong>Address<br />(city / municipality)</strong>
              <strong>Position</strong>
              <strong>Number of months</strong>
              <strong>Status<br />(Permanent, Contractual, Part-time, Probationary)</strong>
            </div>
            {Array.from({ length: workRows }, (_, index) => (
              <div className="jobseeker-data-table-row" key={`work-${index}`}>
                <input name="company_name[]" aria-label={`Company name ${index + 1}`} defaultValue={getArrayValue('company_name', index)} />
                <input name="company_address[]" aria-label={`Company address ${index + 1}`} defaultValue={getArrayValue('company_address', index)} />
                <input name="position[]" aria-label={`Position ${index + 1}`} defaultValue={getArrayValue('position', index)} />
                <input name="months[]" aria-label={`Number of months ${index + 1}`} type="number" min="0" defaultValue={getArrayValue('months', index)} />
                <select name="work_status[]" aria-label={`Work status ${index + 1}`} defaultValue={getArrayValue('work_status', index)}>
                  <option value="">Select status</option>
                  {['Permanent', 'Contractual', 'Part-time', 'Probationary'].map((status) => <option key={status}>{status}</option>)}
                </select>
              </div>
            ))}
          </div>
          <button className="text-button peso-add-row" type="button" onClick={() => setWorkRows((count) => count + 1)}>
            + Add work experience row
          </button>
        </fieldset>

        <fieldset className="peso-form-section">
          <legend>VIII. Other Skills Acquired Without Certificate</legend>
          <div className="jobseeker-skills-grid">
            {uncertifiedSkills.map((skill) => <label key={skill}><input type="checkbox" name="skills_list[]" value={skill} defaultChecked={(rawData.skills_list || []).includes(skill)} />{skill}</label>)}
            <label>Others<input name="skills_other" defaultValue={getValue('skills_other')} /></label>
          </div>
        </fieldset>

        <fieldset className="peso-form-section peso-consent-section">
          <legend>Certification / Authorization</legend>
          <p>I certify that all data/information that I have provided in this form are true to the best of my knowledge. I authorize DOLE to include my profile in the PESO Employment Information System and use my personal information for employment facilitation. I am also aware that DOLE is not obliged to seek employment on my behalf.</p>
          <label><input type="checkbox" name="consent_certified" value="1" required /> I certify that the information provided is true and correct.</label>
          <label><input type="checkbox" name="data_privacy_consent" value="1" required /> I authorize the use of my information for employment facilitation.</label>
          <div className="jobseeker-signature-grid">
            <label>Signature of applicant (type full legal name)<input name="applicant_signature" defaultValue={getValue('applicant_signature', profile?.name || '')} required /></label>
            <label>Date<input name="date_accomplished" type="date" defaultValue={getTodayLocalDate()} required /></label>
          </div>
        </fieldset>

        <fieldset className="jobseeker-office-use" disabled>
          <legend>For use of PESO only. Please do not write below this dotted line.</legend>
          <div className="jobseeker-office-columns">
            <div>
              <strong>Referred to:</strong>
              {['SPES', 'GIP', 'TUPAD', 'JobStart', 'DILEEP', 'TESDA Training'].map((program) => <label key={program}><input type="checkbox" />{program}</label>)}
              <label className="jobseeker-office-other-referral"><input type="checkbox" />Others, specify:<input aria-label="Other referral" /></label>
            </div>
            <div>
              <strong>Assessed by:</strong>
              <span className="jobseeker-office-signature" />
              <small>Signature over Printed Name of Assessor</small>
            </div>
            <div>
              <strong>Date</strong>
              <span className="jobseeker-office-signature" />
            </div>
          </div>
        </fieldset>
        <div className="jobseeker-page-number">Page 2 of 2</div>
      </div>

      <div className="gip-form-actions jobseeker-form-actions">
        <button className="text-button peso-program-back" type="button" onClick={onBack}>Choose another program</button>
        <button className="btn primary" type="submit">Submit Job Seeker application</button>
      </div>
    </form>
  )
}

function SharedProgramApplicationForm({ job, profile, program, onSubmit, onBack }) {
  const rawData = profile?.raw_data || {}
  const nameParts = String(profile?.name || '').trim().split(/\s+/).filter(Boolean)
  const firstName = profile?.first_name || nameParts[0] || ''
  const lastName = profile?.last_name || nameParts.slice(1).join(' ')
  const { id: programId, code: programCode, shortLabel: programLabel } = program
  const getValue = (name, fallback = '') => {
    const value = rawData[name] ?? profile?.[name] ?? fallback
    return Array.isArray(value) ? value[0] || '' : value
  }
  const getArrayValue = (name, index) => {
    const value = rawData[name] ?? rawData[`${name}[]`]
    if (Array.isArray(value)) return value[index] || ''
    return index === 0 ? value || '' : ''
  }
  const getRowCount = (name) => {
    const value = rawData[name] ?? rawData[`${name}[]`]
    return Math.max(Array.isArray(value) ? value.length : 0, 1)
  }
  const [educationRows, setEducationRows] = useState(() => getRowCount('education_level'))
  const [trainingRows, setTrainingRows] = useState(() => getRowCount('training_course'))
  const [workRows, setWorkRows] = useState(() => getRowCount('company_name'))
  const [sameAsPresent, setSameAsPresent] = useState(getValue('same_as_present_address') === '1')

  const renderRepeatRows = (count, setCount, fields, groupName) => (
    <>
      {Array.from({ length: count }, (_, rowIndex) => (
        <div className="peso-repeat-row" key={`${groupName}-${rowIndex}`}>
          {fields.map((field) => (
            <label key={field.name}>
              {field.label}
              {field.options ? (
                <select name={`${field.name}[]`} defaultValue={getArrayValue(field.name, rowIndex)}>
                  <option value="">Select</option>
                  {field.options.map((option) => <option key={option}>{option}</option>)}
                </select>
              ) : (
                <input name={`${field.name}[]`} defaultValue={getArrayValue(field.name, rowIndex)} />
              )}
            </label>
          ))}
          {count > 1 && (
            <button className="text-button danger" type="button" onClick={() => setCount((current) => current - 1)}>
              Remove row
            </button>
          )}
        </div>
      ))}
      <button className="text-button peso-add-row" type="button" onClick={() => setCount((current) => current + 1)}>
        + Add another row
      </button>
    </>
  )

  return (
    <form className="application-panel peso-application-form" onSubmit={onSubmit}>
      <input type="hidden" name="program_id" value={programId} />
      <span className="eyebrow">PUBLIC EMPLOYMENT SERVICE OFFICE</span>
      <h2 id="application-dialog-title">{program.label}</h2>
      <p>{programCode === 'JOB' ? `${job.title} · ${job.employer}` : 'Complete your applicant information for this PESO program.'}</p>

      <fieldset className="peso-form-section">
        <legend>Personal Information</legend>
        <div className="peso-application-grid">
          <label>First name<input name="first_name" defaultValue={getValue('first_name', firstName)} required /></label>
          <label>Middle name<input name="middle_name" defaultValue={getValue('middle_name')} /></label>
          <label>Last name<input name="last_name" defaultValue={getValue('last_name', lastName)} required /></label>
          <label>Suffix<input name="suffix" defaultValue={getValue('suffix')} /></label>
          <label>Date of birth<input name="birth_date" type="date" defaultValue={getValue('birth_date')} /></label>
          <label>Place of birth<input name="place_of_birth" defaultValue={getValue('place_of_birth')} /></label>
          <label>Gender<select name="gender" defaultValue={getValue('gender')}><option value="">Select</option><option>Female</option><option>Male</option></select></label>
          <label>Civil status<select name="civil_status" defaultValue={getValue('civil_status')}><option value="">Select</option><option>Single</option><option>Married</option><option>Widowed</option><option>Separated</option></select></label>
          <label>Citizenship<input name="citizenship" defaultValue={getValue('citizenship', 'Filipino')} /></label>
          <label>Religion<input name="religion" defaultValue={getValue('religion')} /></label>
          <label>TIN<input name="tin" defaultValue={getValue('tin')} /></label>
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Contact Information</legend>
        <div className="peso-application-grid">
          <label>Contact number<input name="contact_number" type="tel" defaultValue={getValue('contact_number')} required /></label>
          <label>Email address<input name="email" type="email" defaultValue={getValue('email', profile?.email || '')} required /></label>
          <label className="peso-form-wide">Social media account<input name="social_media_account" defaultValue={getValue('social_media_account')} /></label>
        </div>
      </fieldset>

      <ApplicantAddressFields prefix="present" title="Present Address" initial={rawData} />
      <label className="peso-same-address">
        <input type="checkbox" name="same_as_present_address" value="1" checked={sameAsPresent} onChange={(event) => setSameAsPresent(event.target.checked)} />
        Permanent address is the same as present address
      </label>
      {!sameAsPresent && <ApplicantAddressFields prefix="permanent" title="Permanent Address" initial={rawData} />}

      <fieldset className="peso-form-section">
        <legend>Family Information</legend>
        <div className="peso-application-grid">
          <label>Father's name<input name="father_name" defaultValue={getValue('father_name')} /></label>
          <label>Father's contact number<input name="father_contact_number" defaultValue={getValue('father_contact_number')} /></label>
          <label>Father's occupation<input name="father_occupation" defaultValue={getValue('father_occupation')} /></label>
          <label>Mother's maiden name<input name="mother_maiden_name" defaultValue={getValue('mother_maiden_name')} /></label>
          <label>Mother's contact number<input name="mother_contact_number" defaultValue={getValue('mother_contact_number')} /></label>
          <label>Mother's occupation<input name="mother_occupation" defaultValue={getValue('mother_occupation')} /></label>
          <label>GSIS beneficiary<input name="gsis_beneficiary" defaultValue={getValue('gsis_beneficiary')} /></label>
          <label>Relationship to beneficiary<input name="relationship_to_beneficiary" defaultValue={getValue('relationship_to_beneficiary')} /></label>
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Applicant Category</legend>
        <div className="peso-application-grid">
          <label>Applicant status<select name="applicant_status" defaultValue={getValue('applicant_status')}><option value="">Select</option><option>Student</option><option>New Entrant</option><option>Returning Worker</option><option>Unemployed</option></select></label>
          <label>Employment status<select name="employment_status" defaultValue={getValue('employment_status')}><option value="">Select</option><option>Unemployed</option><option>Employed</option><option>Underemployed</option><option>Permanent</option><option>Contractual</option></select></label>
          <label>Disability type<input name="disability_type" defaultValue={getValue('disability_type')} /></label>
          <label>Household ID<input name="household_id" defaultValue={getValue('household_id')} /></label>
        </div>
        <div className="peso-check-list">
          {[
            ['pwd', 'Person with disability'],
            ['senior_citizen', 'Senior citizen'],
            ['indigenous_people', 'Indigenous person'],
            ['former_ofw', 'Former OFW'],
            ['ofw', 'OFW'],
            ['four_ps_beneficiary', '4Ps beneficiary'],
          ].map(([name, label]) => (
            <label key={name}><input type="checkbox" name={name} value="1" defaultChecked={getValue(name) === '1'} />{label}</label>
          ))}
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Educational Background</legend>
        {renderRepeatRows(educationRows, setEducationRows, [
          { name: 'education_level', label: 'Education level', options: ['Elementary', 'High School', 'Senior High / K-12', 'Technical / Vocational', 'College', 'Postgraduate'] },
          { name: 'education_school', label: 'School' },
          { name: 'education_course', label: 'Course / program' },
          { name: 'education_year', label: 'Year' },
          { name: 'education_level_reached', label: 'Level reached' },
        ], 'education')}
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Training and Certificates</legend>
        {renderRepeatRows(trainingRows, setTrainingRows, [
          { name: 'training_course', label: 'Training course' },
          { name: 'training_hours', label: 'Hours' },
          { name: 'training_institution', label: 'Institution' },
          { name: 'training_certificate', label: 'Certificate' },
        ], 'training')}
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Work Experience</legend>
        {renderRepeatRows(workRows, setWorkRows, [
          { name: 'company_name', label: 'Company' },
          { name: 'company_address', label: 'Company address' },
          { name: 'position', label: 'Position' },
          { name: 'months', label: 'Months' },
          { name: 'work_status', label: 'Work status', options: ['Employed', 'Resigned', 'Contract ended', 'Other'] },
        ], 'work')}
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Skills and Languages</legend>
        <label>Skills<input name="skills_list[]" defaultValue={getArrayValue('skills_list', 0)} /></label>
        <div className="peso-application-grid">
          {['English', 'Filipino'].map((language) => {
            const fieldName = `language_${language.toLowerCase()}`
            const values = rawData[fieldName] || rawData[`${fieldName}[]`] || []
            return (
              <fieldset className="peso-language-group" key={language}>
                <legend>{language}</legend>
                {['Read', 'Write', 'Speak'].map((skill) => (
                  <label key={skill}><input type="checkbox" name={`${fieldName}[]`} value={skill} defaultChecked={values.includes?.(skill)} />{skill}</label>
                ))}
              </fieldset>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="peso-form-section">
        <legend>Program Application</legend>
        <h3 className="peso-program-details-heading">{programLabel} Program Details</h3>
        <div className="peso-program-specific-fields" aria-live="polite">
          {programCode === 'GIP' && (
            <div className="peso-application-grid">
              <label>Purpose / position requested<input name="purpose_or_position" defaultValue={getValue('purpose_or_position')} placeholder="e.g. Administrative Support, OJT" required /></label>
              <label>Preferred place / agency<input name="place_or_agency" defaultValue={getValue('place_or_agency')} placeholder="Optional" /></label>
            </div>
          )}
          {programCode === 'SPES' && (
            <div className="peso-application-grid">
              <label>GSIS beneficiary<input name="spes_gsis_beneficiary" defaultValue={getValue('spes_gsis_beneficiary')} placeholder="Name / Relationship" /></label>
              <label>Previous SPES availment<input name="spes_previous" defaultValue={getValue('spes_previous')} placeholder="Yes / No" /></label>
            </div>
          )}
          {programCode === 'JOB' && (
            <div className="peso-application-grid">
              <label>Preferred occupation<input name="preferred_occupation" defaultValue={getValue('preferred_occupation', job.title)} placeholder="e.g. Encoder, Sales Clerk" /></label>
              <label>Preferred work location<input name="preferred_work_location" defaultValue={getValue('preferred_work_location', job.location)} placeholder="Local / Overseas" /></label>
            </div>
          )}
        </div>
      </fieldset>

      <fieldset className="peso-form-section peso-consent-section">
        <legend>Consent and Certification</legend>
        <label><input type="checkbox" name="consent_certified" value="1" required /> I certify that the information I have provided is true and correct to the best of my knowledge.</label>
        <label><input type="checkbox" name="data_privacy_consent" value="1" required /> I acknowledge and agree to the PESO data privacy and consent terms for this application.</label>
      </fieldset>

      <button className="text-button peso-program-back" type="button" onClick={onBack}>Choose another program</button>
      <button className="btn primary" type="submit">Submit application</button>
    </form>
  )
}

function ApplicantAddressFields({ prefix, title, initial, showCountry = true }) {
  const regionOptions = localGeography.regions()
  const resolveLocationId = (value, options) => {
    const normalizedValue = String(value ?? '').trim().toLowerCase()
    const match = options.find((option) =>
      String(option.id) === normalizedValue
      || option.name.trim().toLowerCase() === normalizedValue
      || option.code?.trim().toLowerCase() === normalizedValue,
    )
    return match ? String(match.id) : ''
  }
  const [regionId, setRegionId] = useState(() =>
    resolveLocationId(initial[`${prefix}_region`], regionOptions),
  )
  const provinceOptions = localGeography.provinces(regionId)
  const [provinceId, setProvinceId] = useState(() =>
    resolveLocationId(initial[`${prefix}_province`], provinceOptions),
  )
  const cityOptions = localGeography.cities(provinceId)
  const [cityId, setCityId] = useState(() =>
    resolveLocationId(initial[`${prefix}_city_municipality`], cityOptions),
  )
  const barangayOptions = localGeography.barangays(cityId)
  const initialBarangay = String(initial[`${prefix}_barangay`] ?? '')
  const matchingBarangay = barangayOptions.find((barangay) =>
    String(barangay.id).toLowerCase() === initialBarangay.trim().toLowerCase()
    || barangay.name.trim().toLowerCase() === initialBarangay.trim().toLowerCase(),
  )
  const [barangayName, setBarangayName] = useState(() =>
    matchingBarangay?.name || (cityId ? initialBarangay : ''),
  )

  return (
    <fieldset className="peso-form-section">
      <legend>{title}</legend>
      <div className="peso-application-grid">
        {showCountry ? (
          <label>Country<input name={`${prefix}_country`} defaultValue={initial[`${prefix}_country`] || 'Philippines'} /></label>
        ) : (
          <input type="hidden" name={`${prefix}_country`} value={initial[`${prefix}_country`] || 'Philippines'} />
        )}
        <label>Region
          <select name={`${prefix}_region`} value={regionId} onChange={(event) => { setRegionId(event.target.value); setProvinceId(''); setCityId(''); setBarangayName('') }}>
            <option value="">Select region</option>
            {regionOptions.map((region) => <option value={region.id} key={region.id}>{region.name}</option>)}
          </select>
        </label>
        <label>Province
          <select name={`${prefix}_province`} value={provinceId} onChange={(event) => { setProvinceId(event.target.value); setCityId(''); setBarangayName('') }} disabled={!regionId}>
            <option value="">Select province</option>
            {provinceOptions.map((province) => <option value={province.id} key={province.id}>{province.name}</option>)}
          </select>
        </label>
        <label>City / municipality
          <select name={`${prefix}_city_municipality`} value={cityId} onChange={(event) => { setCityId(event.target.value); setBarangayName('') }} disabled={!provinceId}>
            <option value="">Select city / municipality</option>
            {cityOptions.map((city) => <option value={city.id} key={city.id}>{city.name}</option>)}
          </select>
        </label>
        <label>Barangay
          <select name={`${prefix}_barangay`} value={barangayName} onChange={(event) => setBarangayName(event.target.value)} disabled={!cityId}>
            <option value="">Select barangay</option>
            {barangayName && !barangayOptions.some((barangay) => barangay.name === barangayName) && <option>{barangayName}</option>}
            {barangayOptions.map((barangay) => <option value={barangay.name} key={barangay.id}>{barangay.name}</option>)}
          </select>
        </label>
        <label className="peso-form-wide">Street / address<input name={`${prefix}_street`} defaultValue={initial[`${prefix}_street`] || ''} /></label>
      </div>
    </fieldset>
  )
}

function JobView({ job, profile, apply, onApply, onSubmit, onBack, onReport, message, showMatchScore }) {
  if (!job) {
    return (
      <div className="empty-state">
        Job not found.
        <button className="text-button" onClick={onBack}>
          Back to jobs
        </button>
      </div>
    )
  }

  return (
    <div className={`job-view ${apply ? 'job-view-application' : ''}`}>
      <button className="back-link" onClick={onBack}>
        ← Back to ranked jobs
      </button>

      {apply ? (
        <ApplicationForm job={job} profile={profile} onSubmit={onSubmit} />
      ) : (
        <>
          <section className="job-detail-overview">
            <div className="job-detail-heading">
              <span className="job-type">{job.type || 'Employment opportunity'}</span>
              <h2>{job.title}</h2>
              <p>{job.employer || 'Employer not listed'} · {job.location || 'Location not listed'}</p>
            </div>
            {showMatchScore && (
              <div className="match-score large">
                <strong>{job.score}%</strong>
                <span>profile match</span>
              </div>
            )}
          </section>

          <div className="job-detail-facts">
            {job.salary && <div><small>Compensation</small><strong>{job.salary}</strong></div>}
            {job.type && <div><small>Employment type</small><strong>{job.type}</strong></div>}
            {job.education && <div><small>Education</small><strong>{job.education}</strong></div>}
            {job.experience && <div><small>Experience</small><strong>{job.experience}</strong></div>}
          </div>

          <div className="job-detail-grid">
            <section className="job-detail-content">
              {job.description && <><h3>About the position</h3><p>{job.description}</p></>}
              {job.responsibilities && <><h3>Responsibilities</h3><p>{job.responsibilities}</p></>}
              {job.requirements && <><h3>Qualifications</h3><p>{job.requirements}</p></>}
              {Array.isArray(job.skills) && job.skills.length > 0 && (
                <>
                  <h3>Required skills</h3>
                  <div className="skill-list large">
                    {job.skills.map((skill) => (
                      <span className={(job.matched || []).includes(skill) ? 'matched' : ''} key={skill}>{skill}</span>
                    ))}
                  </div>
                </>
              )}
            </section>

            {job.wage && (
              <aside className="wage-check">
                <span className="eyebrow">LOCAL WAGE REFERENCE</span>
                <strong>{job.wage}</strong>
                <p>Confirm final compensation and employment terms with the employer.</p>
              </aside>
            )}
          </div>

          <div className="job-detail-actions">
            <button className="btn primary" onClick={onApply}>
              Apply now
            </button>
            <button className="text-button danger" onClick={onReport}>
              Report suspicious listing
            </button>
          </div>

          {message && <div className="form-success">{message}</div>}
        </>
      )}

    </div>
  )
}

function getApplicationStatusTone(status) {
  const normalized = String(status || '').toLowerCase()
  if (['rejected', 'declined', 'not selected'].includes(normalized)) return 'rejected'
  if (['approved', 'accepted', 'shortlisted', 'hired', 'completed'].includes(normalized)) return 'success'
  if (normalized.includes('review') || normalized === 'processing') return 'info'
  return 'pending'
}

function Tracking({ applications, loading, error, onFindJobs }) {
  return (
    <div className="tracking-page">
      <span className="eyebrow">YOUR JOURNEY</span>
      <h2>Application tracking</h2>
      <p className="lead">Track the current status of applications you have submitted.</p>

      {loading ? (
        <div className="tracking-empty" role="status">Loading your applications…</div>
      ) : error ? (
        <div className="tracking-empty error" role="alert">{error}</div>
      ) : applications.length === 0 ? (
        <div className="tracking-empty">
          <strong>No applications yet</strong>
          <span>When you apply for a job, its current status will appear here.</span>
          <button className="btn primary" type="button" onClick={onFindJobs}>Browse jobs</button>
        </div>
      ) : (
        <div className="tracking-list">
          {applications.map((item) => {
            const status = String(item.status || 'Submitted')
            const normalizedStatus = status.toLowerCase()
            const rejected = ['rejected', 'declined', 'not selected'].includes(normalizedStatus)
            const decided = rejected || ['approved', 'completed', 'hired'].includes(normalizedStatus)
            const inReview = normalizedStatus.includes('review') || normalizedStatus === 'processing'
            const currentStage = decided ? 2 : inReview ? 1 : 0
            const jobTitle = item.job_title || item.purpose_or_position || item.title || 'Job application'
            const employer = item.employer || item.place_or_agency || 'Employer not listed'
            const updateNote = item.remarks || (
              rejected ? 'The employer has decided not to proceed with this application.' :
                decided ? `Your application status is ${status}.` :
                  inReview ? 'Your application is under review.' :
                    item.note || 'Your application has been received.'
            )

            return (
              <article className="tracking-card" key={item.id || item.application_number}>
                <div className={`status-dot ${rejected ? 'rejected' : currentStage === 2 ? 'complete' : 'current'}`} />

                <div>
                  <span className={`applicant-status-badge ${getApplicationStatusTone(status)}`}>{status}</span>
                  <h3>{jobTitle}</h3>
                  <p>{employer}</p>
                  {item.application_number && <small className="tracking-reference">Application {item.application_number}</small>}
                  <strong>{updateNote}</strong>
                  {(item.submitted_at || item.submission_date) && (
                    <time className="tracking-applied-date" dateTime={item.submitted_at || item.submission_date}>
                      Applied {new Date(item.submitted_at || item.submission_date).toLocaleDateString()}
                    </time>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ApplicantProfile({ profile, loading, error, onLogout }) {
  const profileSkills = Array.isArray(profile.skills)
    ? profile.skills
    : String(profile.skills || '').split(/[,;/]/).map((skill) => skill.trim()).filter(Boolean)
  const skills = profileSkills.filter((skill, index, list) =>
    list.findIndex((entry) => entry.toLowerCase() === skill.toLowerCase()) === index
  )
  const initials = String(profile.name || 'Applicant')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <section className="applicant-profile-page">
      <div className="applicant-profile-heading">
        <div>
          <span className="eyebrow">ACCOUNT</span>
          <h2>My profile</h2>
          <p>Your applicant details used for job applications and recommendations.</p>
        </div>
      </div>

      {loading ? (
        <div className="applicant-profile-message" role="status">Loading your profile…</div>
      ) : error ? (
        <div className="applicant-profile-message error" role="alert">{error}</div>
      ) : (
        <div className="applicant-profile-layout">
          <section className="applicant-profile-card">
            <header className="applicant-profile-summary">
              <span className="applicant-profile-avatar" aria-hidden="true">{initials}</span>
              <div>
                <h3>{profile.name || 'Applicant'}</h3>
                <p>{profile.email || 'Email not available'}</p>
              </div>
              <span className="applicant-profile-role">Applicant</span>
            </header>

            <section className="applicant-profile-section">
              <div className="applicant-profile-section-heading">
                <div>
                  <h4>Personal details</h4>
                  <p>Information associated with your account</p>
                </div>
              </div>
              <dl className="applicant-profile-details">
                <div>
                  <dt>Email address</dt>
                  <dd>{profile.email || 'Not provided'}</dd>
                </div>
                <div>
                  <dt>Contact number</dt>
                  <dd>{profile.contact_number || 'Not provided'}</dd>
                </div>
                <div>
                  <dt>Education</dt>
                  <dd>{profile.education || 'Not provided'}</dd>
                </div>
                <div>
                  <dt>Resume</dt>
                  <dd>{profile.resumeStatus || 'No resume uploaded'}</dd>
                </div>
              </dl>
            </section>

            <FullSubmissionDetails applicant={profile} />

            <section className="applicant-profile-skills">
              <div className="applicant-profile-section-heading">
                <div>
                  <h4>Skills</h4>
                  <p>Skills used for job recommendations</p>
                </div>
              </div>
              {skills.length ? (
                <div className="skill-list">
                  {skills.map((skill) => <span key={skill}>{skill}</span>)}
                </div>
              ) : (
                <p>No skills have been added to your profile yet.</p>
              )}
            </section>
          </section>

          <aside className="applicant-account-panel">
            <span className="eyebrow">ACCOUNT ACCESS</span>
            <h3>Sign-in details</h3>
            <p>You are signed in with this applicant account.</p>
            <div className="applicant-account-email">
              <span>Email address</span>
              <strong>{profile.email || 'Not available'}</strong>
            </div>
            <button className="applicant-signout-button" type="button" onClick={onLogout}>Sign out</button>
          </aside>
        </div>
      )}
    </section>
  )
}

function CapstoneForm({ onSaved }) {
  // Error handling: save only when the form fields are present and valid.
  const save = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    onSaved({
      title: form.get('title'),
      tools: form.get('tools'),
      output: form.get('output'),
    })
  }

  return (
    <form className="capstone-form" onSubmit={save}>
      <input name="title" placeholder="Project title" required />
      <input name="tools" placeholder="Tools and skills" required />
      <textarea name="output" placeholder="What did you build?" required />
      <button className="btn secondary">Save capstone</button>
    </form>
  )
}
