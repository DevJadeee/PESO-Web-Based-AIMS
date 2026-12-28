import AgencyProfileModal from '../../components/applicant/AgencyProfileModal'
import ApplicantFaqChatbot from "../../components/ApplicantFaqChatbot";
import RevisionResubmittedModal from "../../components/RevisionResubmittedModal";
import ApplicationSentModal from "../../components/ApplicationSentModal";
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
  const [submittingApplication, setSubmittingApplication] = useState(false)
  const [sentBanner, setSentBanner] = useState('')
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

  const submitApplication = async (event, revisionAppId = null) => {
    if (event?.preventDefault) event.preventDefault()
    const formEl = event?.currentTarget || document.querySelector('form.nsrp-form1')
    if (!formEl) throw new Error('Form element not found.')
    const formData = new FormData(formEl)
    const programId = String(formData.get('program_id') || '')
    const applicationProgram = { 1: 'GIP', 2: 'JOB', 3: 'SPES' }[programId]
    if (!applicationProgram) {
      updateMessage('Choose GIP, SPES, or Job Seeker before submitting.', true)
      return
    }

    const fields = Object.fromEntries(Array.from(formData.entries()).filter(([, v]) => !(v instanceof File))); const sigPreview = formEl.querySelector('img.nsrp-sig-img'); if (sigPreview?.src) { try { const c = document.createElement('canvas'); const r = Math.min(1, 320 / (sigPreview.naturalWidth || 320), 110 / (sigPreview.naturalHeight || 110)); c.width = Math.max(1, Math.round((sigPreview.naturalWidth || 320) * r)); c.height = Math.max(1, Math.round((sigPreview.naturalHeight || 110) * r)); c.getContext('2d').drawImage(sigPreview, 0, 0, c.width, c.height); fields.e_signature_data_url = c.toDataURL('image/png'); } catch { fields.e_signature_data_url = sigPreview.src; } }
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

    setSubmittingApplication(true)
    try {
      const result = revisionAppId ? await api.applicant.resubmitApplication(revisionAppId, { program_code: applicationProgram, ...fields }) : ['GIP', 'SPES'].includes(applicationProgram)
        ? await api.applicant.submitProgramApplication(toProgramFormData(fields, applicationProgram))
        : await api.applicant.submitProgramApplication({ program_code: applicationProgram, ...fields })
      setData((current) => ({
        ...current,
        applications: revisionAppId ? current.applications.map((item) => Number(item.id) === Number(revisionAppId) ? { ...result.application, status: result.application?.status || 'Under Review', remarks: '' } : item) : [result.application, ...current.applications],
      }))
      const programLabel = applicationProgram === 'JOB' ? 'Job Seeker' : applicationProgram
      updateMessage(`${programLabel} application submitted. PESO will keep you updated at every stage.`)
      if (!revisionAppId) { setSentBanner({ jobTitle: activeJob?.title || (programLabel + " Application"), employer: activeJob?.employer || "PESO Agoo", submittedAt: new Date().toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) }); onNavigate("applicant-applications") }
      return result.application
    } catch (error) {
      updateMessage(error.message || 'We could not submit your application. Please try again.', true)
      if (revisionAppId) throw error
    } finally {
      setSubmittingApplication(false)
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
        <ApplicationSentModal info={sentBanner} onClose={() => setSentBanner("")} />
        <Tracking
          applications={data.applications}
          profile={data.profile}
          submitting={submittingApplication}
          onResubmit={submitApplication}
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
          submitting={submittingApplication}
          messageIsError={messageIsError}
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
  const [showCardAgency, setShowCardAgency] = useState(false)
  const [showAgency, setShowAgency] = useState(false)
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
          <p className="top5-job-meta"><button type="button" className="agency-inline-link" onClick={(e)=>{e.stopPropagation();setShowCardAgency(true)}}>{job.employer}</button> · {job.location}</p>
          {job.salary && <p className="top5-job-salary">{job.salary}</p>}
          {showMatchScore && (<div className="top5-progress-wrap"><div className="top5-progress-labels"><span>Profile Compatibility</span><span>{matchedSkills.length} of {(job.skills || []).length} key skills matched</span></div><div className="top5-progress-track"><div className={`top5-progress-fill tier-${tier}`} style={{ width: `${score}%` }} /></div></div>)}
          <div className="skill-list top5-skill-list">{(job.skills || []).map((skill) => (<span className={matchedSkills.includes(skill) ? 'matched' : ''} key={skill}>{matchedSkills.includes(skill) && '✓ '}{skill}</span>))}</div>
          {showExplain && (<div className="explain-box top5-explain-box"><strong>Why this is ranked #{rank} for you</strong><p>{matchedSkills.length ? `Matched skills: ${matchedSkills.join(', ')}.` : 'Ranked based on overall title, education, and experience similarity.'}</p></div>)}
        </div>
        <div className="top5-card-footer">
          {showMatchScore ? (<button className="text-button" type="button" onClick={onExplain}>{showExplain ? 'Hide match breakdown' : 'Why this match?'}</button>) : <span />}
          <button className="btn primary" type="button" onClick={onOpen}>View & Apply <span>→</span></button>
        </div>
{showCardAgency ? <AgencyProfileModal email={job.employer_email} name={job.employer} onClose={() => setShowCardAgency(false)} onSelectJob={(clickedJob) => onOpen(clickedJob)} /> : null}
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
          <button type="button" className="agency-inline-link" onClick={(e)=>{e.stopPropagation();setShowCardAgency(true)}}>{job.employer}</button> · {job.location}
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
      {showCardAgency ? <AgencyProfileModal email={job.employer_email} name={job.employer} onClose={() => setShowCardAgency(false)} onSelectJob={(clickedJob) => onOpen(clickedJob)} /> : null}
    </article>
  )
}

const applicationPrograms = [
  { id: '1', code: 'GIP', label: 'Government Internship Program', shortLabel: 'GIP' },
  { id: '3', code: 'SPES', label: 'Special Program for Employment of Students', shortLabel: 'SPES' },
  { id: '2', code: 'JOB', label: 'Job Seeker / National Skills Registration Program', shortLabel: 'JOB' },
]

function ApplicationForm({ job, profile, onSubmit, onBack }) { return <JobSeekerApplicationForm job={job} profile={profile} onSubmit={onSubmit} onBack={onBack} /> }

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
        <button className="text-button peso-program-back" type="button" onClick={onBack}>Back to job details</button>
        <button className="btn primary" type="submit">Submit SPES application</button>
      </div>
    </form>
  )
}


function JobSeekerApplicationForm({ job, profile, submitting, onSubmit, onBack }) { const [eSignatureUrl, setESignatureUrl] = useState(() => job?.raw_data?.e_signature_data_url || job?.raw_data?.e_signature || profile?.e_signature_data_url || profile?.raw_data?.e_signature_data_url || null); const [missingFields, setMissingFields] = useState([]); const handleValidatedSubmit = (e) => { e.preventDefault(); const form = e.currentTarget; const missing = []; let firstInvalid = null; const labels = { surname: 'Surname', first_name: 'First Name', date_of_birth: 'Date of Birth', sex: 'Sex', civil_status: 'Civil Status', present_house_street: 'Present House No./Street', present_barangay: 'Present Barangay', present_city: 'Present Municipality/City', present_province: 'Present Province', contact_number: 'Contact Number', employment_status: 'Employment Status (Employed / Unemployed)', currently_in_school: 'Currently in School', applicant_signature: 'Signature of Applicant', date_accomplished: 'Date Accomplished' }; form.querySelectorAll('.nsrp-field-invalid').forEach((el) => el.classList.remove('nsrp-field-invalid')); const checkedGroups = new Set(); form.querySelectorAll('[required]').forEach((el) => { if (el.disabled) return; const name = el.getAttribute('name') || ''; if (el.type === 'radio') { if (checkedGroups.has(name)) return; checkedGroups.add(name); const group = form.querySelectorAll(`input[type="radio"][name="${name}"]`); const anyChecked = Array.from(group).some((r) => r.checked); if (!anyChecked) { missing.push(labels[name] || el.getAttribute('aria-label') || name); const wrap = el.closest('[role="group"], .nsrp-bio-row, .nsrp-civil-row, .nsrp-school-status-row, .nsrp-emp-split') || el.parentElement; if (wrap) wrap.classList.add('nsrp-field-invalid'); if (!firstInvalid) firstInvalid = wrap || el; } } else if (!String(el.value || '').trim()) { missing.push(labels[name] || el.getAttribute('aria-label') || name); el.classList.add('nsrp-field-invalid'); if (!firstInvalid) firstInvalid = el; } }); const empRadios = form.querySelectorAll('input[type="radio"][name="employment_status"]'); if (empRadios.length && !Array.from(empRadios).some((r) => r.checked)) { missing.push(labels.employment_status); const empWrap = form.querySelector('.nsrp-emp-split'); if (empWrap) empWrap.classList.add('nsrp-field-invalid'); if (!firstInvalid) firstInvalid = empWrap || empRadios[0]; } if (!eSignatureUrl) { missing.push('E-Signature Image'); const sigUploadEl = form.querySelector('.nsrp-sig-upload'); if (sigUploadEl) { sigUploadEl.classList.add('nsrp-field-invalid'); if (!firstInvalid) firstInvalid = sigUploadEl; } } if (missing.length > 0) { e.preventDefault(); setMissingFields(Array.from(new Set(missing))); if (firstInvalid && typeof firstInvalid.scrollIntoView === 'function') { firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; } setMissingFields([]); onSubmit(e); }; const handleSignatureUpload = (e) => { const file = e.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = (ev) => { const img = new Image(); img.onload = () => { const maxW = 420, maxH = 140; const scale = Math.min(1, maxW / img.width, maxH / img.height); const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale)); const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height); const d = imgData.data; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; const lum = 0.299 * r + 0.587 * g + 0.114 * b; if (lum > 235) { d[i + 3] = 0; } else if (lum > 180) { d[i + 3] = Math.round(((235 - lum) / 55) * d[i + 3]); } } ctx.putImageData(imgData, 0, 0); setESignatureUrl(canvas.toDataURL('image/png')); setMissingFields((prev) => prev.filter((item) => item !== 'E-Signature Image')); document.querySelector('.nsrp-sig-upload.nsrp-field-invalid')?.classList.remove('nsrp-field-invalid'); }; img.src = ev.target.result; }; reader.readAsDataURL(file); };
  const rawData = job?.raw_data && typeof job.raw_data === 'object' ? job.raw_data : {}
  const [preferenceRows, setPreferenceRows] = useState(() => {
    const count = Math.max(
      3,
      Array.isArray(rawData.preferred_occupation) ? rawData.preferred_occupation.length : 0,
      Array.isArray(rawData.preferred_work_location_local) ? rawData.preferred_work_location_local.length : 0,
      Array.isArray(rawData.preferred_work_location_overseas) ? rawData.preferred_work_location_overseas.length : 0,
      Array.isArray(rawData.preferred_work_location) ? rawData.preferred_work_location.length : 0,
    )
    return count
  })
  const [trainingRows, setTrainingRows] = useState(() => Math.max(3, Array.isArray(rawData.training_course) ? rawData.training_course.length : 0))
  const [workRows, setWorkRows] = useState(() => Math.max(3, Array.isArray(rawData.company_name) ? rawData.company_name.length : 0))

  const getValue = (key, fallback = '') => {
    const value = rawData[key]
    return value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : fallback
  }
  const getArrayValue = (key, index, fallback = '') => {
    const list = rawData[key] ?? rawData[key + '[]']
    if (Array.isArray(list) && list[index] !== undefined && list[index] !== null) return String(list[index])
    if (index === 0 && typeof list === 'string') return list
    return fallback
  }
  const getEducationValue = (fieldName, levelName, fallbackIndex) => {
    const levels = rawData.education_level
    const index = Array.isArray(levels) ? levels.findIndex((item) => String(item || '').toLowerCase() === levelName.toLowerCase()) : -1
    return getArrayValue(fieldName, index >= 0 ? index : fallbackIndex)
  }
  const getPreferenceLocation = (locationType, index) => {
    const locationField = locationType === 'Local' ? 'preferred_work_location_local' : 'preferred_work_location_overseas'
    const savedLocation = getArrayValue(locationField, index)
    if (savedLocation) return savedLocation
    const legacyType = String(getArrayValue('preferred_work_location_type', index)).toLowerCase()
    const legacyLocation = getArrayValue('preferred_work_location', index)
    if (legacyType === locationType.toLowerCase()) return legacyLocation
    return locationType === 'Local' && index === 0 ? (job?.location || '') : ''
  }
  const disabilityTypes = [['Visual', 'Visual'], ['Speech', 'Speech'], ['Mental', 'Mental'], ['Hearing', 'Hearing'], ['Physical', 'Physical']]
  const skillsCol1 = ['Auto mechanic', 'Beautician', 'Carpentry work', 'Computer literate', 'Domestic chores', 'Driver']
  const skillsCol2 = ['Electrician', 'Embroidery', 'Gardening', 'Masonry', 'Painter / artist', 'Painting jobs']
  const skillsCol3 = ['Photography', 'Plumbing', 'Sewing dresses', 'Stenography', 'Tailoring']
  const languageRows = [['English', 'language_english'], ['Filipino', 'language_filipino'], ['Mandarin', 'language_mandarin' ]]
  const languageSkills = ['Read', 'Write', 'Speak', 'Understand']

  return (
<form className="gip-application-form jobseeker-application-form nsrp-form1" noValidate onSubmit={handleValidatedSubmit} onInput={(e) => { e.target.classList?.remove('nsrp-field-invalid'); }} onChange={(e) => { e.target.closest?.('.nsrp-field-invalid')?.classList.remove('nsrp-field-invalid'); }}>
<input type="hidden" name="program_type" value="Job Seeker" />
<input type="hidden" name="job_id" value={job?.id || ''} />
<input type="hidden" name="position_title" value={job?.title || 'Job Seeker Registration'} />
<div className="jobseeker-paper-page nsrp-sheet">
<input type="hidden" name="program_id" value="2" /><input type="hidden" name="job_id" value={job?.id || ""} /><div className="nsrp-header-wrap"><div className="nsrp-top-meta"><div>NSRP Form 1</div><div>{new Date().toLocaleDateString('en-US', { month: 'long' })}</div><div>{new Date().getFullYear()}</div></div><div className="nsrp-doc-header"><p className="nsrp-republic">Republic of the Philippines</p><p className="nsrp-dept">Department of Labor and Employment</p><h2>NATIONAL SKILLS REGISTRATION PROGRAM</h2><p className="nsrp-form-subtitle">JOBSEEKER REGISTRATION FORM</p></div><div className="nsrp-instructions-box"><strong>INSTRUCTIONS:</strong> Please fill out the form legibly in block letters using a ballpoint pen. Check appropriate boxes. Please do not leave any items unanswered. Indicate "NA" if not applicable. You may use extra sheet if needed. Submit accomplished form to the Public Employment Service Office (PESO) Manager or Officer in your city/municipality.</div></div>
<div className="nsrp-section-bar">I.PERSONAL INFORMATION</div>
<div className="nsrp-name-grid"><label className="nsrp-name-cell"><input name="surname" aria-label="Surname" defaultValue={getValue('surname',profile?.last_name||'')} required /><span>SURNAME</span></label><label className="nsrp-name-cell"><input name="first_name" aria-label="First name" defaultValue={getValue('first_name',profile?.first_name||'')} required /><span>FIRST NAME</span></label><label className="nsrp-name-cell"><input name="middle_name" aria-label="Middle name" defaultValue={getValue('middle_name',profile?.middle_name||'')} /><span>MIDDLE NAME</span></label><label className="nsrp-name-cell"><input name="suffix" aria-label="Suffix" defaultValue={getValue('suffix')} /><span>SUFFIX <small>(Ex: Sr., Jr., III, etc.)</small></span></label></div>
<div className="nsrp-dob-row"><label className="nsrp-inline-field"><strong>DATE OF BIRTH <small>(mm/dd/yyyy)</small></strong><input name="date_of_birth" type="date" aria-label="Date of birth" defaultValue={getValue('date_of_birth',profile?.birthdate||'')} required /></label></div>
<div className="nsrp-bio-addr-split"><div className="nsrp-bio-col"><div className="nsrp-bio-row" role="group" aria-label="Sex"><strong>SEX</strong><div className="nsrp-inline-checks">{['Male','Female'].map((sex)=>(<label key={sex} className="nsrp-check-label"><input type="radio" name="sex" value={sex} defaultChecked={getValue('sex',profile?.gender||'')===sex} required /><span>{sex}</span></label>))}</div></div><label className="nsrp-bio-row"><strong>RELIGION</strong><input name="religion" aria-label="Religion" defaultValue={getValue('religion')} /></label><div className="nsrp-civil-row" role="group" aria-label="Civil status"><strong>CIVIL<br />STATUS</strong><div className="nsrp-stack-checks">{['Single','Married','Widowed'].map((status)=>(<label key={status} className="nsrp-check-label"><input type="radio" name="civil_status" value={status} defaultChecked={getValue('civil_status')===status} required /><span>{status}</span></label>))}</div></div></div><div className="nsrp-addr-col"><div className="nsrp-addr-head">PRESENT ADDRESS</div><label className="nsrp-addr-line"><span>House No./ Street Village</span><input name="present_house_street" aria-label="Present house number and street" defaultValue={getValue('present_house_street') || getValue('present_address', profile?.address || '')} required /></label><label className="nsrp-addr-line"><span>Barangay</span><input name="present_barangay" aria-label="Present barangay" defaultValue={getValue('present_barangay')} required /></label><label className="nsrp-addr-line"><span>Municipality/City</span><input name="present_city" aria-label="Present municipality or city" defaultValue={getValue('present_city')} required /></label><label className="nsrp-addr-line"><span>Province</span><input name="present_province" aria-label="Present province" defaultValue={getValue('present_province')} required /></label></div></div>
<div className="nsrp-tin-contact-split"><div className="nsrp-tin-dis-col"><label className="nsrp-tin-row"><strong>TIN</strong><input name="tin" aria-label="TIN" defaultValue={getValue('tin')} /></label><div className="nsrp-disability-box" role="group" aria-label="Disability"><strong>DISABILITY</strong><div className="nsrp-disability-matrix">{[['Visual','Visual'],['Speech','Speech'],['Mental','Mental'],['Hearing','Hearing'],['Physical','Physical']].map(([val,lbl])=>(<label key={val} className="nsrp-check-label"><input type="checkbox" name="disability_types[]" value={val} defaultChecked={(rawData.disability_types||[]).includes(val)} /><span>{lbl}</span></label>))}<label className="nsrp-check-label nsrp-inline-specify-wrap"><input type="checkbox" name="disability_types[]" value="Others" defaultChecked={(rawData.disability_types||[]).includes('Others')} /><span>Others &nbsp;Please specify:</span><input className="nsrp-underline-input" name="disability_other" aria-label="Other disability" defaultValue={getValue('disability_other')} /></label></div></div></div><div className="nsrp-contact-col"><label className="nsrp-contact-line"><strong>HEIGHT (FT.)</strong><input name="height" aria-label="Height in feet" defaultValue={getValue('height')} /></label><label className="nsrp-contact-line"><strong>CONTACT<br />NUMBER/S</strong><input name="contact_number" aria-label="Contact numbers" defaultValue={getValue('contact_number', profile?.phone || '')} required /></label><label className="nsrp-contact-line"><strong>E-MAIL</strong><input name="email" type="email" aria-label="Email address" defaultValue={getValue('email', profile?.email || '')} /></label></div></div>
<div className="nsrp-sub-bar">EMPLOYMENT STATUS / TYPE</div>
<div className="nsrp-emp-split"><div className="nsrp-emp-col"><label className="nsrp-check-label nsrp-status-main"><input type="radio" name="employment_status" value="Employed" defaultChecked={getValue('employment_status') === 'Employed'} /><span>Employed</span></label><div className="nsrp-emp-indent"><label className="nsrp-check-label"><input type="checkbox" name="employment_type[]" value="Wage employed" defaultChecked={(rawData.employment_type || []).includes('Wage employed')} /><span>Wage employed</span></label><label className="nsrp-check-label"><input type="checkbox" name="employment_type[]" value="Self-employed" defaultChecked={(rawData.employment_type || []).includes('Self-employed')} /><span>Self-employed (Please specify)</span></label><div className="nsrp-emp-subindent">{['Fisherman/Fisherfolk', 'Vendor/Retailer', 'Home-based worker', 'Transport', 'Domestic Worker', 'Freelancer', 'Artisan/Craft Worker'].map((sub) => (<label key={sub} className="nsrp-check-label"><input type="checkbox" name="employment_type[]" value={sub} defaultChecked={(rawData.employment_type || []).includes(sub)} /><span>{sub}</span></label>))}<label className="nsrp-check-label nsrp-inline-specify-wrap"><input type="checkbox" name="employment_type[]" value="Others (self-employed)" defaultChecked={(rawData.employment_type || []).includes('Others (self-employed)')} /><span>Others (Please specify):</span><input className="nsrp-underline-input" name="employment_subtype[]" aria-label="Other self-employed" defaultValue={getArrayValue('employment_subtype', 0)} /></label></div></div></div><div className="nsrp-emp-col"><label className="nsrp-check-label nsrp-status-main"><input type="radio" name="employment_status" value="Unemployed" defaultChecked={getValue('employment_status') === 'Unemployed'} /><span>Unemployed</span></label><div className="nsrp-emp-indent"><label className="nsrp-inline-months"><span>How long have you been looking for work? (months)</span><input className="nsrp-underline-input nsrp-months-input" name="unemployed_months" type="number" min="0" defaultValue={getValue('unemployed_months')} /></label><div className="nsrp-unemp-2col"><div className="nsrp-stack-checks">{[['New Entrant/Fresh Graduate', 'New entrant / Fresh graduate'], ['Finished Contract', 'Finished Contract'], ['Resigned', 'Resigned'], ['Retired', 'Retired'], ['Terminated/Laid off due to calamity', 'Terminated / Laid off due to calamity']].map(([lbl, val]) => (<label key={val} className="nsrp-check-label"><input type="checkbox" name="employment_type[]" value={val} defaultChecked={(rawData.employment_type || []).includes(val)} /><span>{lbl}</span></label>))}</div><div className="nsrp-stack-checks"><label className="nsrp-check-label"><input type="checkbox" name="employment_type[]" value="Terminated / Laid off (local)" defaultChecked={(rawData.employment_type || []).includes('Terminated / Laid off (local)')} /><span>Terminated/Laid off (local)</span></label><label className="nsrp-check-label nsrp-align-top"><input type="checkbox" name="employment_type[]" value="Terminated / Laid off (abroad)" defaultChecked={(rawData.employment_type || []).includes('Terminated / Laid off (abroad)')} /><span>Terminated/Laid off (abroad)<br />specify country: <input className="nsrp-underline-input" name="employment_termination_reason" aria-label="Country of overseas termination" defaultValue={getValue('employment_termination_reason')} /></span></label><label className="nsrp-check-label nsrp-align-top"><input type="checkbox" name="employment_type[]" value="Others (unemployed)" defaultChecked={(rawData.employment_type || []).includes('Others (unemployed)')} /><span>Others, please specify:<input className="nsrp-underline-input" name="employment_type_other" aria-label="Other unemployment reason" defaultValue={getValue('employment_type_other')} /></span></label></div></div></div></div></div>
<div className="nsrp-followup-grid"><div className="nsrp-followup-cell"><div className="nsrp-inline-checks"><strong>Are you an OFW?</strong>{[['1', 'Yes'], ['0', 'No']].map(([val, lbl]) => (<label key={val} className="nsrp-check-label"><input type="radio" name="ofw" value={val} defaultChecked={String(getValue('ofw')) === val} /><span>{lbl}</span></label>))}</div><label className="nsrp-inline-specify-wrap"><span>Specify country</span><input className="nsrp-underline-input" name="ofw_country" defaultValue={getValue('ofw_country')} /></label></div><div className="nsrp-followup-cell"><div className="nsrp-inline-checks"><strong>Are you a former OFW?</strong>{[['1', 'Yes'], ['0', 'No']].map(([val, lbl]) => (<label key={val} className="nsrp-check-label"><input type="radio" name="former_ofw" value={val} defaultChecked={String(getValue('former_ofw')) === val} /><span>{lbl}</span></label>))}</div><label className="nsrp-inline-specify-wrap"><span>Latest country of deployment</span><input className="nsrp-underline-input" name="former_ofw_country" defaultValue={getValue('former_ofw_country')} /></label><label className="nsrp-inline-specify-wrap"><span>Month and year of return to Philippines</span><input className="nsrp-underline-input" type="month" name="ofw_return_date" defaultValue={getValue('ofw_return_date')} /></label></div><div className="nsrp-followup-cell"><div className="nsrp-inline-checks"><strong>Are you a 4Ps beneficiary?</strong>{[['1', 'Yes'], ['0', 'No']].map(([val, lbl]) => (<label key={val} className="nsrp-check-label"><input type="radio" name="four_ps_beneficiary" value={val} defaultChecked={String(getValue('four_ps_beneficiary')) === val} /><span>{lbl}</span></label>))}</div></div><div className="nsrp-followup-cell"><label className="nsrp-inline-specify-wrap"><span>If yes, please provide Household ID No.</span><input className="nsrp-underline-input" name="household_id" defaultValue={getValue('household_id')} /></label></div></div>
<div className="nsrp-section-bar">II. JOB PREFERENCE</div><div className="nsrp-pref-table"><div className="nsrp-pref-head"><div className="nsrp-pref-occ-head"><strong>PREFERRED OCCUPATION</strong><div className="nsrp-inline-checks">{['Part-time', 'Full-time'].map((schedule) => (<label key={schedule} className="nsrp-check-label"><input type="checkbox" name="preferred_work_schedule[]" value={schedule} defaultChecked={(rawData.preferred_work_schedule || []).includes(schedule)} /><span>{schedule}</span></label>))}</div></div><div className="nsrp-pref-loc-group"><strong className="nsrp-pref-loc-top">PREFERRED WORK LOCATION</strong><div className="nsrp-pref-loc-sub"><label className="nsrp-check-label"><input type="checkbox" defaultChecked /><span>Local (specify cities/municipalities):</span></label><label className="nsrp-check-label"><input type="checkbox" /><span>Overseas, (specify countries):</span></label></div></div></div>{Array.from({ length: preferenceRows }, (_, index) => (<div className="nsrp-pref-row" key={`pref-${index}`}><div className="nsrp-numbered-cell"><span>{index + 1}.</span><input name="preferred_occupation[]" aria-label={`Preferred occupation ${index + 1}`} defaultValue={getArrayValue('preferred_occupation', index)} /></div><div className="nsrp-numbered-cell"><span>{index + 1}.</span><input name="preferred_work_location_local[]" aria-label={`Preferred local work location ${index + 1}`} defaultValue={getPreferenceLocation('Local', index)} /></div><div className="nsrp-numbered-cell"><span>{index + 1}.</span><input name="preferred_work_location_overseas[]" aria-label={`Preferred overseas work location ${index + 1}`} defaultValue={getPreferenceLocation('Overseas', index)} /></div></div>))}</div><div className="nsrp-table-toolbar"><button className="text-button peso-add-row" type="button" onClick={() => setPreferenceRows((c) => c + 1)}>+ Add preference row</button></div>
<div className="nsrp-section-bar">III. LANGUAGE / DIALECT PROFICIENCY <span className="nsrp-bar-note">(check if applicable)</span></div><div className="nsrp-lang-table"><div className="nsrp-lang-head"><strong>LANGUAGE/DIALECT</strong>{languageSkills.map((skill) => <strong key={skill}>{skill.toUpperCase()}</strong>)}</div>{languageRows.map(([label, fieldName]) => (<div className="nsrp-lang-row" key={fieldName}><span>{label}</span>{languageSkills.map((skill) => (<label key={skill} className="nsrp-lang-check"><span className="sr-only">{label} {skill}</span><input type="checkbox" name={`${fieldName}[]`} value={skill} defaultChecked={(rawData[fieldName] || []).includes(skill)} /></label>))}</div>))}<div className="nsrp-lang-row"><label className="nsrp-inline-specify-wrap"><span>Others:</span><input className="nsrp-underline-input" name="language_other_name" aria-label="Other language or dialect" defaultValue={getValue('language_other_name')} /></label>{languageSkills.map((skill) => (<label key={skill} className="nsrp-lang-check"><span className="sr-only">Other language {skill}</span><input type="checkbox" name="language_other[]" value={skill} defaultChecked={(rawData.language_other || []).includes(skill)} /></label>))}</div></div></div>
<div className="jobseeker-paper-page jobseeker-paper-page-two nsrp-sheet"><div className="nsrp-section-bar">IV. EDUCATIONAL BACKGROUND</div><div className="nsrp-school-status-row" role="group" aria-label="Currently in school"><span>Currently in school?</span>{[['1', 'Yes'], ['0', 'No']].map(([val, lbl]) => (<label key={val} className="nsrp-check-label"><input type="radio" name="currently_in_school" value={val} defaultChecked={String(getValue('currently_in_school')) === val} required /><span>{lbl}</span></label>))}</div><div className="nsrp-edu-table"><div className="nsrp-edu-head"><strong className="nsrp-edu-th">LEVEL</strong><strong className="nsrp-edu-th">COURSE</strong><strong className="nsrp-edu-th">YEAR<br />GRADUATED</strong><div className="nsrp-edu-undergrad-group"><strong className="nsrp-edu-undergrad-top">IF UNDERGRADUATE</strong><div className="nsrp-edu-undergrad-sub"><strong>LEVEL<br />REACHED</strong><strong>YEAR LAST<br />ATTENDED</strong></div></div></div><div className="nsrp-edu-row"><div className="nsrp-edu-level-cell">Elementary<input type="hidden" name="education_level[]" value="Elementary" /></div><input name="education_course[]" aria-label="Elementary course" defaultValue={getEducationValue('education_course', 'Elementary', 0)} /><input name="education_year[]" aria-label="Elementary year graduated" defaultValue={getEducationValue('education_year', 'Elementary', 0)} /><input name="education_level_reached[]" aria-label="Elementary level reached" defaultValue={getEducationValue('education_level_reached', 'Elementary', 0)} /><input name="education_year_last_attended[]" aria-label="Elementary year last attended" defaultValue={getEducationValue('education_year_last_attended', 'Elementary', 0)} /></div><div className="nsrp-edu-row nsrp-edu-secondary-row"><div className="nsrp-edu-level-cell"><label className="nsrp-check-label"><input type="checkbox" name="education_level[]" value="Secondary (Non-K12)" defaultChecked={Boolean(getEducationValue('education_year', 'Secondary (Non-K12)', 1) || getEducationValue('education_level_reached', 'Secondary (Non-K12)', 1))} /><span>Secondary<br />(Non-K12)</span></label></div><div className="nsrp-edu-k12-split"><div className="nsrp-edu-k12-left"><label className="nsrp-check-label"><input type="checkbox" name="education_level[]" value="Secondary (K-12)" defaultChecked={Boolean(getEducationValue('education_course', 'Secondary (K-12)', 2) || getEducationValue('education_year', 'Secondary (K-12)', 2))} /><span>Secondary<br />(K-12)</span></label></div><div className="nsrp-edu-k12-right"><span>Senior High Strand:</span><input name="education_course[]" aria-label="Senior High Strand" defaultValue={getEducationValue('education_course', 'Secondary (K-12)', 2) || getEducationValue('education_course', 'Senior High School', 3)} /></div></div><input name="education_year[]" aria-label="Secondary year graduated" defaultValue={getEducationValue('education_year', 'Secondary (K-12)', 2) || getEducationValue('education_year', 'Secondary (Non-K12)', 1)} /><input name="education_level_reached[]" aria-label="Secondary level reached" defaultValue={getEducationValue('education_level_reached', 'Secondary (K-12)', 2) || getEducationValue('education_level_reached', 'Secondary (Non-K12)', 1)} /><input name="education_year_last_attended[]" aria-label="Secondary year last attended" defaultValue={getEducationValue('education_year_last_attended', 'Secondary (K-12)', 2) || getEducationValue('education_year_last_attended', 'Secondary (Non-K12)', 1)} /></div>{[['Tertiary', 'Tertiary', 4], ['Graduate Studies / Post-graduate', 'Graduate Studies/ Post-graduate', 5]].map(([keyName, displayLabel, idx]) => (<div className="nsrp-edu-row" key={keyName}><div className="nsrp-edu-level-cell">{displayLabel}<input type="hidden" name="education_level[]" value={keyName} /></div><input name="education_course[]" aria-label={`${displayLabel} course`} defaultValue={getEducationValue('education_course', keyName, idx)} /><input name="education_year[]" aria-label={`${displayLabel} year graduated`} defaultValue={getEducationValue('education_year', keyName, idx)} /><input name="education_level_reached[]" aria-label={`${displayLabel} level reached`} defaultValue={getEducationValue('education_level_reached', keyName, idx)} /><input name="education_year_last_attended[]" aria-label={`${displayLabel} year last attended`} defaultValue={getEducationValue('education_year_last_attended', keyName, idx)} /></div>))}</div>
<div className="nsrp-section-bar">V. TECHNICAL/VOCATIONAL AND OTHER TRAINING <span className="nsrp-bar-note">(Include courses takens as part of college education)</span></div><div className="nsrp-train-table"><div className="nsrp-train-head"><strong>TRAINING/VOCATIONAL COURSE</strong><strong>HOURS<br />OF<br />TRAINING</strong><strong>TRAINING<br />INSTITUTION</strong><strong>SKILLS ACQUIRED</strong><strong>CERTIFICATES<br />RECEIVED<br /><small>(NC I, NC II, NC III, NC IV, etc.)</small></strong></div>{Array.from({ length: trainingRows }, (_, index) => (<div className="nsrp-train-row" key={`train-${index}`}><div className="nsrp-numbered-cell"><span>{index === 2 ? '3' : `${index + 1}.`}</span><input name="training_course[]" aria-label={`Training course ${index + 1}`} defaultValue={getArrayValue('training_course', index)} /></div><input name="training_hours[]" aria-label={`Hours of training ${index + 1}`} defaultValue={getArrayValue('training_hours', index)} /><input name="training_institution[]" aria-label={`Training institution ${index + 1}`} defaultValue={getArrayValue('training_institution', index)} /><input name="training_skills_acquired[]" aria-label={`Skills acquired ${index + 1}`} defaultValue={getArrayValue('training_skills_acquired', index)} /><input name="training_certificate[]" aria-label={`Certificates received ${index + 1}`} defaultValue={getArrayValue('training_certificate', index)} /></div>))}</div><div className="nsrp-table-toolbar"><button className="text-button peso-add-row" type="button" onClick={() => setTrainingRows((c) => c + 1)}>+ Add training row</button></div>
<div className="nsrp-section-bar">VI. ELIGIBILITY/ PROFESSIONAL LICENSE</div><div className="nsrp-elig-split"><div className="nsrp-elig-col"><div className="nsrp-elig-head"><strong>ELIGIBILITY<br />(Civil Service)</strong><strong>DATE<br />TAKEN</strong></div>{[0, 1].map((index) => (<div className="nsrp-elig-row" key={`elig-${index}`}><div className="nsrp-numbered-cell"><span>{index + 1}.</span><input name="eligibility_name[]" aria-label={`Eligibility name ${index + 1}`} defaultValue={getArrayValue('eligibility_name', index)} /></div><input name="eligibility_date[]" type="date" aria-label={`Eligibility exam date ${index + 1}`} defaultValue={getArrayValue('eligibility_date', index)} /></div>))}</div><div className="nsrp-elig-col"><div className="nsrp-elig-head"><strong>PROFESSIONAL LICENSE (PRC)</strong><strong>VALID UNTIL</strong></div>{[0, 1].map((index) => (<div className="nsrp-elig-row" key={`prc-${index}`}><div className="nsrp-numbered-cell"><span>{index + 1}.</span><input name="professional_license[]" aria-label={`Professional license ${index + 1}`} defaultValue={getArrayValue('professional_license', index)} /></div><input name="license_valid_until[]" type="date" aria-label={`License valid until ${index + 1}`} defaultValue={getArrayValue('license_valid_until', index)} /></div>))}</div></div>
<div className="nsrp-section-bar">VII. WORK EXPERIENCE <span className="nsrp-bar-note">(Limit to 10 year period, start with the most recent employment)</span></div><div className="nsrp-work-table"><div className="nsrp-work-head"><strong>COMPANY NAME</strong><strong>ADDRESS<br /><small>(City/Municipality)</small></strong><strong>POSITION</strong><strong>NUMBER<br />OF MONTHS</strong><strong>STATUS<br /><small>(Permanent, Contractual, Part-time, Probationary)</small></strong></div>{Array.from({ length: workRows }, (_, index) => (<div className="nsrp-work-row" key={`work-${index}`}><input name="company_name[]" aria-label={`Company name ${index + 1}`} defaultValue={getArrayValue('company_name', index)} /><input name="company_address[]" aria-label={`Company address ${index + 1}`} defaultValue={getArrayValue('company_address', index)} /><input name="position[]" aria-label={`Position ${index + 1}`} defaultValue={getArrayValue('position', index)} /><input name="months[]" type="number" min="0" aria-label={`Number of months ${index + 1}`} defaultValue={getArrayValue('months', index)} /><select name="work_status[]" aria-label={`Work status ${index + 1}`} defaultValue={getArrayValue('work_status', index)}><option value=""></option>{['Permanent', 'Contractual', 'Part-time', 'Probationary'].map((status) => <option key={status}>{status}</option>)}</select></div>))}</div><div className="nsrp-table-toolbar"><button className="text-button peso-add-row" type="button" onClick={() => setWorkRows((c) => c + 1)}>+ Add work row</button></div>
<div className="nsrp-section-bar">VIII. OTHER SKILLS ACQUIRED WITHOUT CERTIFICATE</div><div className="nsrp-skills-grid"><div className="nsrp-stack-checks">{['AUTO MECHANIC', 'BEAUTICIAN', 'CARPENTRY WORK', 'COMPUTER LITERATE', 'DOMESTIC CHORES', 'DRIVER'].map((skill) => (<label key={skill} className="nsrp-check-label"><input type="checkbox" name="skills_list[]" value={skill} defaultChecked={(rawData.skills_list || []).includes(skill)} /><span>{skill}</span></label>))}</div><div className="nsrp-stack-checks">{['ELECTRICIAN', 'EMBROIDERY', 'GARDENING', 'MASONRY', 'PAINTER/ARTIST', 'PAINTING JOBS'].map((skill) => (<label key={skill} className="nsrp-check-label"><input type="checkbox" name="skills_list[]" value={skill} defaultChecked={(rawData.skills_list || []).includes(skill)} /><span>{skill}</span></label>))}</div><div className="nsrp-stack-checks">{['PHOTOGRAPHY', 'PLUMBING', 'SEWING DRESSES', 'STENOGRAPHY', 'TAILORING'].map((skill) => (<label key={skill} className="nsrp-check-label"><input type="checkbox" name="skills_list[]" value={skill} defaultChecked={(rawData.skills_list || []).includes(skill)} /><span>{skill}</span></label>))}<label className="nsrp-check-label nsrp-inline-specify-wrap"><input type="checkbox" name="skills_list[]" value="OTHERS" defaultChecked={(rawData.skills_list || []).includes('OTHERS') || (rawData.skills_list || []).includes('Others')} /><span>OTHERS:</span><input className="nsrp-underline-input" name="skills_other" aria-label="Other skills" defaultValue={getValue('skills_other')} /></label></div></div>
<div className="nsrp-certification-box"><div className="nsrp-cert-title">CERTIFICATION/AUTHORIZATION</div><p>This is to certify that all data/information that I have provided in this form are true to the best of my knowledge. This is also to authorize DOLE to include my profile in the PESO Employment Information System and use my personal information for employment facilitation. I am aware that DOLE is not obliged to seek employment on my behalf.</p><input type="hidden" name="consent_certified" value="1" /><input type="hidden" name="data_privacy_consent" value="1" /><div className="nsrp-signature-grid"><div className="nsrp-sig-field">{eSignatureUrl ? (<div className="nsrp-sig-preview-wrap"><img src={eSignatureUrl} alt="Applicant E-Signature" className="nsrp-sig-img" /><button type="button" className="nsrp-sig-remove" onClick={() => setESignatureUrl(null)} title="Remove e-signature">&times;</button></div>) : (<label className="nsrp-sig-upload"><input type="file" accept="image/*" onChange={handleSignatureUpload} style={{display:'none'}} />Attach e-signature image</label>)}<input name="applicant_signature" className="nsrp-auto-underline" aria-label="Signature of Applicant" defaultValue={getValue('applicant_signature', profile?.name || '')} style={{ width: `${Math.max((getValue('applicant_signature', profile?.name || '')).length + 2, 18)}ch` }} onInput={(e) => { e.target.style.width = `${Math.max(e.target.value.length + 2, 18)}ch`; }} required /><small>Signature of Applicant</small></div><div className="nsrp-sig-field"><input name="date_accomplished" type="date" className="nsrp-auto-underline nsrp-date-underline" aria-label="Date" defaultValue={getValue('date_accomplished', getTodayLocalDate())} required /><small>Date</small></div></div></div>
<div className="nsrp-peso-only-wrap"><div className="nsrp-peso-only-banner">FOR USE OF PESO ONLY. PLEASE DO NOT WRITE BELOW THIS DOTTED LINE.</div><fieldset className="nsrp-peso-only-box" disabled><div className="nsrp-peso-referred"><strong>Referred to:</strong><div className="nsrp-peso-ref-cols"><div className="nsrp-stack-checks">{['SPES', 'GIP', 'TUPAD', 'JobStart'].map((p) => <label key={p} className="nsrp-check-label"><input type="checkbox" /><span>{p}</span></label>)}<label className="nsrp-check-label nsrp-inline-specify-wrap"><input type="checkbox" /><span>Others, specify:</span><input className="nsrp-underline-input" aria-label="Other referral" /></label></div><div className="nsrp-stack-checks">{['DILEEP', 'TESDA Training'].map((p) => <label key={p} className="nsrp-check-label"><input type="checkbox" /><span>{p}</span></label>)}</div></div></div><div className="nsrp-peso-assessed"><strong>Assessed by:</strong><div className="nsrp-peso-assessor-sigs"><div className="nsrp-sig-field"><div className="nsrp-sig-line" /><small>Signature over Printed Name of Assessor</small></div><div className="nsrp-sig-field"><div className="nsrp-sig-line" /><small>Date</small></div></div></div></fieldset></div></div>
{missingFields.length > 0 && (<div className="form-error nsrp-missing-warning" role="alert"><strong>Please fill out all required fields before submitting:</strong><span>{missingFields.join(' · ')}</span></div>)}<div className="gip-form-actions jobseeker-form-actions"><button className="text-button peso-program-back" type="button" onClick={onBack}>Back to job details</button><button className="btn primary" type="submit" disabled={submitting} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', opacity: submitting ? 0.85 : 1 }}>{submitting && <span style={{ width: '14px', height: '14px', border: '2px solid rgba(255,255,255,0.45)', borderTopColor: '#fff', borderRadius: '50%', display: 'inline-block', animation: 'pesoSpin 0.7s linear infinite' }} />}{submitting ? 'Submitting application...' : 'Submit Application'}</button></div>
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

      <button className="text-button peso-program-back" type="button" onClick={onBack}>Back to job details</button>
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

function JobView({ job, profile, apply, submitting, onApply, onSubmit, onBack, onReport, message, messageIsError, showMatchScore }) {
  if (!job) return <div className="empty-state">Job not found.<button className="text-button" onClick={onBack}>Back to jobs</button></div>
  const employerName = job.employer || 'Employer not listed'
  const employerInitials = employerName.split(/\s+/).filter(Boolean).slice(0,2).map((w)=>w[0]).join('').toUpperCase() || 'CO'
  const matchedSkills = Array.isArray(job.matched) ? job.matched : []
  const highlights = [
    job.salary && { label: 'Compensation', value: job.salary, icon: 'peso' },
    job.type && { label: 'Employment Type', value: job.type, icon: 'briefcase' },
    job.education && { label: 'Education', value: job.education, icon: 'grad' },
    job.experience && { label: 'Experience', value: job.experience, icon: 'clock' },
  ].filter(Boolean)
  return (
    <div className={`job-view modern-job-view ${apply ? 'job-view-application' : ''}`}>
      <div className="modern-job-topbar">
        <button className="back-link modern-back-btn" type="button" onClick={onBack}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6"/></svg>
          Back to job listings
        </button>
        {!apply && <span className="modern-job-ref">PESO Verified Listing</span>}
      </div>
      {apply ? (
        <>
          <div className="modern-apply-banner pro-apply-header"><div className="pro-apply-header-left"><div className="pro-employer-avatar">{employerInitials}</div><div className="pro-apply-header-copy"><div className="pro-apply-eyebrow-row"><span className="pro-eyebrow">JOB APPLICATION</span><span className="pro-program-pill">{job.program || 'PESO Employment Referral'}</span></div><h2 className="pro-job-title">{job.title}</h2><div className="pro-job-meta"><span><strong>Employer:</strong> {employerName}</span><span className="pro-meta-dot">•</span><span><strong>Location:</strong> {job.location || 'Agoo, La Union'}</span></div></div></div><div className="pro-apply-header-badge">Official NSRP Form 1</div></div>
          {message && <div className={messageIsError ? 'form-error' : 'form-success'} role={messageIsError ? 'alert' : 'status'} style={{ marginBottom: '12px' }}>{message}</div>}
          <JobSeekerApplicationForm job={job} profile={profile} submitting={submitting} onSubmit={onSubmit} onBack={onBack} />
        </>
      ) : (
        <>
          <section className="modern-job-hero">
            <div className="modern-job-hero-main">
              <div className="modern-employer-badge" aria-hidden="true">{employerInitials}</div>
              <div className="modern-job-title-group">
                <div className="modern-job-badges">
                  <span className="modern-pill type">{job.type || 'Employment Opportunity'}</span>
                  {job.location && <span className="modern-pill location">{job.location}</span>}
                </div>
                <h2>{job.title}</h2>
                <p className="modern-job-company"><span>{employerName}</span></p>
              </div>
            </div>
            {showMatchScore && (
              <div className="modern-match-card" aria-label={`${job.score}% profile match`}>
                <div className="modern-match-value">{job.score}%</div>
                <div className="modern-match-meta"><strong>Profile Match</strong><span>{matchedSkills.length > 0 ? `${matchedSkills.length} matched skill${matchedSkills.length > 1 ? 's' : ''}` : 'Based on your resume'}</span></div>
              </div>
            )}
          </section>
          {highlights.length > 0 && (
            <section className="modern-highlights-grid" aria-label="Key job details">
              {highlights.map((item) => (
                <div className="modern-highlight-item" key={item.label}>
                  <span className="modern-highlight-icon" aria-hidden="true">●</span>
                  <div className="modern-highlight-copy"><small>{item.label}</small><strong>{item.value}</strong></div>
                </div>
              ))}
            </section>
          )}
          <div className="modern-job-layout">
            <article className="modern-job-body">
              {job.description && <section className="modern-job-section"><h3>About the Position</h3><p>{job.description}</p></section>}
              {job.responsibilities && <section className="modern-job-section"><h3>Key Responsibilities</h3><p>{job.responsibilities}</p></section>}
              {job.requirements && <section className="modern-job-section"><h3>Qualifications &amp; Requirements</h3><p>{job.requirements}</p></section>}
              {Array.isArray(job.skills) && job.skills.length > 0 && (
                <section className="modern-job-section">
                  <div className="modern-skills-header"><h3>Required Skills</h3>{matchedSkills.length > 0 && <span className="modern-skills-legend">✓ Matched with your profile</span>}</div>
                  <div className="modern-skill-chips">
                    {job.skills.map((skill) => { const m = matchedSkills.includes(skill); return <span className={`modern-skill-chip ${m ? 'matched' : ''}`} key={skill}>{m ? '✓ ' : ''}{skill}</span> })}
                  </div>
                </section>
              )}
            </article>
            <aside className="modern-job-aside">
              <div className="modern-apply-card">
                <span className="eyebrow">READY TO APPLY?</span>
                <h4>Submit your PESO application</h4>
                <p>Your profile details and uploaded resume will be included with your application to {employerName}.</p>
                <button className="btn primary modern-apply-cta" type="button" onClick={onApply}>Apply Now →</button>
                <div className="modern-apply-trust"><span>Free official placement via PESO Agoo</span></div>
              </div>
              {job.wage && <div className="modern-wage-card"><span className="eyebrow">LOCAL WAGE REFERENCE</span><strong>{job.wage}</strong><p>Confirm final compensation and employment terms directly with the employer.</p></div>}
              <button className="modern-report-btn" type="button" onClick={onReport}>Report suspicious listing</button>
            </aside>
          </div>
          {message && <div className="form-success modern-job-alert">{message}</div>}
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

function Tracking({ applications, profile, loading, error, submitting, onResubmit, onFindJobs, banner, onDismissBanner }) {
  const [revisingApp, setRevisingApp] = useState(null)
  const [revisionNotice, setRevisionNotice] = useState(null)
  const [revisionError, setRevisionError] = useState('')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')

  const getStageInfo = (st) => {
    const n = String(st || 'Submitted').toLowerCase()
    if (n.includes('reject') || n.includes('declin') || n.includes('not selected')) {
      return { step: 3, tone: 'danger', group: 'closed', label: st || 'Not Selected', rejected: true, returned: false }
    }
    if (n.includes('hired') || n.includes('approv') || n.includes('complet')) {
      return { step: 3, tone: 'success', group: 'completed', label: st || 'Hired', rejected: false, returned: false }
    }
    if (n.includes('endors') || n.includes('shortlist') || n.includes('interview')) {
      return { step: 2, tone: 'teal', group: 'endorsed', label: st || 'Endorsed', rejected: false, returned: false }
    }
    if (n.includes('return') || n.includes('revis')) {
      return { step: 1, tone: 'warning', group: 'action', label: st || 'Returned for Revision', rejected: false, returned: true }
    }
    if (n.includes('review') || n.includes('process') || n.includes('assess')) {
      return { step: 1, tone: 'info', group: 'active', label: st || 'Under Review', rejected: false, returned: false }
    }
    return { step: 0, tone: 'neutral', group: 'active', label: st || 'Submitted', rejected: false, returned: false }
  }

  const stats = useMemo(() => {
    const out = { total: applications.length, active: 0, endorsed: 0, completed: 0, action: 0 }
    applications.forEach((a) => {
      const g = getStageInfo(a.status).group
      if (out[g] !== undefined) out[g]++
    })
    return out
  }, [applications])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...applications]
      .sort((a, b) => new Date(b.submitted_at || b.submission_date || b.created_at || 0) - new Date(a.submitted_at || a.submission_date || a.created_at || 0))
      .filter((item) => {
        if (filter !== 'all' && getStageInfo(item.status).group !== filter) return false
        if (!q) return true
        return [item.job_title, item.purpose_or_position, item.title, item.employer, item.place_or_agency, item.application_number, item.status]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      })
  }, [applications, filter, query])

  const [selectedId, setSelectedId] = useState(null)
  const getAppKey = (item) => String(item.id || item.application_number || '')
  const selectedApp = useMemo(() => (!filtered.length ? null : filtered.find((item) => getAppKey(item) === selectedId) || filtered[0]), [filtered, selectedId])
  const formatStamp = (raw) => { if (!raw) return null; const d = new Date(raw); return Number.isNaN(d.getTime()) ? null : d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) }
  const buildStageTimeline = (item) => {
    const info = getStageInfo(item.status), employer = item.employer || item.place_or_agency || 'the employer'
    const submittedAt = formatStamp(item.submitted_at || item.submission_date || item.created_at)
    const updatedAt = formatStamp(item.updated_at || item.status_updated_at || item.last_updated)
    const reviewedAt = formatStamp(item.reviewed_at) || (info.step >= 1 ? updatedAt : null)
    const endorsedAt = formatStamp(item.endorsed_at) || (info.step >= 2 ? updatedAt : null)
    const decidedAt = formatStamp(item.decided_at || item.hired_at) || (info.step === 3 ? updatedAt : null)
    return [
      { key: 'submitted', title: '1. Submitted', state: 'done', badge: 'Completed', time: submittedAt, detail: item.note || 'Your application and NSRP credentials were received and logged into the PESO Agoo queue.' },
      { key: 'review', title: '2. PESO Review', state: info.returned ? 'warning' : info.step > 1 ? 'done' : info.step === 1 ? 'current' : 'upcoming', badge: info.returned ? 'Revision Needed' : info.step > 1 ? 'Verified' : info.step === 1 ? 'In Progress' : 'Pending', time: reviewedAt, detail: info.returned ? (item.remarks || 'PESO staff reviewed your documents and requested corrections before endorsement.') : info.step > 1 ? 'PESO employment officers verified your qualifications and cleared your profile for employer endorsement.' : info.step === 1 ? (item.remarks || (item.resubmitted_at ? 'Revised Official NSRP Form 1 resubmitted (' + formatStamp(item.resubmitted_at) + ') and currently under PESO review.' : 'A PESO officer is currently screening your qualifications and uploaded documents.')) : 'Waiting for initial qualification screening by PESO staff.' },
      { key: 'endorsed', title: '3. Endorsed to Employer', state: info.step > 2 ? 'done' : info.step === 2 ? 'current' : 'upcoming', badge: info.step > 2 ? 'Endorsed' : info.step === 2 ? 'Active' : 'Upcoming', time: endorsedAt, detail: info.step >= 2 ? (item.step === 2 && item.remarks ? item.remarks : 'PESO officially endorsed your profile to ' + employer + ' for shortlisting and interview evaluation.') : 'Once verified by PESO, your profile will be forwarded directly to ' + employer + '.' },
      { key: 'decision', title: '4. Final Decision', state: info.step === 3 ? (info.rejected ? 'danger' : 'done') : 'upcoming', badge: info.step === 3 ? info.label : 'Awaiting', time: decidedAt, detail: info.step === 3 ? (item.remarks || (info.rejected ? employer + ' concluded hiring for this role and did not move forward with this application.' : 'Congratulations! ' + employer + ' confirmed your selection (' + info.label + '). Coordinate with PESO for onboarding requirements.')) : 'Final hiring or placement outcome from ' + employer + ' will appear here in real time.' }
    ]
  }
  const activeDetail = selectedApp ? { item: selectedApp, info: getStageInfo(selectedApp.status), jobTitle: selectedApp.job_title || selectedApp.purpose_or_position || selectedApp.title || 'Job application', employer: selectedApp.employer || selectedApp.place_or_agency || 'Employer not listed', timeline: buildStageTimeline(selectedApp) } : null
  const steps = ['Submitted', 'PESO Review', 'Endorsed', 'Decision']

    if (revisingApp) {
    const revTitle = revisingApp.job_title || revisingApp.purpose_or_position || revisingApp.title || 'Job Application'
    const revEmployer = revisingApp.employer || revisingApp.place_or_agency || 'PESO Agoo'
    const revInitials = revEmployer.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'JB'
    const revJob = { id: revisingApp.job_id || '', title: revTitle, employer: revEmployer, location: revisingApp.location || 'Agoo, La Union', program: revisingApp.program_name || 'PESO Employment Referral', raw_data: { ...(profile?.raw_data || {}), ...(revisingApp.applicant?.raw_data || {}), ...(revisingApp.raw_data || {}) } }
    return (
      <div className="tracking-page ats-wrap">
        <div className="modern-job-topbar" style={{ marginBottom: '6px' }}>
          <button className="back-link modern-back-btn" type="button" onClick={() => setRevisingApp(null)}>← Back to application tracking</button>
          {revisingApp.application_number && <span className="modern-job-ref">Revision for #{revisingApp.application_number}</span>}
        </div>
        <div className="modern-apply-banner pro-apply-header">
          <div className="pro-apply-header-left">
            <div className="pro-employer-avatar">{revInitials}</div>
            <div className="pro-apply-header-copy">
              <div className="pro-apply-eyebrow-row"><span className="pro-eyebrow">REVISION MODE</span><span className="pro-program-pill">Returned for Revision</span></div>
              <h2 className="pro-job-title">{revTitle}</h2>
              <div className="pro-job-meta"><span><strong>Employer:</strong> {revEmployer}</span><span className="pro-meta-dot">•</span><span><strong>Reference:</strong> #{revisingApp.application_number || revisingApp.id}</span></div>
            </div>
          </div>
          <div className="pro-apply-header-badge">Official NSRP Form 1</div>
        </div>
        <div role="alert" style={{ padding: '14px 16px', borderRadius: '10px', background: '#fffbeb', border: '1.5px solid #f59e0b', color: '#92400e', fontSize: '13px', display: 'grid', gap: '5px', boxShadow: '0 2px 6px rgba(245,158,11,.12)' }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}><strong style={{ fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '.05em', color: '#b45309' }}>Comment from PESO — Missing Form Details / Requirements</strong>{revisingApp.peso_assessment?.assessor_name && <span style={{ fontSize: '11px', fontWeight: 600 }}>Reviewed by {revisingApp.peso_assessment.assessor_name}</span>}</div><span style={{ fontSize: '13.5px', fontWeight: 600, color: '#78350f', lineHeight: 1.45 }}>{revisingApp.remarks || revisingApp.peso_assessment?.remarks || 'PESO requested updates to your Official NSRP Form 1 details or requirements. Please review all fields below and resubmit.'}</span></div>
        {revisionError && <div role="alert" style={{ padding: '12px 14px', borderRadius: '10px', background: '#fef2f2', border: '1.5px solid #ef4444', color: '#b91c1c', fontSize: '13px', fontWeight: 700 }}>{revisionError}</div>}
        <JobSeekerApplicationForm job={revJob} profile={profile} submitting={submitting} onBack={() => setRevisingApp(null)} onSubmit={async (e) => { setRevisionError(''); try { const updated = await onResubmit(e, revisingApp.id); if (updated) { setRevisingApp(null); setRevisionNotice({ appNumber: updated.application_number ?? revisingApp.application_number ?? revisingApp.id, jobTitle: revTitle, employer: revEmployer, submittedAt: new Date().toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) }); } } catch (err) { setRevisionError(err?.message || 'Could not resubmit form. Please check your connection or restart the server.'); } }} />
      </div>
    )
  }
  return (
    <div className="tracking-page ats-wrap">
      <style>{".ats-wrap{display:grid;gap:12px;max-width:1120px;margin:0 auto;color:#0f172a}.ats-header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:8px;padding-bottom:8px;border-bottom:1px solid #e2e8f0}.ats-header h2{margin:0;font-size:17px;font-weight:800;letter-spacing:-0.02em;color:#0f172a}.ats-header .lead{margin:0;color:#64748b;font-size:12px}.ats-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px}.ats-kpi{background:linear-gradient(180deg,#ffffff 0%,#f8fafc 100%);border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;display:grid;gap:2px;box-shadow:0 1px 2px rgba(15,23,42,.03);transition:border-color .15s,box-shadow .15s}.ats-kpi:hover{border-color:#cbd5e1;box-shadow:0 3px 8px rgba(15,23,42,.05)}.ats-kpi span{font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.05em}.ats-kpi strong{font-size:16px;font-weight:800;color:#0f172a;letter-spacing:-0.02em;line-height:1.1}.ats-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:6px 8px;box-shadow:0 1px 2px rgba(15,23,42,.03)}.ats-tabs{display:flex;flex-wrap:wrap;gap:2px;background:#f1f5f9;padding:2px;border-radius:7px}.ats-tab{border:none;background:transparent;color:#475569;font-size:11px;font-weight:600;padding:4px 9px;border-radius:6px;cursor:pointer;transition:all .15s}.ats-tab:hover{color:#0f172a}.ats-tab.active{background:#fff;color:#0f172a;box-shadow:0 1px 2px rgba(15,23,42,.1)}.ats-search{flex:1 1 160px;max-width:210px;padding:5px 9px;border-radius:7px;border:1px solid #e2e8f0;background:#f8fafc;font-size:11.5px;color:#0f172a;outline:none;transition:all .15s}.ats-search:focus{background:#fff;border-color:#2563eb;box-shadow:0 0 0 2px rgba(37,99,235,.12)}.ats-workspace{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(320px,0.85fr);gap:14px;align-items:start}@media(max-width:920px){.ats-workspace{grid-template-columns:1fr}}.ats-detail{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 15px;box-shadow:0 2px 10px rgba(15,23,42,.04);display:grid;gap:12px;position:sticky;top:12px;max-height:calc(100vh - 295px);overflow-y:auto}.ats-detail-head{display:grid;gap:4px;padding-bottom:10px;border-bottom:1px solid #f1f5f9}.ats-detail-live{display:inline-flex;align-items:center;gap:6px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#2563eb}.ats-live-dot{width:7px;height:7px;border-radius:999px;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.2)}.ats-detail-title{margin:0;font-size:15px;font-weight:800;color:#0f172a;line-height:1.25}.ats-detail-sub{margin:0;font-size:12px;color:#475569;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.ats-timeline{display:grid;gap:0;padding-left:2px}.ats-tl-item{position:relative;padding-left:22px;padding-bottom:13px;border-left:2px solid #e2e8f0;margin-left:7px}.ats-tl-item:last-child{border-left-color:transparent;padding-bottom:2px}.ats-tl-item.done{border-left-color:#2563eb}.ats-tl-item.warning{border-left-color:#f59e0b}.ats-tl-item.danger{border-left-color:#ef4444}.ats-tl-node{position:absolute;left:-8px;top:0;width:14px;height:14px;border-radius:999px;background:#fff;border:2px solid #cbd5e1;display:grid;place-items:center;font-size:8px;font-weight:800;color:#64748b}.ats-tl-item.done .ats-tl-node{background:#2563eb;border-color:#2563eb;color:#fff}.ats-tl-item.current .ats-tl-node{background:#fff;border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.18)}.ats-tl-item.warning .ats-tl-node{background:#f59e0b;border-color:#f59e0b;color:#fff}.ats-tl-item.danger .ats-tl-node{background:#dc2626;border-color:#dc2626;color:#fff}.ats-tl-top{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:2px}.ats-tl-title{font-size:12px;font-weight:700;color:#0f172a}.ats-tl-item.upcoming .ats-tl-title{color:#64748b}.ats-tl-badge{font-size:9.5px;font-weight:700;padding:1.5px 6px;border-radius:999px;background:#f1f5f9;color:#475569}.ats-tl-item.done .ats-tl-badge{background:#eff6ff;color:#1d4ed8}.ats-tl-item.current .ats-tl-badge{background:#f0fdfa;color:#0f766e}.ats-tl-item.warning .ats-tl-badge{background:#fffbeb;color:#b45309}.ats-tl-item.danger .ats-tl-badge{background:#fef2f2;color:#b91c1c}.ats-tl-time{display:block;font-size:10px;color:#64748b;margin-bottom:3px}.ats-tl-desc{margin:0;font-size:11.5px;line-height:1.45;color:#334155}.ats-tl-item.upcoming .ats-tl-desc{color:#64748b}.ats-card{cursor:pointer}.ats-card.is-selected{background:#f8fbff;border-color:#93c5fd;box-shadow:0 0 0 2px rgba(37,99,235,.14),0 6px 16px -4px rgba(37,99,235,.12)}.ats-list{display:grid;gap:9px;max-height:calc(100vh - 300px);min-height:260px;overflow-y:auto;padding-right:6px;scrollbar-width:thin}.ats-card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:11px 13px;display:grid;gap:9px;box-shadow:0 1px 4px rgba(15,23,42,.03);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease;border-left:3.5px solid #cbd5e1}.ats-card:hover{transform:translateY(-1px);border-color:#cbd5e1;box-shadow:0 6px 16px -4px rgba(15,23,42,.07)}.ats-card.tone-info{border-left-color:#2563eb}.ats-card.tone-teal{border-left-color:#0d9488}.ats-card.tone-success{border-left-color:#16a34a}.ats-card.tone-warning{border-left-color:#d97706}.ats-card.tone-danger{border-left-color:#dc2626}.ats-card-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:8px}.ats-ident{display:flex;gap:9px;align-items:flex-start;min-width:0}.ats-avatar{width:30px;height:30px;border-radius:8px;background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;font-weight:700;font-size:11px;letter-spacing:.02em;display:grid;place-items:center;flex-shrink:0;box-shadow:0 2px 4px rgba(37,99,235,.2)}.ats-title{margin:0;font-size:13.5px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;line-height:1.25}.ats-org{margin:1px 0 3px;font-size:11.5px;color:#475569;font-weight:500}.ats-meta{display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:10.5px;color:#64748b}.ats-ref{background:#f1f5f9;color:#334155;border:1px solid #e2e8f0;padding:1px 5px;border-radius:4px;font-weight:600;font-family:ui-monospace,monospace;font-size:10px}.ats-pill{padding:3px 8px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap;border:1px solid transparent}.ats-pill.tone-neutral{background:#f8fafc;color:#334155;border-color:#e2e8f0}.ats-pill.tone-info{background:#eff6ff;color:#1d4ed8;border-color:#bfdbfe}.ats-pill.tone-teal{background:#f0fdfa;color:#0f766e;border-color:#99f6e4}.ats-pill.tone-success{background:#ecfdf5;color:#15803d;border-color:#bbf7d0}.ats-pill.tone-warning{background:#fffbeb;color:#b45309;border-color:#fde68a}.ats-pill.tone-danger{background:#fef2f2;color:#b91c1c;border-color:#fecaca}.ats-stepper{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;position:relative;background:#f8fafc;border:1px solid #f1f5f9;border-radius:8px;padding:7px 6px}.ats-step{display:grid;gap:3px;justify-items:center;text-align:center;position:relative}.ats-step::before{content:\"\";position:absolute;top:9px;left:-50%;right:50%;height:2px;background:#e2e8f0;z-index:0}.ats-step:first-child::before{display:none}.ats-step.done::before,.ats-step.current::before{background:#2563eb}.ats-step.danger::before{background:#dc2626}.ats-dot{width:18px;height:18px;border-radius:999px;display:grid;place-items:center;font-size:9.5px;font-weight:800;background:#fff;color:#94a3b8;border:2px solid #cbd5e1;position:relative;z-index:1;transition:all .15s}.ats-step.done .ats-dot{background:#2563eb;border-color:#2563eb;color:#fff}.ats-step.current .ats-dot{background:#fff;border-color:#2563eb;color:#2563eb;box-shadow:0 0 0 2.5px rgba(37,99,235,.16)}.ats-step.warning .ats-dot{background:#fffbeb;border-color:#d97706;color:#b45309;box-shadow:0 0 0 2.5px rgba(217,119,6,.16)}.ats-step.danger .ats-dot{background:#dc2626;border-color:#dc2626;color:#fff}.ats-step-label{font-size:10px;font-weight:600;color:#64748b}.ats-step.done .ats-step-label,.ats-step.current .ats-step-label{color:#0f172a}.ats-note{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 10px;font-size:11.5px;color:#334155;display:grid;gap:1px;line-height:1.4}.ats-note.tone-warning{background:#fffbeb;border-color:#fde68a;color:#92400e}.ats-note.tone-danger{background:#fef2f2;border-color:#fecaca;color:#991b1b}.ats-note.tone-success{background:#ecfdf5;border-color:#a7f3d0;color:#065f46}.ats-note small{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;opacity:.8}"}</style>

      <div className="ats-header">
        <div>
          <span className="eyebrow">YOUR JOURNEY</span>
          <h2>Application tracking</h2>
          <p className="lead">Click any application on the left to inspect its live PESO review, endorsement, and decision timeline.</p>
        </div>
        <button className="btn primary" type="button" onClick={onFindJobs}>Browse more jobs</button>
      </div>

      {banner && (<div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "14px 18px", borderRadius: "12px", background: "#ecfdf5", border: "1.5px solid #34d399", color: "#065f46", fontWeight: 700, fontSize: "14px" }}><span>✓ {banner}</span>{onDismissBanner && <button type="button" onClick={onDismissBanner} style={{ background: "transparent", border: "none", color: "#065f46", fontWeight: 800, fontSize: "16px", cursor: "pointer" }}>×</button>}</div>)}
      <RevisionResubmittedModal info={revisionNotice} onClose={() => setRevisionNotice(null)} />

      {!loading && !error && applications.length > 0 && (
        <>
          <div className="ats-kpis">
            <div className="ats-kpi"><span>Total Applied</span><strong>{stats.total}</strong></div>
            <div className="ats-kpi"><span>In Review</span><strong>{stats.active}</strong></div>
            <div className="ats-kpi"><span>Endorsed</span><strong>{stats.endorsed}</strong></div>
            <div className="ats-kpi"><span>Completed / Hired</span><strong>{stats.completed}</strong></div>
          </div>

          <div className="ats-toolbar">
            <div className="ats-tabs">
              {[
                ['all', 'All (' + stats.total + ')'],
                ['active', 'In Review (' + stats.active + ')'],
                ['endorsed', 'Endorsed (' + stats.endorsed + ')'],
                ['completed', 'Hired (' + stats.completed + ')'],
                ['action', 'Action Needed (' + stats.action + ')'],
              ].map(([key, label]) => (
                <button key={key} type="button" className={'ats-tab ' + (filter === key ? 'active' : '')} onClick={() => setFilter(key)}>
                  {label}
                </button>
              ))}
            </div>
            <input className="ats-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search role, employer, or ID..." />
          </div>
        </>
      )}

      {loading ? (
        <div className="tracking-empty" role="status">Loading your applications…</div>
      ) : error ? (
        <div className="tracking-empty error" role="alert">{error}</div>
      ) : applications.length === 0 ? (
        <div className="tracking-empty">
          <strong>No applications yet</strong>
          <span>When you apply for a job, its live progress will appear here.</span>
          <button className="btn primary" type="button" onClick={onFindJobs}>Browse jobs</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="tracking-empty">
          <strong>No matching applications</strong>
          <span>Try clearing your search or switching to another status filter.</span>
        </div>
      ) : (
        <div className="ats-workspace">
          <div className="ats-list">
          {filtered.map((item) => {
            const info = getStageInfo(item.status)
            const jobTitle = item.job_title || item.purpose_or_position || item.title || 'Job application'
            const employer = item.employer || item.place_or_agency || 'Employer not listed'
            const initials = employer.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'JB'
            const dateRaw = item.submitted_at || item.submission_date || item.created_at
            const updateNote = item.remarks || (
              info.rejected ? 'The employer has decided not to proceed with this application.'
              : info.returned ? 'PESO requested a revision on your application. Please review the remarks.'
              : info.step === 3 ? 'Congratulations! Your application status is ' + info.label + '.'
              : info.step === 2 ? 'PESO has endorsed your application to ' + employer + '.'
              : info.step === 1 ? 'Your application is currently being reviewed by PESO.'
              : item.note || 'Your application has been received and queued for PESO review.'
            )

            return (
              <article className={'ats-card tone-' + info.tone + (activeDetail && getAppKey(activeDetail.item) === getAppKey(item) ? ' is-selected' : '')} key={getAppKey(item)} role="button" tabIndex={0} onClick={() => setSelectedId(getAppKey(item))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(getAppKey(item)) } }}>
                <div className="ats-card-top">
                  <div className="ats-ident">
                    <div className="ats-avatar">{initials}</div>
                    <div>
                      <h3 className="ats-title">{jobTitle}</h3>
                      <p className="ats-org">{employer}</p>
                      <div className="ats-meta">
                        {item.application_number && <span className="ats-ref">#{item.application_number}</span>}
                        {dateRaw && <time dateTime={dateRaw}>Applied {new Date(dateRaw).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time>}
                      </div>
                    </div>
                  </div>
                  <span className={'ats-pill tone-' + info.tone}>{info.label}</span>
                </div>

                <div className="ats-stepper" aria-label="Application progress">
                  {steps.map((label, idx) => {
                    const isDone = idx < info.step || (idx === 3 && info.step === 3 && !info.rejected)
                    const isCurrent = idx === info.step && !isDone
                    const cls = info.rejected && idx === 3 ? 'danger' : info.returned && idx === 1 ? 'warning' : isDone ? 'done' : isCurrent ? 'current' : ''
                    const displayLabel = idx === 3 && info.rejected ? 'Not Selected' : idx === 3 && info.step === 3 ? 'Hired' : label
                    return (
                      <div className={'ats-step ' + cls} key={label}>
                        <div className="ats-dot">{info.rejected && idx === 3 ? '×' : isDone ? '✓' : idx + 1}</div>
                        <span className="ats-step-label">{displayLabel}</span>
                      </div>
                    )
                  })}
                </div>

                <div className={'ats-note tone-' + info.tone}>
                  <small>{item.remarks ? 'PESO / Employer Remarks' : 'Latest Update'}</small>
                  <span>{updateNote}</span>
                </div>
              </article>
            )
          })}
          </div>
          {activeDetail && (<aside className="ats-detail" aria-live="polite"><div className="ats-detail-head"><span className="ats-detail-live"><span className="ats-live-dot" /> Live Stage Activity</span><h3 className="ats-detail-title">{activeDetail.jobTitle}</h3><p className="ats-detail-sub"><span>{activeDetail.employer}</span>{activeDetail.item.application_number && <span className="ats-ref">#{activeDetail.item.application_number}</span>}<span className={'ats-pill tone-' + activeDetail.info.tone}>{activeDetail.info.label}</span></p></div><div className="ats-timeline">{activeDetail.timeline.map((ev) => (<div className={'ats-tl-item ' + ev.state} key={ev.key}><div className="ats-tl-node">{ev.state === 'done' ? '✓' : ev.state === 'danger' ? '×' : ev.state === 'warning' ? '!' : ''}</div><div className="ats-tl-top"><span className="ats-tl-title">{ev.title}</span><span className="ats-tl-badge">{ev.badge}</span></div>{ev.time && <time className="ats-tl-time">{ev.time}</time>}<p className="ats-tl-desc">{ev.detail}</p></div>))}</div>{(activeDetail.item.remarks || activeDetail.info.returned) && (<div className={'ats-note tone-' + activeDetail.info.tone}><small>{activeDetail.item.remarks ? 'PESO / Employer Remarks' : 'Action Required'}</small><span>{activeDetail.item.remarks || 'PESO requested a revision on your Official NSRP Form 1.'}</span>{activeDetail.info.returned && (<button type="button" className="btn primary" style={{ marginTop: '8px', padding: '7px 13px', fontSize: '12px', justifySelf: 'start' }} onClick={() => setRevisingApp(activeDetail.item)}>Edit &amp; Resubmit NSRP Form</button>)}</div>)}</aside>)}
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
    <section className="applicant-profile-page ap-wrap">
      <style>{".ap-wrap{display:grid;gap:14px;max-width:860px;margin:0 auto;color:#0f172a}.ap-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:8px;padding-bottom:8px;border-bottom:1px solid #e2e8f0}.ap-head h2{margin:2px 0 0;font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#0f172a}.ap-head p{margin:2px 0 0;font-size:12px;color:#64748b}.ap-grid{display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:12px;align-items:start}@media (max-width:800px){.ap-grid{grid-template-columns:1fr}}.ap-main{display:grid;gap:12px}.ap-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;box-shadow:0 1px 3px rgba(15,23,42,.03);display:grid;gap:12px}.ap-hero{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}.ap-id{display:flex;align-items:center;gap:11px;min-width:0}.ap-avatar{width:40px;height:40px;border-radius:11px;background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;font-weight:800;font-size:13px;display:grid;place-items:center;flex-shrink:0;box-shadow:0 2px 6px rgba(37,99,235,.22)}.ap-name{margin:0;font-size:15px;font-weight:800;color:#0f172a;letter-spacing:-0.015em}.ap-sub{margin:2px 0 0;font-size:12px;color:#64748b}.ap-badge{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe}.ap-sec-title{margin:0;font-size:12.5px;font-weight:700;color:#0f172a}.ap-sec-sub{margin:1px 0 0;font-size:11px;color:#64748b}.ap-dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0}@media (max-width:560px){.ap-dl{grid-template-columns:1fr}}.ap-field{background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;padding:8px 10px;display:grid;gap:2px}.ap-field dt{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#64748b}.ap-field dd{margin:0;font-size:12.5px;font-weight:600;color:#0f172a;word-break:break-word}.ap-skills{display:flex;flex-wrap:wrap;gap:6px}.ap-skill{background:#f1f5f9;color:#1e293b;border:1px solid #e2e8f0;padding:4px 9px;border-radius:999px;font-size:11px;font-weight:600}.ap-empty{margin:0;font-size:12px;color:#64748b}.ap-side{background:linear-gradient(180deg,#ffffff 0%,#f8fafc 100%);border:1px solid #e2e8f0;border-radius:12px;padding:14px;box-shadow:0 1px 3px rgba(15,23,42,.03);display:grid;gap:10px}.ap-side h3{margin:2px 0 0;font-size:14px;font-weight:700;color:#0f172a}.ap-side p{margin:0;font-size:11.5px;color:#64748b;line-height:1.4}.ap-acc-box{background:#fff;border:1px solid #e2e8f0;border-radius:9px;padding:8px 10px;display:grid;gap:2px}.ap-acc-box span{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#64748b}.ap-acc-box strong{font-size:12px;color:#0f172a;word-break:break-all}.ap-signout{width:100%;padding:8px 12px;border-radius:9px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;font-size:12px;font-weight:700;cursor:pointer;transition:all .15s}.ap-signout:hover{background:#fee2e2;border-color:#fca5a5}"}</style>

      <div className="ap-head">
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
        <div className="ap-grid">
          <div className="ap-main">
            <section className="ap-card">
              <div className="ap-hero">
                <div className="ap-id">
                  <span className="ap-avatar" aria-hidden="true">{initials}</span>
                  <div>
                    <h3 className="ap-name">{profile.name || 'Applicant'}</h3>
                    <p className="ap-sub">{profile.email || 'Email not available'}</p>
                  </div>
                </div>
                <span className="ap-badge">Verified Applicant</span>
              </div>

              <div>
                <h4 className="ap-sec-title">Personal details</h4>
                <p className="ap-sec-sub">Information associated with your account</p>
              </div>
              <dl className="ap-dl">
                <div className="ap-field">
                  <dt>Email address</dt>
                  <dd>{profile.email || 'Not provided'}</dd>
                </div>
                <div className="ap-field">
                  <dt>Contact number</dt>
                  <dd>{profile.contact_number || 'Not provided'}</dd>
                </div>
                <div className="ap-field">
                  <dt>Education</dt>
                  <dd>{profile.education || 'Not provided'}</dd>
                </div>
                <div className="ap-field">
                  <dt>Resume</dt>
                  <dd>{profile.resumeStatus || 'No resume uploaded'}</dd>
                </div>
              </dl>
            </section>

            <section className="ap-card">
              <FullSubmissionDetails applicant={profile} />
            </section>

            <section className="ap-card">
              <div>
                <h4 className="ap-sec-title">Skills</h4>
                <p className="ap-sec-sub">Skills used for job recommendations</p>
              </div>
              {skills.length ? (
                <div className="ap-skills">
                  {skills.map((skill) => <span className="ap-skill" key={skill}>{skill}</span>)}
                </div>
              ) : (
                <p className="ap-empty">No skills have been added to your profile yet.</p>
              )}
            </section>
          </div>

          <aside className="ap-side">
            <span className="eyebrow">ACCOUNT ACCESS</span>
            <h3>Sign-in details</h3>
            <p>You are signed in with this applicant account.</p>
            <div className="ap-acc-box">
              <span>Email address</span>
              <strong>{profile.email || 'Not available'}</strong>
            </div>
            <button className="ap-signout" type="button" onClick={onLogout}>Sign out</button>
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
